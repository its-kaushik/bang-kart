import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import { exitsOf, isTrail, WHEELS_AT, type Exit, type TrailId } from './catalog';
import { Ignition } from '../boost/ignition';
import type { FlairKit, PoolId } from './kit';
import type { Mote, Owner } from './pool';

/** The drawn position and velocity of a kart. `KartState` fits. */
export interface TrailPose { x: number; /** Height of the ground under it. */ y?: number; z: number; yaw: number; vx: number; vz: number }

/** A boosting kart off the ground. Its trail then leaves the kart as it is drawn, against the thrust, and hangs in the air a little longer. */
export interface TrailFlight {
  /** Metres from the wheels down to whatever is below. */
  above: number;
  /** Vertical speed in m/s. */
  rise: number;
  /** The drawn kart: turned by this, then moved by this, in the frame of its heading. */
  turn: Quaternion; shift: Vector3;
  /** Its controlled attitude alone, without a scripted flip. */
  held: Quaternion;
  /** Where the thrust pushes in the world. */
  push: Vector3;
}

const FORWARD = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0);
/** How much longer a trail hangs, and its flames reach, in the air. */
const HANG = 1.35, REACH = 1.3;
const WHITE = new Color(0xffffff);
const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), d = new Vector3(), s = new Vector3(), v = new Vector3(), a = new Vector3(), b = new Vector3();
/** Below this a boost counts as off. */
const OFF = .02;

/** One kart's boost trail. It only draws: how strong a boost is, and when there is one, is up to the caller. */
export class Trail {
  readonly owner = this;
  floor = 0;
  private from: TrailPose | null = null;
  private pose: TrailPose = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  private due: Record<string, number> = {};
  private power = 0;
  private on = false;
  private exits: readonly Exit[];
  private ignition = new Ignition();
  private flight: TrailFlight | null = null;
  private above = 0;
  private aboveFrom = 0;
  /** Turns the back of the kart so that it faces away from the thrust. */
  private jet = new Quaternion();
  /** Middle of the outlets, on the kart as built and as drawn. */
  private tail = new Vector3();
  private tailAt = new Vector3();

  private constructor(readonly kit: FlairKit, readonly id: TrailId | typeof STOCK, body: string, private source: number) {
    this.exits = exitsOf(body);
  }

  static create(kit: FlairKit, id: string, body: string, source: number) {
    return isTrail(id) ? new Trail(kit, id, body, source) : null;
  }

  /** Plain exhaust jets, for a kart with no trail equipped. */
  static stock(kit: FlairKit, body: string, source: number) {
    return new Trail(kit, STOCK, body, source);
  }

  /** Moves the outlets after a change of kart body. */
  setBody(body: string) { this.exits = exitsOf(body); }

  /** Call once per drawn frame. `power` runs from 0, off, to 1. */
  update(dt: number, pose: TrailPose, power: number, flight: TrailFlight | null = null) {
    dt = Math.min(dt, .1);
    this.aboveFrom = this.above;
    this.above = flight?.above ?? 0;
    this.floor = (pose.y ?? 0) - this.above;
    this.flight = flight;
    if (flight) this.steer(flight, pose.yaw);
    this.power = Number.isFinite(power) ? Math.min(1, Math.max(0, power)) : 0;
    const on = this.power > OFF;
    if (on !== this.on) {
      this.on = on;
      this.kit.sound(this.id, on ? 'start' : 'stop', this.source, pose.x, pose.z);
      this.due = {};
      this.from = null;
    }
    Object.assign(this.pose, { x: pose.x, z: pose.z, yaw: pose.yaw, vx: pose.vx, vz: pose.vz });
    // A respawn or reset moves the kart too far to draw a line between the two places.
    if (!this.from || Math.hypot(this.from.x - pose.x, this.from.z - pose.z) > 6) { this.from = { ...this.pose }; this.aboveFrom = this.above; }
    const starts = this.ignition.step(dt, this.power);
    if (on && dt > 0) {
      if (starts) ignite(this);
      DRAW[this.id](this, dt);
    }
    Object.assign(this.from, this.pose);
  }

  /** Nose along the thrust, keeping the roll of the kart. A scripted flip turns the outlets but never the flames. */
  private steer({ held, push, turn, shift }: TrailFlight, yaw: number) {
    d.copy(push).applyAxisAngle(UP, -yaw).normalize();
    this.jet.setFromUnitVectors(a.copy(FORWARD).applyQuaternion(held), d).multiply(held);
    const [o] = this.exits;
    this.tail.set(0, o.y, o.z);
    this.tailAt.copy(this.tail).applyQuaternion(turn).add(shift);
  }

