import { RELIEF } from '../relief';
import { SIM } from '../tuning';
import { UTHA as U, ticks } from './config';
import { fighterById, finishItem } from './damage';
import type { Fighter, Lift, LiftEnd, SlamCancel, World } from './types';

/** Who is in a lift, and how it ends. Kept apart from slam.ts and free of anything that needs the arena, because damage itself has to end lifts. */

const REST = ticks(U.rest);
const LOW = RELIEF.gravity * U.gravity;

// Asking

/** The lift this kart is in on that tick, its own or somebody else's. */
export const liftOf = (world: World, f: Fighter, tick = world.tick): Lift | undefined =>
  (world.lifts.length ? world.lifts.find((l) => tick < l.until && l.members.includes(f.id)) : undefined);
/** The lift this kart has called. Also while its dive goes on after time is up. */
export const ownLift = (world: World, f: Fighter): Lift | undefined => world.lifts.find((l) => l.owner === f.id);
/** What pulls this kart down on that tick, in m/s². While a tick runs that is `world.tick`, and between ticks the next is one more. */
export const gravityAt = (world: World, f: Fighter, tick = world.tick): number => (liftOf(world, f, tick) ? LOW : RELIEF.gravity);
/** Seconds of reduced gravity left. Call between ticks. */
export const liftLeft = (world: World, l: Lift): number => Math.max(0, l.until - world.tick) / SIM.tickRate;
/** Seconds a locked slam still hangs in the air. Call between ticks. */
export const slamLeft = (world: World, l: Lift): number => (l.slam ? Math.max(0, l.slam.go - world.tick) / SIM.tickRate : 0);
export const isDiving = (world: World, l: Lift): boolean => !!l.slam && world.tick >= l.slam.go;
/** Whether one of these two is diving onto the other right now, so that they do not also bump. */
export const cameDownOn = (world: World, a: Fighter, b: Fighter): boolean =>
  world.lifts.some(({ owner, slam }) => !!slam?.struck && ((owner === a.id && slam.struck === b.id) || (owner === b.id && slam.struck === a.id)));

// Ending

function cancel(world: World, l: Lift, reason: SlamCancel) {
  const { x, y, z } = fighterById(world, l.owner)?.kart ?? l.slam!;
  l.slam = null;
  world.events.push({ type: 'slamCancel', use: l.id, fighter: l.owner, reason, x, y, z });
}

/** Everyone in it has ordinary gravity again, at the speed they have. The owner's item is used up. */
export function endLift(world: World, l: Lift, reason: LiftEnd) {
  world.lifts = world.lifts.filter((o) => o !== l);
  if (reason === 'slam') l.slam = null;
  else if (l.slam) cancel(world, l, reason === 'ko' ? 'ko' : 'lost');
  const owner = fighterById(world, l.owner);
  world.events.push({ type: 'liftEnd', use: l.id, fighter: l.owner, reason, members: l.members, x: owner?.kart.x ?? 0, y: owner?.kart.y ?? 0, z: owner?.kart.z ?? 0 });
  if (!owner?.alive || owner.weapon !== 'utha' || owner.ammo) return;
  // Only kept when another copy follows.
  owner.cooldown = REST;
  finishItem(world, owner);
}

/** Calls off a locked slam without ending the lift, unless its time is already up. Does nothing for anyone else. */
export function stopSlam(world: World, f: Fighter, reason: SlamCancel) {
  const l = ownLift(world, f);
  if (!l?.slam) return;
  cancel(world, l, reason);
  if (world.tick >= l.until) endLift(world, l, 'timeout');
}

/** For a kart that is knocked out, reset or taken away. Its own lift ends for everyone. Out of another's, only it drops. */
export function dropLift(world: World, f: Fighter, reason: 'ko' | 'lost') {
  for (const l of world.lifts) {
    if (l.owner === f.id) endLift(world, l, reason);
    else if (l.members.includes(f.id)) l.members = l.members.filter((id) => id !== f.id);
  }
}

/** Ends lifts whose time is up or whose owner is gone. Runs before anybody drives, so the tick `until` already has ordinary gravity. */
export function checkLifts(world: World) {
  for (const l of world.lifts) {
    const owner = fighterById(world, l.owner);
    if (!owner?.alive || owner.weapon !== 'utha' || owner.ammo) endLift(world, l, 'lost');
    else if (world.tick < l.until) {
      if (l.members.some((id) => !fighterById(world, id)?.alive)) l.members = l.members.filter((id) => fighterById(world, id)?.alive);
    } else if (!l.slam) endLift(world, l, 'timeout');
    // The dive goes on. Everybody else is free, also for another lift.
    else if (l.members.length > 1) l.members = [l.owner];
  }
}
