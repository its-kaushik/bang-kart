import { circleVsBox, type Contact } from '../collision';
import { cancelDrift } from '../drift';
import { meetsKart, RELIEF, sameLevel } from '../relief';
import { DRIFT, HANDLING, SIM } from '../tuning';
import { COMBAT } from './config';
import { cameDownOn } from './lift';
import { judgeRam, stepRams } from './ram';
import { passing } from './tow';
import type { World } from './types';

const contact: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
const REACH = HANDLING.radius * 2;

/** Kart-to-kart contact between equal masses. Finishes against solids, so nobody is pushed inside one. */
export function stepContacts(world: World) {
  const { fighters, arena } = world;
  stepRams(world);
  for (let pass = 0; pass < 4; pass++) {
    let touched = false;
    for (let i = 0; i < fighters.length; i++) for (let j = i + 1; j < fighters.length; j++) {
      const [a, b] = [fighters[i], fighters[j]];
      if (!a.alive || !b.alive || !sameLevel(a.kart.y, b.kart.y) || passing(a, b) || cameDownOn(world, a, b)) continue;
      let nx = b.kart.x - a.kart.x;
      let nz = b.kart.z - a.kart.z;
      const d = Math.hypot(nx, nz);
      if (d >= REACH) continue;
      // One coming down on top of the other is deep inside at once. They slip apart over a few ticks, one step in each.
      const above = a.kart.air > 0 || b.kart.air > 0;
      if (above && pass) continue;
      touched = true;
      if (d > 1e-6) {
        nx /= d;
        nz /= d;
      } else {
        nx = 1;
        nz = 0;
      }
      const closing = (a.kart.vx - b.kart.vx) * nx + (a.kart.vz - b.kart.vz) * nz;
      const most = above ? (Math.max(0, closing) + COMBAT.roofSlip) * SIM.dt : Infinity;
      const half = Math.min(REACH - d, most) / 2 + 1e-4;
      a.kart.x -= nx * half;
      a.kart.z -= nz * half;
      b.kart.x += nx * half;
      b.kart.z += nz * half;
      if (closing <= 0) continue;
      // Judged on the speeds they met at, then added to the ordinary bump.
      const ram = judgeRam(world, a, b, nx, nz, closing);
      const push = (closing * (1 + COMBAT.bumpBounce)) / 2;
      if (push >= DRIFT.crash) for (const { kart } of [a, b]) cancelDrift(kart);
      a.kart.vx -= nx * push;
      a.kart.vz -= nz * push;
      b.kart.vx += nx * push;
      b.kart.vz += nz * push;
      world.events.push({
        type: 'bump', a: a.id, b: b.id, speed: closing, x: (a.kart.x + b.kart.x) / 2, y: (a.kart.y + b.kart.y) / 2, z: (a.kart.z + b.kart.z) / 2,
      });
      ram?.();
    }
    if (!touched) return;
    for (const { alive, kart } of fighters) {
      if (!alive) continue;
      for (const box of arena.solids) {
        if (!meetsKart(box, kart) || !circleVsBox(kart.x, kart.z, HANDLING.radius, box, contact)) continue;
        // The rest is eased out as it falls. See `fly`.
        const out = kart.air ? Math.min(contact.depth, RELIEF.ease * SIM.dt) : contact.depth;
        kart.x += contact.nx * out;
        kart.z += contact.nz * out;
        const into = Math.min(0, kart.vx * contact.nx + kart.vz * contact.nz);
        kart.vx -= contact.nx * into;
        kart.vz -= contact.nz * into;
      }
    }
  }
}
