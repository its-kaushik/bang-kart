import { Color, Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, damp } from '../../shared/math';
import { slopeAt, type Ground } from '../../shared/relief';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import type { Words } from '../meme/words';
import { floorUnder, roofAbove } from './ground';
import { Auras, Beacon, Beam, Comet, Surge } from './light';
import { CastRing, Cracks, DangerZone, LandingAim } from './marks';
import { REACH, stageOf, type LiftView, type Spot, type UthaNews, type UthaScene } from './view';

/** Particles are placed in world heights, so their own ground is put far below everything. */
const DEEP = -60, UP = new Vector3(0, 1, 0), WHITE = new Color(0xffffff);
const LIGHT = [0xffffff, 0xffe98a, 0xffc21c] as const, DUST = [0xf6ecd8, 0xe2d3b8, 0xd2bf9f] as const, STONE = [0x6d6258, 0x8b7d6c, 0xa89a84] as const, DULL = [0xcabfff, 0x8f7ae0, 0xffffff] as const;
/** Casts at once: everybody's own, at worst. */
const CASTS = 8;

/** The light round one kart, eased in and out so that nothing pops. */
interface Glow { id: number; strong: number; want: number; caster: boolean; due: number }
class Crowd implements Owner { readonly floor = DEEP }

const m4 = new Matrix4(), q = new Quaternion(), e3 = new Euler(), p = new Vector3(), size = new Vector3(), dir = new Vector3();

/** Everything seen of Utha Le Re Baba outside the HUD. It reads and never decides who is lifted, where a dive ends or who is hit. */
export class UthaFx {
  private glows: Glow[] = Array.from({ length: 16 }, () => ({ id: -1, strong: 0, want: 0, caster: false, due: 0 }));
  private auras: Auras;
  private rings: CastRing[];
  private beams: Beam[];
  private beacons: Beacon[];
  private zones: DangerZone[];
  private cracks: Cracks[];
  private surges: Surge[];
  private comets: Comet[];
  private aim: LandingAim;
  private burst = new Crowd();
  private time = 0;
  private crowns = 0;

  constructor(parent: Object3D, private kit: FlairKit, private words: Words, private map: () => Ground) {
    // Made now, so their shaders are built before play.
    for (const id of ['crown', 'ray', 'sparkle', 'nimbus', 'plume', 'rubble', 'crash'] as PoolId[]) kit.pool(id);
    const many = <T>(n: number, make: () => T) => Array.from({ length: n }, make);
    this.auras = new Auras(parent);
    this.rings = many(2, () => new CastRing(parent, REACH.cast));
    this.beams = many(4, () => new Beam(parent));
    this.beacons = many(CASTS, () => new Beacon(parent));
    this.zones = many(4, () => new DangerZone(parent, REACH.near, REACH.far));
    this.cracks = many(3, () => new Cracks(parent, 4.6));
    this.surges = many(3, () => new Surge(parent, REACH.near, REACH.far));
    this.comets = many(4, () => new Comet(parent));
    this.aim = new LandingAim(parent, REACH.near);
  }

