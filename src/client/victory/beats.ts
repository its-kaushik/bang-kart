/**
 * Timing for every act, in seconds from the start. The models and the sound generator both read this file,
 * so a change here moves picture and sound together. Run `node phase-2c5/victory/sounds.mjs` afterwards.
 * Keep it free of imports: Node loads it directly.
 */
export const BEATS = {
  'trophy-flex': { length: 5.6, hero: 3.3, out: 0.3, drop: 0.95, land: 1.35, hoist: 2.05, flex: 2.5, kiss: 3.75, back: 4.9 },
  'deal-with-it': { length: 5.4, hero: 3.9, out: 0.25, fold: 0.7, drop: 1.0, land: 2.5, nod: 2.75, text: 2.95, lift: 4.55, back: 4.8 },
  'money-rain': { length: 5.6, hero: 3.9, out: 0.25, rain: 0.75, wide: 3.35, back: 4.95 },
  gigachad: { length: 6, hero: 4.2, out: 0.25, charge: 0.85, burst: 1.4, second: 2.35, pose: 3.25, ting: 3.8, relax: 5.0, back: 5.3 },
  'grave-dancing': { length: 6, hero: 2.35, rise: 0.25, out: 0.55, dance: 1.1, kick: 2.8, ghost: 3.1, stomp: 4.2, back: 5.3 },
  'accidental-launch': { length: 6.3, hero: 2.61, out: 0.2, fuse: 0.95, look: 1.45, shock: 1.8, launch: 2.3, gone: 3.0, twinkle: 3.1, fall: 3.45, land: 4.0, dizzy: 4.3, back: 5.7 },
} as const;

/** Beats per second of the Grave Dancing tune. */
export const TEMPO = 2.4;
