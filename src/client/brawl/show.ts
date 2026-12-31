import { Group, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { FlairKit } from '../flair/kit';
import { Words } from '../meme/words';
import type { BrawlHud } from './hud';
import { MaaroFx, type BrawlScene } from './maaroFx';
import { TowFx } from './towFx';
import { CALM, OnceOnly, type BrawlNews, type BrawlView } from './view';

export type { BrawlScene };
/** Shakes the picture for something at a place. It weakens with distance by itself. */
export type Rumble = (x: number, y: number, z: number, strength: number) => void;

/** Both weapons on screen, for one place to call. It reads and never decides, and it leaves the camera alone. */
export class BrawlShow {
  private once = new OnceOnly();
  private root = new Group();
  private words: Words;
  readonly tow: TowFx;
  readonly maaro: MaaroFx;
  private now: BrawlView = CALM;
  /** Clockwise angle from the player's nose to where a fling would go. */
  private bearing = 0;
  /** Hooks of the player's own, to say so when one is refused. */
  private mine: number[] = [];

  constructor(parent: Object3D, private kit: FlairKit, private hud: BrawlHud, private name: (id: number) => string, private rumble: Rumble = () => undefined) {
    parent.add(this.root);
    this.words = new Words(this.root, ['DHADAAM!', 'SATAAK!', 'BHADAAK!', 'PHUSSS…']);
    this.tow = new TowFx(this.root, kit, this.words);
    this.maaro = new MaaroFx(this.root, kit, this.words);
  }

  /** Builds the shaders before play, so the first hook does not stall. */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const hidden: Object3D[] = [];
    this.root.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    renderer.compile(this.root, camera, scene);
    for (const o of hidden) o.visible = false;
  }

  /** Something happened. Returns false when it was shown before. */
  play(e: BrawlNews, scene: BrawlScene) {
    if (!this.once.first(e)) return false;
    if (e.kind === 'shoot' && e.fighter === scene.me) this.mine = [...this.mine.slice(-3), e.id];
    this.tow.play(e, scene);
    this.maaro.play(e, scene);
    this.hud.play(e, scene.me, this.name, (id) => this.mine.includes(id));
    switch (e.kind) {
      case 'latch': this.rumble(e.x, e.y, e.z, .35); break;
      case 'fling': this.rumble(e.x, e.y, e.z, .5); break;
      case 'crash': this.rumble(e.x, e.y, e.z, .9); break;
      case 'burst': this.rumble(e.x, e.y, e.z, .3 + .55 * e.charge); break;
      case 'blast': this.rumble(e.x, e.y, e.z, .3 + .5 * e.charge); this.rumble(e.to.x, e.to.y, e.to.z, .25 + .5 * e.charge); break;
    }
    return true;
  }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. `back` is how far behind the last tick the picture is. */
  update(dt: number, now: BrawlView, back: number, scene: BrawlScene) {
    this.now = now;
    this.tow.update(dt, now, back, scene);
    this.maaro.update(dt, now.sponges, now.beam, scene);
    const path = now.launch?.path, k = path?.length ? scene.kart(scene.me) : null;
    if (path && k) { const a = path[0], b = path[path.length - 1]; this.bearing = k.yaw - Math.atan2(b.x - a.x, b.z - a.z); }
    this.words.update(dt, this.kit.calm);
  }

  /** Once per drawn frame, after the chase camera has moved. */
  frame(dt: number, me: number, name = this.name) {
    const { tows, sponges, launch } = this.now;
    const holds = tows.find((t) => t.owner === me), caught = tows.find((t) => t.target === me), bank = sponges.find((s) => s.fighter === me);
    this.hud.update({
      fling: holds ? { left: holds.left, total: holds.total, power: launch?.power ?? 0, bearing: this.bearing, blocked: launch?.blocked ?? false, who: name(holds.target) } : null,
      towed: caught ? { left: caught.left, total: caught.total, by: name(caught.owner) } : null,
      bank: bank ? { left: bank.left, total: bank.total, charge: bank.charge, held: bank.held, needs: bank.needs } : null,
    }, dt);
  }

  get stats() { return { ...this.tow.stats, ...this.maaro.stats, words: this.words.showing }; }

  clear(scene: BrawlScene) {
    this.once.clear();
    this.mine.length = 0;
    this.now = CALM;
    this.tow.clear();
    this.maaro.clear(scene);
    this.words.clear();
    this.hud.reset();
  }
}
