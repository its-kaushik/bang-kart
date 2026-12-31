import { PARCEL as P, ROCKET } from '../config';
import { sweepCover } from '../sweep';
import type { Weapon } from './weapon';
import { announce, hit, spend } from './weapon';

export const parcel: Weapon = {
  name: 'Pass the Parcel',
  noun: 'parcel',
  power: 3,
  ammo: P.ammo,
  unit: 'rounds',
  step(world, f, { pressed }) {
    if (!pressed || f.cooldown > 0) return;
    const { x, z, yaw } = f.kart;
    const y = f.kart.y + ROCKET.height;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const id = world.nextId++;
    announce(world, f);
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'parcel', shot: id });
    if (sweepCover(world.arena, x, y, z, fx * P.muzzle, 0, fz * P.muzzle, ROCKET.radius, hit)) {
      const d = hit.t * P.muzzle;
      world.events.push({ type: 'parcelMiss', parcel: id, fighter: f.id, reason: 'solid', x: x + fx * d, y, z: z + fz * d });
    } else {
      world.projectiles.push({
        id, kind: 'parcel', owner: f.id, age: 0, x: x + fx * P.muzzle, y, z: z + fz * P.muzzle, vx: fx * P.speed, vy: 0, vz: fz * P.speed, launch: P.speed,
      });
    }
    spend(world, f, 0);
  },
};
