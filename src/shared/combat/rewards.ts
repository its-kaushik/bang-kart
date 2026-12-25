import { BOOST } from '../tuning';
import { ADRENALINE } from './config';
import { fighterById } from './damage';
import type { CombatEvent, Fighter, PendingReward, World } from './types';

/** Badly hurt, so fuel comes back faster while driving without boost. */
export const quickRecovery = (f: Fighter): boolean => f.alive && f.hp <= ADRENALINE.lowHp;

/** Fuel per second that comes back to this kart. */
export const recovery = (f: Fighter): number => (quickRecovery(f) ? ADRENALINE.recover : BOOST.recover);

function worth(r: PendingReward): number {
  const { reward, airKo, stunt, dodge } = ADRENALINE;
  if (r.reason === 'stunt') return stunt[r.trick] + (r.clean ? stunt.clean : 0);
  if (r.reason === 'dodge') return dodge;
  return r.air ? airKo : reward[r.reason];
}

/**
 * Pays out the fuel earned this tick. Only the server and practice call this, once per tick, after damage. Two karts
 * that knock each other out get nothing, because both are about to respawn with a full tank.
 */
export function settleRewards(world: World) {
  for (const r of world.rewards) {
    const f = fighterById(world, r.fighter);
    if (!f?.alive) continue;
    const before = f.kart.fuel;
    f.kart.fuel = Math.min(BOOST.tank, before + worth(r));
    const fuel = f.kart.fuel - before;
    if (r.reason === 'stunt' || r.reason === 'dodge') {
      const { reason: type, ...rest } = r;
      world.events.push({ type, ...rest, fuel } as CombatEvent);
    } else world.events.push({ type: 'boostReward', ...r, fuel });
  }
  world.rewards.length = 0;
}
