import type { BuiltSound } from './gameSounds';
import { drive, filter, hit, noise, osc, render, renderLoop, slide } from './synth';

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: false, make: () => render(seconds, make) });
const loop = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound => ({ label, gain, loop: true, make: () => renderLoop(seconds, make) });

/** Made from maths, like the others. Original, and noises rather than tunes. Nobody speaks here: the recording comes with the `activate` event. */
export const STEALTH_SOUNDS = {
  /** Air pulled in and shut. Only the driver hears it, under the spoken line. */
  stealth_vanish: once('India: vanish', .5, .8, () => { const n = noise(141), f = filter('band', 1.6), a = osc(), b = osc('tri'); return (t) => f(n(), slide(500, 5200, t, .45)) * Math.min(1, t / .3) * hit(t - .02, .3, .2) * 1.6 + a(slide(880, 110, t, .5)) * hit(t, .24, .02) * .5 + b(slide(1760, 3520, t - .3, .3)) * hit(t - .3, .1, .02) * .3; }),
  /** Their own quiet: a low room tone that breathes. */
  stealth_hush: loop('India: unseen', .16, 2.4, () => { const n = noise(142), f = filter('low', 1.2), a = osc(), b = osc(); return (t) => { const w = Math.sin(t * Math.PI * 2 / 2.4); return f(n(), 420 + 160 * w) * .9 + a(73.4) * (.5 + .2 * w) + b(110.3) * .2; }; }),
  /** Two thuds that belong together. Low, with enough of a knock to be heard on a laptop. */
  stealth_heart: once('India: heartbeat', .9, .42, () => {
    const a = osc(), b = osc(), n = noise(143), f = filter('low', 1.4);
    return (t) => { const u = t - .15; return drive(a(slide(118, 52, t, .09)) * hit(t, .06, .003) * 1.5 + b(slide(104, 46, u, .09)) * hit(u, .075, .003) * 1.15 + f(n(), 340) * (hit(t, .02, .001) + .7 * hit(u, .022, .001)) * 1.4, 1.3); };
  }),
  /** A blade out of its sheath, as long as the warning, then nothing. */
  stealth_lock: once('India: dash warning', .85, .34, () => {
    const n = noise(144), f = filter('band', 7), g = filter('high', 1), a = osc('tri'), b = osc();
    return (t) => f(n(), slide(2400, 7600, t, .16)) * hit(t, .12, .02) * 2.6 + g(n(), 6000) * hit(t, .02, .0005) * .8 + (a(3136) * .5 + b(4699) * .4) * hit(t - .1, .1, .002);
  }),
  stealth_dash: once('India: dash', .9, .5, () => { const n = noise(145), f = filter('band', 1.1), o = osc('saw'), g = filter('low', 1), s = osc(); return (t) => f(n(), slide(6200, 520, t, .3)) * hit(t, .16, .004) * 2.2 + g(o(slide(420, 70, t, .26)), 1500) * hit(t, .15, .004) * .8 + s(slide(150, 45, t, .2)) * hit(t, .14, .002); }),
  /** Two cuts and a deep blow under them. */
  stealth_strike: once('India: takedown', 1, 1, () => {
    const n = noise(146), f = filter('band', 3), s = osc(), l = noise(147), h = filter('low', .9), r = osc('tri');
    return (t) => { const u = t - .075; return drive(f(n(), slide(7000, 1500, t % .075, .06)) * (hit(t, .035, .0008) + 1.1 * hit(u, .05, .0008)) * 2.6 + s(slide(130, 30, u, .28)) * hit(u, .3, .001) * 2 + h(l(), slide(2600, 180, u, .3)) * hit(u, .16, .001) * 1.6 + r(2217) * hit(u, .28, .002) * .16, 1.4); };
  }),
  /** Struck metal, and the push back. */
  stealth_clang: once('India: blocked, thrown back', .95, .95, () => {
    const parts = [587, 933, 1481, 2093, 2794].map((hz, i) => ({ o: osc(), hz, fall: .34 / (1 + i * .45), level: 1 / (1 + i * .5) })), n = noise(148), f = filter('band', 1.4), s = osc();
    return (t) => parts.reduce((sum, p) => sum + p.o(p.hz * (1 + .004 * Math.sin(t * 60))) * hit(t, p.fall, .0006) * p.level, 0) * .5 + f(n(), 3200) * hit(t, .02, .0004) * 1.8 + s(slide(210, 60, t - .04, .22)) * hit(t - .04, .16, .003) * 1.1;
  }),
  /** Swallowed by somebody's bank. */
  stealth_gulp: once('India: swallowed', .8, .5, () => { const s = osc(), n = noise(149), f = filter('low', 2.4); return (t) => s(slide(90, 330, t, .13)) * hit(t, .09, .006) * 1.2 + s(slide(330, 70, t - .13, .2)) * hit(t - .13, .12, .004) + f(n(), slide(900, 200, t, .3)) * hit(t, .12, .01); }),
  /** A swing through nothing, then an engine that will not catch. */
  stealth_whiff: once('India: dash missed', .8, .85, () => {
    const n = noise(150), f = filter('band', 1), o = osc('saw'), g = filter('low', 1.3), c = noise(151), h = filter('low', 1);
    return (t) => { let sputter = 0; for (const [at, level] of [[.16, 1], [.29, .8], [.45, .6]]) sputter += (g(o(74 - at * 40), 520) * 1.3 + h(c(), 700) * .8) * hit(t - at, .045, .004) * level; return f(n(), slide(3800, 380, t, .25)) * hit(t, .12, .01) * 1.6 + sputter; };
  }),
  stealth_wall: once('India: dash into a wall', .85, .5, () => { const n = noise(152), f = filter('low', 1), s = osc(), c = filter('band', 2); return (t) => f(n(), slide(3000, 240, t, .16)) * hit(t, .1, .0008) * 2 + s(slide(120, 42, t, .12)) * hit(t, .13, .001) * 1.4 + c(n(), 1900) * hit(t, .03, .0005); }),
  /** Back in sight. */
  stealth_appear: once('India: seen again', .5, .5, () => { const n = noise(153), f = filter('band', 1.4), a = osc('tri'); return (t) => f(n(), slide(5200, 700, t, .3)) * hit(t, .16, .01) * 1.3 + a(slide(330, 660, t, .16)) * hit(t, .14, .006) * .5; }),
  stealth_tick: once('India: last second', .42, .1, () => { const a = osc(), n = noise(154), f = filter('high', .8); return (t) => a(1318) * hit(t, .028, .001) + f(n(), 4000) * hit(t, .005, .0004) * .8; }),
} satisfies Record<string, BuiltSound>;

