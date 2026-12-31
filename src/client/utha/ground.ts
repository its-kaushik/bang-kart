import type { Box } from '../../shared/collision';
import { groundBelow, type Ground } from '../../shared/relief';

const inside = (b: Box, x: number, z: number) => {
  const [dx, dz, c, s] = [x - b.x, z - b.z, Math.cos(b.yaw), Math.sin(b.yaw)];
  return Math.abs(dx * c - dz * s) <= b.hx && Math.abs(dx * s + dz * c) <= b.hz;
};
/** Underside of the first thing over a point, or Infinity. For ending a beam of light at it. */
export function roofAbove(g: Ground, x: number, y: number, z: number) {
  let low = Infinity;
  for (const list of [g.solids, g.overhead]) for (const s of list ?? []) if (s.base !== undefined && s.base > y + .5 && s.base < low && inside(s, x, z)) low = s.base;
  return low;
}
/** The floor for a mark centred at height `y`: whatever is under it from there, and never a deck overhead or the road below a deck. */
export const floorUnder = (g: Ground, x: number, y: number, z: number) => groundBelow(g, x, y + .6, z);
