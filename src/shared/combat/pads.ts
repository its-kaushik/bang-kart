import { sameLevel } from '../relief';
import { BOOST } from '../tuning';
import { PADS, ticks } from './config';
import type { Fighter, Pad, World } from './types';

/** Where a kart was before it moved this tick. */
export interface From { x: number; z: number }

/** When a straight move enters a circle, from 0 at its start to 1 at its end. Infinity when it never does. */
export function entry(ax: number, az: number, bx: number, bz: number, x: number, z: number, radius: number): number {
  const [px, pz, dx, dz] = [ax - x, az - z, bx - ax, bz - az];
  const c = px * px + pz * pz - radius * radius;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz;
  const b = px * dx + pz * dz;
  const d = b * b - a * c;
  if (a < 1e-12 || b >= 0 || d < 0) return Infinity;
  const t = (-b - Math.sqrt(d)) / a;
  return t <= 1 ? t : Infinity;
}

const gap = (f: Fighter, p: Pad) => Math.hypot(f.kart.x - p.x, f.kart.z - p.z);

/**
 * Refills whoever drives over a pad. The first to reach it within the tick gets it, then the closer to its middle,
 * then the lower id, so the order karts are listed in never matters. A full tank leaves it for someone else.
 * With `guess`, only that fighter collects, and only the server says when a pad is back.
 */
export function stepPads(world: World, from: ReadonlyMap<number, From>, guess?: Fighter) {
  for (const p of world.pads) {
    if (p.wait > 0) {
      if (guess) p.wait = Math.max(1, p.wait - 1);
      else if (--p.wait === 0) world.events.push({ type: 'padReady', pad: p.id });
      continue;
    }
    const { radius, fuel, cooldown } = PADS[p.kind];
    let taker: Fighter | null = null;
    let first = Infinity;
    for (const f of world.fighters) {
      const { kart: k } = f;
      if (!f.alive || !f.collects || k.air || k.fuel >= BOOST.tank || !sameLevel(k.y, p.y)) continue;
      const a = from.get(f.id) ?? k;
      const t = entry(a.x, a.z, k.x, k.z, p.x, p.z, radius);
      if (t === Infinity) continue;
      if (taker && (t - first || gap(f, p) - gap(taker, p) || f.id - taker.id) > 0) continue;
      first = t;
      taker = f;
    }
    if (!taker || (guess && taker !== guess)) continue;
    const { kart } = taker;
    const before = kart.fuel;
    kart.fuel = Math.min(BOOST.tank, before + fuel);
    p.wait = ticks(cooldown);
    world.events.push({ type: 'padTaken', pad: p.id, fighter: taker.id, fuel: kart.fuel - before });
  }
}
