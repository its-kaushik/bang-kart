import type { Projectile } from './types';

/**
 * Turns a shot around and hands its credit to whoever did it.
 * A grenade keeps its fuse. A rocket has none, so its flight starts again, with the usual moment of safety.
 */
export function redirect(p: Projectile, owner: number, vx: number, vy: number, vz: number) {
  Object.assign(p, { owner, vx, vy, vz });
  if (p.kind === 'rocket') p.age = 0;
}
