import { forwardSpeed } from '../../kart';
import { LEG, sizeOf, thrownBy, tryCatch } from '../chappal';
import { CHAPPAL as C } from '../config';
import { sweepCover } from '../sweep';
import type { Weapon } from './weapon';
import { announce, hit, useUp } from './weapon';

/** Throws it, or catches it on its way back. It keeps the slot in between, with no ammo. */
export const chappal: Weapon = {
  name: 'Legendary Chappal',
  power: 2,
  ammo: 1,
  unit: 'rounds',
  step(world, f, { pressed }) {
    if (!f.ammo) {
      const p = thrownBy(world, f);
      // Batted away, or gone in some other way: nothing will bring it back.
      if (!p) useUp(world, f);
      else if (pressed) tryCatch(world, f, p);
      return;
    }
    if (!pressed || f.cooldown > 0) return;
    const { x, z, yaw } = f.kart;
    const y = f.kart.y + C.height;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const size = sizeOf(f.catches);
    const launch = C.speed * size;
    const speed = launch + Math.max(0, forwardSpeed(f.kart));
    // Against a wall it turns back at once.
    const blocked = sweepCover(world.arena, x, y, z, fx * C.muzzle, 0, fz * C.muzzle, C.radius * size, hit);
    const out = Math.max(0, C.muzzle * hit.t - (blocked ? 1e-3 : 0));
    const id = world.nextId++;
    announce(world, f);
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'chappal', shot: id });
    world.projectiles.push({
      id, kind: 'chappal', owner: f.id, age: 0, x: x + fx * out, y, z: z + fz * out, vx: fx * speed, vy: 0, vz: fz * speed, launch,
      chappal: { thrower: f.id, leg: blocked ? LEG.back : LEG.out, catches: f.catches, turned: 0, fumbled: false, struck: [] },
    });
    f.protection = 0;
    f.ammo = 0;
  },
};
