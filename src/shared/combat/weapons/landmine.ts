import { mineLift } from '../../relief';
import { LANDMINE as L, ticks } from '../config';
import { sweepCover } from '../sweep';
import type { Weapon } from './weapon';
import { hit, spend } from './weapon';

export const landmine: Weapon = {
  name: 'Landmine',
  ammo: L.ammo,
  unit: 'rounds',
  step(world, f, { pressed }) {
    if (!pressed || f.cooldown > 0) return;
    const { x, y, z, yaw } = f.kart;
    const ex = -Math.sin(yaw) * L.drop;
    const ez = -Math.cos(yaw) * L.drop;
    // Backed up to a wall, it lands against the wall instead of behind it.
    sweepCover(world.arena, x, y + mineLift(world.arena, y), z, ex, 0, ez, 0.35, hit);
    const own = world.mines.filter((m) => m.owner === f.id);
    if (own.length >= L.maxPerKart) {
      const oldest = own[0];
      world.mines.splice(world.mines.indexOf(oldest), 1);
      world.events.push({ type: 'mineExpired', x: oldest.x, y: oldest.y, z: oldest.z });
    }
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'landmine' });
    world.mines.push({ id: world.nextId++, owner: f.id, x: x + ex * hit.t, y, z: z + ez * hit.t, vx: 0, vz: 0, age: 0, ownerLeft: false });
    spend(world, f, ticks(L.cooldown));
  },
};
