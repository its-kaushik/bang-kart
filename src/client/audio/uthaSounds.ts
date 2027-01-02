import type { BuiltSound } from './gameSounds';
import { drive, filter, hit, noise, osc, render, renderLoop, slide } from './synth';

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: false, make: () => render(seconds, make) });
const loop = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: true, make: () => renderLoop(seconds, make) });
/** Struck bells, each at its own moment: [pitch, start, fall, level]. */
const bells = (all: readonly (readonly [number, number, number, number])[]) => {
  const made = all.map(([hz, at, fall, level]) => ({ a: osc(), b: osc(), hz, at, fall, level }));
  return (t: number) => made.reduce((s, b) => (t < b.at ? s : s + (b.a(b.hz) + .35 * b.b(b.hz * 2.756) * Math.exp(-(t - b.at) * 16)) * b.level * hit(t - b.at, b.fall, .001)), 0);
};

/** Made from maths, like Ruko's. Original, and noises rather than tunes. Nobody speaks here: the recording comes with the `activate` event. */
export const UTHA_SOUNDS = {
  /** A low knock under a rush of air going up. It leaves the middle free for the spoken line. */
  utha_lift: once('Utha: lift', .8, 1.15, () => {
    const n = noise(121), f = filter('band', .9), sub = osc(), up = osc('tri'), b = bells([[1568, .06, .3, .3], [2349, .12, .3, .24], [3136, .2, .32, .18]]);
    return (t) => sub(slide(62, 128, t, .4)) * hit(t, .26, .003) * 1.6 + f(n(), slide(320, 4200, t, .7)) * hit(t - .02, .34, .09) * 1.7 + up(slide(110, 440, t, .6)) * hit(t, .24, .05) * .4 + b(t);
  }),
  /** Being held up: three soft notes that beat against each other. */
  utha_float: loop('Utha: floating', .17, 2, () => {
    const a = osc(), b = osc(), c = osc(), n = noise(122), f = filter('band', 5);
    return (t) => { const w = Math.sin(t * Math.PI); return a(261.5) * (.5 + .15 * w) + b(392) * (.34 - .1 * w) + c(523.5) * .16 + f(n(), 2600 + 500 * w) * .5; };
  }),
  /** Air going past. The game raises it with height, and lets it go as the dive ends. */
  utha_wind: loop('Utha: wind', .34, 1.6, () => { const n = noise(123), f = filter('band', 1.1), g = noise(124), h = filter('low', .8); return (t) => { const w = Math.sin(t * Math.PI * 2 / 1.6); return f(n(), 760 + 260 * w) * 1.3 + h(g(), 300) * .8; }; }),
  /** The mark can be used now. */
  utha_target: once('Utha: slam ready', .42, .24, () => { const b = bells([[1175, 0, .05, .8], [1760, .06, .09, .9]]); return (t) => b(t); }),
  /** Pressed too soon. */
  utha_refuse: once('Utha: need clearance', .42, .24, () => { const o = osc('square'), f = filter('low', 1); return (t) => f(o(t < .1 ? 165 : 139), 620) * (hit(t, .05, .002) + hit(t - .1, .06, .002)); }),
  /** Two hard clacks and a rising alarm, just as long as the warning. */
  utha_lock: once('Utha: locked, incoming', .72, .4, () => {
    const n = noise(125), f = filter('band', 2), o = osc('saw'), g = filter('low', 1.6);
    return (t) => f(n(), 2100) * (hit(t, .012, .0004) + hit(t - .06, .014, .0004)) * 2.2 + g(o(slide(330, 990, t - .06, .3)), 1900) * hit(t - .06, .3, .01) * .7 * (.65 + .35 * Math.sign(Math.sin(t * 150)));
  }),
  /** Straight down. */
  utha_dive: once('Utha: dive', .78, .7, () => { const n = noise(126), f = filter('band', 1.2), o = osc('tri'); return (t) => f(n(), slide(4600, 700, t, .5)) * hit(t, .3, .02) * 1.8 + o(slide(1320, 180, t, .5)) * hit(t, .26, .01) * .6; }),
  /** One landing, however many it hits. */
  utha_slam: once('Utha: slam', 1, 1.5, () => {
    const n = noise(127), low = filter('low', .9), sub = osc(), c = noise(128), cf = filter('band', 1.2), rocks = noise(129), rf = filter('low', 1);
    return (t) => {
      let fall = 0;
      for (let i = 0; i < 7; i++) fall += hit(t - .26 - i * .11 - (i % 3) * .03, .03, .001) * (1 - i * .11);
      return drive(sub(slide(120, 27, t, .34)) * hit(t, .36, .001) * 2.1 + low(n(), slide(4200, 160, t, .4)) * hit(t, .2, .001) * 1.9 + cf(c(), 2300) * hit(t, .022, .0004) * 1.6, 1.5) + rf(rocks(), 900) * fall * .7;
    };
  }),
  /** The light goes out, and everything with it goes down. */
  utha_cancel: once('Utha: caster down', .8, .95, () => {
    const a = osc('tri'), b = osc('tri'), n = noise(130), f = filter('band', 1), sub = osc();
    return (t) => { const wow = 1 + .03 * Math.sin(t * 40); return (a(slide(784, 98, t, .6) * wow) + .7 * b(slide(587, 73, t, .6) * wow)) * hit(t, .4, .004) * .6 + f(n(), slide(3400, 260, t, .5)) * hit(t, .24, .004) * 1.2 + sub(slide(110, 40, t - .5, .15)) * hit(t - .5, .12, .002) * 1.2; };
  }),
  utha_fade: once('Utha: time up', .42, .6, () => { const b = bells([[1568, 0, .14, .5], [1175, .1, .16, .5], [784, .2, .2, .5]]), n = noise(131), f = filter('band', 1); return (t) => b(t) + f(n(), slide(2200, 400, t, .5)) * hit(t, .16, .03) * .7; }),
  utha_tick: once('Utha: last moments', .4, .09, () => { const b = bells([[2093, 0, .02, .9]]), n = noise(132), f = filter('high', .8); return (t) => b(t) + f(n(), 3800) * hit(t, .006, .0004); }),
} satisfies Record<string, BuiltSound>;

export type UthaCueId = 'lift' | 'target' | 'refuse' | 'lock' | 'dive' | 'slam' | 'cancel' | 'fade' | 'tick';
/** Every one-shot sound of it. To give one its own recording, add the file to `gameSounds.ts` and change its key here. */
export const UTHA_CUES: Record<UthaCueId, readonly { key: keyof typeof UTHA_SOUNDS; gain: number; rate: number; range?: number }[]> = {
  lift: [{ key: 'utha_lift', gain: 1, rate: 1, range: 70 }],
  target: [{ key: 'utha_target', gain: 1, rate: 1 }],
  refuse: [{ key: 'utha_refuse', gain: 1, rate: 1 }],
  lock: [{ key: 'utha_lock', gain: 1, rate: 1, range: 45 }],
  dive: [{ key: 'utha_dive', gain: 1, rate: 1, range: 50 }],
  slam: [{ key: 'utha_slam', gain: 1, rate: 1, range: 80 }],
  cancel: [{ key: 'utha_cancel', gain: 1, rate: 1, range: 60 }],
  fade: [{ key: 'utha_fade', gain: 1, rate: 1, range: 32 }],
  tick: [{ key: 'utha_tick', gain: 1, rate: 1 }],
};
