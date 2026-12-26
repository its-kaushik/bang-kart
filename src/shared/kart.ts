import { circleVsBox, type Box, type Contact } from './collision';
import { AT_REST } from './flight';
import { approach, clamp, damp, lerp, smoothstep, wrapAngle } from './math';
import { BOOST, HANDLING as H, RAM, SIM } from './tuning';

export interface KartInput {
  throttle: boolean;
  brake: boolean;
  /** -1 is left, +1 is right. */
  steer: number;
  handbrake: boolean;
  /** Held. Only does anything together with the throttle. See `stepBoost`. Left out, it is off. */
  boost?: boolean;
  /** Held. Only a fresh press counts. See `stepJump`. Left out, it is off. */
  jump?: boolean;
  /** The keys were taken away, by a menu, a lost connection or another window, rather than let go. Loses a drift instead of paying for it. */
  dropped?: boolean;
}

/** Forward is (sin yaw, cos yaw) in (x, z). Turning right lowers yaw. */
export interface KartState {
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  yawRate: number;
  steer: number;
  grip: number;
  /** Height of the wheels, and how fast that changes. */
  y: number;
  vy: number;
  /** 1 while off the ground, otherwise 0. */
  air: number;
  /** Boost fuel, from 0 to BOOST.tank. */
  fuel: number;
  /** 0 while the rocket is off, 1 while it burns fuel, 2 while a drift pays for it, 3 in emergency thrust, 4 while it pushes through the air. */
  boosting: number;
  /** Ticks on the ground until fuel starts to come back. Also times the slow-down after a boost. */
  boostWait: number;
  /** 1 when boost must be let go and pressed again before it works. */
  boostLock: number;
  /** Ticks of sliding counted towards a drift boost. Stops at the last tier. See drift.ts. */
  drift: number;
  /** Ticks since the slide last counted in full. */
  driftGap: number;
  /** Ticks of free boost left. */
  burst: number;
  /** Heat from emergency thrust, from 0 to OVERBOOST.full. */
  heat: number;
  /** Ticks of lockout left after overheating. Nothing boosts until it is 0. */
  overheat: number;
  /** 1 when running the tank dry may start emergency thrust. */
  reserve: number;
  /** Ticks left of being carried along by a ram, or by landing faster than the engine drives. */
  shoved: number;
  /** Second jumps or flips left before landing: 1 or 0. */
  airActions: number;
  /** Ticks since landing still to go before the next jump. */
  jumpWait: number;
  /** 1 when Q was down on the last tick, so holding it does nothing more. */
  jumpHeld: number;
  /** Direction keys held, and which came last. See jump.ts. */
  aim: number;
  /** Ticks left in which W, pressed afresh in the air, still turns Q into a front flip. */
  lean: number;
  /** 0 for none, then front, back, left and right. */
  flip: number;
  /** Ticks into the flip. */
  flipTime: number;

  /** Thrust there is for the air, from 1 to 0. Not the fuel. Spent in the air, comes back on the ground, and carries over from one jump to the next. */
  airThrust: number;

  // In the air. See flight.ts. On the ground all of these are at rest, apart from `autoLevel`.
  /** How the kart is held, in radians from -PI to PI: nose up and right side down are positive. A flip comes on top, for show. */
  pitch: number;
  roll: number;
  pitchRate: number;
  rollRate: number;
  /** 1 to turn back to level when the keys are let go. 0 for manual control. A player's choice, kept through respawns. */
  autoLevel: number;
  /** 1 while W pushes the nose down. It has to be pressed in the air for that. */
  dive: number;
  /** Ticks since takeoff, up to 255, and where that was. */
  airTime: number;
  fromX: number;
  fromZ: number;
  /** Radians turned towards the next whole turn. */
  spunPitch: number;
  spunRoll: number;
  /** Whole turns since takeoff. */
  fronts: number;
  backs: number;
  rolls: number;
  /** 1 when nothing done in this flight can pay any more. */
  spoilt: number;
}

/** What happened during one tick, for effects. Never feeds back into the simulation. */
export interface KartEvents {
  /** Speed into the wall, in m/s. Zero when nothing was hit. */
  impact: number;
  /** Speed along the wall while touching it. */
  scrape: number;
  px: number;
  pz: number;
  nx: number;
  nz: number;
  /** What Q did: 0 nothing, 1 a jump, 2 a second jump, and from 3 the flips in the order of FLIPS. */
  leap: number;
  /** Speed into the ground at touchdown, in m/s. Zero when nothing landed. */
  landed: number;
  /** The trick a landing earned, from 1 in the order of TRICKS, or 0. `clean` is 1 when it was landed level. */
  trick: number;
  clean: number;
}

