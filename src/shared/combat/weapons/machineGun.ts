import { COMBAT, MACHINE_GUN as M, ticks } from '../config';
import { hurt } from '../damage';
import { sweepCircle, sweepCover } from '../sweep';
import type { Fighter } from '../types';
import type { Weapon } from './weapon';
import { hit, spend } from './weapon';

export const machineGun: Weapon = {
  name: 'Machine Gun',
  ammo: M.ammo,
  unit: 'rounds',
  step(world, f, { held }) {
    if (!held || f.cooldown > 0) return;
    const { x, z, yaw } = f.kart;
    const ex = Math.sin(yaw) * M.range;
    const ez = Math.cos(yaw) * M.range;
    // Rounds land on the tick they are fired, so they cannot skip past anything.
    let hitKind: 'kart' | 'solid' | 'none' = sweepCover(world.arena, x, M.height, z, ex, 0, ez, 0, hit) ? 'solid' : 'none';
    let t = hit.t;
    let target: Fighter | null = null;
    for (const other of world.fighters) {
      if (other === f || !other.alive) continue;
      const at = sweepCircle(x - other.kart.x, z - other.kart.z, ex, ez, COMBAT.hitRadius);
      if (at < 0 || at >= t) continue;
      t = at;
      target = other;
      hitKind = 'kart';
    }
    world.events.push({ type: 'shot', fighter: f.id, x, z, tx: x + ex * t, tz: z + ez * t, hit: hitKind });
    if (target) hurt(world, target, f.id, 'machineGun', M.damage, x, z);
    spend(world, f, ticks(M.interval));
  },
};
