import { GRENADE as G, ticks } from '../config';
import type { Fighter, Projectile } from '../types';
import type { Weapon } from './weapon';
import { spend } from './weapon';

export const throwGrenade = (f: Pick<Fighter, 'id' | 'kart'>, id: number): Projectile => {
  const { x, y, z, yaw, vx, vz } = f.kart;
  const up = G.throwUp + f.kart.vy;
  const tx = vx + Math.sin(yaw) * G.throwSpeed;
  const tz = vz + Math.cos(yaw) * G.throwSpeed;
  return {
    id, kind: 'grenade', owner: f.id, age: 0, x, y: y + G.height, z,
    vx: tx, vy: up, vz: tz, launch: Math.hypot(tx, up, tz),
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
