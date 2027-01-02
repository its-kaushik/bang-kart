import { hug } from '../../relief';
import { bodies } from '../bodies';
import { COMBAT, MACHINE_GUN as M, ticks } from '../config';
import { hurt } from '../damage';
import { inBody, sweepCircle, sweepCover } from '../sweep';
import type { Arena, Body } from '../types';
import type { Weapon } from './weapon';
import { hit, spend } from './weapon';

/**
 * Where a round stops, and at what height. Rounds hug ramps the way rockets do, a short straight piece at a time.
 * On a flat map that is one piece. Writes to `hit.t`, as a share of the whole range.
 */
function trace(arena: Arena, x: number, y: number, z: number, ex: number, ez: number): { solid: boolean; heights: number[] } {
  const from = y + M.height;
  if (!arena.relief) return { solid: sweepCover(arena, x, from, z, ex, 0, ez, 0, hit), heights: [from] };
  const heights: number[] = [];
  let height = from;
  for (let i = 0; i < PIECES; i++) {
    const [px, pz] = [x + (ex * i) / PIECES, z + (ez * i) / PIECES];
    heights.push(height = hug(arena, px, height, pz, M.height));
    if (!sweepCover(arena, px, height, pz, ex / PIECES, 0, ez / PIECES, 0, hit)) continue;
    hit.t = (i + hit.t) / PIECES;
    return { solid: true, heights };
  }
  hit.t = 1;
  return { solid: false, heights };
}
const PIECES = 48;

export const machineGun: Weapon = {
  name: 'Machine Gun',
  ammo: M.ammo,
  unit: 'rounds',
  step(world, f, { held }) {
    if (!held || f.cooldown > 0) return;
    const { x, y, z, yaw } = f.kart;
    const ex = Math.sin(yaw) * M.range;
    const ez = Math.cos(yaw) * M.range;
    const path = trace(world.arena, x, y, z, ex, ez);
    const heightAt = (t: number) => path.heights[Math.min(path.heights.length - 1, Math.floor(t * PIECES))];
    // Rounds land on the tick they are fired, so they cannot skip past anything.
    let hitKind: 'kart' | 'solid' | 'none' = path.solid ? 'solid' : 'none';
    let t = hit.t;
    let target: Body | null = null;
    for (const other of bodies(world, f.id)) {
      if (other === f || !other.alive) continue;
      const at = sweepCircle(x - other.kart.x, z - other.kart.z, ex, ez, COMBAT.hitRadius);
      if (at < 0 || at >= t || !inBody(heightAt(at), other.kart.y)) continue;
      t = at;
      target = other;
      hitKind = 'kart';
    }
    world.events.push({ type: 'shot', fighter: f.id, x, y: y + M.height, z, tx: x + ex * t, ty: heightAt(t), tz: z + ez * t, hit: hitKind });
    if (target) hurt(world, target, f.id, 'machineGun', M.damage, x, z);
    spend(world, f, ticks(M.interval));
  },
};