export const NO_INPUT: Readonly<KartInput> = { throttle: false, brake: false, steer: 0, handbrake: false, boost: false, jump: false };

export const createKart = (x: number, z: number, yaw: number, y = 0): KartState => ({
  x, z, yaw, vx: 0, vz: 0, yawRate: 0, steer: 0, grip: H.grip, y, vy: 0, air: 0,
  fuel: BOOST.tank, boosting: 0, boostWait: 0, boostLock: 0, drift: 0, driftGap: 0, burst: 0,
  heat: 0, overheat: 0, reserve: 1, shoved: 0,
  airActions: 1, jumpWait: 0, jumpHeld: 0, aim: 0, lean: 0, flip: 0, flipTime: 0, airThrust: 1, autoLevel: 1, ...AT_REST,
});

export const createEvents = (): KartEvents => ({ impact: 0, scrape: 0, px: 0, pz: 0, nx: 0, nz: 0, leap: 0, landed: 0, trick: 0, clean: 0 });

export const forwardSpeed = (k: KartState) => k.vx * Math.sin(k.yaw) + k.vz * Math.cos(k.yaw);
/** Sideways speed, positive to the kart's left. */
export const sideSpeed = (k: KartState) => k.vx * Math.cos(k.yaw) - k.vz * Math.sin(k.yaw);

/** How much of a ram still carries the kart, from 0 to 1. */
const carried = (k: KartState) => (k.shoved ? k.shoved / (RAM.carry * SIM.tickRate) : 0);

/** Fastest the kart may go forwards. A ram lifts it for a moment, but never past the boosted top speed. */
const speedLimit = (k: KartState): number => Math.max(ownLimit(k), lerp(H.topSpeed, BOOST.topSpeed, carried(k)));

/** Eases back to normal after a boost, and holds still in the air. */
function ownLimit(k: KartState): number {
  if (k.boosting) return BOOST.topSpeed;
  if (!k.boostWait) return H.topSpeed;
  const since = BOOST.recoverDelay - k.boostWait / SIM.tickRate;
  return Math.max(H.topSpeed, BOOST.topSpeed - SETTLE * since);
}
/** Deceleration above the normal top speed, once the rocket is off. */
const SETTLE = (BOOST.topSpeed - H.topSpeed) / BOOST.settle;

const contact: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };

/** Advances one kart by one tick. Deterministic: same state and input, same result. */
export function stepKart(k: KartState, input: KartInput, solids: readonly Box[], dt: number, ev: KartEvents) {
  ev.impact = 0;
  ev.scrape = 0;
  steer(k, input, dt);
  drive(k, input, dt);
  k.x += k.vx * dt;
  k.z += k.vz * dt;
  collide(k, solids, dt, ev);
}

function steer(k: KartState, input: KartInput, dt: number) {
  k.steer += (clamp(input.steer, -1, 1) - k.steer) * damp(H.steerRate, dt);

  const fwd = forwardSpeed(k);
  const side = sideSpeed(k);
  const speed = Math.hypot(fwd, side);
  const limit = lerp(H.yawRateSlow, H.yawRateFast, smoothstep(6, H.topSpeed, speed));
  let rate = Math.min(speed / H.minTurnRadius, limit);
  if (input.handbrake) rate *= H.handbrakeYaw;
  if (k.boosting) rate *= BOOST.steering;

  // Steering reverses with the direction of travel, like a real car.
  const direction = fwd < -0.2 ? -1 : 1;
  let target = -k.steer * rate * direction;

  // Ease off when already sliding far in the direction being steered.
  if (speed > 3 && fwd > 0) {
    const slip = Math.atan2(side, fwd);
    if (slip * target < 0) target *= 1 - smoothstep(H.slipSoft, H.slipMax, Math.abs(slip));
  }

  k.yawRate += (target - k.yawRate) * damp(H.yawResponse, dt);
  k.yaw += k.yawRate * dt;
}

