import { Group, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Ground } from '../../shared/relief';
import type { Rumble } from '../brawl/show';
import type { FlairKit } from '../flair/kit';
import { Words } from '../meme/words';
import type { UthaHud } from './hud';
import { UthaFx } from './uthaFx';
import { DiveWatch, GROUNDED, OnceOnly, type UthaNews, type UthaScene, type UthaView } from './view';

/** Utha Le Re Baba on screen, for one place to call. It reads and never decides, and it leaves the camera alone. */
export class UthaShow {
  private once = new OnceOnly();
  private dives = new DiveWatch();
  private root = new Group();
  private words: Words;
  readonly fx: UthaFx;
  private now: UthaView = GROUNDED;

  constructor(parent: Object3D, private kit: FlairKit, private hud: UthaHud, private name: (id: number) => string, map: () => Ground, private rumble: Rumble = () => undefined) {
    parent.add(this.root);
    this.words = new Words(this.root, ['UTHA LE!', 'DHAPAAK!', 'GIRA!']);
    this.fx = new UthaFx(this.root, kit, this.words, map);
  }

  /** Builds the shaders before play, so the first cast does not stall. */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const hidden: Object3D[] = [];
    this.root.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    renderer.compile(this.root, camera, scene);
    for (const o of hidden) o.visible = false;
  }

  /** Something happened. Returns false when it was shown before. */
  play(e: UthaNews, scene: UthaScene) {
    if (!this.once.first(e)) return false;
    this.fx.play(e, scene);
    this.hud.play(e, scene.me);
    // Through the game's own shake, which fades with distance, has a limit and is off with reduced motion.
    if (e.kind === 'lift') this.rumble(e.x, e.y, e.z, .4);
    else if (e.kind === 'slam') this.rumble(e.x, e.y, e.z, .95);
    else if (e.kind === 'cancel') this.rumble(e.x, e.y, e.z, .25);
    return true;
  }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. */
  update(dt: number, now: UthaView, scene: UthaScene) {
    this.now = now;
    for (const v of this.dives.step(now.lifts)) this.fx.dive(v.fighter, scene);
    this.fx.update(dt, now.lifts, scene);
    this.words.update(dt, this.kit.calm);
  }

  /** Once per drawn frame, after the chase camera has moved. `cameraYaw` is the way it looks. */
  frame(dt: number, scene: UthaScene, cameraYaw: number) { this.hud.update(this.now, scene, cameraYaw, dt, this.name); }

  get stats() { return { ...this.fx.stats, words: this.words.showing }; }

  clear() {
    this.once.clear();
    this.dives.clear();
    this.now = GROUNDED;
    this.fx.clear();
    this.words.clear();
    this.hud.reset();
  }
}
