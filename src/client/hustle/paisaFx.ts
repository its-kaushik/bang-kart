import { Color, Euler, Group, Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three';
import type { MemeKart } from '../meme/chappalFx';
import { clamp, damp } from '../../shared/math';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import type { Words } from '../meme/words';
import { leg, plunge, runaway } from './shapes';
import { Sign, type Card } from './signs';
import { beatsAt, greed, type CopiesView, type HustleNews, type HustleScene, type Outcome, type StakeView } from './view';

const DEEP = -60, UP = new Vector3(0, 1, 0), KARTS = 8;
const WHITE = new Color(0xffffff), HOT = new Color(0xffb09a);
const GOLD = [0xffe14a, 0xffc21c, 0xffffff, 0xffa60a] as const;
/** Bricks in the stack when a gamble starts and when it ends, and notes flying round it. */
const STACK = [2, 9] as const, ORBIT = [3, 24] as const;
/** The stack stands on the right of the tail, where the weapon is not. Metres from the kart: aside, up, ahead. */
const TAIL = { x: .62, y: .92, z: -.78 } as const;

class Table implements Owner {
  readonly floor = DEEP;
  readonly sign: Sign;
  id = -1;
  fighter = -1;
  age = 0;
  due = 0;
  /** Bricks on screen, eased, and how far through a drop the newest one is. */
  tall = 0;
  beat = 0;
  /** A jolt that runs through the stack on every beat. */
  kick = 0;
  constructor(parent: Object3D) { this.sign = new Sign(parent); }
}

const m4 = new Matrix4(), q = new Quaternion(), e3 = new Euler(), p = new Vector3(), size3 = new Vector3();

/** Everything seen of Paisa Double outside the HUD. */
export class PaisaFx {
  private tables: Table[];
  private burst: Owner = { floor: DEEP };
  private thief = new Group();
  private legs: Mesh[];
  private run = { age: 9, x: 0, y: 0, z: 0, yaw: 0, due: 0 };
  private crash = new Group();
  private fallen = { age: 9, y: 0 };
  /** Money still pouring down after a jackpot. */
  private rain = { left: 0, fighter: -1, due: 0 };
  private time = 0;

  constructor(parent: Object3D, private kit: FlairKit, private words: Words) {
    for (const id of ['note', 'coin', 'wad', 'crack', 'chill', 'frost'] as PoolId[]) kit.pool(id);
    this.tables = Array.from({ length: KARTS }, () => new Table(parent));
    this.thief.add(kit.prop(runaway()));
    this.legs = [-1, 1].map((s) => { const l = kit.prop(leg()); l.position.set(.17 * s, .32, 0); this.thief.add(l); return l; });
    this.crash.add(kit.prop(plunge(), true, true));
    this.thief.visible = this.crash.visible = false;
    parent.add(this.thief, this.crash);
  }

  private add(o: Owner, pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(o, { ...m, y: (m.y ?? 0) - (o.floor ?? 0) }); }
  private share(x: number, z: number) { return Math.max(.25, thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }
  private draw(o: Owner, pool: PoolId, x: number, y: number, z: number, size: number, tint: Color) {
    const lens = Math.hypot(x - this.kit.eye.x, y - this.kit.eye.y, z - this.kit.eye.z), clear = clamp((lens - 1.4) / 1.6, 0, 1);
    if (clear < .02) return;
    this.kit.pool(pool).draw(o, m4.compose(p.set(x, y - (o.floor ?? 0), z), q.setFromEuler(e3), size3.setScalar(size * clear)), tint);
  }
  private empty(t: Table) { t.id = t.fighter = -1; t.sign.hide(); }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. */
  update(dt: number, stakes: readonly StakeView[], copies: readonly CopiesView[], scene: HustleScene) {
    this.time += dt;
    for (const t of this.tables) {
      if (t.fighter < 0) continue;
      let still = false;
      for (const s of stakes) if (s.fighter === t.fighter) still = true;
      for (const c of copies) if (c.fighter === t.fighter) still = true;
      if (!still) this.empty(t);
    }
    for (const s of stakes) {
      const t = this.seat(s.fighter);
      if (!t) continue;
      if (t.id !== s.id) Object.assign(t, { id: s.id, age: 0, tall: 0, beat: 0, kick: 0, due: 0 });
      this.tempt(t, s, dt, scene);
    }
    for (const c of copies) {
      let busy = false;
      for (const s of stakes) if (s.fighter === c.fighter) busy = true;
      const t = busy ? null : this.seat(c.fighter), k = t && scene.kart(c.fighter);
      if (!t) continue;
      t.age += dt;
      // The player has the count in the weapon card.
      if (!k || c.fighter === scene.me || c.left < 2) t.sign.hide();
      else t.sign.show(`n${Math.min(4, c.left)}` as Card, k.x, k.y + 3.1, k.z, 1.5, 0);
    }
    this.flee(dt);
    this.plummet(dt);
    this.pour(dt, scene);
  }
  private seat(fighter: number) {
    for (const t of this.tables) if (t.fighter === fighter) return t;
    for (const t of this.tables) if (t.fighter < 0) { t.fighter = fighter; t.age = 0; return t; }
    return null;
  }

  private tempt(t: Table, s: StakeView, dt: number, scene: HustleScene) {
    const { kit, time } = this, k = scene.kart(s.fighter), mine = s.fighter === scene.me, calm = kit.calm, g = greed(s);
    if (!k) { t.sign.hide(); return; }
    t.age += dt;
    const [sn, c] = [Math.sin(k.yaw), Math.cos(k.yaw)], pop = Math.min(1, t.age * 5);
    if (mine) t.sign.hide();
    else {
      const card: Card = s.stage === 'armed' ? 'next' : s.stage === 'offer' ? 'safe' : 'risk';
      t.sign.show(card, k.x, k.y + 3.15 + 1.3 * g + (calm ? 0 : .1 * Math.sin(time * 3)), k.z, (s.stage === 'armed' ? 1.7 : 1.6 + .9 * g) * pop, calm ? 0 : s.stage === 'risk' ? Math.sin(time * (9 + 20 * g)) * (.05 + .16 * g) : 0);
    }
    if (s.stage === 'armed') {
      // One coin going round, waiting. Two would look like the prize.
      const w = calm ? 0 : time * 2.6, r = 1.5;
      e3.set(0, time * (calm ? 0 : 5), 0);
      this.draw(t, 'coin', k.x + Math.sin(w) * r, k.y + 1.15 + .12 * Math.sin(w * 2), k.z + Math.cos(w) * r, 1.05, WHITE);
      return;
    }

    // The beat comes from the time held, so everyone sees the same one, however late they came.
    const beat = s.stage === 'risk' ? beatsAt(s.held) : 0;
    if (Math.floor(beat) > Math.floor(t.beat)) { t.kick = 1; if (!calm) this.thump(k, g, mine); }
    t.beat = beat;
    t.kick = Math.max(0, t.kick - dt * (4 + 5 * g));

    const goal = s.stage === 'risk' ? STACK[0] + (STACK[1] - STACK[0]) * g ** .85 : STACK[0];
    t.tall += (goal - t.tall) * damp(9, dt);
    // The player looks over the top of theirs, so it is a small one.
    const size = mine ? .5 : .82, step = .27 * size, tint = g > .75 ? HOT : WHITE;
    const bx = k.x + TAIL.x * c + TAIL.z * sn, bz = k.z - TAIL.x * sn + TAIL.z * c, by = k.y + TAIL.y, n = Math.min(STACK[1], Math.ceil(t.tall));
    let lean = 0, tip = 0;
    for (let i = 0; i < n; i++) {
      const fall = Math.max(0, i + 1 - t.tall), up = i / STACK[1], wild = calm ? 0 : (.03 + .3 * g * g) * up;
      // Every brick leans on the one below, so the sway grows towards the top.
      lean += wild * Math.sin(time * (3 + 9 * g) - i * .45) * size;
      tip += wild * .8 * Math.cos(time * (2.4 + 7 * g) - i * .5) * size;
      e3.set(tip * .5, k.yaw + i * .55 + g * i * .1, -lean * .5);
      this.draw(t, 'wad', bx + lean * c + tip * sn, by + i * step * (1 + .16 * t.kick * g) + fall * 1.1, bz - lean * sn + tip * c, size * pop * (1 + .12 * t.kick * up), tint);
    }
    // Notes that cannot sit still.
    const flying = Math.round((s.stage === 'risk' ? ORBIT[0] + (ORBIT[1] - ORBIT[0]) * g * g : ORBIT[0]) * (calm ? .4 : 1));
    for (let i = 0; i < flying; i++) {
      const w = (calm ? 0 : time * (1.4 + .12 * (i % 5)) + 2.2 * beat * .35) + i * 2.4, r = 1.35 + .5 * ((i * .37) % 1) + .5 * g, h = mine ? .45 + .75 * ((i * .61) % 1) : .5 + (1.1 + 1.5 * g) * ((i * .61) % 1);
      e3.set(.5 * Math.sin(w * 2.3 + i), w + i, .6 * Math.cos(w * 1.9));
      this.draw(t, i % 5 === 4 ? 'coin' : 'note', k.x + Math.sin(w) * r, k.y + h + .12 * Math.sin(w * 3), k.z + Math.cos(w) * r, (mine ? .46 : .62) * pop, tint);
    }
    if (s.stage !== 'risk') return;
    // Loose notes shed on the road, and smoke once it gets out of hand.
    t.due += (3 + 26 * g * g) * this.share(k.x, k.z) * dt;
    for (; t.due >= 1; t.due--) {
      if (g > .6 && kit.random() < .4) this.add(t, 'frost', { x: bx, y: by + .4, z: bz, vx: k.vx * .4 + kit.spread(1), vy: 2.4, vz: k.vz * .4 + kit.spread(1), drag: 1.2, size: .22, grow: 2.2, life: .5, yaw: kit.random() * 6, color: g > .85 ? 0x57506e : 0xd8d2e6 });
      else this.add(t, 'note', { x: bx, y: by + t.tall * step, z: bz, vx: k.vx * .35 + kit.spread(2.5), vy: 2 + 2 * g, vz: k.vz * .35 + kit.spread(2.5), gravity: 5, drag: 1.1, mode: 'spin', spin: 5 + 6 * g, yaw: kit.random() * 6, size: .5, life: .95, color: 0xffffff });
    }
  }

  /** One beat of the heart: a ring on the ground, first gold, then red. */
  private thump(k: MemeKart, g: number, mine: boolean) {
    this.add(this.burst, 'chill', { x: k.x, y: k.y + .14, z: k.z, vx: k.vx, vz: k.vz, mode: 'along', dir: UP, size: 1.8, grow: (mine ? 1.7 : 2.1) + 1.3 * g, life: .34 - .1 * g, color: g < .4 ? 0xffc21c : g < .75 ? 0xff7a14 : 0xff2418 });
  }

  /** Something happened. Call once for each piece of news. */
  play(e: HustleNews, scene: HustleScene) {
    if ('use' in e) return;
    const { kit, burst } = this, { random } = kit, mine = e.fighter === scene.me, k = scene.kart(e.fighter);
    // Someone who has just been knocked out is still where they were lost.
    const at = k ?? scene.last(e.fighter);
    if (!at) return;
    const { x, y, z, vx, vz, yaw } = at, share = this.share(x, z), [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const ring = (color: number, size: number, grow: number, life: number, high = .15) => this.add(burst, 'chill', { x, y: y + high, z, vx, vz, mode: 'along', dir: UP, size, grow, life, color });
    const flash = (color: number, size: number, spin: number) => this.add(burst, 'crack', { x, y: y + 1, z, vx, vz, mode: 'face', size: size * (mine ? .55 : 1), grow: 1.3, spin, life: .2, color });
    /** Money thrown up all round. */
    const throw_ = (n: number, up: number, out: number, coins: number) => {
      for (let i = 0; i < n * share; i++) {
        const w = random() * 6.283, v = out * (.4 + .6 * random()), gold = random() < coins;
        this.add(burst, gold ? 'coin' : 'note', { x: x + Math.sin(w) * .5, y: y + 1, z: z + Math.cos(w) * .5, vx: vx * .8 + Math.sin(w) * v, vy: up * (.55 + .6 * random()), vz: vz * .8 + Math.cos(w) * v, gravity: gold ? 16 : 8, drag: gold ? .2 : 1, mode: 'spin', spin: 5 + random() * 7, yaw: w, size: gold ? .8 : .58, life: gold ? 1 : 1.35, color: 0xffffff });
      }
    };
    switch (e.kind) {
      case 'invest':
        flash(0xffc21c, 3, 1.5); flash(0xffffff, 1.9, -1.5);
        GOLD.slice(0, 3).forEach((color, i) => ring(color, 1.3, 3.8 - i * .8, .34 + i * .1, .15 + i * .5));
        throw_(22, 8, 4.5, .5);
        break;
      case 'double':
        // One becomes two: a pair of rings side by side.
        flash(0x35c46a, 2.4, 1);
        for (const d of [-1, 1]) this.add(burst, 'chill', { x: x + c * d * .9, y: y + 1, z: z - s * d * .9, vx: vx + c * d * 2.5, vz: vz - s * d * 2.5, mode: 'face', size: .8, grow: 2.3, life: .4, color: d < 0 ? 0xffe14a : 0x7bf0a2 });
        throw_(14, 6.5, 3, .3);
        break;
      case 'bank':
        // Squared up and put away. Nothing flies about.
        ring(0x35c46a, 3.4, .35, .3, .9); ring(0xffffff, 1.2, 2.4, .32);
        for (let i = 0; i < 8; i++) { const w = i / 8 * 6.283; this.add(burst, 'note', { x: x + Math.sin(w) * 2, y: y + 1.6, z: z + Math.cos(w) * 2, vx: vx - Math.sin(w) * 7, vy: -1, vz: vz - Math.cos(w) * 7, mode: 'spin', spin: 6, yaw: w, size: .5, life: .27, color: 0xffffff }); }
        break;
      case 'next':
        // The one behind it drops into place.
        ring(0x9a6bff, 1.2, 2.2, .3); throw_(5, 5, 2, .4);
        break;
      case 'result': this.settle(e.outcome, e.fighter, at, mine, ring, flash, throw_); break;
    }
    if (e.kind === 'invest' && k) scene.body(e.fighter)?.jolt(0, .3, .3);
  }

  private settle(outcome: Outcome, fighter: number, k: MemeKart, mine: boolean, ring: (color: number, size: number, grow: number, life: number, high?: number) => void, flash: (color: number, size: number, spin: number) => void, throw_: (n: number, up: number, out: number, coins: number) => void) {
    const { kit, burst } = this, { random, spread } = kit, { x, y, z, vx, vz } = k, share = this.share(x, z);
    // The player has a card for it.
    const say = (word: 'JACKPOT!' | 'SCAMMED!' | 'BANKRUPT!' | 'SAFE!', size: number, going = 1) => { if (!mine) this.words.show(word, x, y + 3, z, size, vx * going, vz * going); };
    if (outcome === 'jackpot') {
      flash(0xffc21c, 4.4, 1.5); flash(0xffffff, 2.8, -1.5);
      for (let i = 0; i < 4; i++) ring(GOLD[i], 1.4, 5.4 - i, .4 + i * .1, .15 + i * .6);
      throw_(64, 13, 6.5, .45);
      // Four fountains, one for each use.
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5 * share; j++) { const w = i * 1.571 + .785; this.add(burst, 'coin', { x: x + Math.sin(w) * 1.7, y: y + .4, z: z + Math.cos(w) * 1.7, vx: vx + spread(.7), vy: 8 + j * 1.7, vz: vz + spread(.7), gravity: 15, mode: 'spin', spin: 11, yaw: j, size: .85, life: 1.1, color: 0xffffff }); }
      this.rain = { left: 1.3, fighter, due: 0 };
      say('JACKPOT!', 1.35);
    } else if (outcome === 'safe') {
      flash(0x35c46a, 2.2, 1);
      ring(0x35c46a, 3.6, .4, .32, .9); ring(0xffffff, 1.2, 2.8, .36);
      throw_(8, 5, 2, 0);
      say('SAFE!', .85);
    } else if (outcome === 'scammed') {
      // The money grows legs. What is left is dust.
      const w = k.yaw + (mine ? .55 : 1.1);
      this.run = { age: 0, x: x + Math.sin(w) * 1.6, y, z: z + Math.cos(w) * 1.6, yaw: w, due: 0 };
      this.pace = Math.hypot(vx, vz) + 7;
      for (let i = 0; i < 12 * share; i++) { const a = i / 12 * 6.283; this.add(burst, 'frost', { x: x + Math.sin(a) * .8, y: y + .9, z: z + Math.cos(a) * .8, vx: vx * .7 + Math.sin(a) * 3, vy: 1 + random() * 1.5, vz: vz * .7 + Math.cos(a) * 3, drag: 2.4, size: .4, grow: 1.8, life: .65, yaw: a, color: i % 2 ? 0x8e86a8 : 0xcfc9dc }); }
      ring(0x9a5cff, 3, .2, .34, .8);
      say('SCAMMED!', 1.1);
    } else {
      this.fallen = { age: 0, y };
      this.crash.position.set(x, y, z);
      ring(0xff2418, 1.6, 4.4, .4); ring(0x14172e, 1.2, 3, .5, .3);
      // Everything it was worth, on fire.
      for (let i = 0; i < 26 * share; i++) { const a = random() * 6.283, v = 3 + random() * 6; this.add(burst, 'note', { x, y: y + 1, z, vx: Math.sin(a) * v, vy: 6 + random() * 7, vz: Math.cos(a) * v, gravity: 8, drag: 1, mode: 'spin', spin: 9, yaw: a, size: .55, life: 1.4, color: i % 3 ? 0x4a3a3c : 0xff8a4a }); }
      say('BANKRUPT!', 1.25, 0);
    }
  }
  private pace = 9;

  /** The sack makes off across the road. */
  private flee(dt: number) {
    const r = this.run, on = r.age < 1.5;
    this.thief.visible = on;
    if (!on) return;
    r.age += dt;
    const { kit } = this, stride = r.age * 21, go = this.pace * Math.min(1, r.age * 4);
    r.x += Math.sin(r.yaw) * go * dt;
    r.z += Math.cos(r.yaw) * go * dt;
    const leave = clamp((1.5 - r.age) / .25, 0, 1), near = clamp((Math.hypot(r.x - kit.eye.x, r.z - kit.eye.z) - 1.8) / 2, .01, 1);
    this.thief.position.set(r.x, r.y + Math.abs(Math.sin(stride)) * .22, r.z);
    this.thief.rotation.set(.22, r.yaw, .16 * Math.sin(stride), 'YXZ');
    this.thief.scale.setScalar(Math.max(.01, 1.25 * leave * near * Math.min(1, r.age * 8)));
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(stride + i * Math.PI) * 1.05; });
    r.due += 22 * dt * (kit.calm ? .4 : 1);
    for (; r.due >= 1; r.due--) this.add(this.burst, 'note', { x: r.x, y: r.y + 1.3, z: r.z, vx: kit.spread(2), vy: 2 + kit.random() * 2, vz: kit.spread(2), gravity: 6, drag: 1, mode: 'spin', spin: 7, yaw: kit.random() * 6, size: .42, life: .8, color: 0xffffff });
  }

  /** The share price arrives from above, point first. */
  private plummet(dt: number) {
    const f = this.fallen, on = f.age < 1;
    this.crash.visible = on;
    if (!on) return;
    f.age += dt;
    const t = Math.min(1, f.age / .16), over = f.age - .16, { eye } = this.kit;
    this.crash.position.y = f.y + .1 + (1 - t * t) * 9 + (over > 0 ? .35 * Math.abs(Math.sin(over * 13)) * Math.exp(-over * 7) : 0);
    this.crash.rotation.set(0, Math.atan2(eye.x - this.crash.position.x, eye.z - this.crash.position.z), over > 0 && !this.kit.calm ? .12 * Math.sin(over * 34) * Math.exp(-over * 6) : 0);
    this.crash.scale.setScalar(Math.max(.01, 1.15 * clamp((1 - f.age) / .2, 0, 1)));
  }

  private pour(dt: number, scene: HustleScene) {
    const r = this.rain, k = r.left > 0 ? scene.kart(r.fighter) : null;
    r.left -= dt;
    if (!k) return;
    const mine = r.fighter === scene.me;
    for (r.due += 46 * this.share(k.x, k.z) * dt; r.due >= 1; r.due--) {
      // Beside the player's kart and not in front of it.
      const { random } = this.kit, w = mine ? k.yaw + (random() < .5 ? 1 : -1) * (1.2 + random() * 1.3) : random() * 6.283, out = 1.6 + random() * 2.2;
      this.add(this.burst, random() < .25 ? 'coin' : 'note', { x: k.x + Math.sin(w) * out, y: k.y + 4.4, z: k.z + Math.cos(w) * out, vx: k.vx, vy: -2.6, vz: k.vz, gravity: 2.5, drag: .4, mode: 'spin', spin: 6, yaw: w, size: .56, life: 1, color: 0xffffff });
    }
  }

  /** What is on screen now, for tests. */
  get stats() {
    let tables = 0, signs = 0;
    for (const t of this.tables) { if (t.fighter >= 0) tables++; if (t.sign.mesh.visible) signs++; }
    return { tables, signs, thief: this.thief.visible, crash: this.crash.visible, rain: this.rain.left > 0 };
  }

  clear() {
    for (const t of this.tables) { this.empty(t); this.kit.wipe(t); }
    this.run.age = this.fallen.age = 9;
    this.rain.left = 0;
    this.thief.visible = this.crash.visible = false;
    this.kit.wipe(this.burst);
  }
}
