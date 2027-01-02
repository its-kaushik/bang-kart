import { SIM } from '../tuning';
import { STEALTH, ticks } from './config';
import { finishItem } from './damage';
import { liftOf } from './lift';
import type { Fighter, StealthEnd, World } from './types';

/** Who is hidden, and how it ends. Kept apart from stealth.ts and free of anything that needs the arena, because damage itself has to end it. */

const REST = ticks(STEALTH.rest);

/** Whether everyone but its driver should be kept from seeing this kart. Held up by an Utha, it shows. */
export const isHidden = (world: World, f: Fighter): boolean => !!f.cloak && f.alive && !liftOf(world, f);
/** Seconds left. Call between ticks. */
export const cloakLeft = (world: World, f: Fighter): number => (f.cloak ? Math.max(0, f.cloak.until - world.tick) / SIM.tickRate : 0);

/** In plain view again. The item is used up, unless its driver is out. Does nothing for anyone who is not hidden. */
export function endCloak(world: World, f: Fighter, reason: StealthEnd) {
  const { cloak, kart: { x, y, z } } = f;
  if (!cloak) return;
  f.cloak = null;
  world.events.push({ type: 'stealthEnd', use: cloak.id, fighter: f.id, reason, x, y, z });
  if (!f.alive || f.weapon !== 'stealth' || f.ammo) return;
  // Only kept when another copy follows.
  f.cooldown = REST;
  finishItem(world, f);
}
