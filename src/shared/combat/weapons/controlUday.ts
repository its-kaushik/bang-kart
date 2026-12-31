import { CONTROL as C, ROCKET } from '../config';
import { sweepCover } from '../sweep';
import type { Weapon } from './weapon';
import { announce, hit, spend } from './weapon';

export const controlUday: Weapon = {
  name: 'Control Uday, Control',
  noun: 'confusion shot',
  power: 12,
  ammo: C.ammo,
  unit: 'rounds',
  step(world, f, { pressed }) {
    if (!pressed || f.cooldown > 0) return;
    const { x, z, yaw } = f.kart;
    const y = f.kart.y + ROCKET.height;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const id = world.nextId++;
    announce(world, f);
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'controlUday', shot: id });
    if (sweepCover(world.arena, x, y, z, fx * C.muzzle, 0, fz * C.muzzle, C.radius, hit)) {
      const d = hit.t * C.muzzle;
      world.events.push({ type: 'controlMiss', shot: id, fighter: f.id, target: 0, reason: 'solid', x: x + fx * d, y, z: z + fz * d });
    } else {
      world.projectiles.push({
        id, kind: 'controlUday', owner: f.id, age: 0, x: x + fx * C.muzzle, y, z: z + fz * C.muzzle, vx: fx * C.speed, vy: 0, vz: fz * C.speed, launch: C.speed,
      });
    }
    spend(world, f, 0);
  },
};
