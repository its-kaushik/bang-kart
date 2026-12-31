import type { BuiltSound, GameSoundKey } from './gameSounds';
import { drive, filter, hit, noise, osc, render, renderLoop, slide } from './synth';

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: false, make: () => render(seconds, make) });
const loop = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: true, make: () => renderLoop(seconds, make) });

/** Made from maths, like the chappal's. Original, and noises rather than tunes. Nobody speaks here. */
export const TRICK_SOUNDS = {
  /** A rubber zap that falls, then turns up at the end like a question. */
  uday_zap: once('Control Uday: shot', 0.55, 0.42, () => {
    const a = osc('tri'), b = osc(), n = noise(41), f = filter('band', 2.5);
    return (t) => { const hz = (t < 0.2 ? slide(980, 250, t, 0.2) : slide(250, 760, t - 0.2, 0.2)) * (1 + 0.13 * Math.sin(t * 150)); return (a(hz) + 0.5 * b(hz * 1.5)) * hit(t, 0.17, 0.004) * 0.9 + f(n(), 1800) * hit(t, 0.02, 0.001); };
  }),
  /** Wah wah wah, all the way there. */
  uday_spiral: loop('Control Uday: spiralling', 0.26, 0.5, () => {
    const a = osc('tri'), b = osc('tri'), f = filter('band', 1.4);
    return (t) => { const w = Math.sin(t * Math.PI * 2 * 6); return f(a(430 + 170 * w) + 0.7 * b(650 - 170 * w), 900 + 500 * w); };
  }),
  /** Boing, and little birds. */
  uday_daze: once('Control Uday: hit', 0.62, 1.1, () => {
    const spring = osc('tri'), thud = osc(), birds = osc();
    return (t) => { const c = (t * 7) % 1; return spring(190 * (1 + 0.5 * Math.sin(t * 46) * Math.exp(-t * 3.6))) * hit(t, 0.28, 0.003) * 1.1 + thud(slide(230, 90, t, 0.08)) * hit(t, 0.06) + birds(2300 + 1100 * Math.sin(c * Math.PI)) * (t > 0.2 ? hit(c / 7, 0.03, 0.004) * (1.1 - t) * 0.36 : 0); };
  }),
  /** Tyres that go the wrong way. */
  uday_squeal: once('Control Uday: wrong way', 0.34, 0.5, () => {
    const a = osc('saw'), n = noise(43), f = filter('band', 5);
    return (t) => f(a(780 + 130 * Math.sin(t * 24)) * 0.7 + n() * 0.9, slide(1500, 1150, t, 0.4) + 160 * Math.sin(t * 24)) * Math.min(1, t / 0.03) * (1 - t / 0.5) * 1.5;
  }),
  uday_clear: once('Control Uday: over', 0.4, 0.3, () => { const o = osc(); return (t) => o(t < 0.09 ? 620 : 930) * (t < 0.09 ? hit(t, 0.05, 0.004) : hit(t - 0.09, 0.08, 0.004)); }),
  /** A paper bag, then a slide whistle that thinks this is very funny. */
  decoy_pop: once('Fake crate: pop', 0.62, 0.95, () => {
    const n = noise(44), f = filter('band', 0.9), low = osc(), w = osc('tri');
    return (t) => { const u = t - 0.12, c = (u * 8) % 1; return f(n(), 1300) * hit(t, 0.03, 0.0006) * 2.4 + low(slide(260, 80, t, 0.06)) * hit(t, 0.05) + (u > 0 && u < 0.75 ? w((980 - 420 * u) * (1.22 - 0.34 * c)) * Math.exp(-c * 2.4) * (1 - u / 0.75) * 0.62 : 0); };
  }),
  aim_open: once('Airstrike: view from above', 0.4, 0.4, () => {
    const n = noise(45), f = filter('band', 1.6), o = osc();
    return (t) => f(n(), slide(350, 2600, t, 0.3)) * Math.sin(Math.PI * Math.min(1, t / 0.36)) * 0.9 + [0.26, 0.32].reduce((sum, at) => sum + (t >= at ? o(1320) * hit(t - at, 0.018, 0.002) : 0), 0) * 0.6;
  }),
  aim_close: once('Airstrike: put away', 0.36, 0.26, () => {
    const n = noise(46), f = filter('band', 1.6);
    return (t) => f(n(), slide(2300, 380, t, 0.2)) * Math.sin(Math.PI * Math.min(1, t / 0.24));
  }),
  aim_tick: once('Airstrike: time running out', 0.4, 0.07, () => { const o = osc('square'), f = filter('low', 1); return (t) => f(o(1180), 2600) * hit(t, 0.014, 0.001); }),
  /** Radio click and two tones: order received. */
  strike_ok: once('Airstrike: accepted', 0.45, 0.4, () => {
    const n = noise(47), f = filter('band', 3), o = osc('square'), low = filter('low', 1);
    return (t) => f(n(), 2200) * (hit(t, 0.012, 0.001) + hit(t - 0.33, 0.012, 0.001)) * 1.5 + low(o(t < 0.17 ? 880 : 1175), 2400) * (t > 0.04 && t < 0.3 ? 0.42 : 0);
  }),
  /** Hand-cranked siren. One rise and fall fits the two seconds of warning. */
  strike_siren: loop('Airstrike: siren', 0.34, 2, () => {
    const a = osc('saw'), b = osc('saw'), f = filter('low', 0.9);
    return (t) => { const hz = 560 + 250 * Math.sin((t / 2) * Math.PI * 2 - Math.PI / 2); return f(a(hz) + b(hz * 1.007), 1500); };
  }),
  /** Rises for 1.9 s, which is when it is right overhead, then falls away. */
  strike_jet: once('Airstrike: jet', 0.8, 4.2, () => {
    const n = noise(48), low = filter('low', 0.7), high = filter('band', 1.6), whine = osc('saw'), wf = filter('band', 5);
    return (t) => {
      const u = t - 1.9, near = u < 0 ? Math.exp(u * 2.1) : Math.exp(-u * 1.15), x = n(), end = Math.min(1, (4.2 - t) / 0.5), hz = u < 0 ? 1 : slide(1, 0.62, u, 0.5);
      return drive((low(x, 340 + 1500 * near) * 1.8 + high(x, 2700 * hz) * 0.6 + wf(whine(1250 * hz), 1300 * hz) * 0.22) * near * end, 1.5);
    };
  }),
  /** One bomb on its way down. */
  strike_whistle: once('Airstrike: falling bomb', 0.34, 0.5, () => { const o = osc(), b = osc('tri'); return (t) => { const hz = slide(2100, 720, t, 0.48); return (o(hz) + 0.25 * b(hz * 2)) * Math.min(1, t / 0.05) * Math.min(1, (0.5 - t) / 0.04) * (0.4 + t); }; }),
  /** Short, so that eight in a row stay eight. */
  strike_boom: once('Airstrike: blast', 0.82, 0.75, () => {
    const n = noise(49), low = filter('low', 0.8), crack = filter('high', 0.8), sub = osc();
    return (t) => { const x = n(); return drive(low(x, slide(3800, 170, t, 0.35)) * hit(t, 0.13, 0.001) * 2 + crack(x, 3000) * hit(t, 0.012, 0.0005) + sub(slide(130, 38, t, 0.25)) * hit(t, 0.2, 0.002) * 1.3, 1.6); };
  }),
} satisfies Record<string, BuiltSound>;