  private add(pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(this.burst, { ...m, y: (m.y ?? 0) - DEEP }); }
  /** Fewer pieces far away, and with reduced motion. */
  private share(x: number, z: number) { return Math.max(.25, thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .35 : 1); }
  /** The one that has been going longest. */
  private oldest<T extends { age: number }>(all: readonly T[]) { let o = all[0]; for (const a of all) if (a.age > o.age) o = a; return o; }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. */
  update(dt: number, lifts: readonly LiftView[], scene: UthaScene) {
    this.time += dt;
    const { kit, time } = this, map = this.map(), moving = kit.calm ? 0 : time;
    for (const g of this.glows) g.want = 0;
    for (const z of this.zones) if (z.use >= 0 && !lifts.some((v) => v.id === z.use && v.slam)) { z.use = -1; z.hide(); }
    for (const c of this.comets) if (c.use >= 0 && !lifts.some((v) => v.id === c.use && stageOf(v) === 'dive')) c.hide();
    this.crowns = 0;
    let aimed = false, n = 0;
    for (const v of lifts) {
      const k = scene.kart(v.fighter), stage = stageOf(v), last = v.left < 1 && stage === 'float' ? .55 + .45 * Math.sin(time * 20) : 1;
      // A dive that outlives the four seconds holds nobody up any more.
      const up = v.left > 0;
      if (up) for (const id of v.riders) this.lit(id, false, kit.calm ? 1 : last);
      if (up || v.slam) this.lit(v.fighter, true, 1);
      const beacon = this.beacons[n++];
      if (k && beacon) this.caster(v, k, beacon, scene.me === v.fighter, map);
      if (v.mark && v.fighter === scene.me && !v.slam && k) {
        this.aim.show(map, v.mark.x, v.mark.y, v.mark.z, v.mark.aim, moving, clamp(1.4 - v.left, 0, 1));
        aimed = true;
      }
      if (v.slam) this.danger(v, moving, map, dt);
      if (stage === 'dive' && k) {
        let c = this.comets.find((o) => o.use === v.id) ?? this.comets.find((o) => o.use < 0);
        if (c) {
          c.use = v.id;
          // Straight for the mark, whatever a correction is doing to the kart.
          const s = v.slam!, far = Math.max(.5, Math.hypot(s.x - k.x, s.y - k.y, s.z - k.z)), v0 = 30 / far;
          c.show(k.x, k.y, k.z, (s.x - k.x) * v0, Math.min(-6, (s.y - k.y) * v0), (s.z - k.z) * v0, time, v.fighter === scene.me);
          if (dt > 0) for (let i = 0; i < 2 * this.share(k.x, k.z); i++) this.add('ray', { x: k.x + kit.spread(1.3), y: k.y + .5 + kit.random() * 2, z: k.z + kit.spread(1.3), vy: 3, mode: 'up', size: .8, sy: 2.6, life: .22, color: kit.pick(LIGHT) });
        }
      }
    }
    for (; n < CASTS; n++) this.beacons[n].hide();
    if (!aimed) this.aim.hide();
    this.shine(dt, scene);
    for (const r of this.rings) r.update(dt);
    for (const b of this.beams) if (b.mesh.visible) { const { x, y, z } = b.mesh.position; b.update(dt, time, b.fighter < 0 ? null : scene.kart(b.fighter), roofAbove(map, x, y + 1, z)); }
    for (const c of this.cracks) c.update(dt);
    for (const s of this.surges) s.update(dt);
  }

  private lit(id: number, caster: boolean, want: number) {
    let g: Glow | null = null;
    for (const o of this.glows) if (o.id === id) g = o;
    if (!g) for (const o of this.glows) if (o.id < 0) { g = o; break; }
    if (!g) return;
    if (g.id < 0) { g.id = id; g.strong = 0; g.due = 0; }
    g.want = want; g.caster = caster;
  }

  /** The light round everyone who is up, and what floats off them. */
  private shine(dt: number, scene: UthaScene) {
    const { kit, auras, time } = this;
    auras.begin();
    for (const g of this.glows) {
      if (g.id < 0) continue;
      const k = scene.kart(g.id);
      g.strong += (g.want - g.strong) * damp(g.want ? 10 : 7, dt);
      if (!k || (!g.want && g.strong < .03)) { g.id = -1; continue; }
      const mine = g.id === scene.me;
      auras.add(k.x, k.y, k.z, k.yaw, g.strong * (mine ? .55 : 1), g.caster, g.id * .37);
      if (!g.want) continue;
      g.due += (g.caster ? 11 : 7) * this.share(k.x, k.z) * dt;
      for (; g.due >= 1; g.due--) {
        const a = kit.random() * 6.283, out = 1.1 + kit.random() * .7, sparkle = kit.random() < .35;
        this.add(sparkle ? 'sparkle' : 'ray', { x: k.x + Math.sin(a) * out, y: k.y + kit.random() * .6, z: k.z + Math.cos(a) * out, vx: k.vx * .85, vy: 1.1 + kit.random() * 1.3, vz: k.vz * .85, mode: 'up', size: sparkle ? .15 : .3, spin: kit.spread(2), life: .5 + kit.random() * .4, color: kit.pick(LIGHT) });
      }
    }
    auras.end(kit.calm ? 0 : time);
  }

