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
