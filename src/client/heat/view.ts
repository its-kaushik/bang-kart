import { heatShare, lockoutLeft } from '../../shared/boost';
import { quickRecovery } from '../../shared/combat/rewards';
import type { Fighter } from '../../shared/combat/types';
import type { KartState } from '../../shared/kart';
import { OVERBOOST } from '../../shared/tuning';

/** What the screen and the speakers need to know about one kart's heat. They only read it. */
export interface HeatView {
  /** From 0, cold, to 1, about to overheat. */
  heat: number;
  /** Emergency thrust is pushing the kart now. */
  over: boolean;
  /** Seconds until boost works again after overheating, or 0. */
  lock: number;
  /** Seconds a full lock lasts. */
  lockFor: number;
}
export type ReadHeat = (k: KartState) => HeatView | null;

/**
 * The only link between the heat rules and everything heat looks and sounds like. Null hides all of it, for a kart
 * that is knocked out: its heat stands still until it is back.
 */
export const readHeat: ReadHeat = (k) => ({ heat: heatShare(k), over: k.boosting === 3, lock: lockoutLeft(k), lockFor: OVERBOOST.lockout });

/** Whether low health is making this kart's fuel come back faster just now. */
export const readQuick: (f: Fighter) => boolean = quickRecovery;
