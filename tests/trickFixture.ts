import { topAt, type MapView } from '../src/client/tricks/ground';
import { fromLane, QUIET, type AimNow, type AimRules, type BombView, type Lane, type MarkView, type Spot, type StrikeView, type TrickNews, type TrickView } from '../src/client/tricks/view';
import type { ArenaMap } from '../src/shared/map';

/** TEST ONLY. Made-up moments of Control Uday and the Airstrike for tests and the preview. The game never imports this, and none of it is balance. */
export interface Pose { x: number; y?: number; z: number; yaw: number; vx: number; vz: number }
export interface Moment {
  from: number;
  to: number;
  /** Kart 1 is the player. */
  karts(t: number): Partial<Record<number, Pose>>;
  view(t: number): TrickView;
  /** Aiming is open. */
  aim?(t: number): AimNow | null;
  /** Where the hand moves the target, or null for where it starts. */
  hand?(t: number): { x: number; z: number } | null;
  news: { at: number; e: TrickNews }[];
  out?: { at: number; ids: number[] };
}
export const drive = (x: number, z: number, v: number, t: number, yaw: number, y = 0): Pose => ({ x: x + Math.sin(yaw) * v * t, y, z: z + Math.cos(yaw) * v * t, yaw, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v });
const BOMBS = 8, FALL = 40, FIRST = 2, RUN = 1.5;
export const legalOn = (m: ArenaMap) => (x: number, z: number) => (m.relief ? (x / (m.halfX - .5)) ** 2 + (z / (m.halfZ - .5)) ** 2 <= 1 : Math.abs(x) < m.halfX - .5 && Math.abs(z) < m.halfZ - .5);
export const laneAt = (x: number, z: number, yaw: number): Lane => ({ x, z, yaw, long: 35, wide: 8, reach: 4 });
export function spotsOf(map: MapView, lane: Lane, legal: (x: number, z: number) => boolean): (Spot & { n: number })[] {
  return Array.from({ length: BOMBS }, (_, n) => ({ n, ...fromLane(lane, (n / (BOMBS - 1) - .5) * lane.long, 0) })).filter((o) => legal(o.x, o.z)).map((o) => ({ ...o, y: topAt(map, o.x, o.z) }));
}

/** One strike, `age` seconds after it was accepted. */
export function strikeAt(map: ArenaMap, lane: Lane, age: number, id = 100, caller = 1, turned?: { n: number; at: number; to: Spot }): { strike: StrikeView; bombs: BombView[] } {
  const drop = map.relief ? 26 : 12, bombs: BombView[] = [], marks: MarkView[] = [];
  for (const s of spotsOf(map, lane, legalOn(map))) {
    const go = FIRST + s.n * RUN / (BOMBS - 1), left = go + (drop - s.y) / FALL - age;
    if (turned?.n === s.n && age >= turned.at) {
      const share = (age - turned.at) / .8;
      if (share < 1) {
        const y = Math.max(1, drop - (turned.at - go) * FALL);
        marks.push({ ...turned.to, n: s.n, left: .8 - share * .8, turned: true });
        bombs.push({ id: id + 1 + s.n, strike: id, n: s.n, x: s.x + (turned.to.x - s.x) * share, y: y + (turned.to.y - y) * share + 9 * share * (1 - share), z: s.z + (turned.to.z - s.z) * share, vx: (turned.to.x - s.x) / .8, vy: 9 * (1 - 2 * share), vz: (turned.to.z - s.z) / .8, turned: true });
      }
      continue;
    }
    if (left > 0) marks.push({ ...s, left, turned: false });
    if (age >= go && left > 0) bombs.push({ id: id + 1 + s.n, strike: id, n: s.n, x: s.x, y: drop - (age - go) * FALL, z: s.z, vx: 0, vy: -FALL, vz: 0, turned: false });
  }
  return { strike: { id, caller, lane, age, first: FIRST, last: FIRST + RUN, drop, marks }, bombs };
}

