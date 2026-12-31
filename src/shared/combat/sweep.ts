import { segmentHitsBox, underside, type Box } from '../collision';
import { inRamp } from '../relief';
import type { KartState } from '../kart';
import { SIM } from '../tuning';
import { COMBAT } from './config';
import { bodies } from './bodies';
import { allied } from './damage';
import type { Arena, Body, Projectile, World } from './types';

export interface Hit {
  /** Fraction of the movement completed before contact. */
  t: number;
  nx: number;
  ny: number;
  nz: number;
}
export const createHit = (): Hit => ({ t: 1, nx: 0, ny: 0, nz: 0 });

/**
 * Sweeps a point moving by (ex, ey, ez) against a box grown by `pad`.
 * Only writes `out` when it is hit earlier than `out.t`, so one Hit can scan many boxes.
 */
export function sweepBox(
  ax: number, ay: number, az: number, ex: number, ey: number, ez: number, box: Box, pad: number, out: Hit,
): boolean {
  const reach = box.hx + box.hz + pad;
  if (Math.min(ax, ax + ex) > box.x + reach || Math.max(ax, ax + ex) < box.x - reach) return false;
  if (Math.min(az, az + ez) > box.z + reach || Math.max(az, az + ez) < box.z - reach) return false;
  const c = Math.cos(box.yaw);
  const s = Math.sin(box.yaw);
  const dx = ax - box.x;
  const dz = az - box.z;
  const o = [dx * c - dz * s, ay, dx * s + dz * c];
  const d = [ex * c - ez * s, ey, ex * s + ez * c];
  const lo = [-box.hx - pad, underside(box, pad), -box.hz - pad];
  const hi = [box.hx + pad, box.height + pad, box.hz + pad];
  let enter = -Infinity;
  let leave = Infinity;
  let axis = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return false;
      continue;
    }
    const a = (lo[i] - o[i]) / d[i];
    const b = (hi[i] - o[i]) / d[i];
    if (Math.min(a, b) > enter) {
      enter = Math.min(a, b);
      axis = i;
    }
    leave = Math.min(leave, Math.max(a, b));
  }
  if (enter > leave || leave < 0 || enter > 1 || enter >= out.t) return false;
  const n = [0, 0, 0];
  n[axis] = d[axis] > 0 ? -1 : 1;
  out.t = Math.max(0, enter);
  out.nx = n[0] * c + n[2] * s;
  out.ny = n[1];
  out.nz = -n[0] * s + n[2] * c;
  return true;
}

/** First cover hit along a movement. `out.t` is 1 when nothing was hit. */
export function sweepCover(
  arena: Arena, ax: number, ay: number, az: number, ex: number, ey: number, ez: number, pad: number, out: Hit,
): boolean {
  out.t = 1;
  let any = false;
  for (const box of arena.cover) any = sweepBox(ax, ay, az, ex, ey, ez, box, pad, out) || any;
  return any;
}

/**
 * When a point moving by (ex, ez) first enters a circle centred on the origin, as 0..1.
 * Returns -1 on a miss. Pass movement relative to the target to cover both moving at once.
 */
export function sweepCircle(ax: number, az: number, ex: number, ez: number, radius: number): number {
  const c = ax * ax + az * az - radius * radius;
  if (c <= 0) return 0;
  const a = ex * ex + ez * ez;
  const b = ax * ex + az * ez;
  if (a < 1e-12 || b >= 0) return -1;
  const root = b * b - a * c;
  if (root < 0) return -1;
  const t = (-b - Math.sqrt(root)) / a;
  return t <= 1 ? t : -1;
}

/** True when nothing solid stands between two points. */
export function clearLine(arena: Arena, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  if (arena.cover.some((box) => segmentHitsBox(ax, ay, az, bx, by, bz, box, 0))) return false;
  return !arena.relief || !inRamp(arena.relief, ax, ay, az, bx, by, bz);
}

/** Whether a height is within a kart's body, whose wheels are at `y`. */
export const inBody = (height: number, y: number): boolean => height - y <= COMBAT.kartHeight && height - y >= -COMBAT.underbody;

/** True when no cover stands between a point and a kart's body. */
export const exposed = (arena: Arena, x: number, y: number, z: number, f: Body): boolean =>
  clearLine(arena, x, y, z, f.kart.x, f.kart.y + COMBAT.bodyHeight, f.kart.z);

/** When a shot meets a kart's hit volume this tick, from 0 to 1, or -1. Karts have already moved, so step them back to where they started it. */
export function meetsBody(p: Projectile, k: KartState, radius: number): number {
  const { dt } = SIM;
  const t = sweepCircle(p.x - (k.x - k.vx * dt), p.z - (k.z - k.vz * dt), (p.vx - k.vx) * dt, (p.vz - k.vz) * dt, radius);
  return t >= 0 && inBody(p.y + p.vy * dt * t, k.y - k.vy * dt * (1 - t)) ? t : -1;
}

/**
 * The same for something that comes from above: the first moment at which it is inside the kart's cylinder both across and
 * in height. Exact however fast the two move up or down.
 */
export function meetsFalling(p: Projectile, k: KartState, radius: number): number {
  const { dt } = SIM;
  const [x, z] = [p.x - (k.x - k.vx * dt), p.z - (k.z - k.vz * dt)];
  const [ex, ez] = [(p.vx - k.vx) * dt, (p.vz - k.vz) * dt];
  let [enter, leave] = [0, 1];
  const a = ex * ex + ez * ez;
  const c = x * x + z * z - radius * radius;
  if (a < 1e-12) {
    if (c > 0) return -1;
  } else {
    const b = x * ex + z * ez;
    const root = b * b - a * c;
    if (root < 0) return -1;
    enter = Math.max(enter, (-b - Math.sqrt(root)) / a);
    leave = Math.min(leave, (-b + Math.sqrt(root)) / a);
  }
  const up = p.y - (k.y - k.vy * dt);
  const rise = (p.vy - k.vy) * dt;
  if (Math.abs(rise) < 1e-9) {
    if (!inBody(up, 0)) return -1;
  } else {
    const [s, t] = [(COMBAT.kartHeight - up) / rise, (-COMBAT.underbody - up) / rise];
    enter = Math.max(enter, Math.min(s, t));
    leave = Math.min(leave, Math.max(s, t));
  }
  return enter <= leave ? enter : -1;
}

/** Everyone a shot can touch this tick, first to last: rivals it meets by `limit`, with no cover in between. */
export function meetKarts(world: World, p: Projectile, radius: number, limit: number): { fighter: Body; t: number }[] {
  const met: { fighter: Body; t: number }[] = [];
  for (const f of bodies(world, p.owner)) {
    if (!f.alive || f.id === p.owner || allied(world, f, p.owner)) continue;
    const t = meetsBody(p, f.kart, radius);
    const go = t * SIM.dt;
    if (t >= 0 && t <= limit && exposed(world.arena, p.x + p.vx * go, p.y + p.vy * go, p.z + p.vz * go, f)) met.push({ fighter: f, t });
  }
  return met.sort((a, b) => a.t - b.t || a.fighter.id - b.fighter.id);
}
