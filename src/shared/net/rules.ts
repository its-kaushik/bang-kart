import type { CombatInput, StrikeOrder, SwapOrder } from '../combat/types';
import { SIM } from '../tuning';
import { MATCH } from './config';
import { NO_COMBAT_INPUT } from '../combat/world';

/** One tick of controls in one byte. All eight bits are used. */
export function packInput(i: CombatInput): number {
  if (i.dropped) return DROPPED;
  return Number(i.throttle) | Number(i.brake) << 1 | Number(i.steer < 0) << 2 | Number(i.steer > 0) << 3 | Number(i.handbrake) << 4 | Number(i.fire) << 5 | Number(!!i.boost) << 6 | Number(!!i.jump) << 7;
}
export const FORWARD_BIT = 1;
export const FIRE_BIT = 32;
export const JUMP_BIT = 128;
/** Throttle, brake, left and right: what decides which way a flip goes. */
export const WAY_BITS = 0b1111;
/** Left and right. */
export const STEER_BITS = 0b1100;
/** Left and right at once, which no page sends for steering: the controls were taken away, not let go. */
export const DROPPED = STEER_BITS;
export const wasDropped = (b: number) => (b & STEER_BITS) === DROPPED;
export const INPUT_LIMIT = 256;

export const unpackInput = (b: number): CombatInput => ({
  ...(wasDropped(b) && { dropped: true }),
  throttle: (b & 1) > 0, brake: (b & 2) > 0, steer: Number((b & 8) > 0) - Number((b & 4) > 0), handbrake: (b & 16) > 0, fire: (b & 32) > 0, boost: (b & 64) > 0, jump: (b & JUMP_BIT) > 0,
});

/** The whole match clock follows from the world's tick, so everyone agrees on it. */
export const GO_TICK = MATCH.countdown * SIM.tickRate;
export const endTick = (seconds: number) => GO_TICK + Math.round(seconds * SIM.tickRate);

/** Nobody can move or fire until the countdown ends. `tick` is the one about to run. */
export const held = (tick: number) => tick <= GO_TICK;
/** An airstrike and a swap are not part of the byte. Each is called by a message of its own. `late` is only known to the server. */
export const inputAt = (tick: number, bits: number, strike?: StrikeOrder, late = 0, swap?: SwapOrder): CombatInput => (held(tick) ? { ...NO_COMBAT_INPUT } : { ...unpackInput(bits), ...(strike && { strike }), ...(late && { late }), ...(swap && { swap }) });

export interface Score { kos: number; deaths: number }

/** Most knockouts first, then fewest deaths. Equal on both shares the place. */
export function rank<T extends Score>(rows: readonly T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => b.kos - a.kos || a.deaths - b.deaths);
  const out: (T & { rank: number })[] = [];
  sorted.forEach((row, i) => {
    const above = out[i - 1];
    out.push({ ...row, rank: above && above.kos === row.kos && above.deaths === row.deaths ? above.rank : i + 1 });
  });
  return out;
}
