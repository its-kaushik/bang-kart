import type { Flip } from '../air/view';
import type { EliminationId } from '../flair';
import type { GameSoundKey } from './gameSounds';

interface Cue { key: GameSoundKey | EliminationId; gain: number; rate: number; range?: number }
export type AirCueId = 'jump' | 'double' | 'flipFront' | 'flipBack' | 'flipRoll' | 'landLight' | 'landHeavy';

/**
 * Every one-shot sound of a jump. None has a recording of its own yet: each borrows one, at another pitch and level.
 * To give a cue its own sound, add the file to `gameSounds.ts` and change its key here.
 */
export const AIR_CUES: Record<AirCueId, readonly Cue[]> = {
  // A short push of air with the springs letting go under it.
  jump: [{ key: 'grenade_throw', gain: 0.85, rate: 1.4 }, { key: 'metal_tap', gain: 0.22, rate: 0.7 }],
  // Higher and brighter than the first, with nothing from the ground in it.
  double: [{ key: 'grenade_throw', gain: 1, rate: 1.95 }, { key: 'shield_on', gain: 0.42, rate: 2.3 }],
  // The bat's whoosh. Forward is quick, backward is long and low, and a roll sits above both.
  flipFront: [{ key: 'swing', gain: 0.62, rate: 1.05 }],
  flipBack: [{ key: 'swing', gain: 0.66, rate: 0.78 }],
  flipRoll: [{ key: 'swing', gain: 0.56, rate: 1.3 }],
  landLight: [{ key: 'wall_light', gain: 0.75, rate: 0.85 }],
  landHeavy: [{ key: 'bump', gain: 0.7, rate: 0.66 }, { key: 'wall_heavy', gain: 0.4, rate: 0.85 }],
};
export const FLIP_CUE: Record<Flip, AirCueId> = { front: 'flipFront', back: 'flipBack', left: 'flipRoll', right: 'flipRoll' };
/** Force of a landing, from 0 to 1, below which it is silent, and from which it is heavy. */
export const LANDS = { silent: 0.08, heavy: 0.62 } as const;
/** Someone else's jump is only worth hearing up close, and quieter. */
export const AIR_RIVAL = { range: 22, gain: 0.6 } as const;
/** Extra wind while you are off the ground, on top of the wind of your speed. */
export const AIR_WIND = 0.3;

export type FlightCueId = 'ignite' | 'dry' | 'stunt' | 'stuntDouble' | 'perfect' | 'dodge' | 'airKo';
/**
 * The one-shot sounds of flying. Borrowed again, like the ones above: there is no dedicated recording for any of them.
 * Rewards keep to the chime of the boost pads, higher for the harder feat.
 */
export const FLIGHT_CUES: Record<FlightCueId, readonly Cue[]> = {
  ignite: [{ key: 'ignite', gain: 0.7, rate: 1.5 }, { key: 'rocket_launch', gain: 0.3, rate: 1.45 }],
  // Nothing left to burn: a click and a wheeze. Lower than the click of an empty weapon.
  dry: [{ key: 'empty', gain: 0.8, rate: 0.65 }, { key: 'mine_fizzle', gain: 1.3, rate: 1.25 }],
  stunt: [{ key: 'crate_pickup', gain: 1.15, rate: 1.6 }],
  stuntDouble: [{ key: 'crate_pickup', gain: 1.3, rate: 1.8 }, { key: 'ko_yours', gain: 0.35, rate: 1.5 }],
  // On top of the stunt it belongs to.
  perfect: [{ key: 'shield_on', gain: 0.4, rate: 1.9 }],
  // The rocket cutting past, then the chime.
  dodge: [{ key: 'swing', gain: 0.9, rate: 1.6 }, { key: 'crate_pickup', gain: 0.9, rate: 2 }],
  airKo: [{ key: 'crate_pickup', gain: 1.3, rate: 1.9 }],
};
/** Sounds that last as long as the flight does. `roll` grows with how fast the kart turns over, from and to these radians per second. */
export const FLIGHT_LOOPS = {
  thrust: { key: 'rocket_fly', gain: 0.75, rate: 0.72 },
  roll: { key: 'wind', gain: 0.7, rate: [1.15, 1.6], from: 1.5, to: 6 },
} as const;
/** A flying rival is heard from further off than a jumping one, and not at full strength. */
export const FLIGHT_RIVAL = { range: 34, gain: 0.6 } as const;
/** More wind on top of AIR_WIND under thrust. */
export const FLIGHT_WIND = 0.2;
