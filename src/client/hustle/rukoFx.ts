import { Color, Matrix4, Quaternion, Euler, Vector3, type Object3D } from 'three';
import type { MemeKart } from '../meme/chappalFx';
import { clamp, damp } from '../../shared/math';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import type { Words } from '../meme/words';
import { SpotMarks } from '../tricks/lanes';
import { Dial, Lumps, Pulse } from './ice';
import { LAST, type HeldKind, type HustleNews, type HustleScene, type LandingView, type QueueView } from './view';

const DEEP = -60, UP = new Vector3(0, 1, 0), WHITE = new Color(0xffffff);
/** Places in a queue, and queues that can be on screen. */
const PLACES = 8, KARTS = 8;
/** How each kind is drawn: its pool, its size, and how big its ice is. */
const LOOKS: Record<HeldKind, { pool: PoolId; size: number; ice: number }> = {
  rocket: { pool: 'heldRocket', size: 1, ice: .66 }, grenade: { pool: 'heldGrenade', size: 1.15, ice: .5 }, controlUday: { pool: 'heldMark', size: .62, ice: .56 }, bomb: { pool: 'heldBomb', size: .58, ice: .62 },
};
const COLD = [0xffffff, 0xbff0ff, 0x5fd3ff] as const;
/** Seconds a shot takes from where it was caught to its place. */
const FLIGHT = .34;

/** Where a place in the queue is, from the kart: to its left, up, and ahead. */
export interface Place { x: number; y: number; z: number }
/**
 * The two shapes of a queue. Rivals trail theirs in a long wavy line. The player's own would then run straight through the
 * chase camera, which is 6 m behind, so it curls round the back of the kart instead, low enough to look over.
 */
export function placeOf(slot: number, count: number, mine: boolean, time: number, out: Place): Place {
  if (mine) {
    const step = Math.min(.5, 3 / Math.max(1, count)), a = (slot - (count - 1) / 2) * step;
    out.x = Math.sin(a) * 2.35;
    out.y = .62 + .16 * Math.abs(a);
    out.z = -.35 - Math.cos(a) * 1.95;
  } else {
    out.x = Math.sin(slot * .85 - time * 2) * (.2 + .06 * slot);
    out.y = .95 + .09 * slot;
    out.z = -2.5 - 1.22 * slot;
  }
  return out;
}

interface Item { id: number; kind: HeldKind; age: number; slot: number; /** Where it was caught. */ fx: number; fy: number; fz: number; /** Where it was last drawn. */ x: number; y: number; z: number }
class Queue implements Owner {
  readonly floor = DEEP;
  readonly dial: Dial;
  readonly items: Item[] = Array.from({ length: PLACES }, () => ({ id: -1, kind: 'rocket', age: 0, slot: 0, fx: 0, fy: 0, fz: 0, x: 0, y: 0, z: 0 }));
  /** Heading and height, each a little later than the one before, so that turns and jumps run down the line. */
  readonly yaw = new Float32Array(PLACES);
  readonly high = new Float32Array(PLACES);
  use = -1;
  fighter = -1;
  age = 0;
  due = 0;
  /** Shots in the queue, eased, so that it closes up smoothly. */
  count = 0;
  x = 0;
  z = 0;
  /** Heading and height of the kart at the last frame. */
  nose = 0;
  y = 0;
  fresh = true;
  constructor(parent: Object3D) { this.dial = new Dial(parent); }
}

const at: Place = { x: 0, y: 0, z: 0 }, m4 = new Matrix4(), q = new Quaternion(), e3 = new Euler(), p = new Vector3(), size3 = new Vector3(), dir = new Vector3();
const NOWHERE = { id: -1, x: 0, y: 0, z: 0 };

/** Everything seen of Ruko Zara outside the HUD. The queue is only a picture: what flies and what hits is up to the rules. */
export class RukoFx {
  private queues: Queue[];
  private pulses: { pulse: Pulse; fighter: number }[];
  private lumps: Lumps;
  private marks: SpotMarks;
  private burst: Owner = { floor: DEEP };
  private time = 0;
  /** Where the last few shots were caught, for the moment they join a queue. */
  private caught = Array.from({ length: 16 }, () => ({ ...NOWHERE }));
  private next = 0;

  constructor(parent: Object3D, private kit: FlairKit, private words: Words, slope: (x: number, y: number, z: number) => number) {
    for (const id of ['heldRocket', 'heldGrenade', 'heldBomb', 'heldMark', 'ice', 'chill', 'crack', 'frost'] as PoolId[]) kit.pool(id);
    this.queues = Array.from({ length: KARTS }, () => new Queue(parent));
    this.pulses = Array.from({ length: 3 }, () => ({ pulse: new Pulse(parent), fighter: -1 }));
    this.lumps = new Lumps(parent);
    this.marks = new SpotMarks(parent, slope);
  }

