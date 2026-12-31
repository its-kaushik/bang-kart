import { Group, Vector3, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { FlairKit } from '../flair/kit';
import type { ParcelScene } from '../meme/parcelFx';
import type { AimControl } from './aim';
import { extentOf, topAt, type MapView } from './ground';
import type { TrickHud } from './hud';
import { SkyView } from './skyView';
import { StrikeFx } from './strikeFx';
import { UdayFx } from './udayFx';
import { OnceOnly, QUIET, wayOut, type TrickNews, type TrickView } from './view';

/** What the pictures need besides the state. `kart` and the rest work as they do for the parcel. */
export interface TrickScene extends ParcelScene {
  /** Everyone alive, for the rings seen from above. */
  everyone(): readonly number[];
}
/** Whether a place is on the map: the rules' own idea of its edge. */
export type Legal = (x: number, z: number) => boolean;

const p = new Vector3();

/** Both weapons on screen, for one place to call. It reads and never decides. */
export class TrickShow {
  private once = new OnceOnly();
  private root = new Group();
  readonly uday: UdayFx;
  readonly strike: StrikeFx;
  readonly sky = new SkyView();
  /** The player's hand on the target. Whoever wires the keys sets it. */
  aim: AimControl | null = null;
  private now: TrickView = QUIET;
  /** The side of the lane the player was last told to leave by. */
  private side = 0;
  /** Shots of the player's own, to say so when one is blocked. */
  private mine: number[] = [];

  constructor(parent: Object3D, private kit: FlairKit, private hud: TrickHud, private name: (id: number) => string, private map: () => MapView, private legal: Legal, slope: (x: number, y: number, z: number) => number) {
    parent.add(this.root);
    this.uday = new UdayFx(this.root, kit);
    this.strike = new StrikeFx(this.root, kit, (x, z) => topAt(map(), x, z), legal, slope);
  }

  /** Builds the shaders before play, so the first shot does not stall. */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const hidden: Object3D[] = [];
    this.root.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    renderer.compile(this.root, camera, scene);
    for (const o of hidden) o.visible = false;
  }

  /** Practice keeps to a corner of the scene, and the haze belongs to all of it. */
  private get scene(): Scene | null {
    let o: Object3D | null = this.root;
    while (o && !('isScene' in o)) o = o.parent;
    return o as Scene | null;
  }

  /** A point of the page as a place on the map. */
  under = (px: number, py: number) => this.sky.under(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, (x, z) => topAt(this.map(), x, z));

  /** Something happened. Returns false when it was shown before. */
  play(e: TrickNews, scene: TrickScene) {
    if (!this.once.first(e)) return false;
    if (e.kind === 'shoot' && e.fighter === scene.me) this.mine = [...this.mine.slice(-7), e.id];
    this.uday.play(e, scene);
    this.strike.play(e, scene);
    this.hud.play(e, scene.me, this.name, (id) => this.mine.includes(id));
    return true;
  }

  /** Before the chase camera moves, and after everything that looks from it: gives it back what it had. */
  release(camera: PerspectiveCamera) { this.sky.release(camera); }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. `back` is how far behind the last tick the picture is. */
  update(dt: number, now: TrickView, back: number, scene: TrickScene) {
    this.now = now;
    const { aim, sky, map } = this, high = sky.share;
    const turned = aim?.update(dt);
    if (turned === 'opened') sky.aim(extentOf(map()), aim!.now!.yaw, innerWidth, innerHeight);
    else if (turned === 'closed') sky.leave();
    this.uday.update(dt, now.shots, now.dazes, now.decoys, back, scene);
    this.strike.update(dt, now.strikes, now.bombs, now.threat, back, high);
    this.strike.aim(aim?.live ? aim.plan() : null, aim?.legal ?? false, high);
    // Only karts under the open sky: a roof hides what is below from everyone.
    const seen = high < .05 ? [] : scene.everyone().flatMap((id) => {
      const k = scene.kart(id);
      return k && topAt(map(), k.x, k.z) < k.y + 1.7 ? [{ x: k.x, y: k.y, z: k.z, me: id === scene.me }] : [];
    });
    this.strike.halo(seen, high * 2.7);
  }

  /** Once per drawn frame, after the chase camera has moved. */
  frame(dt: number, camera: PerspectiveCamera, scene: TrickScene) {
    const { sky, aim, now, hud } = this;
    if (sky.open) sky.fit(extentOf(this.map()), aim?.now?.yaw ?? 0, innerWidth, innerHeight);
    sky.apply(camera, dt, this.kit.calm, this.scene);
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements, cameraYaw = Math.atan2(-e[8], -e[10]);
    const k = scene.kart(scene.me), daze = k && now.dazes.find((d) => d.fighter === scene.me), from = k && now.threat && now.strikes.find((s) => s.id === now.threat!.strike);
    let you = null;
    if (k && sky.share > .6) {
      p.set(k.x, k.y + 1, k.z).project(camera);
      you = { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight };
    }
    const way = from && wayOut(from.lane, k!.x, k!.z, this.side, (x, z) => this.legal(x, z) && topAt(this.map(), x, z) < k!.y + 1);
    this.side = way ? way.side : 0;
    hud.update({
      flip: daze ? { left: daze.left, total: daze.total } : null,
      aim: aim?.live && aim.now ? { left: aim.now.left, total: aim.now.total, legal: aim.legal } : null,
      you,
      // World yaw grows to the left, screen rotation to the right.
      threat: way ? { left: now.threat!.left, turn: cameraYaw - way.yaw, far: way.far } : null,
    }, dt);
  }

  /** At once, without a swoop: the player respawned, the line dropped, or play has stopped. A strike being aimed is put away. */
  cut(camera: PerspectiveCamera) {
    this.aim?.cancel();
    this.sky.release(camera);
    this.sky.cut();
  }

  clear(camera?: PerspectiveCamera) {
    this.once.clear();
    this.mine.length = 0;
    this.now = QUIET;
    this.uday.clear();
    this.strike.clear();
    if (camera) this.cut(camera);
    this.hud.reset();
  }
}
