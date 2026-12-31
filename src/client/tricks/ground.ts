import type { Box } from '../../shared/collision';
import type { Arena } from '../../shared/combat/types';

/** What the pictures need from a map. Nothing here decides who is hit. */
export type MapView = Pick<Arena, 'solids' | 'overhead' | 'domes' | 'relief'>;

const covers = (b: Box, x: number, z: number, pad = 0) => {
  const [dx, dz] = [x - b.x, z - b.z];
  if (Math.abs(dx) + Math.abs(dz) > (b.hx + b.hz + pad) * 1.5) return false;
  const [c, s] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  return Math.abs(dx * c - dz * s) <= b.hx + pad && Math.abs(dx * s + dz * c) <= b.hz + pad;
};

/** Height of the first thing met from straight above: a roof, a deck, a canopy or the floor. For drawing between the marks, which come from the rules. */
export function topAt(map: MapView, x: number, z: number) {
  let top = map.relief?.over(x, z) ? map.relief.height(x) : 0;
  for (const s of map.solids) if (s.height > top && s.kind !== 'slab' && covers(s, x, z)) top = s.height;
  for (const s of map.overhead ?? []) if (s.blocks && s.height > top && covers(s, x, z)) top = s.height;
  for (const d of map.domes ?? []) if (d.height > top && ((x - d.x) / d.rx) ** 2 + ((z - d.z) / d.rz) ** 2 <= 1) top = d.height;
  return top;
}
/** Half the width and depth of the map, from its outer wall. */
export function extentOf(map: MapView) {
  let [x, z] = [10, 10];
  for (const s of map.solids) if (s.kind === 'wall') { x = Math.max(x, Math.abs(s.x)); z = Math.max(z, Math.abs(s.z)); }
  return { x, z };
}
