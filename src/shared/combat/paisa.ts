import { SIM } from '../tuning';
import { PAISA as P, ticks } from './config';
import { clearWeapon } from './damage';
import { roll } from './dice';
import type { Fighter, Outcome, World } from './types';
import type { Trigger } from './weapons/weapon';

/** Ticks fire is held to risk it all. */
export const HOLD = ticks(P.hold);

/** Waiting for a real crate. The slot is taken, but that crate may still be collected. */
export const isArmed = (f: Fighter): boolean => f.stack?.stage === 'armed';
/** Whether a crate would go to this kart. */
export const canCollect = (f: Fighter): boolean => f.alive && f.collects && (!f.weapon || isArmed(f));
/** The prize is there, and nothing has been decided. */
export const isOffered = (f: Fighter): boolean => f.stack?.stage === 'offer';
/** How much of the gamble has been held, from 0 to 1. */
export const riskShare = (f: Fighter): number => (isOffered(f) ? Math.min(1, f.stack!.held / HOLD) : 0);
/** Seconds still to hold. */
export const riskLeft = (f: Fighter): number => (isOffered(f) ? Math.max(0, HOLD - f.stack!.held) / SIM.tickRate : 0);
/** Complete uses left of what is in the slot, with this one. */
export const copiesLeft = (f: Fighter): number => (!f.weapon || isArmed(f) ? 0 : f.stack?.copies ?? 1);
/** A stacked airstrike has to wait until this player's last run is over. */
export const strikeWaits = (world: World, f: Fighter): boolean => !!f.stack && f.weapon === 'airstrike' && world.strikes.some((s) => s.owner === f.id);

/** What a draw from 0 up to 1 comes to. */
export function outcomeOf(draw: number): Outcome {
  let edge = 0;
  for (const [outcome, share] of P.odds) if (draw < (edge += share)) return outcome;
  return 'bankrupt';
}

/** Turns what an armed kart has just collected into its prize. `f.ammo` is that of one whole copy. */
export function givePrize(world: World, f: Fighter, investment: number) {
  f.stack = { id: investment, stage: 'offer', copies: P.copies, full: f.ammo, held: 0, lock: false };
  world.events.push({ type: 'paisaPrize', investment, fighter: f.id, weapon: f.weapon!, copies: P.copies });
}

/** Draws once and for all. */
function settle(world: World, f: Fighter) {
  const s = f.stack!;
  const outcome = outcomeOf(roll(world));
  const copies = outcome === 'jackpot' ? P.jackpot : outcome === 'safe' ? P.copies : 0;
  world.events.push({ type: 'paisaResult', investment: s.id, fighter: f.id, weapon: f.weapon!, outcome, copies });
  if (copies) {
    // The key is still down from this. The prize needs a press of its own.
    Object.assign(s, { stage: 'kept', copies, held: 0, lock: true });
    return;
  }
  clearWeapon(f);
  // Settled with all other damage, so there is one knockout whatever else happens on this tick.
  if (outcome === 'bankrupt') world.pending.push({ target: f.id, attacker: f.id, weapon: 'paisa', amount: f.hp, x: f.kart.x, z: f.kart.z, burn: false, fatal: true });
}

/** One tick with a prize that is not decided. The weapon itself does not see the key. */
export function stepOffer(world: World, f: Fighter, { held, fresh, dropped, late, unsure, authority }: Trigger) {
  const s = f.stack!;
  const bank = (cancelled: boolean) => {
    Object.assign(s, { stage: 'kept', held: 0, lock: cancelled });
    world.events.push({ type: 'paisaBank', investment: s.id, fighter: f.id, weapon: f.weapon!, copies: s.copies, cancelled });
  };
  if (dropped) {
    if (s.held) bank(true);
  } else if (s.held && !held) {
    if (s.held - late < HOLD) bank(false);
    else if (authority) settle(world, f);
  } else if (held && (s.held || fresh)) {
    s.held = s.held ? s.held + 1 : 1 + late;
    if (s.held < HOLD || unsure) return;
    // A browser waits to be told.
    if (authority) settle(world, f);
    else s.held = HOLD;
  }
}
