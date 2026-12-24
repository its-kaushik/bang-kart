import { clamp, lerp } from '../../shared/math';

export type V3 = [number, number, number];

/** 0 before `a`, 1 after `b`, straight in between. */
export const line = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
/** Like `line`, with a soft start and stop. */
export const ramp = (t: number, a: number, b: number) => { const w = line(t, a, b); return w * w * (3 - 2 * w); };
/** 1 between the two ramps, 0 outside. */
export const hold = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) * (1 - ramp(t, c, d));
/** 0 to 1, passing 1 and coming back. */
export const pop = (t: number, a: number, b: number) => {
  const w = line(t, a, b) - 1;
  return 1 + 2.9 * w ** 3 + 1.9 * w ** 2;
};
/** One smooth hump between `a` and `b`. */
export const hump = (t: number, a: number, b: number) => Math.sin(line(t, a, b) * Math.PI);
/** A swing that starts at `a` and dies away over `length`. */
export const wobble = (t: number, a: number, length: number, swings: number) => {
  const w = (t - a) / length;
  return w <= 0 || w >= 1 ? 0 : Math.sin(w * Math.PI * 2 * swings) * (1 - w) ** 2;
};
export const mix = (a: V3, b: V3, w: number): V3 => [lerp(a[0], b[0], w), lerp(a[1], b[1], w), lerp(a[2], b[2], w)];

/** The same random number from 0 to 1 every time for one `i` and `k`, so a replay is identical. */
export const chance = (i: number, k = 0) => {
  const s = Math.sin(i * 127.1 + k * 311.7 + 17.3) * 43758.5453;
  return s - Math.floor(s);
};
export const spread = (i: number, k: number, n: number) => (chance(i, k) - 0.5) * 2 * n;
