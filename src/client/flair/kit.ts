import {
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3, type BufferGeometry, type Camera, type Material, type Object3D, type Scene, type WebGLRenderer,
} from 'three';
import type { Graphics } from '../cel';
import { isElimination, SHOW, type EliminationId, type TrailId } from './catalog';
import { flyingGrenade, flyingRocket } from '../hustle/shotShapes';
import { coin, note, splinter, wad } from '../hustle/shapes';
import { mark, strikeBomb } from '../tricks/shapes';
import { crown, ray } from '../utha/shapes';
import { Pool, type Owner, type PoolSpec } from './pool';
import * as S from './shapes';
import { Strokes } from './strokes';
import { BUILD, type Scenes } from './eliminations';
import { Trail } from './trails';
import type { KartView } from '../kartView';

/** Every kind of particle. Pools are made the first time an effect needs one and shared by all karts. */
const SPECS = {
  puff: { shape: S.puff, count: 140, shadow: false },
  glowPuff: { shape: S.puff, count: 90, finish: 'glow', ink: 0x2b1466 },
  flame: { shape: S.flame, count: 24, finish: 'flame', ink: 0x3a0d2a },
  tongue: { shape: S.tongue, count: 180, finish: 'glow', ink: 0x3a0d2a, weight: .8 },
  bolt: { shape: S.bolt, count: 360, finish: 'glow', ink: 0x1f9dff, weight: 3 },
  spark: { shape: S.spark, count: 200, finish: 'glow', ink: null },
  star: { shape: S.star, count: 130, finish: 'glow', ink: 0x3b1a80 },
  twinkle: { shape: S.twinkle, count: 190, finish: 'glow', ink: 0x3b1a80, weight: .7 },
  cube: { shape: S.cube, count: 260, finish: 'toon', ink: 0x1a1038, weight: .7 },
  imp: { shape: S.imp, count: 40, finish: 'glow', ink: 0x1a1038 },
  heart: { shape: S.heart, count: 30, finish: 'glow', ink: 0x1a1038 },
  drop: { shape: S.drop, count: 90, finish: 'toon', ink: 0xfff6e6, weight: .9 },
  duck: { shape: S.duck, count: 50, shadow: true },
  bubble: { shape: S.bubble, count: 110, finish: 'bubble', ink: null },
  chicken: { shape: S.chicken, count: 60, shadow: true },
  wing: { shape: S.wing, count: 120, shadow: true },
  feather: { shape: S.feather, count: 180, weight: .7 },
  clod: { shape: S.clod, count: 80, shadow: true },
  // Drifting. Kept apart from the trails, so a pack of drifting karts never cuts anyone's trail short.
  smoke: { shape: S.cloud, count: 150, ink: 0x8f8a86, weight: .7 },
  grit: { shape: S.clod, count: 70, weight: .5 },
  ember: { shape: S.spark, count: 340, finish: 'glow', ink: null },
  lick: { shape: S.tongue, count: 110, finish: 'glow', ink: 0x7a1d08, weight: .7 },
  arc: { shape: S.bolt, count: 260, finish: 'glow', ink: 0x7a22ff, weight: 3 },
  flare: { shape: S.flare, count: 48, finish: 'glow', ink: null },
  hoop: { shape: S.hoop, count: 24, finish: 'glow', ink: null },
  // Ramming and heat. Their own pools again, so a crash never takes pieces out of a trail or a drift.
  pow: { shape: S.pow, count: 30, finish: 'glow', ink: null },
  chip: { shape: S.spark, count: 260, finish: 'glow', ink: null },
  shock: { shape: S.hoop, count: 40, finish: 'glow', ink: null },
  steam: { shape: S.cloud, count: 110, ink: 0x8fa3b8, weight: .7 },
  waft: { shape: S.waft, count: 40, finish: 'glow', ink: null },
  // Flips. Four strokes for each of eight karts.
  gust: { shape: S.gust, count: 32, finish: 'glow', ink: 0x2b3a66, weight: .7 },
  // The chappal and the parcel, apart from everything else for the same reason.
  wham: { shape: S.pow, count: 40, finish: 'glow', ink: null },
  fleck: { shape: S.spark, count: 320, finish: 'glow', ink: null },
  ripple: { shape: S.hoop, count: 30, finish: 'glow', ink: null },
  glint: { shape: S.twinkle, count: 130, finish: 'glow', ink: 0x7a3a08, weight: .7 },
  zap: { shape: S.bolt, count: 160, finish: 'glow', ink: 0x7a22ff, weight: 3 },
  fume: { shape: S.cloud, count: 110, ink: 0x3a3550, weight: .8 },
  shard: { shape: S.clod, count: 60, weight: .7, shadow: true },
  // Control Uday and the Airstrike. Eight bombs in a row would otherwise empty a pool that something else needs.
  bang: { shape: S.pow, count: 40, finish: 'glow', ink: null },
  streak: { shape: S.spark, count: 260, finish: 'glow', ink: null },
  wave: { shape: S.hoop, count: 40, finish: 'glow', ink: null },
  billow: { shape: S.cloud, count: 130, ink: 0x3a3550, weight: .8 },
  confetti: { shape: S.star, count: 90, finish: 'glow', ink: 0x3b1a80, weight: .7 },
  // The tow and the bank. A crash, a burst and a string of bombs can all come in the same second.
  slam: { shape: S.pow, count: 40, finish: 'glow', ink: null },
  sliver: { shape: S.spark, count: 280, finish: 'glow', ink: null },
  hoopla: { shape: S.hoop, count: 48, finish: 'glow', ink: null },
  poof: { shape: S.cloud, count: 130, ink: 0x3a3550, weight: .8 },
  medal: { shape: S.star, count: 90, finish: 'glow', ink: 0x3b1a80, weight: .7 },
  bits: { shape: S.clod, count: 60, weight: .7, shadow: true },
  // Ruko Zara: the very shots that were caught, up to eight for each of eight karts, and the ice they come in.
  heldRocket: { shape: flyingRocket, count: 64, shadow: true },
  heldGrenade: { shape: flyingGrenade, count: 64, shadow: true },
  heldBomb: { shape: strikeBomb, count: 64, shadow: true },
  heldMark: { shape: mark, count: 64 },
  ice: { shape: splinter, count: 420, finish: 'glow', ink: 0x1f6fd0, weight: .5 },
  chill: { shape: S.hoop, count: 40, finish: 'glow', ink: null },
  crack: { shape: S.pow, count: 40, finish: 'glow', ink: null },
  frost: { shape: S.cloud, count: 90, ink: 0x7fb6e8, weight: .7 },
  // Paisa Double.
  note: { shape: note, count: 340, weight: .7 },
  coin: { shape: coin, count: 160, weight: .7 },
  wad: { shape: wad, count: 90, shadow: true },
  // Utha Le Re Baba. Eight karts can be up at once, and somebody can land among them.
  crown: { shape: crown, count: 8, ink: 0x14172e },
  ray: { shape: ray, count: 200, finish: 'glow', ink: null },
  sparkle: { shape: S.twinkle, count: 150, finish: 'glow', ink: 0x7a3a08, weight: .6 },
  nimbus: { shape: S.hoop, count: 48, finish: 'glow', ink: null },
  plume: { shape: S.cloud, count: 130, ink: 0x8a6a48, weight: .7 },
  rubble: { shape: S.clod, count: 90, weight: .7, shadow: true },
  crash: { shape: S.pow, count: 16, finish: 'glow', ink: null },
  // Mr. India. Eight can vanish, dash and come back in the same second.
  dart: { shape: S.spark, count: 240, finish: 'glow', ink: null },
  sheen: { shape: S.hoop, count: 40, finish: 'glow', ink: null },
  gleam: { shape: S.twinkle, count: 60, finish: 'glow', ink: 0x0b3a52, weight: .7 },
  mist: { shape: S.cloud, count: 110, ink: 0x3a3a66, weight: .7 },
  // Teen Guna Lagaan. Twenty-four doubles can go at once.
  party: { shape: S.cube, count: 420, finish: 'toon', ink: 0x1a1038, weight: .6 },
  jest: { shape: S.pow, count: 48, finish: 'glow', ink: null },
  toot: { shape: S.hoop, count: 40, finish: 'glow', ink: null },
  haze: { shape: S.cloud, count: 120, ink: 0x6a4a8a, weight: .7 },
} satisfies Record<string, PoolSpec>;
export type PoolId = keyof typeof SPECS;

