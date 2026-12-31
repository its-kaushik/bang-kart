import { Group, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Rumble } from '../brawl/show';
import type { FlairKit } from '../flair/kit';
import { Words } from '../meme/words';
import type { HustleHud } from './hud';
import { PaisaFx } from './paisaFx';
import { RukoFx } from './rukoFx';
import { OnceOnly, STILL, type HustleNews, type HustleScene, type HustleView } from './view';

/** Both weapons on screen, for one place to call. It reads and never decides, and it leaves the camera alone. */
export class HustleShow {
  private once = new OnceOnly();
  private root = new Group();
  private words: Words;
  readonly ruko: RukoFx;
  readonly paisa: PaisaFx;
  private now: HustleView = STILL;

  constructor(parent: Object3D, private kit: FlairKit, private hud: HustleHud, slope: (x: number, y: number, z: number) => number, private rumble: Rumble = () => undefined) {
    parent.add(this.root);
    this.words = new Words(this.root, ['RUKO!', 'DHADADAM!', 'JACKPOT!', 'SAFE!', 'SCAMMED!', 'BANKRUPT!']);
    this.ruko = new RukoFx(this.root, kit, this.words, slope);
    this.paisa = new PaisaFx(this.root, kit, this.words);
  }

  /** Builds the shaders before play, so the first freeze does not stall. */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const hidden: Object3D[] = [];
    this.root.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    renderer.compile(this.root, camera, scene);
    for (const o of hidden) o.visible = false;
  }

  /** Something happened. Returns false when it was shown before. */
  play(e: HustleNews, scene: HustleScene) {
    if (!this.once.first(e)) return false;
    this.ruko.play(e, scene);
    this.paisa.play(e, scene);
    this.hud.play(e, scene.me);
    const k = scene.last(e.fighter);
    if (k) switch (e.kind) {
      case 'freeze': this.rumble(k.x, k.y, k.z, .35); break;
      case 'volley': this.rumble(k.x, k.y, k.z, .15 + .07 * e.shots.length); break;
      case 'result': if (e.outcome !== 'safe') this.rumble(k.x, k.y, k.z, e.outcome === 'jackpot' ? .5 : e.outcome === 'bankrupt' ? .7 : .25); break;
    }
    return true;
  }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. */
  update(dt: number, now: HustleView, scene: HustleScene) {
    this.now = now;
    this.ruko.update(dt, now.queues, now.landings, scene);
    this.paisa.update(dt, now.stakes, now.copies, scene);
    this.words.update(dt, this.kit.calm);
  }

  /** Once per drawn frame, after the chase camera has moved. */
  frame(dt: number, me: number) { this.hud.update(this.now, me, dt); }

  get stats() { return { ...this.ruko.stats, ...this.paisa.stats, words: this.words.showing }; }

  clear() {
    this.once.clear();
    this.now = STILL;
    this.ruko.clear();
    this.paisa.clear();
    this.words.clear();
    this.hud.reset();
  }
}
