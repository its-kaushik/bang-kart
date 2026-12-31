import { LEG } from './chappal';
import type { Projectile } from './types';

/** A chappal or a bomb can be turned round once. After that it is on its last flight. A hook is only ever knocked away. */
export const canRedirect = (p: Projectile) => !p.swatted && p.chappal?.leg !== LEG.batted && !p.bomb?.turned;

/**
 * Turns a shot around and hands its credit to whoever did it.
 * A grenade keeps its fuse. Other shots have none, so its flight starts again, with the usual moment of safety.
 * A chappal is lost to its thrower and flies on straight, and may now hit anyone but its new owner.
 */
export function redirect(p: Projectile, owner: number, vx: number, vy: number, vz: number) {
  if (owner !== p.owner) p.from ??= p.owner;
  Object.assign(p, { owner, vx, vy, vz });
  if (p.kind !== 'grenade') p.age = 0;
  if (p.bomb) p.bomb.turned = true;
  if (p.chappal) Object.assign(p.chappal, { leg: LEG.batted, struck: [] });
}

/** Whether events about this shot say which one it was. */
export const hasId = (p: Projectile) => p.kind !== 'rocket' && p.kind !== 'grenade';