/** Where a knockout happens. `kart` lends its look: body, driver, hat, wheels and paint. */
export interface Scene2D {
  x: number; /** Height of the ground there. */ y?: number; z: number; yaw: number; kart?: KartView | null;
  /** Keeps its size with the camera right beside it. For the player's own knockout and for previews. */
  own?: boolean;
}
export interface SoundCue { key: string; phase: 'play' | 'start' | 'stop'; source: number; x: number; z: number }
export interface KitOptions {
  /** Told when each sound should play. Nothing here touches browser audio. */
  sound?: (cue: SoundCue) => void;
  /** Same seed, same picture. For tests and captures. */
  seed?: number;
}

/** Someone else's effect shrinks between these distances from the camera, in metres, so it never fills the view of a player still driving. */
const CLEAR = { gone: 2.2, full: 5 } as const;

const paint = new MeshStandardMaterial({ vertexColors: true });
const flat = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });

/** One elimination in progress. */
export class Show {
  age = 0;
  over = false;
  readonly root = new Group();
  readonly owner: Owner = this;
  readonly floor: number;
  /** Run when it ends, however it ends. */
  readonly undo: (() => void)[] = [];
  frame: (t: number, dt: number) => void = () => undefined;

  constructor(readonly id: EliminationId, readonly at: Readonly<Scene2D>, private kit: FlairKit) {
    this.root.name = 'flair:' + id;
    this.floor = at.y ?? 0;
    this.root.position.set(at.x, this.floor, at.z);
  }

