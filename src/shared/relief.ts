import { stepBoost } from './boost';
import type { Box } from './collision';
import { chargeDrift } from './drift';
import { NO_INPUT, stepKart, type KartEvents, type KartInput, type KartState } from './kart';
import { damp } from './math';
import type { Solid } from './map';
import { HANDLING } from './tuning';

/**
 * A raised surface above the flat floor: a deck with a ramp at each end. Ramps run along x.
 * Only maps that have one pay for any of this. A flat map takes exactly the path it always did.
 */
export interface Relief {
  /** Whether the raised surface covers this spot. */
  over(x: number, z: number): boolean;
  /** Its height there. Only means anything where `over` is true. */
  height(x: number): number;
  /** Rise per metre towards +x. */
  slope(x: number): number;
  /** The part that can be driven under, from the middle to each side, and the planks above it. */
  deck: { flat: number; halfZ: number; top: number; soffit: number };
}
interface Ground { solids: readonly Solid[]; relief?: Relief }

export const RELIEF = {
  gravity: 22,
  /** Tall enough for the highest driver and hat. */
  clearance: 2.4,
  /** Largest gap between wheels and ramp that still counts as standing on it. */
  step: 0.4,
  /** A slow kart that tips over the lip is eased clear of the planks at this speed. */
  lip: 5,
  /** Things this far apart in height do not touch: karts, crates, mines, burning floor, flames and bats. */
  level: 1.7,
  /** How fast a mine drops when there is nothing under it. */
  mineFall: 14,
} as const;

/** Height at which a mine slides. On a deck it must clear the planks it lies on. */
export const mineLift = (g: { relief?: Relief }): number => (g.relief ? 0.4 : 0.2);

export const sameLevel = (a: number, b: number) => Math.abs(a - b) < RELIEF.level;

/** Height of the floor that something at this height would come to rest on. */
export function floorAt({ relief }: { relief?: Relief }, x: number, y: number, z: number): number {
  if (!relief?.over(x, z)) return 0;
  const h = relief.height(x);
  return y >= h - 0.3 ? h : 0;
}

/** Rise per metre towards +x of that floor. */
export const slopeAt = (g: { relief?: Relief }, x: number, y: number, z: number): number =>
  (floorAt(g, x, y, z) > 0 ? g.relief!.slope(x) : 0);

/** New height for a shot that keeps `height` above whatever it runs along. Off an edge it stays level. */
export function hug(g: { relief?: Relief }, x: number, y: number, z: number, height: number): number {
  if (!g.relief) return y;
  const floor = floorAt(g, x, y - height, z);
  return Math.abs(y - height - floor) < 0.6 ? floor + height : y;
}

export const fallTo = (g: { relief?: Relief }, x: number, y: number, z: number, dt: number): number =>
  (g.relief ? Math.max(floorAt(g, x, y, z), y - RELIEF.mineFall * dt) : y);

const SAMPLES = 24;
/** Whether a line passes through the inside of a ramp, which is solid under its slope. The deck itself is a solid. */
export function inRamp(r: Relief, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  if (Math.min(ay, by) > r.deck.top) return false;
  for (let i = 1; i < SAMPLES; i++) {
    const t = i / SAMPLES;
    const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
    if (Math.abs(x) > r.deck.flat && r.over(x, z) && ay + (by - ay) * t < r.height(x) - 0.05) return true;
  }
  return false;
}

/** Whether a kart is at the height of a solid. Planks are driven on, never into. */
export function meetsKart(s: Solid, k: KartState): boolean {
  if (s.kind === 'slab') return false;
  return (s.base === undefined || k.y + RELIEF.clearance > s.base) && k.y < s.height - 0.1;
}

const near: Box[] = [];
const REACH = HANDLING.radius + 0.6;

/** Advances one kart by one tick: whether the rocket fires, then the move itself, then what the slide has earned. */
export function driveKart(k: KartState, input: KartInput, ground: Ground, dt: number, ev: KartEvents, recover?: number) {
  stepBoost(k, input, !k.air, recover);
  move(k, input, ground, dt, ev);
  chargeDrift(k, input, ev);
}

/**
 * All steering, power, grip and wall response come from `stepKart`.
 * This only decides which solids are at the kart's height, and moves it up and down.
 */
function move(k: KartState, input: KartInput, { solids, relief }: Ground, dt: number, ev: KartEvents) {
  if (!relief) return stepKart(k, input, solids, dt, ev);
  near.length = 0;
  for (const s of solids) {
    const reach = Math.hypot(s.hx, s.hz) + REACH;
    if (Math.abs(k.x - s.x) < reach && Math.abs(k.z - s.z) < reach && meetsKart(s, k)) near.push(s);
  }
  if (k.air) return fly(k, relief, dt, ev);

  const onTop = relief.over(k.x, k.z) && k.y >= relief.height(k.x) - RELIEF.step;
  stepKart(k, input, near, dt, ev);
  const under = relief.over(k.x, k.z) ? relief.height(k.x) : 0;
  if (onTop && under > 0) {
    k.vy = (under - k.y) / dt;
    k.y = under;
  } else if (k.y > RELIEF.step) {
    k.air = 1;
    k.vy = 0;
  } else {
    // On the sand, or rolling on at the toe of a ramp.
    k.y = under <= RELIEF.step ? under : 0;
    k.vy = 0;
  }
}

/** Nothing to push against in the air: speed is kept, and only gravity and walls act. */
function fly(k: KartState, relief: Relief, dt: number, ev: KartEvents) {
  const from = k.y;
  k.vy -= RELIEF.gravity * dt;
  k.y += k.vy * dt;
  k.x += k.vx * dt;
  k.z += k.vz * dt;
  k.yawRate *= 1 - damp(1.5, dt);
  k.yaw += k.yawRate * dt;
  const spin = k.yawRate;
  // A step of no length runs only the shared wall response.
  stepKart(k, NO_INPUT, near, 1e-9, ev);
  k.yawRate = spin;
  clearLip(k, relief, dt);

  const floor = relief.over(k.x, k.z) && from >= relief.height(k.x) - 1e-6 ? relief.height(k.x) : 0;
  if (k.y > floor) return;
  k.y = floor;
  k.vy = k.air = 0;
}

/** Keeps a falling kart from sinking through the side of the deck, without a kick. */
function clearLip(k: KartState, { deck }: Relief, dt: number) {
  if (Math.abs(k.x) > deck.flat || k.y >= deck.top || k.y + RELIEF.clearance <= deck.soffit) return;
  const side = Math.sign(k.z) || 1;
  const gap = deck.halfZ + HANDLING.radius - Math.abs(k.z);
  if (gap <= 0) return;
  k.z += side * Math.min(gap, RELIEF.lip * dt);
  if (k.vz * side < 0) k.vz = 0;
}
