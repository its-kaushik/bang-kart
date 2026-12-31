import { BufferAttribute, BufferGeometry, Group, Mesh, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Rumble } from '../brawl/show';
import type { FlairKit } from '../flair/kit';
import { Words } from '../meme/words';
import { clothMaterials } from './cloth';
import type { StealthHud } from './hud';
import { StealthFx } from './stealthFx';
import { Veils } from './veils';
import { OnceOnly, PLAIN_SIGHT, type StealthNews, type StealthScene, type StealthView } from './view';

/** Mr. India on screen, for one place to call. It reads and never decides, and it leaves the camera alone. */
export class StealthShow {
  private once = new OnceOnly();
  private root = new Group();
  private words: Words;
  readonly fx: StealthFx;
  /** Who is hidden from the player. Ask it before anything points at a kart. */
  readonly veils = new Veils();
  private now: StealthView = PLAIN_SIGHT;

  constructor(parent: Object3D, private kit: FlairKit, private hud: StealthHud, private name: (id: number) => string, private rumble: Rumble = () => undefined) {
    parent.add(this.root);
    this.words = new Words(this.root, ['KHALLAS!', 'TANNN!', 'HAWA!']);
    this.fx = new StealthFx(this.root, kit, this.words);
  }

  /** Builds the shaders before play, so the first use does not stall. */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const hidden: Object3D[] = [], dot = new BufferGeometry();
    for (const name of ['position', 'normal', 'color']) dot.setAttribute(name, new BufferAttribute(new Float32Array(9), 3));
    const swatches = clothMaterials().map((m) => new Mesh(dot, m));
    this.root.add(...swatches);
    this.root.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    renderer.compile(this.root, camera, scene);
    for (const o of hidden) o.visible = false;
    this.root.remove(...swatches);
  }

  /** Something happened. Returns false when it was shown before. */
  play(e: StealthNews, scene: StealthScene) {
    if (!this.once.first(e)) return false;
    this.fx.play(e, scene);
    this.hud.play(e, scene.me, this.name);
    // Through the game's own shake, which fades with distance, has a limit and is off with reduced motion.
    if (e.kind === 'strike') this.rumble(e.x, e.y, e.z, .8);
    else if (e.kind === 'stopped') this.rumble(e.x, e.y, e.z, .55);
    else if (e.kind === 'miss') this.rumble(e.x, e.y, e.z, e.wall ? .4 : .15);
    return true;
  }

  /** Once per drawn frame, before the karts are posed: it settles who can be seen. */
  hide(dt: number, now: StealthView, me: number) { this.now = now; this.veils.update(dt, now, me, this.kit.calm); }
  /** Once per drawn frame, after the karts are posed and before `kit.update`. */
  update(dt: number, scene: StealthScene) {
    this.fx.update(dt, this.now.cloaks, this.now.aim, scene);
    this.words.update(dt, this.kit.calm);
  }
  /** Once per drawn frame, after the chase camera has moved. */
  frame(dt: number, scene: StealthScene) { this.hud.update(this.now, scene.me, dt); }

  get stats() { return { ...this.fx.stats, hidden: this.now.cloaks.filter((c) => this.veils.has(c.fighter)).length, words: this.words.showing }; }

  /** A kart respawned or left. */
  drop(id: number) { this.veils.drop(id); this.fx.drop(id); }
  clear() {
    this.once.clear();
    this.now = PLAIN_SIGHT;
    this.veils.clear();
    this.fx.clear();
    this.words.clear();
    this.hud.reset();
  }
}