  /** Ends it at once and removes everything it drew. Safe to call twice. */
  stop() {
    if (this.over) return;
    this.over = true;
    this.root.removeFromParent();
    for (const fn of this.undo.splice(0)) fn();
    this.kit.wipe(this.owner);
  }
}

/**
 * Draws the animated cosmetics for every kart in one scene. Purely visual: it reads poses and never
 * touches the simulation. Call `update` once per drawn frame, after the trails.
 */
export class FlairKit {
  /** Reduced motion: fewer pieces, no jitter and slower flicker. */
  calm = false;
  /** Seconds since the start, for shaders. */
  time = 0;
  readonly eye = new Vector3(0, 3.5, -6);
  readonly root = new Group();
  private pools = new Map<PoolId, Pool>();
  private brush: Strokes | null = null;
  private trails = new Set<Trail>();
  private shows: Show[] = [];
  private spare = new Map<string, Material[]>();
  private made: Material[] = [];
  private seed: number;
  private sources = 0;
  /** A knockout for each of eight karts. */
  static readonly MAX_SHOWS = 8;

  constructor(scene: Object3D, readonly graphics: Graphics, private options: KitOptions = {}) {
    this.root.name = 'flair';
    scene.add(this.root);
    this.seed = options.seed ?? (Math.random() * 2 ** 32) >>> 0;
  }

  // Shared parts

