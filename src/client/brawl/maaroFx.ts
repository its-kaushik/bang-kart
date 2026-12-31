import { Vector3, type Object3D } from 'three';
import { clamp, damp } from '../../shared/math';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import type { KartView } from '../kartView';
import type { ParcelScene } from '../meme/parcelFx';
import { Ribbon, type Swoosh } from '../meme/ribbon';
import type { Words } from '../meme/words';
import { Balloon, Core, Lance, Wall } from './shells';
import { BeamGuide } from './strips';
import { aims, LAST, type BeamView, type BrawlNews, type SpongeView } from './view';

export interface BrawlScene extends ParcelScene {
  /** The drawn kart, to be blown up and knocked about. Null when it is not on screen. */
  body(id: number): Pick<KartView, 'puff' | 'jolt' | 'root'> | null;
  /** Its wheels are off the ground. */
  flying(id: number): boolean;
}

const DEEP = -60, UP = new Vector3(0, 1, 0);
const HOT = [0xffe14a, 0xff4fa3, 0xff8a14, 0xffffff] as const;
/** Air rushing out of a balloon that somebody let go of. */
const RASP: Swoosh = { edge: 0x8fb4d8, core: 0xffffff, width: .45, hang: .4, dash: false };
/** Colour of the bank at this level, as the shell has it. */
const tone = (c: number) => (c < .2 ? 0x18a8f0 : c < .34 ? 0x2fd58c : c < .5 ? 0xffc21c : c < .67 ? 0xff7a14 : c < .85 ? 0xff3322 : 0xff2f7a);

class Bank implements Owner {
  readonly floor = DEEP;
  readonly shell: Balloon;
  readonly core: Core;
  id = -1;
  fighter = -1;
  age = 0;
  due = 0;
  /** The level on screen, which chases the real one. */
  shown = 0;
  /** Springs of the rubber: how far out it is, and how fast that changes. */
  bulge = 0;
  speed = 0;
  wobble = 0;
  aim = 0;
  constructor(parent: Object3D) { this.shell = new Balloon(parent); this.core = new Core(parent); }
}

const a = new Vector3();

/** Everything seen of Maaro Mujhe Maaro outside the HUD. The kart that everyone sees swell is only a picture: what can be hit stays the same. */
export class MaaroFx {
  private banks: Bank[];
  private lances: Lance[];
  private walls: Wall[];
  private farts: { ribbon: Ribbon; age: number; fighter: number }[];
  private burst: Owner = { floor: DEEP };
  private guide: BeamGuide;
  private time = 0;

  constructor(parent: Object3D, private kit: FlairKit, private words: Words) {
    this.banks = Array.from({ length: 8 }, () => new Bank(parent));
    this.lances = Array.from({ length: 4 }, () => new Lance(parent));
    this.walls = Array.from({ length: 4 }, () => new Wall(parent));
    this.farts = Array.from({ length: 2 }, () => ({ ribbon: new Ribbon(parent), age: 9, fighter: -1 }));
    this.guide = new BeamGuide(parent);
  }