  /** Crown and thread of light. The player's own stays small: they know who they are. */
  private caster(v: LiftView, k: Spot, beacon: Beacon, mine: boolean, map: Ground) {
    const { kit, time } = this, far = Math.hypot(k.x - kit.eye.x, k.z - kit.eye.z), roof = roofAbove(map, k.x, k.y + 1, k.z);
    const big = (mine ? .5 : clamp(far / 15, .95, 2.4)), base = k.y + 2.5 + (kit.calm ? 0 : .12 * Math.sin(time * 4)), high = Math.max(k.y + 1.7, Math.min(base, roof - 1.25 * big));
    e3.set(0, kit.calm ? 0 : time * 1.8, 0);
    m4.compose(p.set(k.x, high, k.z), q.setFromEuler(e3), size.setScalar(big));
    m4.elements[13] -= DEEP;
    this.kit.pool('crown').draw(this.burst, m4, WHITE);
    this.crowns++;
    if (mine) beacon.hide();
    else beacon.show(k.x, high + big * 1.1, k.z, roof, time, stageOf(v) === 'float' ? .7 : 1);
  }

  private danger(v: LiftView, moving: number, map: Ground, dt: number) {
    const s = v.slam!;
    let z = this.zones.find((o) => o.use === v.id);
    if (!z) {
      z = this.zones.find((o) => o.use < 0);
      if (!z) return;
      z.use = v.id;
      z.put(map, s.x, s.y, s.z);
    } else z.follow(map, s.x, s.y, s.z, dt);
    const close = clamp(1 - s.left / Math.max(.01, s.warn), 0, 1);
    z.show(close, this.kit.calm ? .5 : .5 + .5 * Math.sin(this.time * 26), moving);
  }

