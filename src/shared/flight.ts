import { BALANCE } from './balance';
import type { KartEvents, KartInput, KartState } from './kart';
import { roofOf, type Solid } from './map';
import { clamp, damp } from './math';
import { FLIGHT, SIM, STUNT } from './tuning';

const TURN = Math.PI * 2;
/** `KartState.boosting` while the rocket pushes a kart through the air. */
export const AIR_THRUST = 4;
/** Share of the airborne thrust that one tick of it uses up. */
export const thrustTick = () => 1 / Math.round(BALANCE.air.seconds * SIM.tickRate);
const LONG_ENOUGH = Math.round(STUNT.air * SIM.tickRate);
/** Ticks in the air are counted up to this, so they fit in a byte. */
const MOST_TICKS = 255;

/** What a landing can pay for. `KartEvents.trick` counts from 1 in this order. 0 is nothing. */
export type Trick = 'front' | 'back' | 'roll' | 'double';
export const TRICKS: readonly Trick[] = ['front', 'back', 'roll', 'double'];

/** Everything about one flight, apart from the thrust left. All of it is at rest on the ground, so it is only sent for karts in the air. */
export const AT_REST = {
  pitch: 0, roll: 0, pitchRate: 0, rollRate: 0, dive: 0,
  airTime: 0, fromX: 0, fromZ: 0, spunPitch: 0, spunRoll: 0, fronts: 0, backs: 0, rolls: 0, spoilt: 0,
};
export function endFlight(k: KartState) {
  Object.assign(k, AT_REST);
}

/** The wheels leave the ground. The thrust left is not touched: only time on the ground gives it back. */
export function takeOff(k: KartState) {
  k.air = 1;
  k.airTime = 0;
  k.fromX = k.x;
  k.fromZ = k.z;
}

/**
 * One tick that began with the wheels on the floor, a deck or a roof that counts as ground. Nothing else leaves
 * `air` at 0, so walls, rivals, barriers and roofs a kart slides off give nothing back.
 */
export function restThrust(k: KartState) {
  const { recovery } = BALANCE.air;
  if (k.air || k.airThrust === 1) return;
  const tick = recovery ? 1 / Math.round(recovery * SIM.tickRate) : 1;
  k.airThrust = k.airThrust > 1 - tick * 1.5 ? 1 : k.airThrust + tick;
}

/** For the HUD: seconds on the ground until all of the thrust is back. 0 when it is. Pair it with `airThrust`, the share there is now. */
export const thrustWait = (k: KartState): number => (1 - k.airThrust) * BALANCE.air.recovery;

const wrap = (a: number) => (a > Math.PI ? a - TURN : a < -Math.PI ? a + TURN : a);

/** Where the nose points, as a unit vector in the world. Roll does not change it, and neither does a flip. */
export const noseOf = (k: KartState): [number, number, number] => {
  const flat = Math.cos(k.pitch);
  return [Math.sin(k.yaw) * flat, Math.sin(k.pitch), Math.cos(k.yaw) * flat];
};

/** Turn rate about one axis after a tick. Without a key it comes to rest, or turns back to level. */
function turnRate(rate: number, angle: number, want: number, most: number, level: boolean, dt: number) {
  const goal = want ? want * most : level ? clamp(-angle * FLIGHT.level, -FLIGHT.levelRate, FLIGHT.levelRate) : 0;
  return rate + (goal - rate) * damp(want ? FLIGHT.response : FLIGHT.settle, dt);
}