function drive(k: KartState, input: KartInput, dt: number) {
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  let fwd = k.vx * fx + k.vz * fz;
  let side = k.vx * fz - k.vz * fx;
  const limit = speedLimit(k);
  // Only a knock takes the grip this low. The margin allows for the rounding of a number sent online.
  const knocked = !input.brake && (k.shoved > 0 || k.grip < H.handbrakeGrip - 0.1);
  const back = Math.max(knocked ? H.thrownBack : H.reverseSpeed, lerp(H.thrownBack, RAM.backwards, carried(k)));
  if (k.shoved) k.shoved--;

  if (input.brake) {
    if (fwd > H.reverseThreshold) fwd = Math.max(0, fwd - H.brakeDecel * dt);
    else fwd = Math.max(Math.min(fwd, -H.reverseSpeed), fwd - lerp(H.accelAtRest, H.accelAtTop, clamp(-fwd / H.reverseSpeed, 0, 1)) * dt);
  } else if (input.throttle) {
    // Cancel any backward roll, then spend the rest of the tick accelerating. Stopping at zero
    // instead would stall the kart whenever steering keeps feeding in a sliver of backward speed.
    let left = dt;
    if (fwd < 0) {
      const stop = Math.min(dt, -fwd / H.brakeDecel);
      fwd += H.brakeDecel * stop;
      left -= stop;
    }
    const top = k.boosting ? BOOST.topSpeed : H.topSpeed;
    if (left > 0 && fwd < top) {
      const { accelAtRest, accelAtTop } = k.boosting ? BOOST : H;
      const accel = lerp(accelAtRest, accelAtTop, Math.max(0, fwd) / top);
      fwd = Math.min(top, fwd + accel * (input.handbrake ? H.handbrakePower : 1) * left);
    }
  } else {
    fwd = approach(fwd, 0, H.coastDecel * dt);
  }
  // Only just after a boost or a ram. At any other time the limit is the normal top speed.
  if (!k.boosting && limit > H.topSpeed && fwd > H.topSpeed) fwd = Math.max(H.topSpeed, fwd - SETTLE * dt);
  if (input.handbrake) fwd = approach(fwd, 0, H.handbrakeDrag * dt);

  // Handbrake drops grip at once; releasing it eases grip back in.
  if (input.handbrake && Math.abs(fwd) > 3) k.grip = H.handbrakeGrip;
  else k.grip += (H.grip - k.grip) * damp(H.gripRecovery, dt);

  const before = Math.hypot(fwd, side);
  side *= Math.exp(-k.grip * dt);
  fwd += Math.sign(fwd) * (before - Math.hypot(fwd, side)) * H.gripCarry;
  fwd = clamp(fwd, -back, limit);

  k.vx = fx * fwd + fz * side;
  k.vz = fz * fwd - fx * side;
}

/**
 * Pushes a kart out of the solids it touches and takes away its speed into them. `ease` is for a kart in the air, which
 * can come down half over an edge: anything it is deep inside pushes it clear at that speed, in m/s, instead of at once.
 */
export function collide(k: KartState, solids: readonly Box[], dt: number, ev: KartEvents, ease = Infinity) {
  let aligned = ease !== Infinity;
  // A few passes settle corners where two solids push at once.
  for (let pass = 0; pass < 4; pass++) {
    let touched = false;
    for (const box of solids) {
      if (!circleVsBox(k.x, k.z, H.radius, box, contact)) continue;
      const { nx, nz } = contact;
      const into = -(k.vx * nx + k.vz * nz);
      const most = (Math.max(0, into) + ease) * dt;
      const out = Math.min(contact.depth, most);
      if (out === contact.depth) touched = true;
      k.x += nx * out;
      k.z += nz * out;
      if (into <= 0) continue;
      const push = into * (into > H.bounceThreshold ? 1 + H.wallBounce : 1);
      k.vx += nx * push;
      k.vz += nz * push;
      const along = Math.abs(k.vx * -nz + k.vz * nx);
      if (along > 1e-6) {
        const lost = Math.min(along, into * H.wallFriction);
        const sign = Math.sign(k.vx * -nz + k.vz * nx);
        k.vx -= -nz * sign * lost;
        k.vz -= nx * sign * lost;
      }
      if (into > ev.impact) {
        ev.impact = into;
        ev.scrape = along;
        ev.px = contact.px;
        ev.pz = contact.pz;
        ev.nx = nx;
        ev.nz = nz;
      }
      if (!aligned) {
        aligned = true;
        alignToWall(k, nx, nz, dt);
      }
    }
    if (!touched) return;
  }
}

/** Points the nose along a wall after a glancing hit, so walls guide rather than trap. */
function alignToWall(k: KartState, nx: number, nz: number, dt: number) {
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  const into = -(fx * nx + fz * nz);
  if (into <= 0 || into > 0.85 || forwardSpeed(k) < 1.5) return;
  const tangent = Math.atan2(fx + nx * into, fz + nz * into);
  const error = wrapAngle(tangent - k.yaw);
  k.yaw += clamp(error, -H.wallAlign * dt, H.wallAlign * dt);
}
