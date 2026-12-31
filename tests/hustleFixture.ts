import { CHANCES, STILL, type HeldKind, type HustleNews, type HustleView, type LandingView, type Outcome, type Spot } from '../src/client/hustle/view';
import type { WeaponId } from '../src/shared/combat/config';

/** TEST ONLY. Made-up moments of Ruko Zara and Paisa Double for tests and the preview. The game never imports this, and none of it is balance. */
export interface Pose { x: number; y?: number; z: number; yaw: number; vx: number; vz: number; vy?: number; roll?: number; pitch?: number }
export interface Flyer extends Spot { id: number; kind: HeldKind; yaw: number }
export interface Moment {
  from: number; to: number;
  /** Kart 1 is the player. */
  karts(t: number): Partial<Record<number, Pose>>;
  view(t: number): HustleView;
  /** Shots in the air, which the game draws by itself. */
  flying?(t: number): Flyer[];
  news: { at: number; e: HustleNews }[];
}
export const drive = (x: number, z: number, v: number, t: number, yaw: number, y = 0): Pose => ({ x: x + Math.sin(yaw) * v * t, y, z: z + Math.cos(yaw) * v * t, yaw, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v });
/** Round a circle to the left. */
export const curve = (x: number, z: number, v: number, t: number, yaw: number, turn: number): Pose => { const w = yaw + turn * t, r = v / turn; return { x: x + r * (Math.cos(yaw) - Math.cos(w)), z: z + r * (Math.sin(w) - Math.sin(yaw)), yaw: w, vx: Math.sin(w) * v, vz: Math.cos(w) * v }; };
const EAST = Math.PI / 2, TOTAL = 5;
export const MIXED: readonly HeldKind[] = ['rocket', 'grenade', 'bomb', 'controlUday', 'rocket', 'bomb', 'grenade', 'rocket'];

export interface QueueOptions {
  who?: number; shots?: readonly HeldKind[];
  /** When the first is caught and how long until the next. */
  first?: number; every?: number;
  /** Moments at which one is tapped away. */
  taps?: readonly number[];
  /** When the volley is pressed for. Without it, time runs out. */
  all?: number;
  me?: (t: number) => Pose; other?: (t: number) => Pose;
}
export function queue({ who = 1, shots = MIXED, first = .5, every = .3, taps = [], all, me = (t) => drive(-30, 30, 10, t, EAST), other = (t) => drive(-14, 31, 10, t, EAST) }: QueueOptions = {}): Moment {
  const use = 700, karts = (t: number) => ({ 1: me(t), 2: other(t) }), end = all ?? TOTAL, at = (t: number) => karts(t)[who as 1 | 2];
  const caught = shots.map((kind, i) => ({ id: 800 + i, kind, at: first + i * every })), gone = new Map<number, number>();
  taps.forEach((t) => { const next = caught.find((c) => c.at <= t && !gone.has(c.id)); if (next) gone.set(next.id, t); });
  const held = (t: number) => (t < 0 || t >= end ? [] : caught.filter((c) => t >= c.at && t < (gone.get(c.id) ?? 99)));
  const place = (t: number, i: number): Spot => { const k = at(t), a = i * 2.1 + .6; return { x: k.x + Math.sin(a) * 4.6, y: (k.y ?? 0) + 1.2 + (shots[i] === 'bomb' ? 3 : .4), z: k.z + Math.cos(a) * 4.6 }; };
  const nose = (t: number): Spot => { const k = at(t); return { x: k.x + Math.sin(k.yaw) * 1.8, y: (k.y ?? 0) + .8, z: k.z + Math.cos(k.yaw) * 1.8 }; };
  const last = held(end - .001);
  const news: Moment['news'] = [{ at: 0, e: { kind: 'freeze', use, fighter: who, radius: 6 } },
    ...caught.map((c, i) => ({ at: c.at, e: { kind: 'catch' as const, use, fighter: who, shot: c.id, count: held(c.at + .001).length, ...place(c.at, i) } })),
    ...[...gone].map(([shot, t]) => ({ at: t, e: { kind: 'loose' as const, use, fighter: who, shot, ...nose(t) } })),
    { at: end, e: last.length ? { kind: 'volley', use, fighter: who, shots: last.map((c) => c.id), auto: all === undefined, ...nose(end) } : { kind: 'thaw', use, fighter: who } }];
  /** Everything let go, fanned out from the nose. */
  const loose = (t: number) => [...[...gone].map(([id, from]) => ({ id, from, turn: 0 })), ...last.map((c, i) => ({ id: c.id, from: end, turn: last.length > 1 ? (i / (last.length - 1) - .5) * .42 : 0 }))].filter((o) => t >= o.from && t < o.from + 1.2).map((o) => ({ ...o, kind: caught.find((c) => c.id === o.id)!.kind }));
  const drops = { rocket: 0, controlUday: 0, grenade: 5, bomb: 5 } as const;
  const path = (o: ReturnType<typeof loose>[number], age: number): Spot & { yaw: number } => { const n = nose(o.from), k = at(o.from), yaw = k.yaw + o.turn, v = o.kind === 'rocket' ? 32 : 22, up = drops[o.kind]; return { x: n.x + Math.sin(yaw) * v * age, y: Math.max(.2, n.y + up * age * (up ? 1 : 0) - (up ? 6.5 * age * age : 0)), z: n.z + Math.cos(yaw) * v * age, yaw }; };
  return {
    from: -.4, to: end + 1.5, karts, news,
    view: (t) => {
      const landings: LandingView[] = loose(t).filter((o) => o.kind === 'bomb').map((o) => { const p = path(o, .95); return { id: o.id, x: p.x, y: 0, z: p.z, yaw: 0, radius: 4, left: Math.max(0, .95 - (t - o.from)) }; }).filter((l) => l.left > 0);
      if (t < 0 || t >= end) return { ...STILL, landings };
      return { ...STILL, landings, queues: [{ id: use, fighter: who, left: TOTAL - t, total: TOTAL, radius: 6, shots: held(t), most: 8, held: all !== undefined && t > all - .25 ? t - all + .25 : null, needs: .25 }] };
    },
    flying: (t) => [
      // On their way in, from whichever side they are caught on.
      ...caught.flatMap((c, i) => { if (t >= c.at || t < c.at - .7) return []; const p = place(c.at, i), k = at(c.at), away = (c.at - t) * 18, a = Math.atan2(p.x - k.x, p.z - k.z); return [{ id: c.id, kind: c.kind, x: p.x + (c.kind === 'bomb' ? 0 : Math.sin(a) * away), y: p.y + (c.kind === 'bomb' ? away : 0), z: p.z + (c.kind === 'bomb' ? 0 : Math.cos(a) * away), yaw: a + Math.PI }]; }),
      ...loose(t).filter((o) => o.kind !== 'bomb' || t < o.from + .95).map((o) => ({ id: o.id, kind: o.kind, ...path(o, t - o.from) })),
    ],
  };
}

