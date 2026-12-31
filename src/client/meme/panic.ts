import { clamp, lerp } from '../../shared/math';

/**
 * How frightening a parcel is with this many seconds left. Everything seen and heard comes from here, and so from the
 * one deadline the rules set. Pure, so every screen shows the same.
 */

export type Stage = 0 | 1 | 2 | 3;
/** Seconds left at which each stage ends. */
const ENDS = [5, 3, 1] as const;
export const stageOf = (left: number): Stage => (left > ENDS[0] ? 0 : left > ENDS[1] ? 1 : left > ENDS[2] ? 2 : 3);

/** Yellow, orange, red, and a hotter red for the last second. */
export const HUES = [0xffd21c, 0xff8a14, 0xff3322, 0xff1f3d] as const;

const SIZES: readonly (readonly [left: number, size: number])[] = [[5, 1], [3, 1.3], [1, 1.62], [0, 1.95]];
/** Size of the bomb, where 1 is freshly stuck. It never shrinks. */
export function swell(left: number) {
  for (let i = 1; i < SIZES.length; i++) {
    const [to, big] = SIZES[i], [from, small] = SIZES[i - 1];
    if (left > to) return lerp(small, big, clamp((from - left) / (from - to), 0, 1));
  }
  return SIZES[SIZES.length - 1][1];
}

/** Seconds from one tick to the next. */
const gap = (left: number) => (left > 5 ? 1 : left > 3 ? .5 : left > 1 ? lerp(.2, .34, (left - 1) / 2) : .125);
/** Seconds left at every tick, counted back from the bang, so a late arrival is in step at once. */
const BEATS: readonly number[] = (() => {
  const out: number[] = [];
  for (let t = .125; t < 30; t += gap(t + 1e-6)) out.push(t);
  return out;
})();
/** The tick passed on the way from `from` to `to` seconds left, or null. After a stall only the last one counts. */
export function beatBetween(from: number, to: number): number | null {
  for (const b of BEATS) if (b >= to) return b < from ? b : null;
  return null;
}
/** 1 on a tick, fading to 0 before the next. For the bomb's own twitch. */
export function twitch(left: number) {
  const next = BEATS.find((b) => b >= left);
  if (next === undefined) return 0;
  return clamp(1 - (next - left) / Math.min(.3, gap(next) * .8), 0, 1);
}

/** Most pulses of light in a second. Three or more could harm people with photosensitive epilepsy. */
export const PULSE_HZ = 2;
/** Slow swell of the warning light, 0 to 1. A sine, never a flash. */
export const pulse = (left: number, calm: boolean) => (calm ? 1 : .5 + .5 * Math.cos(left * Math.PI * 2 * PULSE_HZ));

/** What the display says. */
export const digits = (left: number) => (left <= 0 ? '0.0' : (Math.ceil(left * 10 - 1e-6) / 10).toFixed(1));
