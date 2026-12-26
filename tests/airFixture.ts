/**
 * TEST FIXTURE. Canned jumps, played back like a film strip, for previews and tests only. The curves are written down,
 * not simulated: there is no input, no collision and no jump rule. The game never imports it.
 */
import type { AirRules, Flip } from '../src/client/air/view';
import type { Pose } from './ramFixture';

const G = 22, V = 8.1, EAST = Math.PI / 2;
/** Seconds into the jump at which the second action comes, and how long a flip takes. */
export const SECOND = .2, FLIP = .45;
const DOUBLE = .32;
export type AirKind = 'jump' | 'double' | Flip | 'drop' | 'kerb' | 'early' | 'refused';
const FLIPS: Partial<Record<AirKind, Flip>> = { front: 'front', back: 'back', left: 'left', right: 'right', early: 'right' };
/** Sideways push of a barrel roll and forward push of the other two, in m/s. East is ahead, so left is north. */
const PUSH: Record<Flip, [ahead: number, side: number]> = { front: [4, 0], back: [-5, 0], left: [0, 5], right: [0, -5] };

// `early` is a flip so late that the ground arrives in the middle of the turn.
export interface AirFrame { pose: Pose; rules: AirRules }
const heightAt = (kind: AirKind, t: number) => {
  if (kind === 'drop') return { y: 4.5 - G / 2 * t * t, rise: -G * t };
  if (kind === 'kerb') return { y: .12 - G / 2 * t * t, rise: -G * t };
  const at = DOUBLE;
  if (kind === 'double' && t > at) {
    const from = V * at - G / 2 * at * at, s = t - at;
    return { y: from + V * s - G / 2 * s * s, rise: V - G * s };
  }
  // A flip keeps a little lift, so that a whole turn fits.
  if (kind in FLIPS && kind !== 'early' && t > SECOND) {
    const s = t - SECOND;
    return { y: V * SECOND - G / 2 * SECOND ** 2 + 5 * s - G / 2 * s * s, rise: 5 - G * s };
  }
  return { y: V * t - G / 2 * t * t, rise: V - G * t };
};
/** When the wheels are back on the ground. */
export const landsAt = (kind: AirKind) => {
  let t = .02;
  while (heightAt(kind, t).y > 0) t += 1 / 960;
  return t;
};
const landings = new Map<AirKind, number>();

/** Leaves the ground at 0, driving east at `speed`. */
export function airAt(kind: AirKind, t: number, speed = 18): AirFrame {
  if (!landings.has(kind)) landings.set(kind, landsAt(kind));
  const end = landings.get(kind)!, up = t >= 0 && t < end, at = kind === 'early' ? .5 : kind === 'double' ? DOUBLE : SECOND;
  const { y, rise } = up ? heightAt(kind, t) : { y: kind === 'drop' && t < 0 ? 4.5 : 0, rise: 0 };
  const flip = FLIPS[kind] ?? null, since = t - at, second = up && since >= 0 && kind !== 'jump' && kind !== 'drop' && kind !== 'kerb';
  const turning = second && !!flip && since < FLIP, [ahead, side] = flip ? PUSH[flip] : [0, 0], pushed = flip ? Math.min(Math.max(0, since), Math.max(0, end - at)) : 0;
  // A refused action: guessed by the page for a tenth of a second, then taken back by the server.
  const spare = kind === 'refused' ? !(since >= 0 && since < .1) : !second;
  return {
    pose: { x: speed * t + ahead * pushed, y, z: 31 - side * pushed, yaw: EAST, vx: speed + (second ? ahead : 0), vz: second ? -side : 0, air: Number(up) },
    rules: { up, rise, spare, flip: turning || (kind === 'refused' && up && !spare) ? flip ?? 'front' : null, turn: turning ? since / FLIP : 0, seconds: FLIP },
  };
}
