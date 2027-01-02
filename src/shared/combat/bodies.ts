import type { Body, Double, World } from './types';

/** Kept free of anything that needs the arena, because damage itself has to know about doubles. */

export const isDouble = (b: Body): b is Double => 'slot' in b;

/** The double with this id, if it is still there. */
export function doubleById(world: World, id: number): Double | undefined {
  for (const s of world.splits) for (const d of s.doubles) if (d.id === id) return d;
  return undefined;
}

/**
 * Everyone a direct attack by this fighter can meet: all karts, their own included, and then the doubles of others.
 * Whoever sent out a double, and anyone on their side, shoots straight through it. Splash asks for `world.fighters` instead.
 */
export function bodies(world: World, by: number): readonly Body[] {
  if (!world.splits.length) return world.fighters;
  const all: Body[] = [...world.fighters];
  const team = world.fighters.find((f) => f.id === by)?.team;
  for (const s of world.splits) {
    if (s.owner === by || (team && world.fighters.find((f) => f.id === s.owner)?.team === team)) continue;
    for (const d of s.doubles) if (d.alive) all.push(d);
  }
  return all;
}
