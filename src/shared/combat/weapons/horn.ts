import { wrapAngle } from '../../math';
import { bodies } from '../bodies';
import { endTowOf } from '../cable';
import { COMBAT, HORN as H } from '../config';
import { push } from '../damage';
import { canRedirect, hasId, redirect } from '../deflect';
import { clearLine } from '../sweep';
import type { Weapon } from './weapon';
import { announce, spend } from './weapon';

export const horn: Weapon = {
  name: 'Jaldi Wahan Se Hato',
  power: 13,
  ammo: H.ammo,
  unit: 'rounds',
  step(world, f, { pressed }) {
    if (!pressed || f.cooldown > 0) return;
    const { x, y, z, yaw } = f.kart;
    const mouth = y + H.height;
    /** Outward direction and distance to a point in the wave, or null when it is missed or behind cover. */
    const reach = (tx: number, ty: number, tz: number, size = 0) => {
      const [dx, dz] = [tx - x, tz - z];
      const d = Math.hypot(dx, dz);
      if (d - size > H.range) return null;
      // The wave spreads as far up and down as it does sideways.
      if (Math.abs(ty - mouth) > Math.max(2, d * Math.tan(H.halfAngle))) return null;
      if (d < 1e-6) return { dx: Math.sin(yaw), dz: Math.cos(yaw), d };
      const cover = Math.asin(Math.min(1, size / d));
      if (Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) > H.halfAngle + cover) return null;
      if (!clearLine(world.arena, x, mouth, z, tx, ty, tz)) return null;
      return { dx: dx / d, dz: dz / d, d };
    };
    announce(world, f);
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'horn' });

    for (const o of bodies(world, f.id)) {
      if (o === f || !o.alive) continue;
      const r = reach(o.kart.x, o.kart.y + COMBAT.bodyHeight, o.kart.z, COMBAT.hitRadius);
      if (!r) continue;
      endTowOf(world, o.id, 'horn', 'owner');
      push(o, r.dx, r.dz, H.knockback * (1 - (1 - H.farShare) * Math.min(1, r.d / H.range)));
      world.events.push({ type: 'hornPush', fighter: f.id, target: 'kart', x: o.kart.x, y: o.kart.y + 0.9, z: o.kart.z });
    }
    // One bomb at most, or a single blast would clear the sky.
    let bomb: { id: number; far: number } | null = null;
    for (const p of world.projectiles) {
      const r = p.bomb && canRedirect(p) && reach(p.x, p.y, p.z);
      if (r && (!bomb || r.d < bomb.far)) bomb = { id: p.id, far: r.d };
    }
    for (const p of world.projectiles) {
      const r = canRedirect(p) && (!p.bomb || p.id === bomb?.id) && reach(p.x, p.y, p.z);
      if (!r) continue;
      if (p.kind === 'hook') p.swatted = true;
      else if (p.bomb) {
        // Falling, it has no speed of its own to turn round. It must also get away from a kart that is driving after it.
        const speed = H.grenadeSpeed + Math.max(0, f.kart.vx * r.dx + f.kart.vz * r.dz);
        redirect(p, f.id, r.dx * speed, H.grenadeUp, r.dz * speed);
      } else if (p.kind !== 'grenade') {
        const speed = Math.max(Math.hypot(p.vx, p.vz), p.chappal ? p.launch : 0);
        redirect(p, f.id, r.dx * speed, 0, r.dz * speed);
      } else {
        const speed = Math.max(H.grenadeSpeed, Math.hypot(p.vx, p.vz));
        redirect(p, f.id, r.dx * speed, Math.max(p.vy, H.grenadeUp), r.dz * speed);
      }
      world.events.push({ type: 'hornPush', fighter: f.id, target: p.kind, ...(hasId(p) && { shot: p.id }), x: p.x, y: p.y, z: p.z });
    }
    for (const m of world.mines) {
      const r = reach(m.x, m.y + 0.3, m.z);
      if (!r) continue;
      m.vx = r.dx * H.mineSpeed;
      m.vz = r.dz * H.mineSpeed;
      world.events.push({ type: 'hornPush', fighter: f.id, target: 'mine', x: m.x, y: m.y + 0.3, z: m.z });
    }
    push(f, -Math.sin(yaw), -Math.cos(yaw), H.recoil);
    spend(world, f, 0);
  },
};