  private add(o: Owner, pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(o, { ...m, y: (m.y ?? 0) - (o.floor ?? 0) }); }
  private share(x: number, z: number) { return Math.max(.25, thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }
  private draw(o: Owner, pool: PoolId, m: Matrix4) {
    m.elements[13] -= o.floor ?? 0;
    this.kit.pool(pool).draw(o, m, WHITE);
    m.elements[13] += o.floor ?? 0;
  }
  private empty(o: Queue) {
    o.use = o.fighter = -1;
    o.dial.hide();
    for (const i of o.items) i.id = -1;
  }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. */
  update(dt: number, queues: readonly QueueView[], landings: readonly LandingView[], scene: HustleScene) {
    this.time += dt;
    this.lumps.begin();
    for (const o of this.queues) {
      if (o.use < 0) continue;
      let still = false;
      for (const v of queues) if (v.id === o.use) still = true;
      if (!still) this.empty(o);
    }
    for (const v of queues) {
      let o: Queue | null = null;
      for (const c of this.queues) if (c.use === v.id) o = c;
      if (!o) for (const c of this.queues) if (c.use < 0) { o = c; break; }
      if (!o) continue;
      if (o.use < 0) { o.use = v.id; o.fighter = v.fighter; o.age = v.total - v.left; o.due = 0; o.count = v.shots.length; o.fresh = true; }
      this.trail(o, v, dt, scene);
    }
    this.lumps.end();
    for (const w of this.pulses) w.pulse.update(dt, w.fighter < 0 ? null : scene.kart(w.fighter));
    this.marks.begin();
    for (const l of landings) this.marks.add(l.x, l.y, l.z, l.yaw, l.radius, clamp(1 - l.left / 1.2, 0, 1), true, false, .045);
    this.marks.end();
  }

  /** Lets heading and height run down the line. A respawn or a correction starts it again. */
  private follow(o: Queue, k: MemeKart, dt: number) {
    // The same heading, a whole turn on, is no turn at all.
    const round = Math.round((k.yaw - o.nose) / (Math.PI * 2)) * Math.PI * 2;
    if (round) { o.nose += round; for (let i = 0; i < PLACES; i++) o.yaw[i] += round; }
    const jump = o.fresh || Math.hypot(k.x - o.x, k.z - o.z) > 8 || Math.abs(k.yaw - o.nose) > 2.6;
    o.x = k.x; o.z = k.z; o.fresh = false;
    if (jump) { o.yaw.fill(k.yaw); o.high.fill(k.y); o.nose = k.yaw; o.y = k.y; return; }
    const turn = damp(26, dt), rise = damp(30, dt);
    // Each follows the middle of what the one before did in this frame. Its end would let the lag depend on the frame rate.
    let yaw = (k.yaw + o.nose) / 2, y = (k.y + o.y) / 2;
    o.nose = k.yaw; o.y = k.y;
    for (let i = 0; i < PLACES; i++) {
      const w = o.yaw[i], h = o.high[i];
      o.yaw[i] += (yaw - w) * turn; o.high[i] += (y - h) * rise;
      yaw = (w + o.yaw[i]) / 2; y = (h + o.high[i]) / 2;
    }
  }

  private trail(o: Queue, v: QueueView, dt: number, scene: HustleScene) {
    const { kit, time } = this, k = scene.kart(v.fighter), mine = v.fighter === scene.me, calm = kit.calm, n = Math.min(PLACES, v.shots.length);
    // Out go those that have left. In come new ones, from wherever they were stopped.
    for (const i of o.items) {
      if (i.id < 0) continue;
      let here = false;
      for (let j = 0; j < n; j++) if (v.shots[j].id === i.id) here = true;
      if (!here) i.id = -1;
    }
    if (!k) { o.dial.hide(); o.fresh = true; return; }
    o.age += dt;
    this.follow(o, k, dt);
    o.count += (n - o.count) * damp(11, dt);
    const last = clamp(1 - v.left / LAST, 0, 1), press = v.held === null ? 0 : clamp(v.held / v.needs, 0, 1), heat = Math.max(last, press * .8), bob = calm ? 0 : time;
    o.dial.show(k.x, k.y, k.z, scene.flying(v.fighter) ? 0 : scene.slope(k.x, k.y, k.z), v.radius * Math.min(1, .2 + o.age * 3.4), clamp(v.left / v.total, 0, 1), last, bob * .5, mine ? .8 : 1);

    for (let j = 0; j < n; j++) {
      const shot = v.shots[j];
      let i: Item | null = null;
      for (const c of o.items) if (c.id === shot.id) i = c;
      if (!i) {
        for (const c of o.items) if (c.id < 0) { i = c; break; }
        if (!i) continue;
        i.id = shot.id; i.kind = shot.kind; i.slot = j; i.age = 9;
        for (const c of this.caught) if (c.id === shot.id) { i.age = 0; i.fx = c.x; i.fy = c.y; i.fz = c.z; }
      }
      i.age += dt;
      i.slot += (j - i.slot) * damp(12, dt);
      placeOf(i.slot, Math.max(1, o.count), mine, bob, at);
      // Pressed for a volley, they draw in close and lean forward.
      const pull = 1 - .22 * press, lag = Math.min(PLACES - 1, Math.max(0, mine ? i.slot * .5 : i.slot)), low = Math.floor(lag), high = Math.min(PLACES - 1, low + 1), part = lag - low;
      let w = o.yaw[low] + (o.yaw[high] - o.yaw[low]) * part;
      // The player's own may never swing round into the road ahead.
      if (mine) w = k.yaw + clamp(w - k.yaw, -.55, .55);
      const y = o.high[low] + (o.high[high] - o.high[low]) * part, [s, c] = [Math.sin(w), Math.cos(w)], shake = calm ? 0 : heat * heat * .055;
      let x = k.x + (at.x * c + at.z * s) * pull + kit.spread(shake), up = y + at.y + (calm ? 0 : .1 * Math.sin(bob * 3.1 + i.slot * 1.15)) + kit.spread(shake), z = k.z + (at.z * c - at.x * s) * pull + kit.spread(shake);
      const t = Math.min(1, i.age / FLIGHT);
      if (t < 1) {
        // Hangs for an instant where it was stopped, then comes along.
        const go = t < .25 ? 0 : 1 - (1 - (t - .25) / .75) ** 3;
        x = i.fx + (x - i.fx) * go; up = i.fy + (up - i.fy) * go + Math.sin(go * Math.PI) * .7; z = i.fz + (z - i.fz) * go;
      }
      i.x = x; i.y = up; i.z = z;
      const lens = Math.hypot(x - kit.eye.x, up - kit.eye.y, z - kit.eye.z), clear = clamp((lens - 1.5) / 1.7, 0, 1);
      if (clear < .02) continue;
      const look = LOOKS[i.kind], first = j === 0, pop = t < 1 ? 1 + .55 * Math.sin(t * Math.PI) : 1, small = mine ? .78 : 1, big = look.size * small * clear * pop * (first ? 1.18 : 1);
      p.set(x, up, z);
      if (i.kind === 'controlUday') e3.set(0, Math.atan2(kit.eye.x - x, kit.eye.z - z), calm ? 0 : .22 * Math.sin(bob * 4 + i.slot), 'YXZ');
      else e3.set(-.16 * press + (calm ? 0 : .1 * Math.sin(bob * 2.3 + i.slot)), w, i.kind === 'grenade' ? .3 : bob * .8 + i.slot, 'YXZ');
      this.draw(o, look.pool, m4.compose(p, q.setFromEuler(e3), size3.setScalar(big)));
      e3.set(i.slot, bob * .4 + i.id, 0);
      this.lumps.add(m4.compose(p, q.setFromEuler(e3), size3.setScalar(look.ice * small * clear * pop * (first ? 1.2 : 1))), heat, first);
    }
    this.thread(o, n, heat, calm);

    // Cold air falling off the field.
    o.due += (mine ? 9 : 15) * this.share(k.x, k.z) * dt;
    for (; o.due >= 1; o.due--) {
      const w = kit.random() * 6.283, out = v.radius * (.86 + .1 * kit.random());
      this.add(o, 'ice', { x: k.x + Math.sin(w) * out, y: k.y + .15, z: k.z + Math.cos(w) * out, vx: k.vx, vy: .9 + kit.random(), vz: k.vz, mode: 'up', yaw: w, size: .22, sy: 1.6, life: .5, color: kit.pick(COLD) });
    }
  }

  /** Beads of ice from one shot to the next, so that it reads as one line. */
  private thread(o: Queue, n: number, heat: number, calm: boolean) {
    for (const a of o.items) {
      if (a.id < 0 || a.age < FLIGHT) continue;
      let b: Item | null = null;
      for (const c of o.items) if (c.id >= 0 && c.age >= FLIGHT && c.slot > a.slot && (!b || c.slot < b.slot)) b = c;
      if (!b || n < 2) continue;
      for (let i = 1; i < 4; i++) {
        const t = i / 4, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t - .1, z = a.z + (b.z - a.z) * t, lens = Math.hypot(x - this.kit.eye.x, y - this.kit.eye.y, z - this.kit.eye.z);
        e3.set(calm ? 0 : this.time * 2 + i, i, 0);
        this.draw(o, 'ice', m4.compose(p.set(x, y, z), q.setFromEuler(e3), size3.setScalar((.13 + .05 * heat) * clamp((lens - 1.5) / 1.7, 0.01, 1))));
      }
    }
  }

  /** Something happened. Call once for each piece of news. */
  play(e: HustleNews, scene: HustleScene) {
    if (!('use' in e)) return;
    const { kit, burst } = this, { random, spread, pick } = kit, mine = e.fighter === scene.me, k = scene.kart(e.fighter);
    if (e.kind === 'freeze') {
      if (!k) return;
      let w = this.pulses[0];
      for (const o of this.pulses) if (o.pulse.age > w.pulse.age) w = o;
      w.fighter = e.fighter;
      w.pulse.open(e.radius, mine);
      for (let i = 0; i < 3; i++) this.add(burst, 'chill', { x: k.x, y: k.y + .15 + i * .3, z: k.z, vx: k.vx, vz: k.vz, mode: 'along', dir: UP, size: 1.6, grow: e.radius * 1.25 - i * 1.4, life: .34 + i * .1, color: COLD[i] });
      if (!mine) this.add(burst, 'crack', { x: k.x, y: k.y + 1, z: k.z, vx: k.vx, vz: k.vz, mode: 'face', size: 3, grow: 1.3, spin: 1, life: .2, color: 0xffffff });
      // Splinters fly out and stop dead at the edge.
      const n = Math.ceil(34 * this.share(k.x, k.z));
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + spread(.1), v = e.radius * 6.4;
        this.add(burst, 'ice', { x: k.x + Math.sin(a), y: k.y + .3 + random() * 1.4, z: k.z + Math.cos(a), vx: k.vx + Math.sin(a) * v, vy: spread(1), vz: k.vz + Math.cos(a) * v, drag: 7.5, mode: 'along', dir: dir.set(Math.sin(a), 0, Math.cos(a)), size: .36 + random() * .22, sz: 2, life: .7 + random() * .25, color: pick(COLD) });
      }
      for (let i = 0; i < n / 4; i++) { const a = i / n * 25; this.add(burst, 'frost', { x: k.x + Math.sin(a) * 2.6, y: k.y + .2, z: k.z + Math.cos(a) * 2.6, vx: k.vx + Math.sin(a) * 5, vy: .4, vz: k.vz + Math.cos(a) * 5, drag: 3, size: .5, grow: 1.9, life: .6, yaw: a, color: i % 2 ? 0xffffff : 0xcdf3ff }); }
      if (!mine) this.words.show('RUKO!', k.x, k.y + 2.9, k.z, 1, k.vx, k.vz);
    } else if (e.kind === 'catch') {
      Object.assign(this.caught[this.next = (this.next + 1) % this.caught.length], { id: e.shot, x: e.x, y: e.y, z: e.z });
      const near = clamp(Math.hypot(e.x - kit.eye.x, e.z - kit.eye.z) / 9, .35, 1);
      this.add(burst, 'crack', { x: e.x, y: e.y, z: e.z, mode: 'face', size: 2.2 * near, grow: 1.2, spin: 1, life: .14, color: 0x5fd3ff });
      this.add(burst, 'crack', { x: e.x, y: e.y, z: e.z, mode: 'face', size: 1.3 * near, grow: 1.2, spin: -1, life: .12, color: 0xffffff });
      this.add(burst, 'chill', { x: e.x, y: e.y, z: e.z, mode: 'face', size: .7, grow: 3.4 * near, life: .28, color: 0xbff0ff });
      for (let i = 0; i < 9 * this.share(e.x, e.z); i++) this.add(burst, 'ice', { x: e.x, y: e.y, z: e.z, vx: spread(7), vy: spread(6), vz: spread(7), drag: 6, mode: 'along', size: .3, sz: 1.8, life: .4, color: pick(COLD) });
    } else if (e.kind === 'loose') {
      this.loose(e, false, mine, k, scene);
    } else if (e.kind === 'volley') {
      const count = e.shots.length;
      for (const shot of e.shots) this.loose({ shot, fighter: e.fighter, x: e.x, y: e.y, z: e.z }, true, mine, k, scene);
      if (!k || !count) return;
      const big = count / PLACES, [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)];
      scene.body(e.fighter)?.jolt(-s, -c, .4 + .6 * big);
      // Everything goes over the driver's head, so the flash stays behind them.
      this.add(burst, 'crack', { x: k.x - s * 1.6, y: k.y + .9, z: k.z - c * 1.6, vx: k.vx, vz: k.vz, mode: 'face', size: (mine ? .8 : 3.2) * (.7 + .5 * big), grow: 1.3, spin: 2, life: .18, color: 0xffc21c });
      for (let i = 0; i < 3; i++) this.add(burst, 'chill', { x: k.x + s * i * 1.1, y: k.y + .9, z: k.z + c * i * 1.1, vx: k.vx + s * 9, vz: k.vz + c * 9, mode: 'along', dir: dir.set(s, 0, c), size: 1.5 + i * .5, grow: 1.9, life: .22 + i * .05, color: [0xffffff, 0x5fd3ff, 0xffc21c][i] });
      if (!mine && count > 2) this.words.show('DHADADAM!', k.x, k.y + 2.9, k.z, .8 + .5 * big, k.vx, k.vz);
    } else if (e.kind === 'thaw' && k) {
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; this.add(burst, 'frost', { x: k.x + Math.sin(a) * 1.8, y: k.y + .3, z: k.z + Math.cos(a) * 1.8, vx: k.vx * .6 + Math.sin(a) * 2, vy: .7, vz: k.vz * .6 + Math.cos(a) * 2, drag: 2, size: .3, grow: 1.6, life: .5, yaw: a, color: 0xdff6ff }); }
    }
  }

  /** The ice bursts where the shot was waiting, and a streak runs from there to where it now flies. */
  private loose(to: Place & { shot: number; fighter: number }, together: boolean, mine: boolean, k: MemeKart | null, scene: HustleScene) {
    const { kit, burst } = this, { spread, pick } = kit, share = this.share(to.x, to.z) * (together ? .6 : 1);
    let from: Item | null = null;
    for (const o of this.queues) for (const i of o.items) if (i.id === to.shot) from = i;
    if (from) {
      const { x, y, z } = from, life = .13;
      for (let i = 0; i < 7 * share; i++) this.add(burst, 'ice', { x, y, z, vx: (k?.vx ?? 0) + spread(6), vy: 1 + spread(4), vz: (k?.vz ?? 0) + spread(6), gravity: 12, mode: 'along', size: .28, sz: 1.7, life: .45, color: pick(COLD) });
      for (let i = 0; i < 4; i++) { const t = i / 4; dir.set(to.x - x, to.y - y, to.z - z); this.add(burst, 'ice', { x: x + dir.x * t, y: y + dir.y * t, z: z + dir.z * t, vx: dir.x / life * .4, vy: dir.y / life * .4, vz: dir.z / life * .4, mode: 'along', dir, size: .3, sz: 3.6, life, color: i % 2 ? 0xffffff : 0xffd21c }); }
    }
    this.add(burst, 'crack', { x: to.x, y: to.y, z: to.z, vx: k?.vx ?? 0, vz: k?.vz ?? 0, mode: 'face', size: (mine ? .9 : 1.6) * (together ? .7 : 1), grow: 1.3, spin: 2, life: .12, color: 0xffd21c });
    if (!together && k) {
      const [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)];
      this.add(burst, 'chill', { x: to.x, y: to.y, z: to.z, vx: k.vx, vz: k.vz, mode: 'along', dir: dir.set(s, 0, c), size: .6, grow: 2.6, life: .2, color: 0xbff0ff });
      scene.body(to.fighter)?.jolt(-s, -c, .35);
    }
  }

  /** What is on screen now, for tests. */
  get stats() {
    let queues = 0, held = 0, pulses = 0;
    for (const o of this.queues) if (o.use >= 0) { queues++; for (const i of o.items) if (i.id >= 0) held++; }
    for (const w of this.pulses) if (w.pulse.mesh.visible) pulses++;
    return { queues, held, lumps: this.lumps.count, pulses, landings: this.marks.mesh.visible ? this.marks.mesh.count : 0 };
  }
  /** Where a held shot is drawn, for tests. */
  drawn(id: number): Place | null { for (const o of this.queues) for (const i of o.items) if (i.id === id) return i; return null; }

  clear() {
    for (const o of this.queues) { this.empty(o); this.kit.wipe(o); }
    for (const w of this.pulses) { w.fighter = -1; w.pulse.hide(); }
    for (const c of this.caught) c.id = -1;
    this.lumps.clear();
    this.marks.begin();
    this.marks.end();
    this.kit.wipe(this.burst);
  }
}
