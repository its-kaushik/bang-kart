import { GRENADE as G, ticks } from '../config';
import type { Fighter, Projectile } from '../types';
import type { Weapon } from './weapon';
import { spend } from './weapon';

export const throwGrenade = (f: Fighter, id: number): Projectile => {
  const { x, z, yaw, vx, vz } = f.kart;
  const tx = vx + Math.sin(yaw) * G.throwSpeed;
  const tz = vz + Math.cos(yaw) * G.throwSpeed;
  return {
    id, kind: 'grenade', owner: f.id, age: 0, x, y: G.height, z,
    vx: tx, vy: G.throwUp, vz: tz, launch: Math.hypot(tx, G.throwUp, tz),
  };
};

export const grenade: Weapon = {
  name: 'Grenade',
  ammo: G.ammo,
  unit: 'rounds',
  step(world, f, { pressed }) {
    if (!pressed || f.cooldown > 0) return;
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'grenade' });
    world.projectiles.push(throwGrenade(f, world.nextId++));
    spend(world, f, ticks(G.cooldown));
  },
};
