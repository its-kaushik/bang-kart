/**
 * TEST FIXTURE. A canned drift round the corner of Depot 07 and a few canned pads, played back like a film strip, for
 * previews and tests only. It simulates nothing: no physics, no charge rule and no fuel rule. The game never imports it.
 */
import type { DriftView, Tier } from '../src/client/drift/view';
import type { PadView } from '../src/client/pads/view';

/** Seconds of sliding to each tier and seconds of free boost, copied from PHASE_3B.md. */
const REACH = [0.6, 1.2, 2] as const, BURST = [0, 0.5, 1, 1.8] as const;
const SPEED = 14.5, FAST = 30, BEND = { x: 24, z: 13, r: 20 }, SLIP = 0.62;
const smooth = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

export interface Frame { x: number; y: number; z: number; yaw: number; vx: number; vz: number; drift: DriftView; power: number; handbrake: boolean; steer: number }

/** The slide starts at 0. `release` is when Shift is let go, and `side` moves the whole line outwards. */
export function frameAt(t: number, release = Infinity, side = 0): Frame {
  const held = Math.min(t, release), earned = REACH.filter((r) => held >= r).length as Tier;
  const after = t - release, long = BURST[earned], pushing = after >= 0 && after < long;
  // Distance along: a straight, a quarter circle, then a straight.
  const gain = Math.min(Math.max(0, after), long);
  const d = SPEED * t + (FAST - SPEED) * (gain - 0.5 * (1 - Math.exp(-gain / 0.5)));
  const speed = after > 0 ? SPEED + (FAST - SPEED) * (1 - Math.exp(-gain / 0.5)) : SPEED;
  const r = BEND.r + side, bend = Math.PI / 2 * r, a = Math.min(Math.PI / 2, Math.max(0, d / r));
  const heading = Math.PI / 2 + a, past = Math.max(0, d - bend), before = Math.min(0, d);
  const x = BEND.x + Math.sin(a) * r + before, z = BEND.z + Math.cos(a) * r - past;
  const slip = SLIP * smooth(t / 0.22) * (1 - smooth(after / 0.3));
  const sliding = t >= 0 && t < release;
  const next = earned === 3 ? 1 : (held - (earned ? REACH[earned - 1] : 0)) / (REACH[earned] - (earned ? REACH[earned - 1] : 0));
  return {
    x, y: 0, z, yaw: heading + slip, vx: Math.sin(heading) * speed, vz: Math.cos(heading) * speed, handbrake: sliding, steer: a < Math.PI / 2 && t > 0 && after < 0 ? -1 : 0,
    power: Number(pushing), drift: { sliding, tier: sliding ? earned : 0, toNext: sliding ? next : 0, burst: pushing ? earned : 0, firing: pushing, left: pushing ? 1 - after / long : 0 },
  };
}

/** One small and one large pad on the north lane, both with the same charge. */
export const pads = (charge: number): PadView[] => [
  { id: 0, size: 'small', x: -8, y: 0, z: 31, charge }, { id: 1, size: 'large', x: 2, y: 0, z: 31, charge },
];
