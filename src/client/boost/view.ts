import { boostPower, fuelShare } from '../../shared/boost';
import type { Fighter } from '../../shared/combat/types';

/** What the screen and the speakers need to know about one kart's boost. They only read it. */
export interface BoostView {
  /** Fuel left, from 0 to 1. */
  fuel: number;
  /** Thrust now, from 0, off, to 1. Zero whenever the rules are not pushing the kart, whatever is held. */
  power: number;
  /** The tank ran dry with the key still held, so it has to be let go before the next boost. */
  spent: boolean;
}
export type ReadBoost = (f: Fighter) => BoostView | null;

/**
 * The only link between the rules and everything a boost looks and sounds like. Null means the rules have no
 * boost: the meter stays hidden and nothing burns. Practice and your own predicted kart come through here. Whether a
 * rival online is firing comes from `Predictor.firing`, so that a late snapshot does not cut their boost in two.
 */
export const readBoost: ReadBoost = ({ kart }) => ({ fuel: fuelShare(kart), power: boostPower(kart), spent: kart.boostLock > 0 });

/** Below this, thrust counts as off. */
export const THRUST_OFF = 0.02;
