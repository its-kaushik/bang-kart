import { GROUNDED, type Aim, type Spot, type UthaNews, type UthaView } from '../src/client/utha/view';

/** TEST ONLY. Made-up moments of Utha Le Re Baba for tests and the preview. The game never imports this, and none of it is balance. */
export interface Pose { x: number; y: number; z: number; yaw: number; vx: number; vy: number; vz: number }
export interface Moment {
  from: number; to: number;
  /** Kart 1 is the player. A kart that is left out has been knocked out. */
  karts(t: number): Partial<Record<number, Pose>>;
  view(t: number): UthaView;
  news: { at: number; e: UthaNews }[];
}
export type Ending = 'slam' | 'fade' | /** The caster is lost while floating, or in the warning. */ 'cancel' | 'interrupt' | /** Locked, but it touched down first. The lift goes on. */ 'abort' | /** Committed just before time runs out. */ 'late';
export interface Options {
  who?: number;
  /** Karts altogether, the player and the caster among them. */
  karts?: number;
  how?: Ending;
  /** When Space is pressed again, or the caster is lost. */
  at?: number;
  /** Where the caster starts, the way everybody drives, and how fast. */
  x?: number; y?: number; z?: number; yaw?: number; speed?: number;
  /** Height of whatever is overhead above the ground. */
  cap?: number;
  aim?: Aim;
  /** The player's place among the lifted: metres to the right of the caster and ahead. */
  seat?: readonly [number, number];
}
export const TOTAL = 4, WARN = .35, FALL = .3;
const PULL = 8.8, RISE = 7.27, HOP = 2 * RISE / PULL;
/** One jump after another on reduced gravity: ordinary landings do not end it. */
const bob = (t: number, late: number, cap: number) => { const s = t - late; if (s <= 0) return { y: 0, vy: 0 }; const u = s % HOP, y = RISE * u - PULL * u * u / 2; return { y: Math.min(y, cap), vy: y > cap ? 0 : RISE - PULL * u }; };
/** Places round the caster: to the right, ahead. */
const SEATS = [[0, 0], [-1, -8.5], [4.2, 4], [-4.6, 5.5], [1.5, 9.5], [6, -2], [-6.2, -2.5], [-2, 10.8]] as const;

export function lift({ who = 1, karts: n = 8, how = 'slam', at = how === 'late' ? 3.9 : 1, x = -30, y = 0, z = 30, yaw = Math.PI / 2, speed = 6, cap = 99, aim, seat }: Options = {}): Moment {
  const use = 500, me = 1, order = [who, ...[1, 2, 3, 4, 5, 6, 7, 8].filter((i) => i !== who)].slice(0, n), riders = order.slice(1);
  const dives = how === 'slam' || how === 'late', off = at + .2, lost = how === 'cancel' ? at : how === 'interrupt' ? at + .2 : Infinity, end = dives ? at + WARN + FALL : how === 'fade' || how === 'abort' ? TOTAL : lost;
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)], top = cap - 2.4;
  const free = (id: number, t: number): Pose => {
    const [side, ahead] = (seat && id === me && who !== me ? seat : SEATS[order.indexOf(id)]), light = bob(Math.min(t, end), id === who ? 0 : .05 + (id % 4) * .07, top), after = t - end;
    // Full weight again from the end on.
    const high = after > 0 ? Math.max(0, light.y + light.vy * after - 11 * after * after) : light.y;
    return { x: x - side * c + s * (ahead + speed * t), y: y + high, z: z + side * s + c * (ahead + speed * t), yaw, vx: s * speed, vy: after > 0 ? (high ? light.vy - 22 * after : 0) : light.vy, vz: c * speed };
  };
  const at0 = free(who, at), mark: Spot = { x: at0.x + s * 4, y, z: at0.z + c * 4 };
  const pose = (id: number, t: number): Pose => {
    const p = free(id, t), down = t - at - WARN;
    if (id !== who || !dives || down <= 0) return p;
    const from = free(who, at + WARN), u = Math.min(1, down / FALL);
    if (down > FALL) return { ...from, x: mark.x, y, z: mark.z, vx: 0, vy: 0, vz: 0 };
    return { ...p, x: from.x + (mark.x - from.x) * u, y: from.y + (mark.y - from.y) * u * u, z: from.z + (mark.z - from.z) * u, vx: (mark.x - from.x) / FALL, vy: (mark.y - from.y) * 2 * u / FALL, vz: (mark.z - from.z) / FALL };
  };
  const spot = (id: number, t: number): Spot => { const p = pose(id, t); return { x: p.x, y: p.y, z: p.z }; };
  const news: Moment['news'] = [{ at: 0, e: { kind: 'lift', use, fighter: who, riders, ...spot(who, 0) } }];
  if (dives || how === 'abort' || how === 'interrupt') news.push({ at, e: { kind: 'lock', use, fighter: who, go: 60 * (at + WARN), ...mark } });
  if (how === 'abort') news.push({ at: off, e: { kind: 'abort', use, fighter: who } });
  if (dives) news.push({ at: end, e: { kind: 'slam', use, fighter: who, direct: false, ...mark } });
  else if (how === 'fade' || how === 'abort') news.push({ at: end, e: { kind: 'fade', use, fighter: who } });
  else news.push({ at: end, e: { kind: 'cancel', use, fighter: who, why: 'ko', riders, ...spot(who, end) } });
  return {
    from: -.4, to: end + 1.6, news,
    karts: (t) => Object.fromEntries(order.filter((id) => id !== who || t < lost).map((id) => [id, pose(id, t)])),
    view: (t) => {
      if (t < 0 || t >= end) return GROUNDED;
      const slam = how !== 'cancel' && how !== 'fade' && t >= at && (how !== 'abort' || t < off) ? { ...mark, left: Math.max(0, at + WARN - t), warn: WARN } : null, p = pose(who, t);
      return { lifts: [{ id: use, fighter: who, left: Math.max(0, TOTAL - t), total: TOTAL, riders: t < TOTAL ? riders : [], slam,
        mark: who === me && !slam ? { x: p.x + s * 4, y, z: p.z + c * 4, aim: aim ?? (p.y - y >= .6 ? 'ready' : 'low') } : null }] };
    },
  };
}
/** Everybody's own at once, which is the most there can be. */
export function crowd(options: Options = {}): Moment {
  const all = [1, 2, 3, 4, 5, 6, 7, 8].map((who) => lift({ ...options, who, how: 'slam', at: 1 + who * .12 })), first = lift({ ...options, how: 'fade' });
  return { from: -.4, to: 5, karts: first.karts, view: (t) => ({ lifts: all.flatMap((m, i) => m.view(t).lifts.map((l) => ({ ...l, id: 500 + i }))) }), news: all.flatMap((m, i) => m.news.map((n) => ({ ...n, e: { ...n.e, use: 500 + i } }))) };
}
