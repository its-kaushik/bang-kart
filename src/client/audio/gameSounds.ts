import index from './recordings.json';

/** A sound cut from real recordings. See `tools/audio/build.py` for how, and ASSETS.md for the sources. */
export interface GameSound {
  label: string;
  /** Every file has the same loudness, so this alone sets the balance. */
  gain: number;
  loop: boolean;
  /** Takes of the same sound. One is picked at random each time. */
  files: string[];
}

const recordings: Record<string, { loop?: number }> = index;
const sound = (label: string, gain: number, ...files: string[]) => ({ label, gain, files });

const LIST = {
  // Driving
  skid: sound('Tyre screech', 0.6),
  brake: sound('Brake squeal', 0.26),
  wind: sound('Speed: wind', 0.3),
  scrape: sound('Wall scrape', 0.6),
  reverse: sound('Reverse whine', 0.22),
  // Collisions
  wall_light: sound('Wall tap', 0.4),
  wall_heavy: sound('Wall crash', 0.75),
  bump: sound('Kart to kart bump', 0.6),
  // Weapons
  rocket_launch: sound('Rocket launch', 0.65),
  rocket_fly: sound('Rocket in flight', 0.6),
  explosion_rocket: sound('Rocket explosion', 0.9),
  explosion_grenade: sound('Grenade explosion', 0.95),
  explosion_mine: sound('Landmine explosion', 0.92),
  gun_shot: sound('Machine gun shot', 0.42, 'gun_shot_0', 'gun_shot_1'),
  gun_hit_kart: sound('Bullet hits kart', 0.26),
  gun_hit_wall: sound('Bullet hits wall', 0.22),
  grenade_throw: sound('Grenade throw', 0.3),
  grenade_bounce: sound('Grenade bounce', 0.34),
  mine_drop: sound('Landmine drop', 0.4),
  mine_fizzle: sound('Landmine expires', 0.22),
  shield_on: sound('Shield on', 0.45),
  shield_hum: sound('Shield hum', 0.28),
  shield_block: sound('Shield blocks a hit', 0.5),
  shield_off: sound('Shield off', 0.36),
  flame: sound('Flamethrower', 0.75),
  ignite: sound('Catching fire', 0.55),
  horn: sound('Horn blast', 0.55),
  swing: sound('Bat swing', 0.36),
  hit: sound('Bat hit', 0.6),
  // Feedback
  crate_pickup: sound('Crate pickup', 0.45),
  crate_back: sound('Crate returns', 0.18),
  hit_confirm: sound('You hit someone', 0.3),
  hurt: sound('You take damage', 0.5),
  low_health: sound('Low health', 0.2),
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
export const GAME_SOUNDS = Object.fromEntries(Object.entries(LIST).map(([key, s]) => {
  const files = s.files.length ? s.files : [key];
  return [key, { ...s, files, loop: recordings[files[0]].loop !== undefined }];
})) as Record<GameSoundKey, GameSound>;

/** Every recording the game itself uses. Meme voices are separate. */
export const RECORDINGS = Object.keys(recordings);
export const assetOf = (file: string) => `audio/game/${file}.mp3`;
/** Seconds one round of a loop lasts, or undefined for a sound that ends. */
export const loopOf = (file: string) => recordings[file]?.loop;
