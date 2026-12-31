import { ROCKET as R, ticks } from '../config';
import { explode } from '../damage';
import { sweepCover } from '../sweep';
import type { Projectile, World } from '../types';
import type { Weapon } from './weapon';
import { hit, spend } from './weapon';

export const rocket: Weapon = {
  name: 'Rocket Launcher',
  ammo: R.ammo,
  unit: 'rounds',
  step(world, f, { pressed }) {
    if (!pressed || f.cooldown > 0) return;
    const { x, z, yaw } = f.kart;
    const y = f.kart.y + R.height;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'rocket' });
    // Sweep out to the muzzle first, so it cannot appear on the far side of a thin barrier.
    if (sweepCover(world.arena, x, y, z, fx * R.muzzle, 0, fz * R.muzzle, R.radius, hit)) {
      const d = hit.t * R.muzzle;
      explode(world, x + fx * d, y, z + fz * d, { owner: f.id, weapon: 'rocket', blast: R.blast, spareOwner: true });
    } else {
      world.projectiles.push({
        id: world.nextId++, kind: 'rocket', owner: f.id, age: 0,
        x: x + fx * R.muzzle, y, z: z + fz * R.muzzle, vx: fx * R.speed, vy: 0, vz: fz * R.speed, launch: R.speed,
      });
    }
    spend(world, f, 0);
  },
};

export const ROCKET_LIFE = ticks(R.life);
export const ROCKET_SAFE = ticks(R.safeTime);
/** Let go by a Ruko so lately that it must not hurt whoever did. Its age says nothing about that, because it goes on from before. */
export const justFreed = (world: World, p: Projectile) => p.freed !== undefined && world.tick - p.freed < ROCKET_SAFE;
