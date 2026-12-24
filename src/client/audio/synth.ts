/** Small sound-making toolkit. Pure maths with no browser audio in it, so it can be tested directly. */

export const RATE = 44100;
const TAU = Math.PI * 2;

/** Repeatable noise source, so every player hears the same sounds. */
export function random(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const noise = (seed: number) => {
  const r = random(seed);
  return () => r() * 2 - 1;
};

/** Oscillator whose pitch may change on every sample. */
export function osc(shape: 'sine' | 'square' | 'saw' | 'tri' = 'sine') {
  let p = 0;
  return (hz: number) => {
    p = (p + hz / RATE) % 1;
    if (shape === 'sine') return Math.sin(TAU * p);
    if (shape === 'square') return p < 0.5 ? 1 : -1;
    return shape === 'saw' ? 2 * p - 1 : 4 * Math.abs(p - 0.5) - 1;
  };
}

/** Resonant filter. A higher `q` rings more. */
export function filter(kind: 'low' | 'band' | 'high', q = 0.7) {
  let low = 0;
  let band = 0;
  return (x: number, hz: number) => {
    const g = Math.tan((Math.PI * Math.min(hz, RATE * 0.45)) / RATE);
    const k = 1 / q;
    const high = (x - (k + g) * band - low) / (1 + g * (g + k));
    const b = g * high + band;
    band = g * high + b;
    const l = g * b + low;
    low = g * b + l;
    return kind === 'low' ? l : kind === 'band' ? b * k : high;
  };
}

/** Fast rise, then a natural fall. `fall` is the time to drop by about two thirds. */
export const hit = (t: number, fall: number, rise = 0.002) => (t < 0 ? 0 : Math.min(1, t / rise) * Math.exp(-t / fall));
/** Slides from one pitch to another, evenly to the ear. */
export const slide = (from: number, to: number, t: number, time: number) => from * (to / from) ** Math.min(1, Math.max(0, t / time));
export const drive = (x: number, amount: number) => Math.tanh(x * amount);

/** Scales to a peak of 0.9 around zero. */
export function normalise(out: Float32Array<ArrayBuffer>) {
  let sum = 0;
  for (const v of out) sum += v;
  const mean = sum / out.length;
  let peak = 1e-9;
  for (let i = 0; i < out.length; i++) {
    out[i] -= mean;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] *= 0.9 / peak;
  return out;
}

type Sample = (t: number) => number;

/** One sound from start to end, faded so it never clicks. */
export function render(seconds: number, make: () => Sample) {
  const out = new Float32Array(Math.round(seconds * RATE));
  const f = make();
  for (let i = 0; i < out.length; i++) out[i] = f(i / RATE);
  normalise(out);
  const tail = Math.min(out.length, Math.round(0.02 * RATE));
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  for (let i = 0; i < 32; i++) out[i] *= i / 32;
  return out;
}

/** A seamless loop: the end is blended into the lead-up to the start. */
export function renderLoop(seconds: number, make: () => Sample) {
  const n = Math.round(seconds * RATE);
  const blend = Math.round(Math.min(0.25, seconds / 3) * RATE);
  const f = make();
  const raw = new Float32Array(n + blend);
  for (let i = 0; i < raw.length; i++) raw[i] = f(i / RATE);
  const out = raw.slice(blend);
  for (let i = 0; i < blend; i++) {
    const a = i / blend;
    out[n - blend + i] = out[n - blend + i] * Math.sqrt(1 - a) + raw[i] * Math.sqrt(a);
  }
  return normalise(out);
}
