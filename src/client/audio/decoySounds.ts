import type { BuiltSound } from './gameSounds';
import { filter, hit, noise, osc, render, slide } from './synth';

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: false, make: () => render(seconds, make) });

/** Made from maths, like the others. Original, and noises rather than tunes. Nobody speaks here: the recording comes with the `activate` event. */
export const DECOY_SOUNDS = {
  /** Four soft pops, one for each body. */
  decoy_split: once('Lagaan: split', .8, .7, () => {
    const pops = [0, .055, .1, .15].map((at, i) => ({ at, o: osc(), n: noise(161 + i), f: filter('band', 1.2), hz: 210 + i * 70 }));
    return (t) => pops.reduce((sum, p) => { const u = t - p.at; return sum + p.o(slide(p.hz, p.hz * 2.6, u, .07)) * hit(u, .06, .002) * .8 + p.f(p.n(), slide(900, 3400, u, .12)) * hit(u, .07, .004) * 1.1; }, 0);
  }),
  /** For the driver alone. */
  decoy_swap: once('Lagaan: swapped', .6, .45, () => { const a = osc('tri'), b = osc('tri'), n = noise(166), f = filter('band', 2); return (t) => a(slide(330, 990, t, .1)) * hit(t, .09, .003) * .8 + b(slide(1320, 495, t - .09, .12)) * hit(t - .09, .12, .003) * .8 + f(n(), slide(1200, 5200, t, .2)) * hit(t, .08, .02) * .8; }),
  decoy_no: once('Lagaan: cannot swap', .5, .26, () => { const a = osc('tri'), b = osc('tri'); return (t) => a(233) * hit(t, .045, .002) + b(185) * hit(t - .1, .06, .002) * .9; }),
  /** Confetti cannon: a cork, then paper. */
  decoy_pop: once('Lagaan: confetti', .9, .9, () => { const o = osc(), n = noise(168), f = filter('band', 1.1), g = filter('high', .8), m = noise(169); return (t) => o(slide(520, 120, t, .05)) * hit(t, .05, .0008) * 1.5 + f(n(), slide(3200, 700, t, .1)) * hit(t, .06, .0008) * 1.8 + g(m(), 5200) * hit(t - .03, .22, .03) * (.45 + .55 * Math.sin(t * 190) * Math.sin(t * 67)) * .7; }),
  /** The laugh is on you: a sliding horn that sags at the end. */
  decoy_scam: once('Lagaan: scam ho gaya', .85, 1.15, () => {
    const a = osc('saw'), b = osc('saw'), f = filter('low', 3.2);
    const steps = [[0, 392, 370], [.17, 349, 330], [.34, 311, 294], [.51, 277, 165]] as const;
    return (t) => { let i = 0; while (i < 3 && t >= steps[i + 1][0]) i++; const [at, from, to] = steps[i], u = t - at, long = i === 3, hz = slide(from, to, u, long ? .5 : .13) * (1 + (long ? .02 * Math.sin(u * 44) : 0)), level = long ? hit(u, .3, .012) * 1.2 : Math.min(1, u / .012) * Math.max(0, 1 - u / .16) ** .5; return f(a(hz) + b(hz * 1.006), 500 + 1500 * Math.min(1, level) * (.6 + .4 * Math.sin(u * 40))) * level * .55; };
  }),
  decoy_vanish: once('Lagaan: time up', .55, .4, () => { const o = osc(), n = noise(170), f = filter('band', 1.3); return (t) => o(slide(620, 170, t, .12)) * hit(t, .08, .002) * .8 + f(n(), slide(3000, 800, t, .2)) * hit(t, .1, .006); }),
} satisfies Record<string, BuiltSound>;

export type DecoyCueId = 'split' | 'swap' | 'no' | 'pop' | 'scam' | 'vanish' | 'dud';
/** Every one-shot sound of it. To give one its own recording, add the file to `gameSounds.ts` and change its key here. */
export const DECOY_CUES: Record<DecoyCueId, readonly { key: keyof typeof DECOY_SOUNDS; gain: number; rate: number; range?: number }[]> = {
  split: [{ key: 'decoy_split', gain: 1, rate: 1, range: 45 }],
  swap: [{ key: 'decoy_swap', gain: 1, rate: 1 }],
  no: [{ key: 'decoy_no', gain: 1, rate: 1 }],
  pop: [{ key: 'decoy_pop', gain: 1, rate: 1, range: 50 }],
  scam: [{ key: 'decoy_scam', gain: 1, rate: 1 }],
  vanish: [{ key: 'decoy_vanish', gain: 1, rate: 1, range: 35 }],
  dud: [{ key: 'decoy_pop', gain: .5, rate: 1.35, range: 35 }],
};
