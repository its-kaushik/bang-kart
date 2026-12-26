import type { CombatEvent } from '../../shared/combat/types';
import { BOOST } from '../../shared/tuning';

/** What a landing can pay for. `double` is two whole turns or more. */
export type Trick = 'front' | 'back' | 'roll' | 'double';
/** Why a landing paid nothing: the tank was full, the same trick came too often, or the limit on stunt fuel was reached. */
export type NoFuel = 'full' | 'repeat' | 'limit';
/**
 * What the rules have confirmed about a flight. `fuel` is what it really added to the tank, from 0 to 1.
 * Nothing here is ever guessed: online these come from the server, once each.
 */
export type FlightNews =
  | { kind: 'stunt'; fighter: number; trick: Trick; clean: boolean; fuel: number; none: NoFuel | null }
  | { kind: 'dodge'; fighter: number; rocket: number; fuel: number }
  | { kind: 'airKo'; fighter: number; fuel: number };

/** The events of the Build 05 rules, with `fuel` in units. Written out here, so that this side also builds without them. */
export type FlightEvent =
  | { type: 'stunt'; fighter: number; trick: Trick; clean: boolean; fuel: number; share: number; capped: boolean }
  | { type: 'dodge'; fighter: number; rocket: number; fuel: number }
  | { type: 'boostReward'; fighter: number; reason: string; fuel: number; air?: true };

/** Less than half a unit would round to nothing, and is only what is left over from adding fractions. */
const NOTHING = .5;
const noFuel = (e: { fuel: number; share: number; capped: boolean }): NoFuel | null =>
  (e.fuel >= NOTHING ? null : e.share === 0 ? 'repeat' : e.capped ? 'limit' : 'full');

/** The only link between those events and what is shown and heard for them. Null for every other event. */
export function readNews(event: CombatEvent | FlightEvent): FlightNews | null {
  const e = event as FlightEvent;
  const share = () => Math.max(0, e.fuel || 0) / BOOST.tank;
  if (e.type === 'stunt') return { kind: 'stunt', fighter: e.fighter, trick: e.trick, clean: e.clean, fuel: share(), none: noFuel(e) };
  if (e.type === 'dodge') return { kind: 'dodge', fighter: e.fighter, rocket: e.rocket, fuel: share() };
  return e.type === 'boostReward' && e.air ? { kind: 'airKo', fighter: e.fighter, fuel: share() } : null;
}
