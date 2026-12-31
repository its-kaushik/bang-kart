import { wrapAngle } from '../math';
import { HANDLING, SIM } from '../tuning';
import { COMBAT, MAARO, TOW, UTHA, ticks } from './config';
import { fighterById } from './damage';
import { gravityAt, liftLeft, ownLift } from './lift';
import { aimsBlast, HOLD } from './maaro';
import { HOLD as VOLLEY, SPENT } from './ruko';
import { slamSpot } from './slam';
import { launchOf, towLeft } from './tow';
import type { Fighter, Tow, World } from './types';

/** When a computer driver presses fire a second time. They get nothing a person does not: the same key, timers and arrow. */

/** Longest a cable is swung about in search of someone to throw at, in seconds. */
const SEARCH = 1.2;

/** Whether to throw now: towards a rival, or after a while on any good swing, and in any case before time is up. */
export function throwsNow(world: World, t: Tow, rivals: Iterable<{ x: number; z: number }>): boolean {
  const [a, b] = [fighterById(world, t.owner), fighterById(world, t.target)];
  if (!a || !b) return false;
  if (towLeft(world, t) < 0.3) return true;
  if (world.tick - t.at < ticks(TOW.reel)) return false;
  const l = launchOf(world.arena, a.kart, b.kart);
  const way = Math.atan2(l.vx, l.vz);
  // Up to where it lands again on level ground, or can no longer hurt anybody.
  const reach = l.speed * Math.min(TOW.fling.window, (2 * TOW.fling.up) / gravityAt(world, b, world.tick + 1)) + HANDLING.radius * 2;
  for (const r of rivals) {
    const [dx, dz] = [r.x - b.kart.x, r.z - b.kart.z];
    const far = Math.hypot(dx, dz);
    if (far < reach && Math.abs(wrapAngle(Math.atan2(dx, dz) - way)) < Math.atan2(HANDLING.radius * 2, far)) return true;
  }
  const spent = (world.tick - t.at) / SIM.tickRate;
  return spent > SEARCH * 1.5 || (spent > SEARCH && l.swing > 0.4);
}

/** Whether to have fire down while Maaro is on: a tap for a rival up close, held and let go for one further off. */
export function holdsMaaro(world: World, me: Fighter, far: number, off: number): boolean {
  const a = me.absorb!;
  const close = far < MAARO.burst.radius * 0.6;
  const reach = far < MAARO.blast.length - 2;
  if (a.held) return a.held < HOLD ? !close : !(aimsBlast(me) && reach && off < 0.1);
  const left = a.until - world.tick;
  // Worth waiting for more, unless time is nearly up.
  if (!a.charge || (a.charge < 35 && left > ticks(1))) return false;
  return !me.fireHeld && (close || (reach && off < 0.7));
}

/** Whether to have fire down while Ruko is on: held for a good haul or when time is nearly up, tapped for less. Only with a rival in line. */
export function holdsRuko(world: World, me: Fighter, far: number, off: number): boolean {
  const { held, shots, until } = me.ruko!;
  if (held === SPENT || !shots.length) return false;
  const all = shots.length > 2 || (shots.length > 1 && until - world.tick < VOLLEY + ticks(0.5));
  if (held) return all;
  return !me.fireHeld && far < 38 && off < Math.max(0.06, Math.atan2(COMBAT.hitRadius, far));
}

/** Whether to have fire down with a doubled prize on offer. Someone who does not `risk` it, or no longer, taps to keep two. */
export const holdsOffer = (me: Fighter, risk: boolean): boolean => (risk ? me.stack!.held > 0 || !me.fireHeld : !me.stack!.held && !me.fireHeld);

/** Whether to press for the slam now: with a rival about to be where it lands, or anywhere in its reach once time is nearly up. `lag` is how old the news of them is, in seconds. */
export function slamsNow(world: World, me: Fighter, rivals: Iterable<{ x: number; y: number; z: number; vx: number; vz: number }>, lag: number): boolean {
  const lift = ownLift(world, me);
  if (!lift || lift.slam || me.fireHeld) return false;
  const { near, far } = UTHA.slam;
  const reach = liftLeft(world, lift) < 0.7 ? far * 0.8 : near * 0.7;
  let spot: ReturnType<typeof slamSpot> | undefined;
  for (const r of rivals) {
    if (Math.hypot(r.x - me.kart.x, r.z - me.kart.z) > far * 3) continue;
    spot ??= slamSpot(world.arena, me.kart);
    if (!spot?.ready) return false;
    const t = spot.ticks / SIM.tickRate + lag;
    if (Math.hypot(r.x + r.vx * t - spot.x, r.y - spot.y, r.z + r.vz * t - spot.z) < reach) return true;
  }
  return false;
}