  /** Stops at once and removes what it left behind. */
  cut() {
    if (this.on) this.kit.sound(this.id, 'stop', this.source, this.pose.x, this.pose.z);
    this.on = false;
    this.from = null;
    this.kit.wipe(this.owner);
  }

  /** Takes the trail off the kart. `wipe` false lets the last pieces fade out by themselves. */
  release(wipe = true) {
    if (wipe) this.cut();
    else if (this.on) this.kit.sound(this.id, 'stop', this.source, this.pose.x, this.pose.z);
    this.on = false;
    this.kit.drop(this);
  }

  // Used by the drawings below.

  /** Runs `make` at a steady rate per second, spread along the path since the last frame. */
  each(key: string, rate: number, dt: number, make: (along: number, i: number) => void) {
    const due = (this.due[key] ?? this.kit.random()) + rate * dt * (this.kit.calm ? .5 : 1) * (.35 + .65 * this.power);
    const n = Math.floor(due);
    this.due[key] = due - n;
    for (let i = 0; i < n; i++) make((i + 1) / n, i);
  }

  /** Kart metres to world, `along` of the way from the last frame to this one. */
  world(out: Vector3, x: number, y: number, z: number, along = 1) {
    const { from, pose } = this;
    const [sn, c] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
    const o = from ?? pose;
    if (this.flight) {
      ({ x, y, z } = out.set(x, y, z).sub(this.tail).applyQuaternion(this.jet).add(this.tailAt));
      y += this.aboveFrom + (this.above - this.aboveFrom) * along;
    }
    return out.set(o.x + (pose.x - o.x) * along + x * c + z * sn, y, o.z + (pose.z - o.z) * along - x * sn + z * c);
  }

  /** World velocity: a share of the kart's own, plus `side`, `up` and `back` in kart space. */
  push(keep: number, side: number, up: number, back: number) {
    const { yaw, vx, vz } = this.pose;
    const [sn, c] = [Math.sin(yaw), Math.cos(yaw)];
    if (this.flight) {
      ({ x: side, y: up, z: back } = v.set(side, up, -back).applyQuaternion(this.jet));
      back = -back;
      up += this.flight.rise * keep;
    }
    return { vx: vx * keep + side * c - back * sn, vy: up, vz: vz * keep - side * sn - back * c };
  }

  /** World direction pointing backwards, turned a little sideways and up. */
  aim(side: number, up: number): [number, number, number] {
    const { vx, vy, vz } = this.push(0, side, up, 1);
    return [vx, vy, vz];
  }

  add(pool: PoolId, o: Partial<Mote>) {
    this.kit.pool(pool).add(this, this.flight ? { ...o, life: (o.life ?? .5) * HANG } : o);
  }

  get yaw() { return this.pose.yaw; }
  /** Pitch of anything laid along the trail: 0 on the ground. */
  get climb() { return this.flight ? -Math.asin(Math.max(-1, Math.min(1, this.flight.push.y))) : 0; }
  get rise() { return this.flight?.rise ?? 0; }
  get reach() { return this.flight ? REACH : 1; }
  get strength() { return this.power; }
  get outlets() { return this.exits; }
  /** From 1 as the boost starts down to 0 shortly after. */
  get kick() { return this.ignition.level; }
}

type Draw = (t: Trail, dt: number) => void;

/** The jets of a kart that picked no trail. The same word the loadout uses for it. */
const STOCK = 'none';

/** One puff out of each exhaust as a boost starts. Neutral, so it suits every trail. */
function ignite(t: Trail) {
  const { kit } = t, { random, spread } = kit;
  for (const o of t.outlets) for (let i = 0; i < (kit.calm ? 2 : 5); i++) {
    t.world(p, o.x + spread(.08), o.y + spread(.06), o.z - .1);
    t.add('puff', { x: p.x, y: p.y, z: p.z, ...t.push(.72, spread(2.2), .3 + random() * .9, 2 + random() * 2.5), size: .13 + random() * .08, grow: 2.1,
      spin: spread(3), yaw: random() * 6, life: .22 + random() * .14, color: kit.pick([0xfff2d8, 0xe6dccb]) });
  }
}

