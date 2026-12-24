import { BAT } from '../../shared/combat/config';
import { hit, osc, render } from './synth';
import index from './recordings.json';

/** A sound cut from real recordings. See `tools/audio/build.py` for how, and ASSETS.md for the sources. */
export interface GameSound {
  label: string;
  /** Mix level before distance, user trims and bus volume. */
  gain: number;
  loop: boolean;
  /** Takes of the same sound. One is picked at random each time. */
  files: string[];
  /** Short movements within a single recorded effect. */
  motion?: { seconds: number; sweep?: number; endRate?: number; fade?: boolean };
}

export interface BuiltSound { gain: number; loop: boolean; label: string; make(): Float32Array<ArrayBuffer> }

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): BuiltSound =>
  ({ label, gain, loop: false, make: () => render(seconds, make) });

export const MAP_SOUNDS = {
  // Bellshot Bay: hum, prime, tierce, quint and nominal of a small ship's bell.
  ship_bell: once('Ship\'s bell', 0.3, 1.6, () => {
    const parts = [[0.5, 0.35, 0.5], [1, 1, 0.42], [1.19, 0.55, 0.3], [1.5, 0.4, 0.24], [2, 0.6, 0.2], [2.74, 0.25, 0.1], [4.1, 0.14, 0.05]]
      .map(([ratio, level, fall]) => ({ o: osc(), ratio, level, fall }));
    return (t) => parts.reduce((sum, p) => sum + p.o(588 * p.ratio) * p.level * hit(t, p.fall, 0.004), 0);
  }),
};

const recordings: Record<string, { loop?: number; intro?: number }> = index;
const sound = (label: string, gain: number, ...files: string[]) => ({ label, gain, files });

const LIST = {
  // Driving
  scrub: sound('Tyre scrub', 0.32),
  skid: sound('Drift squeal', 0.54),
  rattle: sound('Checkout: basket rattle', 0.19),
  brake: sound('Brake squeal', 0.26),
  wind: sound('Speed: wind', 0.3),
  scrape: sound('Wall scrape', 0.43),
  reverse: sound('Reverse whine', 0.22),
  // Collisions
  wall_light: sound('Wall tap', 0.4),
  wall_heavy: sound('Wall crash', 0.75),
  metal_tap: sound('Steel panel hit', 0.48),
  metal_crash: sound('Steel crash', 0.76),
  wood_tap: sound('Wood knock', 0.48),
  wood_crash: sound('Wood crash', 0.72),
  bump: sound('Kart to kart bump', 0.7, 'bump', 'bump_alt'),
  // Weapons
  rocket_launch: sound('Rocket launch', 1.06),
  rocket_fly: sound('Rocket in flight', 0.27),
  explosion_rocket: sound('Rocket explosion', 1.05),
  explosion_grenade: sound('Grenade explosion', 0.95),
  explosion_mine: sound('Landmine explosion', 0.92),
  gun_shot: sound('Machine gun shot', 0.82, 'gun_shot_0', 'gun_shot_1', 'gun_shot_2', 'gun_shot_3'),
  gun_hit_kart: sound('Bullet hits kart', 0.52),
  gun_hit_wall: sound('Bullet hits wall', 0.43),
  gun_hit_steel: sound('Bullet hits steel', 0.44),
  gun_hit_wood: sound('Bullet hits wood', 0.41),
  grenade_throw: sound('Grenade throw', 0.3),
  grenade_bounce: sound('Grenade bounce', 0.34),
  mine_drop: sound('Landmine drop', 0.44, 'mine_drop', 'mine_drop_alt'),
  mine_fizzle: sound('Landmine expires', 0.22),
  shield_on: sound('Shield on', 0.45),
  shield_hum: sound('Shield hum', 0.28),
  shield_block: sound('Shield blocks a hit', 0.5),
  shield_off: sound('Shield off', 0.36),
  flame: sound('Flamethrower', 0.68),
  ignite: sound('Catching fire', 0.55),
  horn: sound('Horn blast', 0.84),
  swing: sound('Bat swing', 0.78, 'swing', 'swing_alt', 'swing_fast'),
  hit: sound('Bat hit', 0.8, 'hit', 'hit_alt'),
  // Feedback
  crate_pickup: sound('Crate pickup', 0.15),
  crate_back: sound('Crate returns', 0.085),
  hit_confirm: sound('You hit someone', 0.3),
  hurt: sound('You take damage', 0.5),
  low_health: sound('Low health', 0.13),
  empty: sound('Weapon empty', 0.35),
  ko: sound('Kart knocked out', 0.85),
  ko_yours: sound('Your knockout', 0.4),
  respawn: sound('Respawn', 0.32),
  // Menus
  ui_hover: sound('Menu hover', 0.1),
  ui_click: sound('Menu click', 0.28),
  ui_open: sound('Pause', 0.25),
  ui_back: sound('Back and resume', 0.25),
  ui_select: sound('Garage: driver or style chosen', 0.28),
  ui_confirm: sound('Garage: try in practice', 0.32),
};

export type GameSoundKey = keyof typeof LIST;
// The blade crosses the centre halfway through BAT.active. The visible horn wave lasts 420 ms.
const motion: Record<string, GameSound['motion']> = {
  swing: { seconds: BAT.active, sweep: 0.65 },
  horn: { seconds: 0.42, endRate: 0.9, fade: true },
};

export const GAME_SOUNDS = Object.fromEntries(Object.entries(LIST).map(([key, s]) => {
  const files = s.files.length ? s.files : [key];
  return [key, { ...s, files, motion: motion[key], loop: recordings[files[0]].loop !== undefined }];
})) as Record<GameSoundKey, GameSound>;

/** Every recording the game itself uses. Meme voices are separate. */
export const RECORDINGS = Object.keys(recordings);
export const assetOf = (file: string) => `audio/game/${file}.mp3`;
/** Seconds one round of a loop lasts, or undefined for a sound that ends. */
export const loopOf = (file: string) => recordings[file]?.loop;
/** Attack played once before the repeating section. */
export const introOf = (file: string) => recordings[file]?.intro ?? 0;
