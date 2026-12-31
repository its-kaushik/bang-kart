import { CALM, type BrawlNews, type BrawlView, type Spot } from '../src/client/brawl/view';

/** TEST ONLY. Made-up moments of Delhi Traffic Police and Maaro Mujhe Maaro for tests and the preview. The game never imports this, and none of it is balance. */
export interface Pose { x: number; y?: number; z: number; yaw: number; vx: number; vz: number; vy?: number }
export interface Moment { from: number; to: number; /** Kart 1 is the player. */ karts(t: number): Partial<Record<number, Pose>>; view(t: number): BrawlView; news: { at: number; e: BrawlNews }[] }
export const drive = (x: number, z: number, v: number, t: number, yaw: number, y = 0): Pose => ({ x: x + Math.sin(yaw) * v * t, y, z: z + Math.cos(yaw) * v * t, yaw, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v });
const EAST = Math.PI / 2, HOOK = .32, ROPE = 7;

export interface TowOptions {
  /** Who holds the cable: 1 is the player. */
  owner?: 1 | 2; x?: number; z?: number; y?: number; v?: number;
  /** 1 swings to the left, -1 to the right, 0 only drags. */
  way?: 1 | -1 | 0;
  /** How it ends, and when. */
  how?: 'fling' | 'letgo' | 'snap'; end?: number; third?: boolean; to?: number;
}
/** A hook, a swing and an end. */
export function tow({ owner = 1, x = -26, z = 30, y = 0, v = 7, way = 1, how = 'fling', end = 2.2, third = true, to = end + 1.2 }: TowOptions = {}): Moment {
  const other = owner === 1 ? 2 : 1, top = way ? 2.7 : 0;
  // Straight ahead to begin with, then round and round, faster and faster.
  const turn = (t: number) => (t < .4 ? 0 : way * top * (t - .4 - .5 * (1 - Math.exp(-(t - .4) / .5)))), spin = (t: number) => (t < .4 ? 0 : way * top * (1 - Math.exp(-(t - .4) / .5)));
  const reel = (t: number) => ROPE + 4 * Math.max(0, 1 - Math.max(0, t) / .5) ** 2;
  const holder = (t: number) => drive(x, z, v, t, EAST, y);
  const caught = (t: number): Pose => {
    const o = holder(t), w = EAST + turn(t), r = reel(t), s = spin(t) * r;
    return { x: o.x + Math.sin(w) * r, y, z: o.z + Math.cos(w) * r, yaw: EAST + turn(t) * .5, vx: o.vx + Math.cos(w) * s, vz: o.vz - Math.sin(w) * s };
  };
  const last = caught(end), flat = Math.hypot(last.vx, last.vz) || 1, out = Math.max(16, Math.min(30, flat)), vx = last.vx / flat * out, vz = last.vz / flat * out;
  const target = (t: number): Pose => {
    if (t < end || how !== 'fling') return t < end ? caught(t) : { ...last, x: last.x + last.vx * (1 - Math.exp(-(t - end) * 2)) / 2, z: last.z + last.vz * (1 - Math.exp(-(t - end) * 2)) / 2 };
    const u = Math.min(t - end, .42), slow = Math.max(0, t - end - .42);
    return { ...last, x: last.x + vx * u + vx * .1 * slow, y: y + Math.max(0, 3 * u - 5 * u * u), z: last.z + vz * u + vz * .1 * slow, vx, vz };
  };
  const mark = { x: last.x + vx * .42 + vx / out * 1.6, y, z: last.z + vz * .42 + vz / out * 1.6 };
  return {
    from: -HOOK - .2, to,
    karts: (t) => ({ [owner]: holder(t), [other]: target(t), ...(third ? { 3: { ...mark, x: mark.x + Math.max(0, t - end - .42) * vx * .5, z: mark.z + Math.max(0, t - end - .42) * vz * .5, yaw: 1, vx: 0, vz: 0 } } : {}) }) as Moment['karts'] extends (t: number) => infer R ? R : never,
    view: (t) => {
      if (t < -HOOK) return CALM;
      if (t < 0) {
        const o = holder(-HOOK), c = caught(0), s = (t + HOOK) / HOOK, hv = { vx: (c.x - o.x) / HOOK, vy: 0, vz: (c.z - o.z) / HOOK };
        return { ...CALM, hooks: [{ id: 5, owner, x: o.x + (c.x - o.x) * s, y: y + .9, z: o.z + (c.z - o.z) * s, ...hv }] };
      }
      if (t < end) {
        const c = caught(t), swing = spin(t) * reel(t), speed = Math.hypot(c.vx, c.vz) || 1, power = Math.min(1, Math.abs(swing) / 19), far = 9 + 8 * power;
        const path: Spot[] = Array.from({ length: 12 }, (_, i) => ({ x: c.x + c.vx / speed * i / 11 * far, y: y + .5 * Math.sin(i / 11 * 3), z: c.z + c.vz / speed * i / 11 * far }));
        return { ...CALM, tows: [{ id: 5, owner, target: other, left: 4 - t, total: 4, tension: Math.min(1, .25 + power * .8), swing }], launch: owner === 1 ? { path, power, blocked: way === 0 } : null };
      }
      return how === 'fling' && t < end + .42 ? { ...CALM, flung: [{ id: 5, fighter: other, by: owner, left: .7 - (t - end), total: .7 }] } : CALM;
    },
    news: [
      { at: -HOOK, e: { kind: 'shoot', id: 5, fighter: owner } }, { at: 0, e: { kind: 'latch', id: 5, owner, target: other, x: caught(0).x - 1, y: y + .8, z: caught(0).z } },
      ...(how === 'fling' ? [{ at: end, e: { kind: 'fling', id: 5, owner, target: other, x: last.x, y: y + .8, z: last.z, vx, vy: 3, vz } }, ...(third ? [{ at: end + .42, e: { kind: 'crash', id: 5, by: owner, thrown: other, target: 3, x: (mark.x + target(end + .42).x) / 2, y: y + .9, z: (mark.z + target(end + .42).z) / 2 } }] : [])] : [{ at: end, e: { kind: how, id: 5, owner, target: other } }]) as Moment['news'],
    ],
  };
}