  private add(o: Owner, pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(o, { ...m, y: (m.y ?? 0) - (o.floor ?? 0) }); }
  private share(x: number, z: number) { return Math.max(.25, thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }

  private empty(b: Bank, scene: BrawlScene) {
    const body = scene.body(b.fighter);
    if (body) body.puff = 0;
    b.id = b.fighter = -1;
    b.shell.mesh.visible = b.core.mesh.visible = false;
  }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. */
  update(dt: number, sponges: readonly SpongeView[], beam: BeamView | null, scene: BrawlScene) {
    this.time += dt;
    const { kit, time } = this;
    for (const b of this.banks) if (b.id >= 0 && !sponges.some((s) => s.id === b.id)) this.empty(b, scene);
    for (const s of sponges) {
      let b = this.banks.find((o) => o.id === s.id);
      if (!b && (b = this.banks.find((o) => o.id < 0))) Object.assign(b, { id: s.id, fighter: s.fighter, age: s.total - s.left, shown: s.charge, bulge: 0, speed: 0, wobble: 0, aim: 0, due: 0 });
      if (b) this.swell(b, s, dt, scene);
    }
    const mine = sponges.find((s) => s.fighter === scene.me);
    if (beam && mine) this.guide.draw(beam.from, beam.to, beam.width, mine.charge, kit.calm ? 0 : time);
    else this.guide.hide();
    for (const l of this.lances) l.update(dt, time);
    for (const w of this.walls) w.update(dt, time);
    for (const f of this.farts) {
      f.age += dt;
      const k = f.age < .7 ? scene.kart(f.fighter) : null;
      if (k) {
        // Round and round, and nowhere in particular.
        const w = f.age * 15, out = .5 + f.age * 1.5;
        f.ribbon.update(dt, kit.eye, RASP, k.x + Math.sin(w) * out, k.y + 1.5 + f.age * 2.2 + .4 * Math.sin(w * 1.7), k.z + Math.cos(w) * out);
      } else if (f.ribbon.mesh.visible) f.ribbon.update(dt, kit.eye, RASP);
    }
  }

  private swell(b: Bank, s: SpongeView, dt: number, scene: BrawlScene) {
    const { kit, time } = this, k = scene.kart(s.fighter), body = scene.body(s.fighter), { shell, core } = b;
    shell.mesh.visible = !!k;
    if (!k) { core.mesh.visible = false; if (body) body.puff = 0; return; }
    const mine = s.fighter === scene.me, aiming = aims(s), last = clamp(1 - s.left / LAST, 0, 1);
    b.age += dt;
    b.shown += (s.charge - b.shown) * damp(11, dt);
    b.wobble = Math.max(0, b.wobble - dt * 2.4);
    b.aim += (Number(aiming) - b.aim) * damp(16, dt);
    for (let left = Math.min(dt, .1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      b.speed += (-b.bulge * 420 - b.speed * 13) * h;
      b.bulge += b.speed * h;
    }
    const breath = kit.calm ? 0 : .03 * Math.sin(b.age * 6), puff = Math.max(0, .1 + 1.05 * b.shown + (kit.calm ? 0 : b.bulge) + breath + .35 * last);
    if (body) body.puff = puff;

    // Held in to begin with, then as wide as a van.
    const grow = Math.min(1, b.age * 6), r = (1.32 + .5 * b.shown + .55 * (kit.calm ? 0 : b.bulge) + .3 * last) * (grow < 1 ? grow * (2.2 - 1.2 * grow) : 1), pull = b.aim * .22;
    shell.mesh.position.set(k.x - Math.sin(k.yaw) * pull, k.y + .82, k.z - Math.cos(k.yaw) * pull);
    shell.mesh.rotation.set(0, k.yaw, 0);
    // Taking aim squeezes it back, like cheeks about to spit. It never grows much taller, or it would meet low roofs.
    shell.mesh.scale.set(r * (1.06 + .1 * b.aim), Math.min(1.55, r * .9), r * (1.04 - .16 * b.aim));
    const u = shell.mesh.material.uniforms;
    u.charge.value = b.shown; u.wobble.value = kit.calm ? 0 : b.wobble; u.time.value = kit.calm ? 0 : time % 100; u.clear.value = Number(mine); u.end.value = last * last;

    core.mesh.visible = b.aim > .03;
    const [sn, c] = [Math.sin(k.yaw), Math.cos(k.yaw)], nose = 2.15, y = k.y + .75;
    if (core.mesh.visible) {
      core.mesh.position.set(k.x + sn * nose, y, k.z + c * nose);
      core.mesh.scale.setScalar(b.aim * (.22 + .5 * b.shown) * (kit.calm ? 1 : 1 + .12 * Math.sin(time * 41)));
      core.mesh.material.uniforms.charge.value = b.shown;
      core.mesh.material.uniforms.time.value = kit.calm ? 0 : time % 100;
    }

    b.due += (aiming ? 46 : 5 + 26 * b.shown) * this.share(k.x, k.z) * dt;
    for (; b.due >= 1; b.due--) {
      const w = kit.random() * 6.283, up = kit.spread(1);
      if (aiming) {
        // Light drawn in to the nose from all round.
        const x = Math.sin(w) * 2.4, h = Math.cos(w) * 1.5 + .4, life = .26, px = k.x + sn * nose + c * x, pz = k.z + c * nose - sn * x;
        this.add(b, 'sliver', { x: px + sn, y: Math.max(k.y + .1, y + h), z: pz + c, vx: k.vx - c * x / life - sn / life, vy: -h / life, vz: k.vz + sn * x / life - c / life, mode: 'along', size: .34, sz: 2.4, life, color: kit.pick([0xffffff, tone(b.shown)]) });
      } else if (b.shown > .02) {
        const out = r * 1.05;
        this.add(b, 'sliver', { x: k.x + Math.sin(w) * out, y: k.y + .8 + up * .6, z: k.z + Math.cos(w) * out, vx: k.vx + Math.cos(w) * 6, vy: 1.5, vz: k.vz - Math.sin(w) * 6, mode: 'along', size: .24 + .14 * b.shown, sz: 1.8, life: .24, color: kit.pick([0xffffff, tone(b.shown)]) });
      }
    }
  }

  /** Something happened. Call once for each piece of news. */
  play(e: BrawlNews, scene: BrawlScene) {
    const { kit, burst } = this, { spread, random, pick } = kit;
    if (e.kind === 'brace') {
      const k = scene.kart(e.fighter);
      if (!k) return;
      // A great breath in, from every side.
      for (let i = 0; i < 16 * this.share(k.x, k.z); i++) { const w = i * 2.4, out = 3.4; this.add(burst, 'sliver', { x: k.x + Math.sin(w) * out, y: k.y + .4 + random() * 1.6, z: k.z + Math.cos(w) * out, vx: k.vx - Math.sin(w) * 9, vz: k.vz - Math.cos(w) * 9, mode: 'along', size: .3, sz: 2.4, life: .3, color: i % 2 ? 0xffffff : 0x5fe3ff }); }
      this.add(burst, 'hoopla', { x: k.x, y: k.y + .15, z: k.z, vx: k.vx, vz: k.vz, mode: 'along', dir: UP, size: 4.4, grow: .35, life: .3, color: 0x5fe3ff });
    } else if (e.kind === 'soak') this.gulp(e, scene);
    else if (e.kind === 'burst') {
      const wall = this.walls.reduce((o, w) => (w.age > o.age ? w : o)), mine = e.fighter === scene.me, share = this.share(e.x, e.z), c = e.charge, n = (14 + 26 * c) * share;
      wall.open(e.x, e.y, e.z, e.radius, c);
      this.add(burst, 'slam', { x: e.x, y: e.y + 1, z: e.z, mode: 'face', size: (mine ? 1.8 : 3) + 2 * c * Number(!mine), grow: 1.3, spin: 1.5, life: .22, color: tone(c) });
      this.add(burst, 'slam', { x: e.x, y: e.y + 1, z: e.z, mode: 'face', size: (mine ? 1.1 : 2) + c, grow: 1.3, spin: -1.5, life: .18, color: 0xffffff });
      for (let i = 0; i < 3; i++) this.add(burst, 'hoopla', { x: e.x, y: e.y + .3 + i * .5, z: e.z, mode: 'along', dir: UP, size: 2, grow: e.radius * (.95 - i * .2), life: .34 + i * .09, color: [0xffffff, 0xffe14a, tone(c)][i] });
      for (let i = 0; i < n; i++) {
        const w = i / n * 6.283, out = e.radius * (1.3 + random() * .7);
        this.add(burst, 'sliver', { x: e.x + Math.sin(w), y: e.y + .7, z: e.z + Math.cos(w), vx: Math.sin(w) * out, vy: 1 + random() * 5, vz: Math.cos(w) * out, gravity: 10, drag: .8, mode: 'along', size: .4, sz: 2.4, life: .5, color: pick(HOT) });
        if (i % 3 === 0) this.add(burst, 'poof', { x: e.x + Math.sin(w), y: e.y + .3, z: e.z + Math.cos(w), vx: Math.sin(w) * out * .8, vy: .8, vz: Math.cos(w) * out * .8, drag: 2.4, size: .6, grow: 1.9, life: .6, yaw: w, color: pick([0xffe9f4, 0xfff6e3]) });
      }
      if (!mine && c > .3) this.words.show('BHADAAK!', e.x, e.y + 2.6, e.z, .8 + .5 * c);
    } else if (e.kind === 'blast') {
      const lance = this.lances.reduce((o, l) => (l.age > o.age ? l : o)), mine = e.fighter === scene.me, c = e.charge, { to } = e;
      a.set(to.x - e.x, to.y - e.y, to.z - e.z);
      const far = a.length() || 1, [dx, dy, dz] = [a.x / far, a.y / far, a.z / far], share = this.share(e.x, e.z);
      // The player looks along their own, and gets the road back sooner.
      lance.fire(e.x, e.y, e.z, to, e.width / 2 * (.5 + .5 * c) * (mine ? .75 : 1), c, mine ? .4 : .55);
      scene.body(e.fighter)?.jolt(-dx, -dz, .4 + .6 * c);
      this.add(burst, 'slam', { x: e.x, y: e.y, z: e.z, mode: 'face', size: mine ? 1.3 : 3 + c, grow: 1.3, spin: 3, life: mine ? .12 : .2, color: tone(c) });
      for (let s = 1.5, i = 0; s < far; s += 2.6, i++) this.add(burst, 'hoopla', { x: e.x + dx * s, y: e.y + dy * s, z: e.z + dz * s, vx: dx * 5, vy: dy * 5, vz: dz * 5, mode: 'along', dir: a, size: e.width * (.75 + .3 * c), grow: 1.7, life: .24 + i * .028, color: i % 2 ? 0xffffff : tone(c) });
      for (let i = 0; i < (20 + 24 * c) * share; i++) { const s = random() * far; this.add(burst, 'sliver', { x: e.x + dx * s + spread(.7), y: e.y + dy * s + spread(.7), z: e.z + dz * s + spread(.7), vx: dx * 20 + spread(4), vy: dy * 20 + spread(4), vz: dz * 20 + spread(4), mode: 'along', size: .4, sz: 3.4, life: .4, color: pick(HOT) }); }
      // What it stopped at.
      const big = (e.hit ? 3 : 2) * (.6 + .6 * c);
      this.add(burst, 'slam', { x: to.x, y: to.y, z: to.z, mode: 'face', size: big * 1.4, grow: 1.3, spin: -1.5, life: .28, color: tone(c) });
      this.add(burst, 'slam', { x: to.x, y: to.y, z: to.z, mode: 'face', size: big, grow: 1.3, spin: 2, life: .24, color: 0xffffff });
      this.add(burst, 'hoopla', { x: to.x, y: to.y, z: to.z, mode: 'along', dir: a, size: 1.2, grow: 4.5, life: .34, color: 0xffe14a });
      for (let i = 0; i < 16 * share; i++) this.add(burst, i % 2 ? 'sliver' : 'poof', { x: to.x, y: to.y, z: to.z, vx: -dx * 4 + spread(9), vy: random() * 7, vz: -dz * 4 + spread(9), gravity: i % 2 ? 12 : 0, drag: i % 2 ? 0 : 3, mode: i % 2 ? 'along' : 'spin', size: i % 2 ? .4 : .6, sz: i % 2 ? 2 : 1, grow: 1.7, life: .5, yaw: i, color: i % 2 ? pick(HOT) : 0xffe9f4 });
      if (e.hit) this.words.show('BHADAAK!', to.x, to.y + 1.5, to.z, .8 + .6 * c);
    } else if (e.kind === 'fizzle') {
      const f = this.farts.reduce((o, r) => (r.age > o.age ? r : o)), k = scene.kart(e.fighter);
      Object.assign(f, { age: 0, fighter: e.fighter });
      f.ribbon.clear();
      const yaw = k?.yaw ?? 0;
      for (let i = 0; i < 9; i++) this.add(burst, 'poof', { x: e.x - Math.sin(yaw), y: e.y + .7, z: e.z - Math.cos(yaw), vx: -Math.sin(yaw) * (2 + i * .5) + spread(1), vy: .6 + random(), vz: -Math.cos(yaw) * (2 + i * .5) + spread(1), drag: 2, size: .3, grow: 2, life: .6, yaw: i, color: i % 2 ? 0xd4e6f5 : 0xffffff });
      this.words.show('PHUSSS…', e.x, e.y + 2.1, e.z, .6);
    }
  }

  /** The harm flies in from where it came, and the kart swallows it. */
  private gulp(e: Extract<BrawlNews, { kind: 'soak' }>, scene: BrawlScene) {
    const { kit, burst } = this, k = scene.kart(e.fighter), b = this.banks.find((o) => o.id === e.id), big = clamp(e.amount / 40, .2, 1), before = e.charge - e.amount / 100;
    if (b) { b.speed += 5 + 9 * big; b.wobble = Math.min(1, b.wobble + .35 + .5 * big); }
    if (!k) return;
    const w = Math.atan2(e.x - k.x, e.z - k.z), [s, c] = [Math.sin(w), Math.cos(w)], mine = e.fighter === scene.me, n = (4 + 12 * big) * this.share(k.x, k.z);
    scene.body(e.fighter)?.jolt(-s, -c, .5 * big);
    this.add(burst, 'hoopla', { x: k.x + s * 1.6, y: k.y + .9, z: k.z + c * 1.6, vx: k.vx, vz: k.vz, mode: 'along', dir: a.set(s, 0, c), size: 1.2 + 1.6 * big, grow: .3, life: .24, color: tone(e.charge) });
    if (!mine) this.add(burst, 'slam', { x: k.x + s * 1.5, y: k.y + .9, z: k.z + c * 1.5, vx: k.vx, vz: k.vz, mode: 'face', size: .8 + 1.2 * big, grow: 1.2, spin: 2, life: .15, color: 0xffffff });
    for (let i = 0; i < n; i++) { const life = .22, out = 2.6 + kit.random(); this.add(burst, 'sliver', { x: k.x + s * out + kit.spread(.9), y: k.y + .9 + kit.spread(.6), z: k.z + c * out + kit.spread(.9), vx: k.vx - s * (out - .8) / life, vz: k.vz - c * (out - .8) / life, mode: 'along', size: .34, sz: 2.2, life, color: kit.pick([0xffffff, tone(e.charge)]) }); }
    if (e.charge < 1 || before >= 1) return;
    // Full to the brim. Said once, by a ring of stars.
    for (let i = 0; i < 12; i++) { const v = i / 12 * 6.283; this.add(burst, 'medal', { x: k.x + Math.sin(v) * 1.6, y: k.y + 1, z: k.z + Math.cos(v) * 1.6, vx: k.vx + Math.sin(v) * 4, vy: 4.5, vz: k.vz + Math.cos(v) * 4, gravity: 11, mode: 'spin', spin: 9, yaw: v, size: .3, life: .7, color: i % 2 ? 0xff4fa3 : 0xffe14a }); }
    this.add(burst, 'hoopla', { x: k.x, y: k.y + .8, z: k.z, vx: k.vx, vz: k.vz, mode: 'along', dir: UP, size: 2.4, grow: 2.2, life: .4, color: 0xff2f7a });
  }

  /** What is on screen now, for tests. */
  get stats() { return { banks: this.banks.filter((b) => b.id >= 0).length, cores: this.banks.filter((b) => b.core.mesh.visible).length, lances: this.lances.filter((l) => l.mesh.visible).length, walls: this.walls.filter((w) => w.root.visible).length, guide: this.guide.visible }; }

  clear(scene: BrawlScene) {
    for (const b of this.banks) { if (b.id >= 0) this.empty(b, scene); this.kit.wipe(b); }
    for (const l of this.lances) { l.mesh.visible = false; l.age = 9; }
    for (const w of this.walls) { w.root.visible = false; w.age = 9; }
    for (const f of this.farts) { f.age = 9; f.ribbon.clear(); }
    this.guide.hide();
    this.kit.wipe(this.burst);
  }
}
