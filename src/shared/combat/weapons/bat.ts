import { wrapAngle } from '../../math';
import { sameLevel } from '../../relief';
import { SIM } from '../../tuning';
import { bodies } from '../bodies';
import { AIRSTRIKE, BAT as B, COMBAT, ticks } from '../config';
import { push } from '../damage';
import { canRedirect, hasId, redirect } from '../deflect';
import { clearLine, exposed, sweepCircle, sweepCover } from '../sweep';
import type { Body, Fighter, Projectile, World } from '../types';
import type { Weapon } from './weapon';
import { announce, hit, useUp } from './weapon';

const ACTIVE = ticks(B.active);
const CENTRE = (B.active * SIM.tickRate) / 2;
const PERFECT = (B.perfect * SIM.tickRate) / 2;

/** A shot that is closing in from the front, for telling an early swing from a hopeless one. */
function incoming(world: World, f: Fighter): boolean {
  const { x, y, z, yaw, vx, vz } = f.kart;
  return world.projectiles.some((p) => {
    const [dx, dz] = [p.x - x, p.z - z];
    return p.owner !== f.id && ((!world.arena.relief && !f.kart.air) || sameLevel(p.y, y + COMBAT.bodyHeight)) && Math.hypot(dx, dz) < B.earlyRange && dx * (p.vx - vx) + dz * (p.vz - vz) < 0
      && Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < B.halfArc;
  });
}

/** Returns one projectile if the bat meets it during this tick. */
function returnShot(world: World, f: Fighter, p: Projectile) {
  if (!canRedirect(p)) return;
  const { dt } = SIM;
  const k = f.kart;
  // The kart has already moved this tick and the shot has not, so step the kart back.
  const rx = p.x - (k.x - k.vx * dt);
  const rz = p.z - (k.z - k.vz * dt);
  const mx = (p.vx - k.vx) * dt;
  const mz = (p.vz - k.vz) * dt;
  const closing = rx * mx + rz * mz < 0;
  // A bomb comes from above, whoever called it, so it never closes in from the side.
  if (!closing && !p.bomb && (p.kind !== 'grenade' || p.owner === f.id)) return;
  const t = sweepCircle(rx, rz, mx, mz, B.reach);
  if (t < 0) return;
  const overhead = !!p.bomb && Math.hypot(rx + mx * t, rz + mz * t) < COMBAT.hitRadius;
  if (!overhead && Math.abs(wrapAngle(Math.atan2(rx + mx * t, rz + mz * t) - k.yaw)) > B.halfArc) return;
  const [ex, ey, ez] = [p.vx * dt * t, p.vy * dt * t, p.vz * dt * t];
  const above = p.y + ey - k.y;
  if (above > B.height || above < -0.3) return;
  // Neither the shot nor the bat reaches through cover.
  if (sweepCover(world.arena, p.x, p.y, p.z, ex, ey, ez, 0, hit)) return;
  const [x, y, z] = [p.x + ex, p.y + ey, p.z + ez];
  if (!clearLine(world.arena, k.x, k.y + COMBAT.bodyHeight, k.z, x, y, z)) return;

  // Ticks from contact to the middle of the swing. A shot met before the middle means the swing came late.
  const late = CENTRE - (f.swing - 1 + t);
  const perfect = Math.abs(late) <= PERFECT;
  // A chappal coming back moves with its thrower, and may even hang still. It is sent off no slower than it was thrown.
  const arriving = Math.max(Math.hypot(p.vx, p.vy, p.vz), p.chappal ? p.launch : 0);
  let speed = perfect ? Math.min(arriving * B.perfectBoost, p.launch * B.maxBoost) : arriving;
  if (p.kind === 'grenade') speed = Math.max(speed, B.minGrenadeSpeed);
  const loft = p.kind === 'grenade' ? B.grenadeLoft : p.bomb ? AIRSTRIKE.batLoft : 0;
  const flat = Math.cos(loft) * speed;
  Object.assign(p, { x, y, z });
  // Knocked away, it is gone. See `stepHooks`.
  if (p.kind === 'hook') p.swatted = true;
  if (perfect && p.owner !== f.id) world.rewards.push({ fighter: f.id, reason: 'deflect' });
  if (!p.swatted) redirect(p, f.id, Math.sin(k.yaw) * flat, Math.sin(loft) * speed, Math.cos(k.yaw) * flat);
  f.struck.push(p.id);
  world.events.push({ type: 'batHit', fighter: f.id, target: p.kind, ...(hasId(p) && { shot: p.id }), perfect, late: late / SIM.tickRate, x, y, z });
}

function knockKart(world: World, f: Fighter, other: Body) {
  const k = f.kart;
  const dx = other.kart.x - k.x;
  const dz = other.kart.z - k.z;
  const d = Math.hypot(dx, dz);
  if (d > B.reach + 0.3 || d < 1e-6 || !sameLevel(k.y, other.kart.y)) return;
  const cover = Math.asin(Math.min(1, COMBAT.hitRadius / d));
  if (Math.abs(wrapAngle(Math.atan2(dx, dz) - k.yaw)) > B.halfArc + cover * 0.5) return;
  if (!exposed(world.arena, k.x, k.y + COMBAT.bodyHeight, k.z, other)) return;
  push(other, dx / d, dz / d, B.knockback);
  f.struck.push(other.id);
  world.events.push({
    type: 'batHit', fighter: f.id, target: 'kart', perfect: false, late: 0, x: k.x + dx * 0.6, y: other.kart.y + 0.9, z: k.z + dz * 0.6,
  });
}

export const bat: Weapon = {
  name: 'Gully Cricket',
  power: 16,
  ammo: B.swings,
  unit: 'rounds',
  step(world, f, { pressed }) {
    if (pressed && f.cooldown === 0 && f.ammo > 0) {
      announce(world, f);
      world.events.push({ type: 'fire', fighter: f.id, weapon: 'bat' });
      f.protection = 0;
      f.ammo--;
      f.cooldown = ticks(B.interval);
      f.swing = 1;
      f.struck = [];
    } else if (f.swing > 0 && ++f.swing > ACTIVE) {
      if (!f.struck.length) world.events.push({ type: 'batMiss', fighter: f.id, early: incoming(world, f) });
      f.swing = 0;
    }
    if (f.swing > 0) {
      for (const p of world.projectiles) if (!f.struck.includes(p.id)) returnShot(world, f, p);
      // Karts are struck once the bat has come round to the front.
      if (f.swing > CENTRE - PERFECT) {
        for (const other of bodies(world, f.id)) {
          if (other !== f && other.alive && !f.struck.includes(other.id)) knockKart(world, f, other);
        }
      }
    }
    // The last swing keeps the slot until its follow-through ends.
    if (f.ammo === 0 && f.cooldown === 0) useUp(world, f);
  },
};
