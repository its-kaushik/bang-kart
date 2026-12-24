/**
 * TEST FIXTURE. A canned recording of display values, played back like a film strip, for previews and tests only.
 * It simulates nothing: there is no fuel rule, no physics and no input here. The game never imports this file.
 */
import type { BoostView } from '../src/client/boost/view';

interface Key extends BoostView { t: number; speed: number }
const key = (t: number, fuel: number, power: number, speed: number, spent = false): Key => ({ t, fuel, power, speed, spent });

/** Seconds, fuel, thrust, metres per second. Cruise, boost, release, boost until dry, let go, recover. */
const STRIP: Key[] = [
  key(0, 1, 0, 22), key(1, 1, 0, 22), key(1.01, 1, 1, 22), key(1.7, .83, 1, 33), key(2.6, .6, 1, 33), key(2.61, .6, 0, 33), key(3.3, .6, 0, 22),
  key(4, .6, 0, 22), key(4.01, .6, 1, 22), key(4.7, .43, 1, 33), key(6.4, 0, 1, 33), key(6.41, 0, 0, 33, true), key(7.1, 0, 0, 22, true),
  key(7.4, 0, 0, 22), key(8.4, .001, 0, 22), key(9.4, .05, 0, 22),
];
export const LENGTH = STRIP.at(-1)!.t;

export function frameAt(t: number): Key {
  const at = Math.min(LENGTH, Math.max(0, t));
  const i = Math.max(1, STRIP.findIndex((k) => k.t >= at));
  const [a, b] = [STRIP[i - 1], STRIP[i]], u = (at - a.t) / (b.t - a.t);
  const mix = (from: number, to: number) => from + (to - from) * u;
  return { t: at, fuel: mix(a.fuel, b.fuel), power: a.power, speed: mix(a.speed, b.speed), spent: a.spent };
}
