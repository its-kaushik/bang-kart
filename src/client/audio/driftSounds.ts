import type { EliminationId } from '../flair';
import type { Tier } from '../drift/view';
import type { GameSoundKey } from './gameSounds';

/** One sound to play, reshaped from something the game already has. */
interface Cue { key: GameSoundKey | EliminationId; gain: number; rate: number; range?: number }
export type DriftCueId = 'charge1' | 'charge2' | 'charge3' | 'release1' | 'release2' | 'release3' | 'padSmall' | 'padLarge' | 'padSmallBack' | 'padLargeBack';

/**
 * Every one-shot sound of drifting and the pads. None has a recording of its own yet: each borrows one, at another
 * pitch and level. To give a cue its own sound, add the file to `gameSounds.ts` and change its key here.
 */
export const DRIFT_CUES: Record<DriftCueId, readonly Cue[]> = {
  // Each is louder than the last. Blue is a dry tick that only the Garage uses otherwise: at a low pitch, the swell that
  // orange and purple borrow is too much like a shield going up.
  charge1: [{ key: 'ui_select', gain: 0.7, rate: 1 }],
  charge2: [{ key: 'shield_on', gain: 0.58, rate: 1.62 }],
  charge3: [{ key: 'shield_on', gain: 0.78, rate: 2.05 }, { key: 'crate_pickup', gain: 0.9, rate: 1.7 }],
  release1: [{ key: 'grenade_throw', gain: 0.8, rate: 1.15 }],
  release2: [{ key: 'grenade_throw', gain: 1.1, rate: 1 }],
  release3: [{ key: 'grenade_throw', gain: 1.45, rate: 0.82 }],
  padSmall: [{ key: 'crate_pickup', gain: 1.1, rate: 1.4, range: 22 }],
  padLarge: [{ key: 'crate_pickup', gain: 1.5, rate: 1.05, range: 34 }, { key: 'respawn', gain: 0.75, rate: 1.3, range: 34 }],
  padSmallBack: [{ key: 'crate_back', gain: 1, rate: 1.35, range: 20 }],
  padLargeBack: [{ key: 'crate_back', gain: 1.7, rate: 0.85, range: 34 }],
};
/** Someone else's charge is only worth hearing up close. */
export const RIVAL_RANGE = 24;

/** The crackle under a charged slide: louder and higher with each tier. Borrows the loop of Live Wire. */
export const CHARGE_HUM = { key: 'live-wire', gain: [0, 0.14, 0.24, 0.4], rate: [1, 0.8, 1, 1.3] } as const;
/** A drift's release kicks the sound of the trail harder than E does, by tier. */
export const RELEASE_KICK: Record<Tier, number> = { 0: 1, 1: 1, 2: 1.3, 3: 1.65 };
/** Extra squeal as the tyres break away, which fades over `seconds`. */
export const BITE = { gain: 0.45, rate: 0.14, seconds: 0.28 } as const;