export interface StrikeOptions { x: number; z: number; yaw: number; caller?: number; me: (t: number) => Pose; rivals?: (t: number) => Partial<Record<number, Pose>>; turned?: { n: number; at: number; to: Spot }; danger?: boolean }
export function strike(map: ArenaMap, o: StrikeOptions): Moment {
  const lane = laneAt(o.x, o.z, o.yaw), legal = legalOn(map), first = strikeAt(map, lane, 0), booms = first.strike.marks.map((m) => ({ at: o.turned?.n === m.n ? o.turned.at + .8 : m.left, e: { kind: 'boom' as const, id: 101 + m.n, ...(o.turned?.n === m.n ? o.turned.to : { x: m.x, y: m.y + .3, z: m.z }), radius: 4 } }));
  return {
    from: -.1, to: 5, karts: (t) => ({ 1: o.me(t), ...o.rivals?.(t) }),
    view: (t) => {
      if (t < 0 || t > 4.6) return QUIET;
      const { strike, bombs } = strikeAt(map, lane, t, 100, o.caller ?? 1, o.turned), k = o.me(t);
      const near = strike.marks.filter((m) => legal(m.x, m.z) && Math.hypot(m.x - k.x, m.z - k.z) < 5.2).sort((a, b) => a.left - b.left)[0];
      return { ...QUIET, strikes: [strike], bombs, threat: near && o.danger !== false ? { strike: 100, left: near.left } : null };
    },
    news: [{ at: 0, e: { kind: 'call', id: 100, caller: o.caller ?? 1 } }, ...booms, ...(o.turned ? [{ at: o.turned.at, e: { kind: 'turn' as const, id: 101 + o.turned.n, bomb: true, by: 1, ...first.strike.marks.find((m) => m.n === o.turned!.n)! } }] : [])] as Moment['news'],
  };
}

/** Kart 1 is hit at 0, or hits kart 2. `spots` are its fake crates. The first pops at `popAt`. */
export function daze({ victim = 1, me, rival, spots = [], popAt, left = 4, to = 4.6 }: { victim?: 1 | 2; me: (t: number) => Pose; rival: (t: number) => Pose; spots?: Spot[]; popAt?: number; left?: number; to?: number }): Moment {
  const FLY = .35, karts = (t: number) => ({ 1: me(t), 2: rival(t) }), by = victim === 1 ? 2 : 1, a = karts(-FLY)[by], b = karts(0)[victim];
  const y = (a.y ?? 0) + .8, v = { x: (b.x - a.x) / FLY, z: (b.z - a.z) / FLY };
  return {
    from: -FLY - .15, to, karts,
    view: (t) => ({
      ...QUIET,
      shots: t >= -FLY && t < 0 ? [{ id: 9, owner: by, x: b.x + v.x * t, y, z: b.z + v.z * t, vx: v.x, vy: 0, vz: v.z }] : [],
      dazes: t >= 0 && t < left ? [{ id: 9, fighter: victim, left: left - t, total: 4 }] : [],
      decoys: victim === 1 && t >= 0 && t < left ? spots.map((s, n) => ({ ...s, daze: 9, n })).filter((d) => !(d.n === 0 && popAt !== undefined && t >= popAt)) : [],
    }),
    news: [{ at: -FLY, e: { kind: 'shoot', id: 9, fighter: by } }, { at: 0, e: { kind: 'daze', id: 9, by, target: victim, x: b.x, y, z: b.z } }, ...(popAt !== undefined ? [{ at: popAt, e: { kind: 'pop' as const, id: 9, n: 0, fighter: 1, ...spots[0] } }] : [])],
  };
}

export function aiming(me: (t: number) => Pose, hand: (t: number) => { x: number; z: number } | null, rivals?: (t: number) => Partial<Record<number, Pose>>, time = 3): Moment {
  const yaw = me(0).yaw;
  return { from: -.3, to: time + .6, karts: (t) => ({ 1: me(t), ...rivals?.(t) }), view: () => QUIET, aim: (t) => (t >= 0 && t < time ? { yaw, left: 5 - t, total: 5 } : null), hand, news: [] };
}

/** Stands in for the rules while aiming. `now` is set by the test. */
export function fakeRules(map: ArenaMap, kart: () => { x: number; z: number }): AimRules & { state: AimNow | null } {
  const legal = legalOn(map), pull = (x: number, z: number) => { let s = 1; while (s > 0 && !legal(x * s, z * s)) s -= .005; return { x: x * s, z: z * s }; };
  return {
    state: null,
    now() { return this.state; },
    start: (yaw) => pull(kart().x + Math.sin(yaw) * 12, kart().z + Math.cos(yaw) * 12),
    legal, pull,
    plan: (x, z, yaw) => { const lane = laneAt(x, z, yaw); return { lane, spots: spotsOf(map, lane, legal) }; },
  };
}
