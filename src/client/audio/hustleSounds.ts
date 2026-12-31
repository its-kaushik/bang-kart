import type { BuiltSound, GameSoundKey } from './gameSounds';
import { drive, filter, hit, noise, osc, render, renderLoop, slide } from './synth';

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: false, make: () => render(seconds, make) });
const loop = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: true, make: () => renderLoop(seconds, make) });
/** Small struck bells, each at its own moment: [pitch, start, fall, level]. */
const bells = (all: readonly (readonly [number, number, number, number])[]) => {
  const made = all.map(([hz, at, fall, level]) => ({ a: osc(), b: osc(), hz, at, fall, level }));
  return (t: number) => made.reduce((s, b) => (t < b.at ? s : s + (b.a(b.hz) + .4 * b.b(b.hz * 2.756) * Math.exp(-(t - b.at) * 18)) * b.level * hit(t - b.at, b.fall, .001)), 0);
};

/** Made from maths, like the tow cable's. Original, and noises rather than tunes. Nobody speaks here. */
export const HUSTLE_SOUNDS = {
  /** Air rushes in, stops dead, and rings. */
  ruko_freeze: once('Ruko: freeze', .8, .95, () => {
    const n = noise(81), f = filter('band', 1.1), crack = noise(82), cf = filter('high', .8), sub = osc(), glass = bells([[1865, .1, .28, .55], [2637, .115, .24, .4], [3520, .13, .2, .3], [1244, .1, .3, .4]]);
    return (t) => f(n(), slide(500, 5200, t, .1)) * (t < .1 ? (t / .1) ** 2 : 0) * 1.6 + (t > .1 ? cf(crack(), 3000) * (hit(t - .1, .012, .0004) * 2.4 + hit(t - .15, .01, .0004) + hit(t - .21, .008, .0004) * .7) : 0) + sub(slide(190, 48, t - .1, .12)) * hit(t - .1, .13, .001) * 1.4 + glass(t);
  }),
  /** A cold room with the fan off. */
  ruko_hum: loop('Ruko: field', .2, 1.2, () => {
    const a = osc(), b = osc(), n = noise(83), f = filter('band', 6);
    return (t) => { const w = Math.sin(t * Math.PI * 2 / 1.2); return a(220) * .5 + b(332.5) * .35 * (1 + .4 * w) + f(n(), 2400 + 700 * w) * 1.1; };
  }),
  /** Snap, and it is yours. The game raises it for each one. */
  ruko_catch: once('Ruko: caught', .55, .26, () => {
    const n = noise(84), f = filter('high', .8), o = osc('tri'), ring = bells([[1568, .015, .07, .6]]);
    return (t) => f(n(), 2800) * hit(t, .009, .0004) * 1.8 + o(slide(330, 880, t, .07)) * hit(t, .06, .001) + ring(t);
  }),
  /** The eighth. No room for more. */
  ruko_full: once('Ruko: queue full', .45, .4, () => { const b = bells([[1175, 0, .09, .7], [1568, .09, .13, .8]]), o = osc('square'), f = filter('low', 1); return (t) => b(t) + f(o(196), 700) * hit(t, .05, .001) * .5; }),
  /** Ice breaks and something leaves in a hurry. */
  ruko_launch: once('Ruko: one away', .62, .42, () => {
    const n = noise(85), f = filter('band', 1), c = noise(86), cf = filter('high', .8), low = osc();
    return (t) => cf(c(), 3200) * hit(t, .012, .0004) * 1.6 + f(n(), slide(3400, 520, t, .3)) * hit(t, .12, .006) * 1.7 + low(slide(280, 80, t, .12)) * hit(t, .08, .001) * 1.1;
  }),
  /** The lot. One sound for all of them, however many. */
  ruko_volley: once('Ruko: volley', .88, .95, () => {
    const n = noise(87), low = filter('low', .9), rush = noise(88), rf = filter('band', .8), c = noise(89), cf = filter('high', .8), sub = osc();
    return (t) => {
      let cracks = 0;
      for (let i = 0; i < 6; i++) cracks += hit(t - i * .028, .016, .0005);
      return drive(sub(slide(170, 40, t, .22)) * hit(t, .2, .001) * 1.7 + low(n(), slide(3000, 260, t, .3)) * hit(t, .13, .001) * 1.4 + cf(c(), 2400) * cracks * 1.1 + rf(rush(), slide(900, 3600, t, .35)) * hit(t - .04, .24, .04) * 1.2, 1.4);
    };
  }),
  ruko_thaw: once('Ruko: over, empty', .4, .5, () => { const n = noise(90), f = filter('band', 1), b = bells([[988, 0, .1, .5], [740, .09, .13, .5]]); return (t) => f(n(), slide(2600, 500, t, .4)) * hit(t, .16, .03) + b(t); }),
  /** One tick of a very cheap clock. */
  ruko_tick: once('Ruko: last second', .5, .09, () => { const n = noise(91), f = filter('band', 3), o = osc('square'), of = filter('band', 2.5); return (t) => f(n(), 3400) * hit(t, .007, .0003) * 1.8 + of(o(1320), 1900) * hit(t, .016, .0004); }),

  /** Lever, drawer, coins. */
  cash_invest: once('Paisa: invested', .72, .85, () => {
    const n = noise(92), f = filter('band', 1.2), b = bells([[2093, .13, .3, .9], [2637, .15, .28, .7], [3136, .32, .07, .4], [2794, .38, .06, .35], [3520, .43, .07, .3], [3322, .5, .06, .25]]), low = osc();
    return (t) => f(n(), 1700) * (hit(t, .018, .0005) + .8 * hit(t - .09, .022, .0005)) * 1.9 + low(slide(180, 90, t - .09, .08)) * hit(t - .09, .07, .001) + b(t);
  }),
  /** Two notes for two copies. */
  cash_double: once('Paisa: doubled', .62, .55, () => { const b = bells([[1047, 0, .15, .8], [1319, .012, .14, .5], [1568, .14, .2, .9], [2093, .152, .18, .5]]), n = noise(93), f = filter('high', .8); return (t) => b(t) + f(n(), 3500) * (hit(t, .01, .0004) + hit(t - .14, .01, .0004)); }),
  /** Notes squared up, rubber band, done. */
  cash_bank: once('Paisa: ×2 kept', .6, .5, () => { const n = noise(94), f = filter('band', 1.5), o = osc('tri'), b = bells([[1319, .2, .17, .7]]); return (t) => f(n(), 2600) * (hit(t, .02, .002) + hit(t - .07, .02, .002)) * 1.3 + o(slide(520, 240, t - .15, .05)) * hit(t - .15, .05, .001) + b(t); }),
  /** Notes run through a counting machine with a bad bearing. The game speeds it up and turns it up. */
  cash_greed: loop('Paisa: gambling', .34, .8, () => {
    const n = noise(95), f = filter('band', 1.6), a = osc('saw'), b = osc('saw'), af = filter('low', 2.4);
    return (t) => { const c = (t / .05) % 1, w = Math.sin(t * Math.PI * 2 / .4); return f(n(), 2300 + 600 * w) * Math.exp(-c * 6) * 1.5 + af(a(110) + b(111.25), 560 + 280 * w) * .55; };
  }),
  /** The driver's own heart. */
  cash_beat: once('Paisa: heartbeat', .7, .34, () => { const a = osc(), b = osc(); return (t) => a(slide(120, 46, t, .08)) * hit(t, .07, .002) * 1.4 + b(slide(98, 40, t - .13, .08)) * hit(t - .13, .06, .002); }),
  cash_jackpot: once('Paisa: jackpot', .95, 1.9, () => {
    const rain: [number, number, number, number][] = Array.from({ length: 26 }, (_, i) => [2200 + ((i * 677) % 1700), .34 + i * .053, .05, .32]);
    const b = bells([[1047, 0, .2, .7], [1319, .08, .2, .7], [1568, .16, .2, .7], [2093, .24, .45, 1], [2637, .25, .4, .6], ...rain]), n = noise(96), f = filter('low', .9), sub = osc();
    return (t) => b(t) + f(n(), slide(3400, 300, t - .24, .3)) * hit(t - .24, .15, .001) * .9 + sub(slide(150, 45, t - .24, .2)) * hit(t - .24, .2, .001) * 1.2;
  }),
  /** Quick feet, getting quieter, and a door. */
  cash_scammed: once('Paisa: scammed', .82, 1.35, () => {
    const o = osc('tri'), w = osc('saw'), wf = filter('band', 1.6), n = noise(97), f = filter('low', 1), wind = noise(98), rf = filter('band', 1);
    return (t) => {
      const c = (t - .3) / .085, step = c >= 0 && t < 1.12 ? c % 1 : 9, away = 1 - .75 * Math.max(0, Math.min(1, (t - .3) / .8)), hz = slide(330, 105, t, .3) * (1 + .06 * Math.sin(t * 60));
      return rf(wind(), slide(700, 3600, t, .16)) * hit(t, .1, .02) + wf(w(hz), hz * 3) * hit(t, .16, .01) * 1.3 + o((Math.floor(c) % 2 ? 520 : 430) * (1 - .3 * step)) * Math.exp(-step * 6) * away * .8 + f(n(), 900) * hit(t - 1.18, .035, .0006) * 2;
    };
  }),
  /** Straight down, and through the floor. */
  cash_bankrupt: once('Paisa: bankrupt', .95, 1.4, () => {
    const w = osc('tri'), n = noise(99), f = filter('low', .8), sub = osc(), saw = osc('saw'), sf = filter('low', 1.4);
    return (t) => { const u = t - .17, hz = slide(196, 62, u - .1, .8) * (1 + .03 * Math.sin(t * 34)); return w(slide(1900, 240, t, .17)) * (t < .17 ? .8 : 0) + drive(f(n(), slide(4600, 150, u, .4)) * hit(u, .2, .001) * 2 + sub(slide(140, 30, u, .28)) * hit(u, .28, .001) * 1.8, 1.4) * (u > 0 ? 1 : 0) + (u > .1 ? sf(saw(hz), 900) * .6 * Math.min(1, (u - .1) / .04) * Math.max(0, 1 - u / 1.2) : 0); };
  }),
  /** The next copy drops into the slot. */
  cash_next: once('Paisa: next copy', .5, .3, () => { const n = noise(100), f = filter('band', 1.6), b = bells([[1760, .07, .1, .7]]); return (t) => f(n(), 1900) * (hit(t, .012, .0005) + hit(t - .065, .014, .0005)) * 1.9 + b(t); }),
} satisfies Record<string, BuiltSound>;