/** A cone of flame at every outlet. `length` is in outlet sizes. */
function jets(t: Trail, width: number, length: number) {
  const { kit } = t, tick = Math.floor(kit.time * 24);
  t.outlets.forEach((o, i) => {
    t.world(p, o.x, o.y, o.z);
    const back = t.push(0, 0, o.rise, 1);
    q.setFromUnitVectors(FORWARD, d.set(back.vx, back.vy, back.vz).normalize());
    const flicker = kit.calm ? 0 : .13 * Math.sin(tick * 2.4 + i * 2) + .08 * Math.sin(tick * 5.1 + i);
    kit.pool('flame').draw(t.owner, m.compose(p, q, s.set(o.size * width, o.size * width, o.size * length * t.reach * (1 + flicker))), WHITE);
  });
}

const stock: Draw = (t, dt) => {
  const { kit, strength } = t, { random, spread } = kit;
  jets(t, .85 + .3 * strength + .25 * t.kick, .45 + .75 * strength + .7 * t.kick);
  t.each('puff', 13, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.08), o.y + o.rise * .8, o.z - .8, along);
    t.add('puff', { x: p.x, y: p.y, z: p.z, ...t.push(.7, spread(.5), .3 + random() * .5, 1.5), size: .09 + random() * .06, grow: 1.8,
      spin: spread(3), yaw: random() * 6, life: .24 + random() * .12, color: 0xe6dccb });
  });
};

const afterburner: Draw = (t, dt) => {
  const { kit, strength } = t, { random, spread } = kit;
  jets(t, 1.15 + .45 * strength, .55 + 1.35 * strength + .8 * t.kick);
  t.each('tongue', 105, dt, (along) => {
    const o = kit.pick(t.outlets), far = .35 + random() * .9;
    t.world(p, o.x + spread(.08), o.y + o.rise * far + spread(.07), o.z - far, along);
    t.add('tongue', { x: p.x, y: p.y, z: p.z, ...t.push(.78, spread(.7), spread(.5) + .3, 2.2), dir: d.set(...t.aim(spread(.18), o.rise * .6 + spread(.2))), mode: 'along',
      size: .46 + random() * .3, sz: 1.6, life: .26 + random() * .22, color: kit.pick([0xff5a0a, 0xff8a10, 0xffc21c, 0x1590ff, 0x35c4ff]) });
  });
  t.each('spark', 34, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x, o.y + .3 * o.rise, o.z - .4, along);
    t.add('spark', { x: p.x, y: p.y, z: p.z, ...t.push(.6, spread(2.2), .4 + random() * 2.4, 3 + random() * 3), mode: 'along',
      size: .26, gravity: 9, life: .3 + random() * .25, color: kit.pick([0xfff2a8, 0xffa21c, 0x7fe0ff]) });
  });
};

/** Anything that can throw off a bolt: a trail, or a wheel in a slide. */
export interface Sparker { readonly kit: FlairKit; readonly owner: Owner; push(keep: number, side: number, up: number, back: number): { vx: number; vy?: number; vz: number } }
/** Which rods a bolt is built from, and its colours: mostly the first, now and then the second. */
export interface BoltLook { pool: PoolId; colors: readonly [number, number] }
const BLUE_BOLT: BoltLook = { pool: 'bolt', colors: [0xf2ffff, 0xa8f4ff] };

/** A crooked line of short rods from `a` to `b`. */
export function zap(t: Sparker, from: Vector3, to: Vector3, steps: number, jag: number, width: number, life: number, forks = 0, look = BLUE_BOLT) {
  const { kit } = t, bolts = kit.pool(look.pool);
  const { vx, vy = 0, vz } = t.push(1, 0, 0, 0);
  const at = new Vector3().copy(from), next = new Vector3(), dir = new Vector3();
  for (let i = 1; i <= steps; i++) {
    next.lerpVectors(from, to, i / steps);
    if (i < steps) next.set(next.x + kit.spread(jag), Math.max(.06, next.y + kit.spread(jag)), next.z + kit.spread(jag));
    dir.subVectors(next, at);
    const taper = width * (1 - .55 * i / steps);
    bolts.add(t.owner, { x: at.x, y: at.y, z: at.z, vx, vy, vz, mode: 'along', dir, size: taper, sz: dir.length() + taper * .4, flat: true, life, color: look.colors[i % 3 ? 0 : 1] });
    if (forks && i > 1 && i < steps && kit.random() < forks) {
      const end = new Vector3(next.x + kit.spread(.7), Math.max(.05, next.y - .1 - kit.random() * .5), next.z + kit.spread(.7));
      zap(t, next, end, 2, jag * .6, width * .55, life, 0, look);
    }
    at.copy(next);
  }
}