  /** Something happened. Call once for each piece of news. */
  play(e: UthaNews, scene: UthaScene) {
    const { kit } = this, { random, spread, pick } = kit, map = this.map(), mine = e.fighter === scene.me, k = scene.last(e.fighter);
    if (e.kind === 'lift') {
      const floor = floorUnder(map, e.x, e.y, e.z), share = this.share(e.x, e.z);
      this.oldest(this.rings).open(map, e.x, floor, e.z);
      const beam = this.oldest(this.beams);
      beam.open(e.x, floor, e.z, mine, false);
      beam.fighter = e.fighter;
      this.rise(e.x, floor, e.z, k?.vx ?? 0, k?.vz ?? 0, 1, share);
      for (const id of e.riders) { const r = scene.kart(id); if (r) this.rise(r.x, floorUnder(map, r.x, r.y, r.z), r.z, r.vx, r.vz, .45, this.share(r.x, r.z)); }
      for (let i = 0; i < 22 * share; i++) { const a = random() * 6.283, out = 1 + random() * 3; this.add('rubble', { x: e.x + Math.sin(a) * out, y: floor + .15, z: e.z + Math.cos(a) * out, vx: Math.sin(a) * 1.5, vy: 4 + random() * 5, vz: Math.cos(a) * 1.5, gravity: 7, size: .1 + random() * .13, spin: spread(7), yaw: random() * 6, life: .9 + random() * .5, color: pick(STONE) }); }
      if (!mine) this.words.show('UTHA LE!', e.x, e.y + 3.4, e.z, 1.15, k?.vx ?? 0, k?.vz ?? 0);
    } else if (e.kind === 'lock') {
      this.add('nimbus', { x: e.x, y: e.y + .3, z: e.z, mode: 'along', dir: UP, size: 6, grow: .15, life: .3, color: 0xffffff });
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; this.add('ray', { x: e.x + Math.sin(a) * REACH.near, y: e.y + .8, z: e.z + Math.cos(a) * REACH.near, vy: 2.5, mode: 'up', size: 1.1, sy: 2, life: .35, color: 0xff7a14 }); }
    } else if (e.kind === 'slam') this.land(e, mine, scene);
    else if (e.kind === 'cancel') this.collapse(e, scene, map);
    else if (e.kind === 'fade' && k) this.letGo(k, [0xffe98a, 0xffffff]);
  }

  /** The warning is over and the caster goes down. */
  dive(fighter: number, scene: UthaScene) {
    const k = scene.kart(fighter), mine = fighter === scene.me;
    if (!k) return;
    for (let i = 0; i < (mine ? 1 : 3); i++) this.add('nimbus', { x: k.x, y: k.y + 1 + i * .7, z: k.z, vy: 3 + i * 2, mode: 'along', dir: UP, size: 1.1, grow: 2.6, life: .26 + i * .05, color: LIGHT[i] });
    scene.body(fighter)?.jolt(Math.sin(k.yaw), Math.cos(k.yaw), .5);
  }

  /** The ground lets go of a kart: dust, light and a ring, all going up. */
  private rise(x: number, y: number, z: number, vx: number, vz: number, big: number, share: number) {
    const { random, spread, pick } = this.kit;
    this.add('nimbus', { x, y: y + .15, z, vx: vx * .5, vy: 5, vz: vz * .5, mode: 'along', dir: UP, size: 1.7, grow: 1.7, life: .4, color: 0xffe98a });
    for (let i = 0; i < 26 * big * share; i++) { const a = random() * 6.283, out = .6 + random() * 2.4 * big; this.add('ray', { x: x + Math.sin(a) * out, y: y + random(), z: z + Math.cos(a) * out, vx: vx * .8, vy: 9 + random() * 12, vz: vz * .8, mode: 'up', size: .8 + random() * .5, sy: 2.4, life: .3 + random() * .3, color: pick(LIGHT) }); }
    for (let i = 0; i < 18 * big * share; i++) { const a = random() * 6.283, v = 2 + random() * 3; this.add('plume', { x: x + Math.sin(a), y: y + .2, z: z + Math.cos(a), vx: vx * .3 + Math.sin(a) * v, vy: 1.4 + random() * 2.2, vz: vz * .3 + Math.cos(a) * v, drag: 2.4, size: .3 + random() * .2, grow: 2.2, spin: spread(1.6), yaw: random() * 6, life: .5 + random() * .25, color: pick(DUST) }); }
  }

  private land(e: Extract<UthaNews, { kind: 'slam' }>, mine: boolean, scene: UthaScene) {
    const { kit } = this, { random, spread, pick } = kit, { x, y, z } = e, share = this.share(x, z), map = this.map();
    this.oldest(this.surges).open(x, y, z, slopeAt(map, x, y, z));
    this.oldest(this.cracks).open(map, x, y, z, e.use * 7.3);
    // The player's own flash is kept flat on the ground, where it hides nobody.
    if (!mine) for (const [k, color] of [[1.16, 0x14172e], [1, 0xff5a14], [.64, 0xffe14a], [.34, 0xffffff]] as const) this.add('crash', { x, y: y + 1, z, mode: 'face', size: 3.4 * k * (e.direct ? 1.25 : 1), grow: 1.25, spin: .8, life: .2, color });
    else for (const [i, color] of [0xff5a14, 0xffe14a].entries()) this.add('crash', { x, y: y + .12 + i * .05, z, mode: 'along', dir: UP, size: 4.4 - i * 1.7, grow: 1.4, life: .2, color });
    for (let i = 0; i < 40 * share; i++) { const a = i / (40 * share) * 6.283 + spread(.1), v = 5 + random() * 8; this.add('plume', { x: x + Math.sin(a) * 1.4, y: y + .25, z: z + Math.cos(a) * 1.4, vx: Math.sin(a) * v, vy: .8 + random() * 1.8, vz: Math.cos(a) * v, drag: 2.7, size: .36 + random() * .26, grow: 2.3, spin: spread(1.6), yaw: random() * 6, life: .55 + random() * .4, color: pick(DUST) }); }
    const floor = { floor: y };
    for (let i = 0; i < 30 * share; i++) { const a = random() * 6.283, v = 3 + random() * 7; kit.pool('rubble').add(floor, { x: x + Math.sin(a), y: .3, z: z + Math.cos(a), vx: Math.sin(a) * v, vy: 5 + random() * 7, vz: Math.cos(a) * v, gravity: 19, bounce: .35, size: .13 + random() * .2, spin: spread(12), yaw: random() * 6, life: .9 + random() * .5, color: pick(STONE) }); }
    for (let i = 0; i < 24 * share; i++) { const a = random() * 6.283, v = 7 + random() * 9; dir.set(Math.sin(a), .5, Math.cos(a)); this.add('sparkle', { x, y: y + .5, z, vx: dir.x * v, vy: 4 + random() * 6, vz: dir.z * v, gravity: 9, drag: 1.5, size: .22 + random() * .16, spin: spread(9), life: .5 + random() * .35, color: pick(LIGHT) }); }
    this.words.show('DHAPAAK!', x, y + (mine ? 3.6 : 2.8), z, mine ? .85 : 1.35);
    scene.body(e.fighter)?.jolt(0, 1, 1);
  }

  /** The light falls in on itself, and everyone it held is let go. */
  private collapse(e: Extract<UthaNews, { kind: 'cancel' }>, scene: UthaScene, map: Ground) {
    const { kit } = this, { random, spread, pick } = kit, floor = floorUnder(map, e.x, e.y, e.z), share = this.share(e.x, e.z);
    this.oldest(this.beams).open(e.x, floor, e.z, e.fighter === scene.me, true);
    for (let i = 0; i < 26 * share; i++) { const a = random() * 6.283, out = random() * 2; this.add('ray', { x: e.x + Math.sin(a) * out, y: floor + 4 + random() * 9, z: e.z + Math.cos(a) * out, vy: -14 - random() * 10, mode: 'up', size: .9, sy: 2.4, life: .3 + random() * .2, color: pick(DULL) }); }
    // The crown, in pieces.
    for (let i = 0; i < 10; i++) this.add('rubble', { x: e.x, y: e.y + 2.6, z: e.z, vx: spread(4), vy: 2 + random() * 3, vz: spread(4), gravity: 17, size: .15 + random() * .1, spin: spread(12), life: .8, color: i % 3 ? 0xffc21c : 0xf03a28 });
    for (const id of e.riders) { const r = scene.kart(id); if (r) this.letGo(r, DULL); }
    this.words.show('GIRA!', e.x, e.y + 3, e.z, 1);
  }

  /** Rings that drop past a kart: it weighs something again. */
  private letGo(k: { x: number; y: number; z: number; vx: number; vz: number }, colours: readonly number[]) {
    for (let i = 0; i < 3; i++) this.add('nimbus', { x: k.x, y: k.y + 2.4 - i * .5, z: k.z, vx: k.vx, vy: -7, vz: k.vz, mode: 'along', dir: UP, size: 1.9 - i * .25, grow: .7, life: .3 + i * .06, color: colours[i % colours.length] });
    const { random, pick } = this.kit;
    for (let i = 0; i < 7 * this.share(k.x, k.z); i++) { const a = random() * 6.283; this.add('ray', { x: k.x + Math.sin(a) * 1.3, y: k.y + 2, z: k.z + Math.cos(a) * 1.3, vx: k.vx, vy: -9, vz: k.vz, mode: 'up', size: .7, sy: 2, life: .28, color: pick(colours) }); }
  }

  /** What is on screen now, for tests. */
  get stats() {
    const on = (all: readonly { mesh: Object3D }[]) => all.filter((o) => o.mesh.visible).length;
    return { auras: this.auras.count, crowns: this.crowns, beams: on(this.beams), beacons: on(this.beacons), zones: on(this.zones), cracks: on(this.cracks), surges: this.surges.filter((s) => s.root.visible).length, comets: on(this.comets), rings: on(this.rings), aim: this.aim.mesh.visible };
  }
  /** The middle of each warning as it is drawn now, for tests. */
  get dangers() { return this.zones.filter((z) => z.use >= 0).map((z) => ({ use: z.use, ...z.at })); }

  clear() {
    for (const g of this.glows) g.id = -1;
    for (const list of [this.rings, this.beams, this.beacons, this.cracks, this.surges, this.comets, [this.aim]]) for (const o of list) o.hide();
    for (const z of this.zones) { z.use = -1; z.hide(); }
    this.crowns = 0;
    this.auras.begin();
    this.auras.end(0);
    this.kit.wipe(this.burst);
  }
}
