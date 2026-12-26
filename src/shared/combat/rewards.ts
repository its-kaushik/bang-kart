import { BOOST } from '../tuning';
import { ADRENALINE } from './config';
import { fighterById } from './damage';
import { countStunt, stuntRoom } from './stunts';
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
    let due = worth(r);
    if (r.reason === 'stunt') {
      const share = countStunt(f, r.trick);
      const room = stuntRoom(world, f);
      due *= share;
      const space = BOOST.tank - before;
      // A full tank turns fuel away before the limit does, so then the limit is not what held it back.
      const capped = due > room && room < space;
      due = Math.min(due, room, space);
      f.kart.fuel += due;
      // What a full tank turned away was never given, so it does not use up the limit.
      if (due > 0) f.stunts.paid.push({ tick: world.tick, fuel: due });
      const { reason: type, ...rest } = r;
      world.events.push({ type, ...rest, fuel: due, share, capped });
      continue;
    }
    f.kart.fuel = Math.min(BOOST.tank, before + due);
    const fuel = f.kart.fuel - before;
    if (r.reason === 'dodge') {
      const { reason: type, ...rest } = r;
      world.events.push({ type, ...rest, fuel } as CombatEvent);
    } else world.events.push({ type: 'boostReward', ...r, fuel });
  }
  world.rewards.length = 0;
}
