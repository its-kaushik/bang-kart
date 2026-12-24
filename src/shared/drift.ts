import { forwardSpeed, sideSpeed, type KartEvents, type KartInput, type KartState } from './kart';
import { DRIFT, SIM } from './tuning';

const ticks = (seconds: number) => Math.round(seconds * SIM.tickRate);
/** Ticks of sliding that earn each tier, and ticks of free boost each one pays. */
const CHARGE = DRIFT.tiers.map((t) => ticks(t.charge));
const BURST = DRIFT.tiers.map((t) => ticks(t.boost));
const FULL = CHARGE[CHARGE.length - 1];
const REST = ticks(DRIFT.rest);
const STEER_GAP = ticks(DRIFT.steerGap);
const AIR_COST = Math.ceil(REST / ticks(DRIFT.airGap));

/** The tier earned so far: 0 for none, then 1 to 3. */
export const driftTier = (k: KartState): number => CHARGE.filter((c) => k.drift >= c).length;

/** Sliding for a boost now. The charge is kept for a moment after the slide itself ends. */
export const isDrifting = (k: KartState): boolean => k.drift > 0;

/** How far along the way to the next tier, from 0 to 1. Stays at 1 once the last is earned. */
export function driftProgress(k: KartState): number {
  const tier = driftTier(k);
  if (tier === CHARGE.length) return 1;
  const from = tier ? CHARGE[tier - 1] : 0;
  return (k.drift - from) / (CHARGE[tier] - from);
}

/** Seconds of free boost left. Runs on whether or not the kart is using it. */
export const freeBoostLeft = (k: KartState): number => k.burst / SIM.tickRate;

/** Forgets a drift without paying for it. A free boost already running carries on. */
export function cancelDrift(k: KartState) {
  k.drift = k.driftGap = 0;
}

/** Pays for a drift on the tick Shift is let go. Runs before the rocket is settled, so the boost starts at once. */
export function releaseDrift(k: KartState, input: KartInput) {
  if (input.dropped) return cancelDrift(k);
  if (input.handbrake || !k.drift) return;
  const tier = driftTier(k);
  if (tier) k.burst = BURST[tier - 1];
  cancelDrift(k);
}

/**
 * Counts one tick of sliding, once the kart has moved. Only speed, slip and contact that really happened count, so
 * nothing is earned parked, on the spot, straight ahead or along a wall. At DRIFT.speed or more on every tick that
 * counts, the first tier takes at least 4.8 m of travel, and the last 16 m.
 */
export function chargeDrift(k: KartState, input: KartInput, ev: KartEvents) {
  // A free boost has to be used up before the next can be earned.
  if (!input.handbrake || k.burst > 0 || ev.impact >= DRIFT.crash) return cancelDrift(k);
  const fwd = forwardSpeed(k);
  const side = Math.abs(sideSpeed(k));
  const sliding = !k.air && ev.impact === 0 && fwd >= DRIFT.forward && Math.hypot(fwd, side) >= DRIFT.speed && Math.atan2(side, fwd) >= DRIFT.slip;

  if (sliding && Math.abs(k.steer) >= DRIFT.steer) k.driftGap = 0;
  else if (!k.drift) return;
  else k.driftGap += k.air ? AIR_COST : 1;

  if (k.driftGap > REST) cancelDrift(k);
  // Steering is tapped rather than held through a long bend, so short gaps between taps still count.
  else if (sliding && k.driftGap <= STEER_GAP) k.drift = Math.min(FULL, k.drift + 1);
}
