import type { RewardReason } from '../boost/rewards';
import type { EliminationId } from '../flair';
import type { GameSoundKey } from './gameSounds';

interface Cue { key: GameSoundKey | EliminationId; gain: number; rate: number; range?: number }
export type RamCueId = 'ram' | 'ramBig' | 'ramMutual' | 'rewardKo' | 'rewardDeflect' | 'rewardRam' | 'overboost' | 'warn1' | 'warn2' | 'warn3' | 'overheat' | 'locked' | 'ready';

/**
 * Every one-shot sound of ramming, rewards and heat. None has a recording of its own yet: each borrows one, at
 * another pitch and level. To give a cue its own sound, add the file to `gameSounds.ts` and change its key here.
 */
export const RAM_CUES: Record<RamCueId, readonly Cue[]> = {
  // The bump everyone knows, much lower, with steel on top. Harder ones add the thud of a wall.
  ram: [{ key: 'bump', gain: 1.25, rate: 0.72, range: 55 }, { key: 'metal_tap', gain: 1, rate: 0.8, range: 55 }],
  ramBig: [{ key: 'bump', gain: 1.35, rate: 0.62, range: 65 }, { key: 'metal_crash', gain: 0.75, rate: 1.12, range: 65 }],
  ramMutual: [{ key: 'metal_crash', gain: 0.95, rate: 0.9, range: 70 }, { key: 'wall_heavy', gain: 0.8, rate: 0.8, range: 70 }],
  // The boost pad's chime, higher for the harder feat. A knockout has a sound already, so this stays under it.
  rewardKo: [{ key: 'crate_pickup', gain: 1.3, rate: 1.9 }],
  rewardDeflect: [{ key: 'crate_pickup', gain: 1.15, rate: 1.7 }],
  rewardRam: [{ key: 'crate_pickup', gain: 1, rate: 1.5 }],
  overboost: [{ key: 'ignite', gain: 0.75, rate: 1.25, range: 32 }],
  // Hot metal ticking.
  warn1: [{ key: 'metal_tap', gain: 0.42, rate: 1.9 }],
  warn2: [{ key: 'metal_tap', gain: 0.6, rate: 2.15 }],
  warn3: [{ key: 'metal_tap', gain: 0.8, rate: 2.45 }],
  overheat: [{ key: 'gun_shot', gain: 1.15, rate: 0.5, range: 45 }, { key: 'explosion_mine', gain: 0.3, rate: 1.7, range: 45 }, { key: 'mine_fizzle', gain: 2.6, rate: 0.75, range: 26 }],
  locked: [{ key: 'empty', gain: 0.9, rate: 0.8 }],
  ready: [{ key: 'crate_back', gain: 1.9, rate: 1.3 }, { key: 'ui_select', gain: 0.7, rate: 1.25 }],
};
export const REWARD_CUE: Record<RewardReason, RamCueId> = { ko: 'rewardKo', deflect: 'rewardDeflect', ram: 'rewardRam' };

/** Emergency thrust: a roar and a rattle that grow with the heat, over the sound of the trail. */
export const STRAIN = { roar: { key: 'flame', gain: 0.5, rate: [0.8, 1.15] }, rattle: { key: 'rattle', gain: 2.2, rate: [1.1, 1.7] }, trail: 0.14 } as const;
/** Steam after overheating: loud at first, gone by the end of the lock. */
export const HISS = { key: 'wind', gain: 0.55, rate: 1.75 } as const;