export type HustleCueId = 'freeze' | 'catch' | 'full' | 'loose' | 'volley' | 'thaw' | 'tick' | 'whistle' | 'invest' | 'double' | 'bank' | 'beat' | 'jackpot' | 'safe' | 'scammed' | 'bankrupt' | 'next';
interface Cue { key: GameSoundKey | keyof typeof HUSTLE_SOUNDS | 'strike_whistle'; gain: number; rate: number; range?: number }
/** Every one-shot sound of the two weapons. To give one its own recording, add the file to `gameSounds.ts` and change its key here. */
export const HUSTLE_CUES: Record<HustleCueId, readonly Cue[]> = {
  freeze: [{ key: 'ruko_freeze', gain: 1, rate: 1, range: 60 }],
  catch: [{ key: 'ruko_catch', gain: 1, rate: 1, range: 45 }],
  full: [{ key: 'ruko_full', gain: 1, rate: 1, range: 40 }],
  loose: [{ key: 'ruko_launch', gain: 1, rate: 1, range: 55 }],
  volley: [{ key: 'ruko_volley', gain: 1, rate: 1, range: 75 }],
  thaw: [{ key: 'ruko_thaw', gain: 1, rate: 1, range: 32 }],
  tick: [{ key: 'ruko_tick', gain: 1, rate: 1, range: 36 }],
  whistle: [{ key: 'strike_whistle', gain: 1, rate: 1, range: 45 }],
  invest: [{ key: 'cash_invest', gain: 1, rate: 1, range: 45 }],
  double: [{ key: 'cash_double', gain: 1, rate: 1, range: 40 }],
  bank: [{ key: 'cash_bank', gain: 1, rate: 1, range: 36 }],
  beat: [{ key: 'cash_beat', gain: 1, rate: 1, range: 30 }],
  jackpot: [{ key: 'cash_jackpot', gain: 1, rate: 1, range: 75 }],
  safe: [{ key: 'cash_bank', gain: 1, rate: .94, range: 40 }, { key: 'cash_double', gain: .8, rate: 1.12, range: 40 }],
  scammed: [{ key: 'cash_scammed', gain: 1, rate: 1, range: 60 }],
  bankrupt: [{ key: 'cash_bankrupt', gain: 1, rate: 1, range: 75 }],
  next: [{ key: 'cash_next', gain: 1, rate: 1, range: 32 }],
};
