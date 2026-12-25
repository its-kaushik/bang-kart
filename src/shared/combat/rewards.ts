import { BOOST } from '../tuning';
import { ADRENALINE } from './config';
import { fighterById } from './damage';
import type { Fighter, World } from './types';

/** Badly hurt, so fuel comes back faster while driving without boost. */
export const quickRecovery = (f: Fighter): boolean => f.alive && f.hp <= ADRENALINE.lowHp;

/** Fuel per second that comes back to this kart. */
export const recovery = (f: Fighter): number => (quickRecovery(f) ? ADRENALINE.recover : BOOST.recover);

/**
 * Pays out the fuel earned this tick. Only the server and practice call this, once per tick, after damage. Two karts
 * that knock each other out get nothing, because both are about to respawn with a full tank.
 */
export function settleRewards(world: World) {
  for (const { fighter, reason } of world.rewards) {
    const f = fighterById(world, fighter);
    if (!f?.alive) continue;
    const before = f.kart.fuel;
    f.kart.fuel = Math.min(BOOST.tank, before + ADRENALINE.reward[reason]);
    world.events.push({ type: 'boostReward', fighter, reason, fuel: f.kart.fuel - before });
  }
  world.rewards.length = 0;
}
