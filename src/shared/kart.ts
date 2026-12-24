import { circleVsBox, type Box, type Contact } from './collision';
import { approach, clamp, damp, lerp, smoothstep, wrapAngle } from './math';
import { HANDLING as H } from './tuning';

export interface KartInput {
  throttle: boolean;
  brake: boolean;
  /** -1 is left, +1 is right. */
  steer: number;
  handbrake: boolean;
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
  /** Height of the wheels, and how fast that changes. Always zero on a flat map. */
  y: number;
  vy: number;
  /** 1 while falling, otherwise 0. */
  air: number;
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
}

export const NO_INPUT: Readonly<KartInput> = { throttle: false, brake: false, steer: 0, handbrake: false };

export const createKart = (x: number, z: number, yaw: number, y = 0): KartState => ({
  x, z, yaw, vx: 0, vz: 0, yawRate: 0, steer: 0, grip: H.grip, y, vy: 0, air: 0,
});

export const createEvents = (): KartEvents => ({ impact: 0, scrape: 0, px: 0, pz: 0, nx: 0, nz: 0 });

export const forwardSpeed = (k: KartState) => k.vx * Math.sin(k.yaw) + k.vz * Math.cos(k.yaw);
/** Sideways speed, positive to the kart's left. */
export const sideSpeed = (k: KartState) => k.vx * Math.cos(k.yaw) - k.vz * Math.sin(k.yaw);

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

  if (input.brake) {
    if (fwd > H.reverseThreshold) fwd = Math.max(0, fwd - H.brakeDecel * dt);
    else fwd = Math.max(-H.reverseSpeed, fwd - H.reverseAccel * dt);
  } else if (input.throttle) {
    // Cancel any backward roll, then spend the rest of the tick accelerating. Stopping at zero
    // instead would stall the kart whenever steering keeps feeding in a sliver of backward speed.
    let left = dt;
    if (fwd < 0) {
      const stop = Math.min(dt, -fwd / H.brakeDecel);
      fwd += H.brakeDecel * stop;
      left -= stop;
    }
    if (left > 0 && fwd < H.topSpeed) {
      const accel = lerp(H.accelAtRest, H.accelAtTop, Math.max(0, fwd) / H.topSpeed);
      fwd = Math.min(H.topSpeed, fwd + accel * (input.handbrake ? H.handbrakePower : 1) * left);
    }
  } else {
    fwd = approach(fwd, 0, H.coastDecel * dt);
  }
  if (input.handbrake) fwd = approach(fwd, 0, H.handbrakeDrag * dt);

  // Handbrake drops grip at once; releasing it eases grip back in.
  if (input.handbrake && Math.abs(fwd) > 3) k.grip = H.handbrakeGrip;
  else k.grip += (H.grip - k.grip) * damp(H.gripRecovery, dt);

  const before = Math.hypot(fwd, side);
  side *= Math.exp(-k.grip * dt);
  fwd += Math.sign(fwd) * (before - Math.hypot(fwd, side)) * H.gripCarry;
  fwd = clamp(fwd, -H.reverseSpeed, H.topSpeed);

  k.vx = fx * fwd + fz * side;
  k.vz = fz * fwd - fx * side;
}

function collide(k: KartState, solids: readonly Box[], dt: number, ev: KartEvents) {
  let aligned = false;
  // A few passes settle corners where two solids push at once.
  for (let pass = 0; pass < 4; pass++) {
    let touched = false;
    for (const box of solids) {
      if (!circleVsBox(k.x, k.z, H.radius, box, contact)) continue;
      touched = true;
      const { nx, nz } = contact;
      k.x += nx * contact.depth;
      k.z += nz * contact.depth;

      const into = -(k.vx * nx + k.vz * nz);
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