export type TrickCueId = 'shoot' | 'daze' | 'squeal' | 'clear' | 'fizzle' | 'blocked' | 'pop' | 'turn' | 'open' | 'close' | 'hurry' | 'call' | 'jet' | 'whistle' | 'boom';
interface Cue { key: GameSoundKey | keyof typeof TRICK_SOUNDS; gain: number; rate: number; range?: number }
/** Every one-shot sound of the two weapons. To give one its own recording, add the file to `gameSounds.ts` and change its key here. */
export const TRICK_CUES: Record<TrickCueId, readonly Cue[]> = {
  shoot: [{ key: 'uday_zap', gain: 1, rate: 1, range: 45 }],
  daze: [{ key: 'uday_daze', gain: 1, rate: 1, range: 55 }],
  squeal: [{ key: 'uday_squeal', gain: 1, rate: 1 }],
  clear: [{ key: 'uday_clear', gain: 1, rate: 1 }],
  fizzle: [{ key: 'mine_fizzle', gain: 1.1, rate: 1.4, range: 32 }],
  blocked: [{ key: 'uday_zap', gain: 0.7, rate: 0.6, range: 40 }],
  pop: [{ key: 'decoy_pop', gain: 1, rate: 1 }],
  turn: [{ key: 'uday_zap', gain: 0.8, rate: 1.35, range: 50 }],
  open: [{ key: 'aim_open', gain: 1, rate: 1 }],
  close: [{ key: 'aim_close', gain: 1, rate: 1 }],
  hurry: [{ key: 'aim_tick', gain: 1, rate: 1 }],
  call: [{ key: 'strike_ok', gain: 1, rate: 1 }],
  jet: [{ key: 'strike_jet', gain: 1, rate: 1, range: 120 }],
  whistle: [{ key: 'strike_whistle', gain: 1, rate: 1, range: 42 }],
  boom: [{ key: 'strike_boom', gain: 1, rate: 1, range: 80 }],
};
