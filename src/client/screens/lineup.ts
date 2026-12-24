import { Group, MathUtils, PerspectiveCamera, Vector3, type Scene } from 'three';
import { createKart } from '../../shared/kart';
import { NO_COMBAT_INPUT } from '../../shared/combat/world';
import { damp, lerp } from '../../shared/math';
import { sameLook, type Look } from '../../shared/net/looks';
import type { ArenaView } from '../arenaView';
import type { Graphics } from '../cel';
import type { Fanfare } from '../audio/flairSounds';
import { KartView } from '../kartView';
import { playVictory, type Victory } from '../victory';
import { seatOf } from './colours';
import { Traffic, type TitleSpot } from './title';

export interface Entry { slot: number; look: Look; /** Shown above the kart. */ label?: HTMLElement; faded?: boolean }
interface Spot { x: number; z: number }

const YAW = MathUtils.degToRad(-30);
const PITCH = MathUtils.degToRad(15);
/** Low down and wide on the title screen, so the place towers over the kart. */
const TITLE = { pitch: MathUtils.degToRad(5.5), fov: 47, near: 5 };
/** Room each kart needs in the picture, in metres from where it is parked. A winner's props and leaps need more. */
const PARKED = { left: -1.35, right: 1.35, top: 2.5, label: 2.15 };
const ACTING = { left: -2.2, right: 2.7, top: 3.3, label: 3.3 };
/** The one that leaves the ground needs more still. */
const FLYING = { ...ACTING, top: 5.4, label: 5.4 };
/** How quickly the camera moves between the two, per second. */
const CUT = 4;

/** Karts nearest the middle of the picture first. Two rows once there are more than four. */
function spots(n: number): Spot[] {
  const row = (count: number, z: number, gap: number) => Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * gap, z }));
  if (n <= 4) return row(n, 0, 2.75);
  const front = Math.ceil(n / 2);
  return [...row(front, 1.9, 2.75), ...row(n - front, -1.9, 2.75)];
}

/** Real karts parked in the depot, for the menu, the lobby and the results. Uses the game's own renderer. */
export class Lineup {
  readonly root = new Group();
  readonly camera = new PerspectiveCamera(40, 1, 0.1, 420);
  /** The free part of the page, in pixels. */
  area = { left: 0, top: 0, width: 1, height: 1 };
  private karts = new Map<number, KartView>();
  private shown: { entry: Entry; spot: Spot; kart: KartView }[] = [];
  private time = 0;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private point = new Vector3();
  private title: TitleSpot | null = null;
  private traffic: Traffic;
  /** Where the pointer is, from -1 to 1, and how far the camera has followed it. */
  private pointer = { x: 0, y: 0 };
  private sway = { x: 0, y: 0 };
  /** What the winners are celebrating. Each match is celebrated once. */
  private party = '';
  /** Seats still to perform. Shared winners take turns, so neither props nor music overlap. */
  private queue: number[] = [];
  private act: { slot: number; look: Look; play: Victory } | null = null;
  /** 0 for the parked framing, 1 for the performing one. */
  private wide = 0;
  private room = ACTING;

  constructor(scene: Scene, private arena: ArenaView, private graphics: Graphics, private fanfare?: Fanfare) {
    this.root.visible = false;
    this.traffic = new Traffic(graphics);
    scene.add(this.root, this.traffic.root);
    addEventListener('pointermove', (e) => { this.pointer = { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 }; });
  }

  /** Parks the karts out on a map for the title screen, or back in the depot with null. */
  stage(title: TitleSpot | null) {
    this.title = title;
    this.root.position.set(title?.x ?? 0, title?.y ?? 0, title?.z ?? 0);
    this.root.rotation.y = title?.yaw ?? 0;
    this.camera.fov = title ? TITLE.fov : 40;
    this.visible = this.root.visible;
  }

  /**
   * Karts are kept by seat, so nothing piles up as people come and go.
   * A new `party` makes everyone here perform their victory animation once. The same one again lets it carry on.
   */
  show(entries: readonly Entry[], party = '') {
    const same = entries.some((e) => e.slot === this.act?.slot && sameLook(e.look, this.act.look));
    // The performer has to be put back before anything about that kart changes.
    if (party !== this.party) this.quiet();
    else if (!same) this.endAct();
    if (party && party !== this.party) this.queue = entries.filter((e) => e.look.victory !== 'none').map((e) => e.slot);
    this.party = party;
    const places = spots(entries.length);
    for (const kart of this.karts.values()) kart.root.visible = false;
    this.shown = entries.map((entry, i) => {
      let kart = this.karts.get(entry.slot);
      if (!kart) {
        const { paint, accent } = seatOf(entry.slot);
        kart = new KartView(paint, this.graphics, accent);
        kart.showroom = true;
        this.karts.set(entry.slot, kart);
        this.root.add(kart.root);
      }
      kart.setLook(entry.look);
      kart.root.visible = !entry.faded;
      return { entry, spot: places[i], kart };
    });
    this.visible = true;
  }

  /** Ends the celebration at once and forgets whoever was still waiting. */
  private quiet() {
    this.queue.length = 0;
    this.endAct();
    this.wide = 0;
  }

  private endAct() {
    this.act?.play.release();
    this.act = null;
    this.fanfare?.stop();
  }