export type StealthCueId = 'vanish' | 'heart' | 'lock' | 'dash' | 'strike' | 'clang' | 'gulp' | 'whiff' | 'wall' | 'appear' | 'tick';
/** Every one-shot sound of it. To give one its own recording, add the file to `gameSounds.ts` and change its key here. */
export const STEALTH_CUES: Record<StealthCueId, readonly { key: keyof typeof STEALTH_SOUNDS; gain: number; rate: number; range?: number }[]> = {
  vanish: [{ key: 'stealth_vanish', gain: 1, rate: 1 }],
  heart: [{ key: 'stealth_heart', gain: 1, rate: 1 }],
  lock: [{ key: 'stealth_lock', gain: 1, rate: 1, range: 42 }],
  dash: [{ key: 'stealth_dash', gain: 1, rate: 1, range: 45 }],
  strike: [{ key: 'stealth_strike', gain: 1, rate: 1, range: 60 }],
  clang: [{ key: 'stealth_clang', gain: 1, rate: 1, range: 55 }],
  gulp: [{ key: 'stealth_gulp', gain: 1, rate: 1, range: 45 }],
  whiff: [{ key: 'stealth_whiff', gain: 1, rate: 1, range: 32 }],
  wall: [{ key: 'stealth_wall', gain: 1, rate: 1, range: 45 }, { key: 'stealth_whiff', gain: .6, rate: 1, range: 30 }],
  appear: [{ key: 'stealth_appear', gain: 1, rate: 1, range: 24 }],
  tick: [{ key: 'stealth_tick', gain: 1, rate: 1 }],
};
