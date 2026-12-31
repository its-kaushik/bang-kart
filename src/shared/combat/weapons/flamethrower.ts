import { lerp, wrapAngle } from '../../math';
import { SIM } from '../../tuning';
import { bodies, isDouble } from '../bodies';
import { COMBAT, FLAMETHROWER as F, ticks } from '../config';
import { hurt } from '../damage';
import { ignite } from '../fire';
import { exposed } from '../sweep';
import type { Fighter } from '../types';
import type { Weapon } from './weapon';
import { announce, spend } from './weapon';

const spreadOf = (f: Fighter) => Math.min(1, f.heat / ticks(F.widenTime));
/** Half angle of the cone right now. */
export const flameAngle = (f: Fighter) => lerp(F.halfAngle, F.wideHalfAngle, spreadOf(f));

export const flamethrower: Weapon = {
  name: 'MKB Aag',
  noun: 'flamethrower',
  power: 6,
  ammo: ticks(F.fuel),
  unit: 'ticks',
  step(world, f, { held }) {
    if (!held) {
      f.heat = 0;
      return;
    }
    announce(world, f);
    f.flaming = true;
    const { x, y, z, yaw } = f.kart;
    const half = flameAngle(f);
    for (const other of bodies(world, f.id)) {
      if (other === f || !other.alive) continue;
      const dx = other.kart.x - x;
      const dz = other.kart.z - z;
      const d = Math.hypot(dx, dz);
      if (d - COMBAT.hitRadius > F.range) continue;
      // From the middle of the flames to the nearest part of the kart.
      const flame = y + COMBAT.bodyHeight;
      const gap = Math.max(other.kart.y - flame, flame - other.kart.y - COMBAT.kartHeight);
      if (gap > F.thickness + F.rise * d) continue;
      // Widen the cone by the angle the kart itself covers.
      const cover = Math.asin(Math.min(1, COMBAT.hitRadius / Math.max(d, 1e-6)));
      if (Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) > half + cover) continue;
      if (!exposed(world.arena, x, y + COMBAT.bodyHeight, z, other)) continue;
      hurt(world, other, f.id, 'flamethrower', F.damagePerSecond * SIM.dt, x, z);
      if (!isDouble(other)) ignite(world, other as Fighter, f.id, 'flame');
    }
    const recoil = F.recoil * spreadOf(f) * SIM.dt;
    f.kart.vx -= Math.sin(yaw) * recoil;
    f.kart.vz -= Math.cos(yaw) * recoil;
    f.heat++;
    spend(world, f, 0);
  },
};
