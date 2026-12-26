import { BALANCE } from '../balance';
import type { Trick } from '../flight';
import { BOOST, SIM } from '../tuning';
import { ticks } from './config';
import type { Fighter, StuntLog, World } from './types';

/** What a kart has been paid for lately. Belongs to the driver, not the kart, so neither a respawn nor a lost connection clears it. */
export const createStuntLog = (): StuntLog => ({ kind: '', run: 0, calm: 0, paid: [] });

/** One tick of a kart in play, after it has moved. Only where fuel is paid out. */
export function restStunts(f: Fighter) {
  const { kart: k, stunts: s } = f;
  if (k.air) s.calm = 0;
  // Standing still is not driving. It neither counts nor starts the wait again.
  else if (s.run && Math.hypot(k.vx, k.vz) > BOOST.recoverSpeed && ++s.calm >= ticks(BALANCE.repeat.calm)) {
    s.kind = '';
    s.run = s.calm = 0;
  }
}

/** Notes one landing and returns the share of its fuel that it earns, from 1 down to 0. */
export function countStunt(f: Fighter, trick: Trick): number {
  const { shares, kind } = BALANCE.repeat;
  const s = f.stunts;
  s.run = s.kind === kind[trick] ? Math.min(s.run + 1, shares.length) : 1;
  s.kind = kind[trick];
  s.calm = 0;
  return shares[s.run - 1];
}

/** Stunt fuel this kart may still be given now. Counted in match ticks, so time away counts like any other. */
export function stuntRoom(world: World, f: Fighter): number {
  const { fuel, seconds } = BALANCE.limit;
  f.stunts.paid = f.stunts.paid.filter((p) => world.tick - p.tick < seconds * SIM.tickRate);
  return Math.max(0, fuel - f.stunts.paid.reduce((sum, p) => sum + p.fuel, 0));
}