const liveWire: Draw = (t, dt) => {
  const { kit, strength } = t, { random, spread } = kit;
  // Redrawn in steps like animation frames. Slower in calm mode, to avoid flicker.
  const step = kit.calm ? 1 / 5 : 1 / 16;
  t.each('strike', (kit.calm ? 2 : 1) / step / (.35 + .65 * strength), dt, (_, i) => {
    if (i) return;
    // Overlaps the next strike a little, so there is never a dark frame between them.
    const life = step * 1.5;
    for (const o of t.outlets) {
      const reach = (1.9 + random() * 1.3) * (.5 + .5 * strength);
      zap(t, t.world(a, o.x, o.y, o.z), t.world(b, o.x * 1.7 + spread(.8), Math.max(.12, o.y * .55 + spread(.25)), o.z - reach), 7, .17, .085 * o.size, life, .45);
    }
    const [l, r] = t.outlets;
    zap(t, t.world(a, l.x, l.y, l.z - .06), t.world(b, r.x, r.y, r.z - .06), 4, .1, .055, life);
    // Grounding arcs from the back wheels.
    for (const side of [-1, 1]) if (random() < .75) {
      zap(t, t.world(a, side * WHEELS_AT, .34, -.9), t.world(b, side * (WHEELS_AT + random() * .6), .04, -1.5 - random() * .9), 4, .13, .062, life, .25);
    }
  });
  t.each('spark', 56, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.4), o.y * (.3 + random() * .8), o.z - random() * .9, along);
    t.add('spark', { x: p.x, y: p.y, z: p.z, ...t.push(.6, spread(3), 1 + random() * 3, 1.5 + random() * 3), mode: 'along',
      size: .24, gravity: 11, life: .25 + random() * .25, color: kit.pick([0xffffff, 0x6fe9ff, 0xffe94a]) });
  });
  t.each('charge', 16, dt, (along) => {
    t.world(p, spread(.6), .3 + random() * .4, -1.5 - random() * .6, along);
    t.add('twinkle', { x: p.x, y: p.y, z: p.z, ...t.push(.55, spread(.6), .4, 1), size: .3, mode: 'face', life: .22, color: 0x9df3ff });
  });
};

const COSMIC = [0xffe45c, 0xff7ad9, 0x7ff0ff, 0xb68cff, 0xffffff];
const starfall: Draw = (t, dt) => {
  const { kit } = t, { random, spread } = kit;
  t.each('cloud', 20, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.16), o.y + spread(.08), o.z - .25, along);
    t.add('glowPuff', { x: p.x, y: p.y, z: p.z, ...t.push(.66, spread(.5), .15 + random() * .4, 1.4), size: .2 + random() * .13, grow: 1.5,
      spin: spread(3), yaw: random() * 6, life: .38 + random() * .2, color: kit.pick([0x5a2be0, 0x7d3cf0, 0xc23ce0, 0x2d3fd8]) });
  });
  t.each('star', 36, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.35), o.y + spread(.2), o.z - .3 - random() * .3, along);
    t.add('star', { x: p.x, y: p.y, z: p.z, ...t.push(.74, spread(1.7), .9 + random() * 1.8, 1.2 + random()), size: .26 + random() * .24, gravity: 3.2,
      spin: spread(6), mode: 'face', yaw: spread(.5), life: .5 + random() * .35, color: kit.pick(COSMIC) });
  });
  t.each('twinkle', 74, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.7), o.y + spread(.4), o.z - .2 - random() * .7, along);
    t.add('twinkle', { x: p.x, y: Math.max(.1, p.y), z: p.z, ...t.push(.6, spread(.8), spread(.6), 1), size: .15 + random() * .2, spin: spread(2), mode: 'face',
      life: .3 + random() * .45, color: kit.pick(COSMIC) });
  });
  t.each('comet', 14, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.5), o.y + spread(.3), o.z - .4, along);
    t.add('spark', { x: p.x, y: p.y, z: p.z, ...t.push(.5, spread(1), spread(.4), 4), mode: 'along', size: .26, sz: 2.6, life: .3, color: kit.pick(COSMIC) });
  });
};

