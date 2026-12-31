import type { ChappalView, HeldChappal, MemeNews, MemeView, ParcelView } from '../src/client/meme/view';

/** TEST ONLY. Made-up moments of the chappal and the parcel for tests and the preview. The game never imports this, and none of it is balance. */
export interface Pose { x: number; z: number; yaw: number; vx: number; vz: number }
export interface Moment {
  from: number;
  to: number;
  /** Kart 1 is the player. */
  karts(t: number): Partial<Record<number, Pose>>;
  view(t: number): MemeView;
  held?(t: number): HeldChappal | null;
  news: { at: number; e: MemeNews }[];
  /** Karts knocked out at this time. */
  out?: { at: number; ids: number[] };
}
const EAST = Math.PI / 2, HEIGHT = .75;
const drive = (x: number, z: number, v: number, t: number, yaw = EAST): Pose => ({ x: x + Math.sin(yaw) * v * t, z: z + Math.cos(yaw) * v * t, yaw, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v });
const NONE: MemeView = { chappals: [], shots: [], parcels: [] };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface ThrowOptions { level?: number; end?: 'catch' | 'miss' | 'batted' | 'gold'; speed?: number; away?: boolean; fumbled?: boolean }
/** Thrown at 0, turns at 0.5 s where a rival is, and is back at 1 s. */
export function throwAt({ level = 0, end = 'catch', speed = 9, away = false, fumbled = false }: ThrowOptions = {}): Moment {
  const HIT = .5, HOME = 1.02, GRAB = .92, id = 7 + level;
  const me = (t: number) => drive(-24, 30, speed, t, away ? EAST - Math.min(2.4, Math.max(0, t) * 4) * .9 : EAST), rival = (t: number) => drive(-9.5, 31, speed, t);
  const over = end === 'catch' ? GRAB : end === 'batted' ? 1.15 : HOME;
  const spot = rival(HIT), size = Math.min(1.4, 1 + .08 * level), batTo = { x: -18, z: 22 };
  return {
    from: -.6, to: 2.3,
    karts: (t) => ({ 1: me(t), 2: rival(t), ...(end === 'gold' ? { 3: drive(-5, 29, speed, t) } : {}) }),
    held: (t) => (end !== 'catch' && t >= over ? null : { level: end === 'catch' && t >= GRAB ? level + 1 : level, away: t >= 0 && t < over }),
    view: (t) => {
      if (t < 0 || t >= over) return NONE;
      const place = (s: number) => {
        const m = me(s), start = me(0);
        if (s < HIT) return { x: mix(start.x + 1.3, spot.x, s / HIT), z: mix(start.z, spot.z, s / HIT) };
        if (end === 'batted') return { x: mix(spot.x, batTo.x, (s - HIT) / .65), z: mix(spot.z, batTo.z, (s - HIT) / .65) };
        return { x: mix(spot.x, m.x, (s - HIT) / (HOME - HIT)), z: mix(spot.z, m.z, (s - HIT) / (HOME - HIT)) };
      };
      const a = place(t), b = place(t + .01), leg: ChappalView['leg'] = t < HIT ? 'out' : end === 'batted' ? 'batted' : 'back';
      const arrives = leg === 'back' ? HOME - t : null;
      return { ...NONE, chappals: [{ id, thrower: 1, level, leg, x: a.x, y: HEIGHT, z: a.z, vx: (b.x - a.x) * 100, vy: 0, vz: (b.z - a.z) * 100, size, arrives, open: arrives !== null && arrives <= .25 && !fumbled && level < 5, fumbled: fumbled && t > .65 }] };
    },
    news: [
      { at: 0, e: { kind: 'throw', id, fighter: 1, level } },
      ...(end === 'batted' ? [{ at: HIT, e: { kind: 'batted', id, by: 2, level, x: spot.x, y: HEIGHT, z: spot.z, dx: batTo.x - spot.x, dz: batTo.z - spot.z } as MemeNews }]
        : [{ at: HIT, e: { kind: 'slap', id, by: 1, target: 2, level, x: spot.x - .6, y: 1, z: spot.z } as MemeNews }]),
      ...(end === 'catch' ? [{ at: GRAB, e: { kind: 'catch', id, fighter: 1, level: level + 1 } as MemeNews }]
        : end === 'miss' ? [{ at: HOME, e: { kind: 'miss', id, fighter: 1, level, x: me(HOME).x, y: HEIGHT, z: me(HOME).z } as MemeNews }]
          : [{ at: over, e: { kind: 'lost', id, fighter: 1, spent: true, level, x: end === 'gold' ? me(over).x : batTo.x, y: HEIGHT, z: end === 'gold' ? me(over).z : batTo.z } as MemeNews }]),
    ],
  };
}

export interface CarryOptions { left?: number; carrier?: number; /** Seconds it is carried for. */ time?: number; speed?: number }
const parcel = (carrier: number | null, left: number, at: Pose): ParcelView => ({ id: 40, carrier, x: at.x, y: .7, z: at.z, left, radius: 6 });
/** Someone drives along with it, and it goes off when its time is up. */
export function carry({ left = 6, carrier = 1, time = 3, speed = 7 }: CarryOptions = {}): Moment {
  const karts = (t: number) => ({ 1: drive(-24, 30, speed, t), 2: drive(-14, 32, speed, t), 3: drive(-9, 28.5, speed, t) }), end = left <= time;
  const at = karts(left)[carrier as 1];
  return {
    from: 0, to: end ? left + 1.6 : time, karts,
    view: (t) => (t < left ? { ...NONE, parcels: [parcel(carrier, left - t, karts(t)[carrier as 1])] } : NONE),
    news: end ? [{ at: left, e: { kind: 'blast', id: 40, carrier, x: at.x, y: .7, z: at.z, radius: 6 } }] : [],
    out: end ? { at: left, ids: [carrier] } : undefined,
  };
}
/** Fired by the player and stuck to the rival ahead after 0.4 s. */
export function stick(): Moment {
  const karts = (t: number) => ({ 1: drive(-24, 30, 7, t), 2: drive(-12, 30.5, 7, t) }), HIT = .4, a = karts(0)[1], b = karts(HIT)[2];
  return {
    from: -.5, to: 2, karts,
    view: (t) => (t < 0 ? NONE : t < HIT ? { ...NONE, shots: [{ id: 40, owner: 1, x: mix(a.x + 1, b.x, t / HIT), y: .9, z: mix(a.z, b.z, t / HIT), vx: (b.x - a.x) / HIT, vy: 0, vz: 0 }] } : { ...NONE, parcels: [parcel(2, 8 - (t - HIT), karts(t)[2])] }),
    news: [{ at: 0, e: { kind: 'launch', id: 40, fighter: 1 } }, { at: HIT, e: { kind: 'stick', id: 40, by: 1, target: 2 } }],
  };
}
/** Two karts side by side touch at 0 and the bomb changes over. */
export function pass({ to = 2, left = 4 }: { to?: 1 | 2; left?: number } = {}): Moment {
  const gap = (t: number) => 1.9 + Math.abs(t) * 2.4 * (t < 0 ? 1.4 : 1), from = to === 1 ? 2 : 1;
  const karts = (t: number) => ({ 1: drive(-20, 30, 7, t), 2: { ...drive(-18.6, 30, 7, t), z: 30 - gap(t) } });
  return {
    from: -1, to: 1.8, karts,
    view: (t) => ({ ...NONE, parcels: [parcel(t < 0 ? from : to, left - t, karts(t)[(t < 0 ? from : to) as 1])] }),
    news: [{ at: 0, e: { kind: 'pass', id: 40, from, to, n: 1 } }],
  };
}