export function miss(refused = false): Moment {
  const me = (t: number) => drive(-26, 30, 8, t, EAST), end = .42;
  return {
    from: -.2, to: 1.3, karts: (t) => ({ 1: me(t), 2: drive(-8, refused ? 30 : 34, 8, t, EAST) }),
    view: (t) => (t < 0 || t >= end ? CALM : { ...CALM, hooks: [{ id: 6, owner: 1, x: -25 + 42 * t, y: .9, z: 30, vx: 42, vy: 0, vz: 0 }] }),
    news: [{ at: 0, e: { kind: 'shoot', id: 6, fighter: 1 } }, { at: end, e: { kind: 'miss', id: 6, owner: 1, refused, x: -25 + 42 * end, y: .9, z: 30 } }],
  };
}

export interface BankOptions { /** Whose bank it is. */ who?: 1 | 2; hits?: readonly [at: number, amount: number][]; how?: 'burst' | 'blast' | 'fizzle'; end?: number; /** When the second press begins. */ press?: number; v?: number; x?: number; z?: number; y?: number; gap?: number; to?: number }
/** Someone who is hit again and again, and then lets it out. */
export function bank({ who = 1, hits = [[.4, 20], [.7, 15], [1.1, 40], [1.5, 25]], how = 'burst', end = 2, press, v = 6, x = -24, z = 30, y = 0, gap = 12, to = end + 1 }: BankOptions = {}): Moment {
  const level = (t: number) => Math.min(1, hits.reduce((n, [at, much]) => n + (at <= t ? much / 100 : 0), 0));
  const me = (t: number) => drive(x, z, v, t, EAST, y), rival = (t: number) => drive(x + gap, z + (who === 2 ? 0 : how === 'blast' ? 0 : 2), v, t, who === 2 ? EAST + Math.PI * Number(how === 'blast') : EAST, y);
  const steady = (t: number): Pose => (who === 2 && how === 'blast' ? { ...drive(x + gap, z, v, t, EAST, y), yaw: EAST + Math.PI } : rival(t));
  const of = (t: number) => (who === 1 ? me(t) : steady(t));
  const out = (t: number) => { const k = of(t), [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)]; return { from: { x: k.x + s * 1.9, y: y + .75, z: k.z + c * 1.9 }, to: { x: k.x + s * (gap - 1), y: y + .75, z: k.z + c * (gap - 1) } }; };
  const at = of(end), beam = out(end), c = level(end);
  const bang: BrawlNews = how === 'burst' ? { kind: 'burst', id: 7, fighter: who, charge: c, radius: 8, x: at.x, y, z: at.z } : how === 'blast' ? { kind: 'blast', id: 7, fighter: who, charge: c, width: 3, ...beam.from, to: beam.to, hit: true } : { kind: 'fizzle', id: 7, fighter: who, x: at.x, y, z: at.z };
  return {
    from: -.2, to, karts: (t) => ({ 1: me(t), 2: steady(t), 3: drive(x + (who === 2 ? gap : 0) - 2, z - 5, v, t, EAST, y) }),
    view: (t) => {
      if (t < 0 || t >= end) return CALM;
      const held = press !== undefined && t >= press ? t - press : null, { from } = out(t);
      return { ...CALM, sponges: [{ id: 7, fighter: who, left: 4 - t, total: 4, charge: level(t), held, needs: .25 }], beam: who === 1 && held !== null && held >= .25 ? { from, to: { x: from.x + 22, y: from.y, z: from.z }, width: 3 } : null };
    },
    news: [{ at: 0, e: { kind: 'brace', id: 7, fighter: who } }, ...hits.map(([t, amount]) => ({ at: t, e: { kind: 'soak' as const, id: 7, fighter: who, amount, charge: level(t), x: of(t).x + 8, z: of(t).z - 5 } })), { at: end, e: bang }],
  };
}
