import { RELIEF } from '../../shared/relief';

/** The mark ahead is drawn as if the kart were this far above it, which sets its size. */
export const LAND_RING = 1.6;
/** Metres of height and distance below which the ring straight under the kart says enough, seconds looked ahead, and the steps of that. */
const HIGH = 2.2, FAR = 4, AHEAD = 2.4, STEP = 1 / 20;

/**
 * Where a coasting kart comes down if nobody touches anything, or null when that is too close or too far off to matter.
 * `gravity` is what pulls on this kart now, which is less while it is being held up.
 * `y` is the ground there plus LAND_RING. A picture for the driver, not a promise: walls and thrust change it.
 */
export function landingSpot(k: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, above: number, ground: (x: number, y: number, z: number) => number, gravity: number = RELIEF.gravity) {
  if (above < HIGH) return null;
  let { x, y, z, vy } = k;
  for (let t = 0; t < AHEAD; t += STEP) {
    vy -= gravity * STEP;
    const next = y + vy * STEP, floor = ground(x + k.vx * STEP, y, z + k.vz * STEP);
    if (next <= floor) {
      const share = Math.min(1, Math.max(0, (y - floor) / Math.max(1e-3, y - next)));
      x += k.vx * STEP * share;
      z += k.vz * STEP * share;
      return Math.hypot(x - k.x, z - k.z) < FAR ? null : { x, y: floor + LAND_RING, z };
    }
    x += k.vx * STEP;
    z += k.vz * STEP;
    y = next;
  }
  return null;
}
