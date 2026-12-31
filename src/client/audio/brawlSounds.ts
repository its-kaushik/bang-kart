import type { BuiltSound, GameSoundKey } from './gameSounds';
import { drive, filter, hit, noise, osc, render, renderLoop, slide } from './synth';

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: false, make: () => render(seconds, make) });
const loop = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: true, make: () => renderLoop(seconds, make) });

/** Made from maths, like the airstrike's. Original, and noises rather than tunes. Nobody speaks here. */
export const BRAWL_SOUNDS = {
  /** A fat pneumatic cork, then cable running off a drum. */
  tow_shoot: once('Tow: hook fired', 0.62, 0.5, () => {
    const n = noise(61), f = filter('band', 1.3), low = osc(), tick = osc('square'), tf = filter('band', 3);
    return (t) => low(slide(340, 70, t, 0.09)) * hit(t, 0.07, 0.001) * 1.3 + f(n(), slide(3200, 700, t, 0.25)) * hit(t, 0.09, 0.002) * 1.2 + tf(tick(slide(46, 90, t, 0.4)), 2600) * 0.35 * Math.min(1, t / 0.05) * (1 - t / 0.5);
  }),
  /** Jaws snapping at the air as they go by. */
  tow_fly: loop('Tow: hook in flight', 0.3, 0.42, () => {
    const n = noise(62), f = filter('band', 1.8), clack = osc('tri');
    return (t) => { const c = (t / 0.105) % 1; return f(n(), 900 + 500 * Math.sin(t * Math.PI * 2 / 0.42)) * 0.8 + clack(1500 - 600 * c) * Math.exp(-c * 9) * 0.75; };
  }),
  /** Steel jaws shut on a bumper, and ring. */
  tow_latch: once('Tow: latched', 0.75, 0.7, () => {
    const n = noise(63), f = filter('band', 1), low = osc(), bells = [[410, 0.22, 0.8], [667, 0.17, 0.6], [1093, 0.12, 0.5], [1771, 0.07, 0.35]].map(([hz, fall, level]) => ({ o: osc(), hz, fall, level }));
    return (t) => { const again = t - 0.07; return f(n(), 2300) * (hit(t, 0.018, 0.0005) + 0.7 * hit(again, 0.02, 0.0005)) * 2.2 + low(slide(210, 65, t, 0.09)) * hit(t, 0.09, 0.001) * 1.3 + bells.reduce((s, b) => s + b.o(b.hz) * b.level * hit(t, b.fall, 0.001), 0) * 0.7; };
  }),
  /** One short whoop. The cue pack asks for exactly one. */
  tow_siren: once('Tow: siren', 0.36, 0.72, () => {
    const a = osc('saw'), b = osc('saw'), f = filter('low', 1.1);
    return (t) => { const hz = t < 0.34 ? slide(480, 1320, t, 0.32) : slide(1320, 620, t - 0.34, 0.36); return f(a(hz) + 0.8 * b(hz * 1.01), 2100) * Math.min(1, t / 0.03) * Math.min(1, (0.72 - t) / 0.12); };
  }),
  /** Links creaking over a pulley. The game speeds it up and turns it up as the cable tightens. */
  tow_chain: loop('Tow: cable under load', 0.4, 0.9, () => {
    const n = noise(64), f = filter('band', 5), creak = osc('saw'), cf = filter('band', 6);
    return (t) => { const c = (t / 0.1) % 1, w = Math.sin(t * Math.PI * 2 / 0.45); return f(n(), 2500 + 500 * w) * Math.exp(-c * 7) * 1.8 + cf(creak(92 + 16 * w), 680 + 190 * w) * 1.3; };
  }),
  /** A polite clunk, and the drum winds in. */
  tow_letgo: once('Tow: let go', 0.45, 0.6, () => {
    const o = osc(), n = noise(65), f = filter('band', 3);
    return (t) => o(slide(520, 260, t, 0.1)) * hit(t, 0.05, 0.002) + f(n(), 1500) * Math.exp(-((t / 0.055) % 1) * 6) * (t > 0.1 ? 1 - t / 0.6 : 0) * 0.9;
  }),
  /** Steel string, over-tightened. */
  tow_snap: once('Tow: cable cut', 0.66, 0.8, () => {
    const n = noise(66), f = filter('high', 0.8), a = osc('saw'), b = osc('tri'), af = filter('band', 1.6);
    return (t) => f(n(), 2600) * hit(t, 0.016, 0.0004) * 2.4 + (af(a(slide(760, 150, t, 0.5) * (1 + 0.09 * Math.sin(t * 90))), slide(2600, 500, t, 0.5)) + b(slide(1500, 240, t, 0.4)) * 0.4) * hit(t, 0.2, 0.001) * 1.2;
  }),
  /** Whip crack, a bungee let go, and a slide whistle on its way to the horizon. */
  tow_fling: once('Tow: fling', 0.8, 1.1, () => {
    const n = noise(67), f = filter('high', 0.9), rush = noise(68), rf = filter('band', 0.9), boing = osc('tri'), low = osc(), w = osc('tri');
    return (t) => {
      const u = t - 0.12;
      return f(n(), 2200) * hit(t, 0.014, 0.0003) * 2.8 + low(slide(260, 52, t, 0.13)) * hit(t, 0.12, 0.001) * 1.4 + boing(slide(150, 420, t, 0.3) * (1 + 0.3 * Math.sin(t * 74))) * hit(t, 0.13, 0.002) * 0.8
        + rf(rush(), slide(500, 3400, t, 0.5)) * hit(t, 0.24, 0.02) + (u > 0 ? w(slide(620, 2300, u, 0.75) * (1 + 0.02 * Math.sin(t * 44))) * Math.min(1, u / 0.05) * (1 - u / 0.98) * 0.42 : 0);
    };
  }),
  /** Two karts, a drum kit and a shelf of pans. */
  tow_crash: once('Tow: third-kart crash', 0.95, 1.3, () => {
    const n = noise(69), low = filter('low', 0.8), mid = filter('band', 0.8), sub = osc(), pans = [[523, 0.05], [781, 0.12], [1187, 0.2], [667, 0.31], [1433, 0.4], [905, 0.53]].map(([hz, at]) => ({ o: osc(), p: osc(), hz, at }));
    return (t) => { const x = n(); return drive(low(x, slide(4200, 180, t, 0.3)) * hit(t, 0.16, 0.0008) * 2.1 + mid(x, 1500) * (hit(t, 0.05, 0.0005) + hit(t - 0.09, 0.06, 0.001)) * 1.5 + sub(slide(150, 34, t, 0.25)) * hit(t, 0.24, 0.001) * 1.6, 1.5) + pans.reduce((s, b) => s + (b.o(b.hz) + 0.6 * b.p(b.hz * 2.76)) * hit(t - b.at, 0.07, 0.001), 0) * 0.3; };
  }),
  tow_miss: once('Tow: hook hits a wall', 0.5, 0.4, () => {
    const n = noise(70), f = filter('band', 1.4), a = osc(), b = osc();
    return (t) => f(n(), 1900) * (hit(t, 0.014, 0.0005) + 0.6 * hit(t - 0.1, 0.014, 0.0005) + 0.35 * hit(t - 0.17, 0.012, 0.0005)) * 2 + (a(740) + 0.6 * b(1210)) * hit(t, 0.07, 0.001) * 0.6;
  }),
  /** A chest filled with far more air than it holds. */
  bank_brace: once('Maaro: breath in', 0.55, 0.62, () => {
    const n = noise(71), f = filter('band', 1.5), o = osc('tri');
    return (t) => f(n(), slide(420, 2700, t, 0.5)) * Math.min(1, t / 0.4) ** 1.5 * (t < 0.52 ? 1 : (0.62 - t) / 0.1) * 1.4 + o(slide(130, 330, t, 0.5)) * 0.4 * Math.min(1, t / 0.2) * Math.max(0, 1 - t / 0.6);
  }),
  /** Rubber under pressure. The game raises it with the charge. */
  bank_hum: loop('Maaro: charge', 0.3, 0.8, () => {
    const a = osc('saw'), b = osc('saw'), c = osc(), f = filter('low', 2);
    return (t) => { const w = Math.sin(t * Math.PI * 2 / 0.2); return f(a(95) + b(96.25), 520 + 260 * w) * 0.8 + c(285 + 7.5 * w) * 0.35; };
  }),
  /** Gulp, and the whole kart wobbles like a jelly. */
  bank_soak: once('Maaro: hit swallowed', 0.66, 0.45, () => {
    const o = osc(), b = osc('tri'), n = noise(72), f = filter('low', 1);
    return (t) => o(t < 0.07 ? slide(420, 130, t, 0.07) : slide(130, 540, t - 0.07, 0.11)) * hit(t, 0.12, 0.002) * 1.2 + b(210 * (1 + 0.35 * Math.sin(t * 88) * Math.exp(-t * 7))) * hit(t - 0.05, 0.12, 0.004) * 0.8 + f(n(), 900) * hit(t, 0.02, 0.0008);
  }),
  /** A kettle that has had enough. */
  bank_full: once('Maaro: full', 0.5, 0.75, () => {
    const a = osc(), b = osc(), n = noise(73), f = filter('high', 0.8), bell = osc();
    return (t) => bell(1568) * hit(t, 0.12, 0.001) * 0.8 + (a(slide(1500, 2350, t, 0.3) * (1 + 0.012 * Math.sin(t * 70))) + 0.6 * b(slide(1890, 2950, t, 0.3)) + f(n(), 3500) * 0.5) * Math.min(1, t / 0.12) * Math.min(1, (0.75 - t) / 0.18) * 0.5;
  }),
  /** The aim opens: a click, and something large begins to spin. */
  bank_lock: once('Maaro: aiming', 0.5, 0.42, () => {
    const c = osc('square'), cf = filter('band', 2), a = osc('saw'), f = filter('low', 2.2);
    return (t) => cf(c(1900), 2100) * hit(t, 0.012, 0.0005) * 1.3 + f(a(slide(110, 520, t, 0.38)), slide(500, 3000, t, 0.38)) * Math.min(1, t / 0.06) * Math.min(1, (0.42 - t) / 0.08) * 0.9;
  }),
  /** Fingers on a balloon, half a second before it goes. */
  bank_last: once('Maaro: about to burst', 0.5, 0.5, () => {
    const a = osc('saw'), f = filter('band', 3.5);
    return (t) => { const hz = slide(520, 1700, t, 0.5) * (1 + 0.09 * Math.sin(t * 130)); return f(a(hz), hz * 1.5) * Math.min(1, t / 0.03) * (0.45 + 1.1 * t); };
  }),
  /** Air, thrown outwards. Round and low, where the blast is thin and bright. */
  bank_burst: once('Maaro: shockwave', 0.92, 1, () => {
    const n = noise(74), low = filter('low', 0.8), rush = filter('band', 0.7), sub = osc(), pop = osc('tri');
    return (t) => { const x = n(); return drive(sub(slide(170, 30, t, 0.32)) * hit(t, 0.28, 0.001) * 1.9 + low(x, slide(2600, 130, t, 0.5)) * hit(t, 0.22, 0.002) * 1.6 + rush(x, slide(900, 260, t, 0.6)) * Math.min(1, t / 0.07) * hit(t, 0.32, 0.03) * 0.9 + pop(slide(900, 180, t, 0.05)) * hit(t, 0.03, 0.0005), 1.5); };
  }),
  /** Everything it was given, in one direction. */
  bank_blast: once('Maaro: blast', 0.92, 1.05, () => {
    const a = osc('saw'), b = osc('saw'), f = filter('low', 1.6), n = noise(75), hf = filter('band', 1.2), sub = osc(), zap = osc('square');
    return (t) => { const hz = slide(1900, 130, t, 0.42), x = n(); return drive((f(a(hz) + b(hz * 1.013), slide(7000, 500, t, 0.6)) * 0.9 + hf(x, slide(5200, 800, t, 0.6)) * 0.9) * hit(t, 0.3, 0.004) + sub(slide(120, 40, t, 0.35)) * hit(t, 0.3, 0.002) * 1.5 + zap(slide(3200, 320, t, 0.12)) * hit(t, 0.05, 0.0005) * 0.5, 1.6); };
  }),
  /** A balloon let go of, all round the room. */
  bank_fizzle: once('Maaro: nothing in it', 0.6, 0.95, () => {
    const a = osc('saw'), f = filter('band', 2), n = noise(76), nf = filter('high', 0.7);
    return (t) => { const hz = slide(330, 105, t, 0.85) * (1 + 0.16 * Math.sin(t * 31)), flap = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * slide(46, 17, t, 0.9)); return (f(a(hz), hz * 3.2) * flap * 1.6 + nf(n(), 2500) * 0.25) * Math.min(1, t / 0.02) * (1 - t / 0.95) ** 0.7; };
  }),
} satisfies Record<string, BuiltSound>;