  /** 0 to 1. Kept apart from Math.random so that captures repeat. */
  random = () => {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  spread = (n: number) => (this.random() - .5) * 2 * n;
  pick = <T>(list: readonly T[]) => list[Math.floor(this.random() * list.length)];

  pool(id: PoolId) {
    let pool = this.pools.get(id);
    if (!pool) this.pools.set(id, pool = new Pool(this.root, SPECS[id]));
    return pool;
  }

  get strokes() { return this.brush ??= new Strokes(this.root, 70, this.random); }

  /** An inked mesh. Its shape and material are shared. `print` is flat colour that ignores the sun, for lettering. */
  prop(shape: BufferGeometry, shadow = true, print = false) {
    const mesh = new Mesh<BufferGeometry, Material>(shape, print ? flat : paint);
    mesh.castShadow = shadow;
    this.graphics.outline(mesh, shape);
    this.graphics.shade(mesh);
    return mesh;
  }

  /** Lends a material with its own settings to one show, and takes it back when that ends. */
  lend<T extends Material>(show: Show, key: string, make: () => T): T {
    const list = this.spare.get(key) ?? [];
    this.spare.set(key, list);
    let material = list.pop() as T | undefined;
    if (!material) this.made.push(material = make());
    show.undo.push(() => list.push(material));
    return material;
  }

  // Effects

  /** Null for None and unknown IDs. */
  trail(id: string, body: string): Trail | null {
    const trail = Trail.create(this, id, body, ++this.sources);
    if (trail) this.trails.add(trail);
    return trail;
  }

  /** Plain exhaust jets, for a kart whose trail is None. Its id is `none`, like the loadout's. */
  stock(body: string): Trail {
    const trail = Trail.stock(this, body, ++this.sources);
    this.trails.add(trail);
    return trail;
  }

  /** Plays a knockout, first posed by the next `update`. Null for Standard and unknown IDs. */
  eliminate(id: string, at: Scene2D): Show | null {
    if (!isElimination(id)) return null;
    while (this.shows.length >= FlairKit.MAX_SHOWS) this.shows.shift()!.stop();
    const show = new Show(id, { ...at }, this);
    const build: Scenes[EliminationId] = BUILD[id];
    this.shows.push(show);
    this.root.add(show.root);
    show.frame = build(this, show);
    this.sound(id, 'play', ++this.sources, at.x, at.z);
    return show;
  }

  sound(key: string, phase: SoundCue['phase'], source: number, x: number, z: number) {
    this.options.sound?.({ key, phase, source, x, z });
  }

  update(dt: number, eye: Vector3) {
    dt = Math.min(dt, .1);
    this.time += dt;
    this.eye.copy(eye);
    for (const show of [...this.shows]) {
      show.age += dt;
      if (show.age >= SHOW) show.stop();
      else if (!show.over) {
        show.frame(show.age, dt);
        if (!show.at.own) {
          const room = Math.min(1, Math.max(0, (Math.hypot(eye.x - show.at.x, eye.z - show.at.z) - CLEAR.gone) / (CLEAR.full - CLEAR.gone)));
          show.root.visible = room > .02;
          show.root.scale.setScalar(Math.max(.02, room));
        }
      }
      if (show.over) this.shows.splice(this.shows.indexOf(show), 1);
    }
    for (const pool of this.pools.values()) pool.update(dt, this.time, eye);
    this.brush?.update(dt);
  }

  // Cleanup

  /** Removes the particles of one trail or show. */
  wipe(owner: Owner) {
    for (const pool of this.pools.values()) pool.clear(owner);
    this.brush?.clear(owner);
  }

  drop(trail: Trail) { this.trails.delete(trail); }

  /** Ends every effect now, for a reset or on leaving practice. Trails stay fitted and can fire again. */
  clear() {
    for (const show of this.shows.splice(0)) show.stop();
    for (const trail of this.trails) trail.cut();
    for (const pool of this.pools.values()) pool.clear();
    this.brush?.clear();
  }

  /** Builds the given effects and compiles their shaders, so the first use does not hitch. Call while loading: it ends anything playing. */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: Camera, ids: readonly (TrailId | EliminationId | 'none')[], kart?: KartView) {
    const { sound } = this.options;
    this.options.sound = undefined;
    const hidden: Object3D[] = [];
    for (const id of ids) {
      this.eliminate(id, { x: 0, z: 0, yaw: 0, kart });
      const trail = id === 'none' ? this.stock('apex') : this.trail(id, 'apex');
      // Off first, so the puff of a starting boost is built too.
      trail?.update(0, { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, 0);
      trail?.update(.1, { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, 1);
      trail?.release(false);
    }
    this.update(0, this.eye);
    this.root.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    renderer.compile(this.root, camera, scene);
    for (const o of hidden) o.visible = false;
    this.clear();
    this.options.sound = sound;
  }

  /** What is on screen now. All zero after `clear`. */
  stats() {
    return {
      shows: this.shows.length,
      trails: this.trails.size,
      motes: [...this.pools.values()].reduce((n, p) => n + p.size, 0) + (this.brush?.size ?? 0),
      pools: this.pools.size + (this.brush ? 1 : 0),
      materials: this.made.length,
      lent: this.made.length - [...this.spare.values()].reduce((n, l) => n + l.length, 0),
    };
  }

  dispose() {
    this.clear();
    for (const trail of [...this.trails]) trail.release();
    for (const pool of this.pools.values()) pool.dispose();
    this.brush?.dispose();
    this.brush = null;
    this.pools.clear();
    for (const m of this.made.splice(0)) m.dispose();
    this.spare.clear();
    this.root.removeFromParent();
  }
}
