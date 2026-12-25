import { BALANCE } from './balance';
import { cancelDrift } from './drift';
import { countFlip, judgeLanding, takeOff } from './flight';
import type { KartEvents, KartInput, KartState } from './kart';
import { clamp } from './math';
import { BOOST, FLIP, HANDLING, JUMP, RAM, SIM } from './tuning';

const ticks = (seconds: number) => Math.round(seconds * SIM.tickRate);
const COOLDOWN = ticks(JUMP.cooldown);
const SPIN = ticks(FLIP.seconds);
const FORWARD = ticks(FLIP.forwardWindow);
const CARRY = ticks(RAM.carry);

export type FlipKind = 'front' | 'back' | 'left' | 'right';
/** `KartState.flip` counts from 1 in this order. 0 is no flip. */
export const FLIPS: readonly FlipKind[] = ['front', 'back', 'left', 'right'];

/**
 * The direction a flip would take now, as one bit in the order of FLIPS, or 0. `k.aim` keeps the keys held, with the newest
 * direction four bits higher. A, S and D count while held. W counts for a moment after a press made in the air, held or
 * not, because it is usually down just to drive.
 * Keys pressed on the same tick: left or right wins, then S, as it does when driving.
 */
function aim(k: KartState, input: KartInput): number {
  if (input.dropped) {
    // W has to be seen up before it counts as a fresh press again.
    k.aim = 1;
    k.lean = k.dive = 0;
    return 0;
  }
  const now = Number(input.throttle) | Number(input.brake) << 1 | Number(input.steer < 0) << 2 | Number(input.steer > 0) << 3;
  const fresh = now & ~(k.aim & 15);
  // For as long as that press lasts, W also pushes the nose down.
  if (!k.air || !(now & 1)) k.dive = 0;
  else if (fresh & 1) k.dive = 1;
  if (!k.air) k.lean = 0;
  else if (fresh & 1) k.lean = FORWARD;
  else if (k.lean) k.lean--;
  const live = (now & 0b1110) | Number(k.lean > 0);
  const pick = (keys: number) => [4, 8, 2, 1].find((b) => keys & b) ?? 0;
  const latest = pick(fresh & live) || (k.aim >> 4 & live) || pick(live);
  k.aim = now | latest << 4;
  return latest;
}

/** Turns a press of Q into a jump, a second jump or a flip. Runs once per tick for a kart in play, before anything else moves it. */
export function stepJump(k: KartState, input: KartInput, ev: KartEvents) {
  ev.leap = ev.landed = ev.trick = ev.clean = 0;
  const pressed = !!input.jump && !input.dropped && !k.jumpHeld;
  // Keys that were taken away have to be seen up before they count again.
  k.jumpHeld = Number(!!input.jump || !!input.dropped);
  const way = aim(k, input);
  const waiting = k.jumpWait > 0;
  if (waiting) k.jumpWait--;
  if (!pressed) return;

  if (!k.air) {
    if (waiting) return;
    k.vy = JUMP.speed + Math.max(0, k.vy) * JUMP.climb;
    takeOff(k);
    cancelDrift(k);
    ev.leap = 1;
  } else if (k.airActions > 0) {
    k.airActions--;
    ev.leap = 2;
    if (way) {
      const kind = Math.log2(way);
      flip(k, FLIPS[kind]);
      ev.leap = 3 + kind;
    } else k.vy = JUMP.second;
  }
}

/** A shove one way, relative to the nose. It can turn the speed a fast kart has, but never add to it past FLIP.topSpeed. */
function flip(k: KartState, kind: FlipKind) {
  k.flip = FLIPS.indexOf(kind) + 1;
  k.flipTime = 0;
  // This press of W was for the flip. Held on, it does not push the nose down afterwards.
  k.dive = 0;
  k.vy = Math.max(k.vy, FLIP.lift);
  const [fx, fz] = [Math.sin(k.yaw), Math.cos(k.yaw)];
  const [dx, dz] = { front: [fx, fz], back: [-fx, -fz], left: [fz, -fx], right: [-fz, fx] }[kind];
  const most = Math.max(FLIP.topSpeed, Math.hypot(k.vx, k.vz));
  k.vx += dx * FLIP.push;
  k.vz += dz * FLIP.push;
  const over = Math.hypot(k.vx, k.vz) / most;
  if (over > 1) {
    k.vx /= over;
    k.vz /= over;
  }
}

/** One tick of a flip. It ends by itself after a full turn. */
export function stepFlip(k: KartState) {
  if (!k.flip || ++k.flipTime < SPIN) return;
  countFlip(k, k.flip);
  endFlip(k);
}
export function endFlip(k: KartState) {
  k.flip = k.flipTime = 0;
}

/** Wheels down on something that counts as ground, itself rising at `rise` under a kart going uphill. The only thing that gives a jump back, and that lets thrust return. */
export function touchDown(k: KartState, ev: KartEvents, rise = 0) {
  // Never quite zero, which would mean that nothing landed.
  ev.landed = Math.max(0.1, rise - k.vy);
  k.vy = k.air = 0;
  k.airActions = 1;
  k.jumpWait = COOLDOWN;
  judgeLanding(k, ev);
  if (!BALANCE.air.recovery) k.airThrust = 1;
  endFlip(k);
  // Faster than the engine allows: ease off the way a ram does, instead of losing the extra speed at once.
  const forward = k.vx * Math.sin(k.yaw) + k.vz * Math.cos(k.yaw);
  const extra = Math.max((forward - HANDLING.topSpeed) / (BOOST.topSpeed - HANDLING.topSpeed), (-forward - HANDLING.reverseSpeed) / (RAM.backwards - HANDLING.reverseSpeed));
  k.shoved = Math.max(k.shoved, Math.ceil(clamp(extra, 0, 1) * CARRY));
}

export interface FlipView {
  kind: FlipKind;
  /** The world tick it began on. */
  startTick: number;
  /** Seconds a whole flip takes. */
  duration: number;
  /** 0 to 1. A full turn is 360 degrees. */
  progress: number;
}
/** For the view: the flip a kart is in, or null. `tick` is `world.tick`. */
export const flipOf = (k: KartState, tick: number): FlipView | null =>
  (k.flip ? { kind: FLIPS[k.flip - 1], startTick: tick - k.flipTime, duration: FLIP.seconds, progress: k.flipTime / SPIN } : null);

/** Whether Q would do something now. */
export const canJump = (k: KartState): boolean => (k.air ? k.airActions > 0 : k.jumpWait === 0);
