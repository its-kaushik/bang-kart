import type { BuiltSound, GameSoundKey } from './gameSounds';
import { drive, filter, hit, noise, osc, render, renderLoop, slide } from './synth';

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: false, make: () => render(seconds, make) });

/** Made from maths, like the ship's bell. Original, and noises rather than tunes. */
export const MEME_SOUNDS = {
  chappal_whoosh: once('Chappal: throw', 0.5, 0.34, () => {
    const n = noise(21), f = filter('band', 1.6);
    return (t) => f(n(), slide(500, 2300, t, 0.16) * (t > 0.16 ? slide(1, 0.4, t - 0.16, 0.18) : 1)) * Math.sin(Math.PI * Math.min(1, t / 0.34)) ** 1.5;
  }),
  /** Two beats a turn, as heel and toe pass. */
  chappal_spin: {
    label: 'Chappal: spinning', gain: 0.3, loop: true,
    make: () => renderLoop(0.6, () => {
      const n = noise(22), f = filter('band', 1.1);
      return (t) => { const beat = (t * 10) % 1; return f(n(), 420 + 900 * Math.exp(-beat * 5)) * (0.12 + Math.exp(-beat * 5.5)); };
    }),
  } as BuiltSound,
  /** Wet rubber on a flat panel: a crack, a slap of air, and a short rubbery twang. */
  chappal_slap: once('Chappal: slap', 0.72, 0.26, () => {
    const n = noise(23), crack = filter('high', 0.8), body = filter('band', 1.3), twang = osc('tri');
    return (t) => { const x = n(); return drive(crack(x, 2600) * hit(t, 0.008, 0.0006) * 1.5 + body(x, 1050) * hit(t, 0.03, 0.001) * 2.2 + twang(slide(330, 105, t, 0.09)) * hit(t, 0.045) * 0.9, 1.6); };
  }),
  /** The same slap into a palm, with a little lift at the end. */
  chappal_catch: once('Chappal: caught', 0.52, 0.24, () => {
    const n = noise(24), body = filter('band', 1), up = osc();
    return (t) => body(n(), 640) * hit(t, 0.022, 0.001) * 2.4 + up(slide(420, 980, t, 0.12)) * hit(t - 0.02, 0.055, 0.006) * 0.55;
  }),
  /** A hollow head and a wobbling spring. */
  chappal_bonk: once('Chappal: bonk', 0.62, 0.62, () => {
    const a = osc(), b = osc(), spring = osc('tri'), n = noise(25), f = filter('band', 2);
    return (t) => (a(slide(480, 300, t, 0.05)) + 0.45 * b(slide(1130, 760, t, 0.05))) * hit(t, 0.06) + f(n(), 1500) * hit(t, 0.006, 0.0006)
      + spring(210 * (1 + 0.28 * Math.sin(t * 74) * Math.exp(-t * 5))) * hit(t - 0.05, 0.17, 0.02) * 0.42;
  }),
  /** Squeaky rubber that slips out of the hand. */
  chappal_slip: once('Chappal: missed', 0.4, 0.3, () => {
    const o = osc('saw'), f = filter('band', 3);
    return (t) => f(o(slide(900, 260, t, 0.24) * (1 + 0.07 * Math.sin(t * 190))), slide(1900, 700, t, 0.24)) * Math.min(1, t / 0.012) * (1 - t / 0.3);
  }),
  /** Whirls up for 0.44 s, when the picture bursts, then a shower of metal. */
  chappal_gold: once('Chappal: turns to gold', 0.62, 1.35, () => {
    const n = noise(26), f = filter('band', 2.2), boom = osc(), parts = [2093, 2637, 3322, 4186, 5274, 6272].map((hz, i) => ({ o: osc(), hz, at: 0.44 + i * 0.035 }));
    return (t) => f(n(), slide(300, 3600, t, 0.44)) * (t < 0.44 ? (t / 0.44) ** 2 * (0.65 + 0.35 * Math.sin(t * t * 420)) : 0) * 1.5
      + boom(slide(190, 60, t - 0.44, 0.2)) * hit(t - 0.44, 0.12) * 1.3
      + parts.reduce((sum, p) => sum + p.o(p.hz * (1 + 0.004 * Math.sin(t * 60))) * hit(t - p.at, 0.22) * 0.3, 0);
  }),
  /** Three claws, one after the other, and a dull shell. */
  parcel_latch: once('Parcel: latches on', 0.62, 0.36, () => {
    const n = noise(31), f = filter('band', 2.4), thud = osc(), ping = osc();
    return (t) => { const x = n(); return [0, 0.045, 0.08].reduce((sum, at, i) => sum + f(x, 2400 + i * 500) * hit(t - at, 0.009, 0.0008), 0) * 1.4 + thud(slide(210, 82, t, 0.08)) * hit(t, 0.07) * 1.3 + ping(1480) * hit(t - 0.08, 0.05) * 0.3; };
  }),
  parcel_tick: once('Parcel: tick', 0.42, 0.075, () => {
    const n = noise(32), f = filter('band', 5), o = osc();
    return (t) => f(n(), 2900) * hit(t, 0.006, 0.0005) * 1.6 + o(1750) * hit(t, 0.012, 0.0008) * 0.7;
  }),
  /** Off one kart and on to the next. */
  parcel_pass: once('Parcel: passed', 0.55, 0.32, () => {
    const n = noise(33), f = filter('band', 1.8), o = osc('tri');
    return (t) => f(n(), slide(700, 2600, t, 0.2)) * Math.sin(Math.PI * Math.min(1, t / 0.26)) * 1.1 + o(slide(260, 720, t, 0.18)) * hit(t, 0.09, 0.01) * 0.5;
  }),
  /** A harsh buzzer that climbs for exactly the last second. */
  parcel_final: once('Parcel: last second', 0.4, 0.98, () => {
    const a = osc('square'), b = osc('saw'), f = filter('low', 1);
    return (t) => { const hz = slide(520, 1120, t, 0.98), on = (t * 8) % 1 < 0.62 ? 1 : 0.12; return f((a(hz) + b(hz * 1.012)) * on, 2600) * (0.55 + 0.45 * t); };
  }),
  parcel_boom: once('Parcel: deep blast', 0.95, 1.5, () => {
    const n = noise(35), low = filter('low', 0.8), sub = osc();
    return (t) => drive(low(n(), slide(3200, 130, t, 0.7)) * hit(t, 0.3, 0.001) * 2 + sub(slide(98, 31, t, 0.5)) * hit(t, 0.42, 0.003) * 1.4, 1.5);
  }),
} satisfies Record<string, BuiltSound>;