export interface StakeOptions {
  who?: number; weapon?: WeaponId;
  /** How it ends. `bank` is a tap, and `early` lets go in the middle. */
  how?: Outcome | 'bank' | 'early' | 'none';
  /** When the crate is taken and when the hold begins. */
  crate?: number; press?: number;
  me?: (t: number) => Pose; other?: (t: number) => Pose;
}
export function stake({ who = 1, weapon = 'rocket', how = 'jackpot', crate = 1, press = 2, me = (t) => drive(-34, 30, 7, t, EAST), other = (t) => drive(-20, 31, 7, t, EAST) }: StakeOptions = {}): Moment {
  const id = 900, asked = CHANCES.some((c) => c.outcome === how), end = how === 'none' ? 99 : press + (asked ? 5 : how === 'early' ? 2.5 : .1), copies = how === 'jackpot' ? 4 : how === 'scammed' || how === 'bankrupt' ? 0 : 2;
  const news: Moment['news'] = [{ at: 0, e: { kind: 'invest', id, fighter: who } }, { at: crate, e: { kind: 'double', id, fighter: who, weapon } }];
  if (how !== 'none') news.push({ at: end, e: asked ? { kind: 'result', id, fighter: who, outcome: how as Outcome, weapon } : { kind: 'bank', id, fighter: who } });
  const dead = (t: number) => how === 'bankrupt' && t >= end;
  return {
    from: -.4, to: how === 'none' ? 4 : end + 2.2, news,
    karts: (t) => ({ ...(who === 1 && dead(t) ? {} : { 1: me(t) }), ...(who === 2 && dead(t) ? {} : { 2: other(t) }) }),
    view: (t) => {
      if (t < 0) return STILL;
      if (t >= end) return copies ? { ...STILL, copies: [{ fighter: who, weapon, left: copies }] } : STILL;
      const held = how === 'none' ? 0 : Math.max(0, t - press);
      return { ...STILL, stakes: [{ id, fighter: who, stage: t < crate ? 'armed' : held > .2 ? 'risk' : 'offer', weapon: t < crate ? null : weapon, held, needs: 5 }] };
    },
  };
}