/** One tick of turning in the air. During a flip the keys wait, and with the rocket on so does the levelling, so it keeps pushing the same way. */
function steerFlight(k: KartState, input: KartInput, dt: number) {
  const free = !k.flip && !input.dropped;
  const side = free ? Math.sign(input.steer) : 0;
  const nose = free ? Number(input.brake) - Number(k.dive > 0) : 0;
  const level = k.autoLevel > 0 && !(k.flip && k.boosting === AIR_THRUST);
  k.pitchRate = turnRate(k.pitchRate, k.pitch, nose, FLIGHT.pitchRate, level, dt);
  k.rollRate = turnRate(k.rollRate, k.roll, input.handbrake ? side : 0, FLIGHT.rollRate, level, dt);
  // Turning right lowers yaw.
  k.yawRate = turnRate(k.yawRate, 0, input.handbrake ? 0 : -side, FLIGHT.yawRate, false, dt);
  k.yaw += k.yawRate * dt;
  k.pitch = wrap(k.pitch + k.pitchRate * dt);
  k.roll = wrap(k.roll + k.rollRate * dt);

  // Turning back takes away what was gained, so only going all the way round counts.
  k.spunPitch += k.pitchRate * dt;
  k.spunRoll += k.rollRate * dt;
  const whole = TURN - STUNT.slack;
  if (Math.abs(k.spunPitch) >= whole) {
    if (k.spunPitch > 0) k.backs++;
    else k.fronts++;
    k.spunPitch -= Math.sign(k.spunPitch) * TURN;
  }
  if (Math.abs(k.spunRoll) >= whole) {
    k.rolls++;
    k.spunRoll -= Math.sign(k.spunRoll) * TURN;
  }
}

/** Pushes along the nose. It never adds speed past a limit, and never takes away speed the kart already had. */
function thrust(k: KartState, dt: number) {
  const [x, y, z] = noseOf(k);
  const most = Math.max(FLIGHT.topSpeed, Math.hypot(k.vx, k.vz));
  k.vx += x * FLIGHT.accel * dt;
  k.vz += z * FLIGHT.accel * dt;
  const over = Math.hypot(k.vx, k.vz) / most;
  if (over > 1) {
    k.vx /= over;
    k.vz /= over;
  }
  k.vy = clamp(k.vy + y * FLIGHT.accel * dt, Math.min(k.vy, -FLIGHT.dive), Math.max(k.vy, FLIGHT.climb));
}

/** One tick of flying: turning, then the rocket if `stepBoost` has fired it. Gravity and contact come after. */
export function stepFlight(k: KartState, input: KartInput, dt: number) {
  k.airTime = Math.min(MOST_TICKS, k.airTime + 1);
  steerFlight(k, input, dt);
  if (k.boosting === AIR_THRUST) thrust(k, dt);
}

const ceilings = new WeakMap<object, number>();
/** Highest the wheels can get on a map: a fixed height above the highest thing on it that counts as ground. */
export function flightCeiling(g: { solids: readonly Solid[]; relief?: { deck: { top: number } } }): number {
  let top = ceilings.get(g.solids);
  if (top === undefined) {
    top = FLIGHT.ceiling + Math.max(g.relief?.deck.top ?? 0, 0, ...g.solids.filter((s) => roofOf(s) === 'land').map((s) => s.height));
    ceilings.set(g.solids, top);
  }
  return top;
}

/** A scripted flip has gone all the way round. `flip` is `KartState.flip`. */
export function countFlip(k: KartState, flip: number) {
  if (flip === 1) k.fronts++;
  else if (flip === 2) k.backs++;
  else k.rolls++;
}

/** Decides what a flight has earned on the tick it ends, then puts the kart level. The thrust left carries on. */
export function judgeLanding(k: KartState, ev: KartEvents) {
  const turns = k.fronts + k.backs + k.rolls;
  const tilt = Math.max(Math.abs(k.pitch), Math.abs(k.roll));
  if (turns && !k.spoilt && !k.flip && tilt <= STUNT.upright && k.airTime >= LONG_ENOUGH && Math.hypot(k.x - k.fromX, k.z - k.fromZ) >= STUNT.travel) {
    ev.trick = turns > 1 ? 4 : k.fronts ? 1 : k.backs ? 2 : 3;
    ev.clean = Number(tilt <= STUNT.clean);
  }
  endFlight(k);
}