export type MemeCueId = 'throw' | 'throwGold' | 'slap' | 'slapBig' | 'catch' | 'fumble' | 'miss' | 'lost' | 'gold' | 'batted' | 'launch' | 'stick' | 'whiff' | 'tick' | 'tickFast' | 'pass' | 'drop' | 'final' | 'blast';
interface Cue { key: GameSoundKey | keyof typeof MEME_SOUNDS; gain: number; rate: number; range?: number }
/** Every one-shot sound of the two weapons. To give one its own recording, add the file to `gameSounds.ts` and change its key here. */
export const MEME_CUES: Record<MemeCueId, readonly Cue[]> = {
  throw: [{ key: 'chappal_whoosh', gain: 1, rate: 1 }],
  throwGold: [{ key: 'chappal_whoosh', gain: 1.25, rate: 0.78 }, { key: 'swing', gain: 0.7, rate: 0.85 }],
  slap: [{ key: 'chappal_slap', gain: 1, rate: 1, range: 60 }],
  slapBig: [{ key: 'chappal_slap', gain: 1.25, rate: 0.8, range: 70 }, { key: 'bump', gain: 0.6, rate: 0.9, range: 60 }],
  catch: [{ key: 'chappal_catch', gain: 1, rate: 1, range: 30 }],
  fumble: [{ key: 'chappal_slip', gain: 1, rate: 1 }],
  miss: [{ key: 'chappal_bonk', gain: 1.1, rate: 1, range: 50 }, { key: 'chappal_slap', gain: 0.5, rate: 1.15, range: 50 }],
  lost: [{ key: 'chappal_slip', gain: 0.6, rate: 0.75, range: 30 }],
  gold: [{ key: 'chappal_gold', gain: 1, rate: 1, range: 60 }],
  batted: [{ key: 'chappal_slap', gain: 1.1, rate: 0.7, range: 60 }],
  launch: [{ key: 'grenade_throw', gain: 2.4, rate: 0.7 }, { key: 'mine_drop', gain: 1, rate: 1.3 }],
  stick: [{ key: 'parcel_latch', gain: 1.15, rate: 1, range: 55 }],
  whiff: [{ key: 'mine_fizzle', gain: 1.3, rate: 1.1, range: 35 }],
  tick: [{ key: 'parcel_tick', gain: 1, rate: 1, range: 32 }],
  tickFast: [{ key: 'parcel_tick', gain: 1.2, rate: 1.22, range: 40 }],
  pass: [{ key: 'parcel_pass', gain: 1, rate: 1, range: 50 }, { key: 'parcel_latch', gain: 0.9, rate: 1.15, range: 50 }],
  drop: [{ key: 'mine_drop', gain: 1, rate: 0.8, range: 40 }],
  final: [{ key: 'parcel_final', gain: 1, rate: 1, range: 48 }],
  blast: [{ key: 'parcel_boom', gain: 1, rate: 1, range: 75 }, { key: 'explosion_grenade', gain: 0.9, rate: 0.82, range: 75 }],
};