export type BrawlCueId = 'shoot' | 'latch' | 'miss' | 'refused' | 'letgo' | 'snap' | 'fling' | 'flung' | 'crash' | 'brace' | 'soak' | 'full' | 'lock' | 'last' | 'burst' | 'blast' | 'fizzle';
interface Cue { key: GameSoundKey | keyof typeof BRAWL_SOUNDS; gain: number; rate: number; range?: number }
/** Every one-shot sound of the two weapons. To give one its own recording, add the file to `gameSounds.ts` and change its key here. */
export const BRAWL_CUES: Record<BrawlCueId, readonly Cue[]> = {
  shoot: [{ key: 'tow_shoot', gain: 1, rate: 1, range: 45 }],
  latch: [{ key: 'tow_latch', gain: 1, rate: 1, range: 55 }, { key: 'tow_siren', gain: 1, rate: 1, range: 55 }],
  miss: [{ key: 'tow_miss', gain: 1, rate: 1, range: 36 }],
  refused: [{ key: 'tow_miss', gain: 1, rate: 1.35, range: 40 }, { key: 'shield_block', gain: 0.6, rate: 1.1, range: 40 }],
  letgo: [{ key: 'tow_letgo', gain: 1, rate: 1, range: 36 }],
  snap: [{ key: 'tow_snap', gain: 1, rate: 1, range: 55 }],
  fling: [{ key: 'tow_fling', gain: 1, rate: 1, range: 65 }],
  flung: [{ key: 'tow_fling', gain: 1.1, rate: 0.88 }],
  crash: [{ key: 'tow_crash', gain: 1, rate: 1, range: 80 }],
  brace: [{ key: 'bank_brace', gain: 1, rate: 1, range: 40 }],
  soak: [{ key: 'bank_soak', gain: 1, rate: 1, range: 45 }],
  full: [{ key: 'bank_full', gain: 1, rate: 1, range: 45 }],
  lock: [{ key: 'bank_lock', gain: 1, rate: 1, range: 45 }],
  last: [{ key: 'bank_last', gain: 1, rate: 1, range: 40 }],
  burst: [{ key: 'bank_burst', gain: 1, rate: 1, range: 75 }],
  blast: [{ key: 'bank_blast', gain: 1, rate: 1, range: 85 }],
  fizzle: [{ key: 'bank_fizzle', gain: 1, rate: 1, range: 36 }],
};
