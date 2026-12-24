import { Group, MathUtils, PerspectiveCamera, Vector3, type Scene } from 'three';
import { createKart } from '../../shared/kart';
import { NO_COMBAT_INPUT } from '../../shared/combat/world';
import type { Look } from '../../shared/net/looks';
import type { ArenaView } from '../arenaView';
import type { Graphics } from '../cel';
import { KartView } from '../kartView';
import { damp } from '../../shared/math';
import { seatOf } from './colours';
import { Traffic, type TitleSpot } from './title';

export interface Entry { slot: number; look: Look; /** Shown above the kart. */ label?: HTMLElement; faded?: boolean }
interface Spot { x: number; z: number }

const YAW = MathUtils.degToRad(-30);
const PITCH = MathUtils.degToRad(15);
/** Low down and wide on the title screen, so the place towers over the kart. */
const TITLE = { pitch: MathUtils.degToRad(5.5), fov: 47, near: 5 };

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

  constructor(scene: Scene, private arena: ArenaView, private graphics: Graphics) {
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

  /** Karts are kept by seat, so nothing piles up as people come and go. */
  show(entries: readonly Entry[]) {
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

  get visible() {
    return this.root.visible;
  }
  set visible(on: boolean) {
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
    this.fit(width, height);
    if (this.title) {
      this.root.updateMatrixWorld();
      this.camera.applyMatrix4(this.root.matrixWorld);
      this.camera.updateMatrixWorld();
    }
    for (const { entry, spot } of this.shown) {
      if (!entry.label) continue;
      this.point.set(spot.x, 2.15, spot.z).project(this.camera);
      const x = this.point.x;
      // No wider than the gap to the next kart, so long names never cover each other.
      const next = this.point.set(spot.x + 2.65, 2.15, spot.z).project(this.camera).x;
      entry.label.style.maxWidth = `${Math.max(56, ((next - x) / 2) * width)}px`;
      this.point.set(spot.x, 2.15, spot.z).project(this.camera);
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
    for (const { spot } of this.shown) for (const x of [-1.35, 1.35]) for (const z of [-1.35, 1.35]) for (const y of [0, 2.5]) {
      point.set(spot.x + x, y, spot.z + z).project(camera);
      const [px, py] = [((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height];
      b.left = Math.min(b.left, px);
      b.right = Math.max(b.right, px);
      b.top = Math.min(b.top, py);
      b.bottom = Math.max(b.bottom, py);
    }
    return b;
  }

  /** What each parked kart is wearing. For tests. */
  looks() {
    return this.shown.map(({ entry, kart }) => ({ slot: entry.slot, ...kart.look }));
  }
}
