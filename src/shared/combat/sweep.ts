import { segmentHitsBox, underside, type Box } from '../collision';
import { inRamp } from '../relief';
import { COMBAT } from './config';
import type { Arena, Fighter } from './types';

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
export const exposed = (arena: Arena, x: number, y: number, z: number, f: Fighter): boolean =>
  clearLine(arena, x, y, z, f.kart.x, f.kart.y + COMBAT.bodyHeight, f.kart.z);