const ARCADE = [0xff2e88, 0x19e3ff, 0x8dff3a, 0xffe11a, 0x8a4dff, 0xffffff];
const pixelRush: Draw = (t, dt) => {
  const { kit } = t, { random, spread } = kit;
  t.each('pixel', 150, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.24), o.y + spread(.2), o.z - .1 - random() * .3, along);
    t.add('cube', { x: p.x, y: Math.max(.06, p.y), z: p.z, ...t.push(.72, spread(1.4), spread(1) + .4, 1 + random() * 1.8), mode: 'grid', yaw: t.yaw,
      size: .09 + random() * .15, life: .3 + random() * .42, color: kit.pick(ARCADE) });
  });
  for (const [key, rate, size] of [['imp', 7, .42], ['heart', 4, .36]] as const) t.each(key, rate, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.5), o.y + .25, o.z - .5, along);
    t.add(key, { x: p.x, y: p.y, z: p.z, ...t.push(.68, spread(1.3), 1.5 + random(), 1.2), mode: 'grid', turns: true, size, gravity: 2.5, life: .75,
      color: key === 'heart' ? 0xff2e55 : kit.pick([0x8dff3a, 0x19e3ff, 0xffe11a]) });
  });
};

const inkSplash: Draw = (t, dt) => {
  const { kit } = t, { random, spread } = kit;
  t.each('stroke', 24, dt, (along, i) => {
    const side = random() < .5 ? -1 : 1, wall = random() < .45;
    const length = 1.5 + random() * 1.2;
    t.world(p, side * (wall ? .55 + random() * .4 : random() * .95), wall ? .34 + random() * .25 : .035 + i * .002 + random() * .02, -.75 - length * .5, along);
    const { vx, vz } = t.push(1, 0, 0, wall ? 3 : 2);
    kit.strokes.add(t.owner, { x: p.x, y: p.y, z: p.z, vx, vy: t.rise, vz, pitch: t.climb, yaw: t.yaw + spread(.14) - side * (wall ? .16 : .05), bank: wall ? side * (.75 + random() * .35) : 0,
      length, width: wall ? .28 + random() * .2 : .2 + random() * .22, life: wall ? .36 + random() * .12 : .5 + random() * .2, kind: 0 });
  });
  t.each('splat', 10, dt, (along) => {
    t.world(p, spread(1.4), .04 + random() * .02, -1.3 - random() * .8, along);
    const size = .45 + random() * .5;
    kit.strokes.add(t.owner, { x: p.x, y: p.y, z: p.z, vx: t.push(.85, 0, 0, 0).vx, vz: t.push(.85, 0, 0, 0).vz, vy: t.rise * .85, pitch: t.climb, yaw: random() * 6, bank: 0, length: size, width: size, life: .7, kind: 1 });
  });
  t.each('drop', 32, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.3), o.y * .7, o.z - .25, along);
    t.add('drop', { x: p.x, y: p.y, z: p.z, ...t.push(.62, spread(2.4), 1.4 + random() * 2.4, 1.5 + random() * 1.5), mode: 'along',
      size: .13 + random() * .16, sz: 1.5, gravity: 12, life: .32 + random() * .2, color: 0x15152a });
  });
};

const quackAttack: Draw = (t, dt) => {
  const { kit } = t, { random, spread } = kit;
  t.each('duck', 15, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.25), o.y + .1, o.z - .35, along);
    t.add('duck', { x: p.x, y: p.y, z: p.z, ...t.push(.78, spread(2.4), 2 + random() * 1.8, 1), mode: 'up', yaw: t.yaw + Math.PI + spread(1), spin: 9 + random() * 5,
      size: .4 + random() * .14, gravity: 13, bounce: .62, life: .85 + random() * .3, color: 0xffffff });
  });
  t.each('bubble', 42, dt, (along) => {
    const o = kit.pick(t.outlets);
    t.world(p, o.x + spread(.5), o.y + spread(.15), o.z - .1 - random() * .5, along);
    t.add('bubble', { x: p.x, y: Math.max(.12, p.y), z: p.z, ...t.push(.62, spread(1.1), .5 + random() * 1.3, 1 + random()), size: .13 + random() * .27, grow: 1.35,
      life: .45 + random() * .5, color: kit.pick([0x8fe6ff, 0xa9f0ff, 0xd3c4ff]) });
  });
  t.each('splash', 16, dt, (along) => {
    const side = random() < .5 ? -1 : 1;
    t.world(p, side * WHEELS_AT, .15, -.95, along);
    t.add('drop', { x: p.x, y: p.y, z: p.z, ...t.push(.6, side * random() * 2, 1.6 + random() * 1.6, 1.4), mode: 'along', size: .14, sz: 1.3, gravity: 11, life: .3, color: 0x37b9f5 });
  });
};

const DRAW: Record<TrailId | typeof STOCK, Draw> = {
  [STOCK]: stock, afterburner, 'live-wire': liveWire, starfall, 'pixel-rush': pixelRush, 'ink-splash': inkSplash, 'quack-attack': quackAttack,
};