  private perform(dt: number) {
    if (this.act && !this.act.play.update(dt)) this.endAct();
    while (!this.act && this.queue.length) {
      const slot = this.queue.shift()!;
      const one = this.shown.find((s) => s.entry.slot === slot && !s.entry.faded);
      if (!one) continue;
      const { spot, kart, entry } = one;
      const view = Math.atan2(this.camera.position.x - spot.x, this.camera.position.z - spot.z) - YAW;
      const play = playVictory(entry.look.victory, kart, this.graphics, { view, still: this.calm.matches });
      if (!play) continue;
      this.act = { slot, look: entry.look, play };
      this.room = play.id === 'accidental-launch' ? FLYING : ACTING;
      void this.fanfare?.play(play);
    }
    this.wide = this.calm.matches ? Number(!!this.act) : lerp(this.wide, Number(!!this.act), damp(CUT, dt));
  }

  get visible() {
    return this.root.visible;
  }
  set visible(on: boolean) {
    if (!on) this.quiet();
    this.root.visible = on;
    // The painted crossing and its barriers sit right where the karts park.
    this.arena.centre.visible = !on || !!this.title;
    this.traffic.use(on ? this.title : null);
  }

  frame(dt: number, width: number, height: number) {
    this.time += dt;
    const calm = this.calm.matches;
    if (this.title) {
      const k = damp(3, dt);
      this.sway.x += ((calm ? 0 : this.pointer.x + Math.sin(this.time * 0.23) * 0.5) - this.sway.x) * k;
      this.sway.y += ((calm ? 0 : this.pointer.y + Math.sin(this.time * 0.31) * 0.3) - this.sway.y) * k;
      this.traffic.frame(dt, this.time, calm);
    }
    this.shown.forEach(({ spot, kart }, i) => {
      const t = calm ? 0 : this.time + i * 1.7;
      kart.calm = calm;
      kart.update(createKart(spot.x, spot.z, YAW), NO_COMBAT_INPUT, dt, t * 0.045);
      kart.glance(calm ? 0 : 0.22 * Math.sin(t * 0.7), 0, calm ? null : t % 9);
    });
    this.perform(dt);
    this.fit(width, height);
    if (this.title) {
      this.root.updateMatrixWorld();
      this.camera.applyMatrix4(this.root.matrixWorld);
      this.camera.updateMatrixWorld();
    }
    const top = lerp(PARKED.label, this.room.label, this.wide);
    for (const { entry, spot } of this.shown) {
      if (!entry.label) continue;
      this.point.set(spot.x, top, spot.z).project(this.camera);
      const x = this.point.x;
      // No wider than the gap to the next kart, so long names never cover each other.
      const next = this.point.set(spot.x + 2.65, top, spot.z).project(this.camera).x;
      entry.label.style.maxWidth = `${Math.max(56, ((next - x) / 2) * width)}px`;
      this.point.set(spot.x, top, spot.z).project(this.camera);
      entry.label.style.transform = `translate(${((this.point.x + 1) / 2) * width}px, ${((1 - this.point.y) / 2) * height}px) translate(-50%, -100%)`;
    }
  }

  private fit(width: number, height: number) {
    const { camera, area } = this;
    if (!this.shown.length || !width || !height) return;
    camera.aspect = width / height;
    camera.clearViewOffset();
    let near = 3;
    let far = 60;
    for (let i = 0; i < 20; i++) {
      const mid = (near + far) / 2;
      const b = this.bounds(mid, width, height);
      if (b.right - b.left > area.width || b.bottom - b.top > area.height) near = mid;
      else far = mid;
    }
    const b = this.bounds(Math.max(far, this.title ? TITLE.near : 6.2), width, height);
    // Slides the picture rather than turning the camera, so karts keep their shape.
    camera.setViewOffset(width, height, (b.left + b.right) / 2 - (area.left + area.width / 2), (b.top + b.bottom) / 2 - (area.top + area.height / 2), width, height);
    camera.updateMatrixWorld();
  }

  private bounds(distance: number, width: number, height: number) {
    const { camera, point } = this;
    const turn = this.title ? this.sway.x * 0.1 : 0;
    const pitch = this.title ? Math.max(0.03, TITLE.pitch + this.sway.y * 0.035) : PITCH;
    const out = Math.cos(pitch) * distance;
    camera.position.set(Math.sin(turn) * out, 0.9 + Math.sin(pitch) * distance, Math.cos(turn) * out);
    camera.lookAt(0, 0.9, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const b = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    const { wide, room } = this;
    const [left, right, top] = [lerp(PARKED.left, room.left, wide), lerp(PARKED.right, room.right, wide), lerp(PARKED.top, room.top, wide)];
    for (const { spot } of this.shown) for (const x of [left, right]) for (const z of [-1.35, 1.35]) for (const y of [0, top]) {
      point.set(spot.x + x, y, spot.z + z).project(camera);
      const [px, py] = [((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height];
      b.left = Math.min(b.left, px);
      b.right = Math.max(b.right, px);
      b.top = Math.min(b.top, py);
      b.bottom = Math.max(b.bottom, py);
    }
    return b;
  }

  /** Who is performing now, and who is still waiting. For tests. */
  celebrating() {
    return { party: this.party, act: this.act && { slot: this.act.slot, id: this.act.play.id, time: this.act.play.time }, waiting: [...this.queue], wide: this.wide };
  }

  /** What each parked kart is wearing. For tests. */
  looks() {
    return this.shown.map(({ entry, kart }) => ({ slot: entry.slot, ...kart.look }));
  }
}
