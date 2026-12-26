import { BALANCE } from './balance';
import { releaseDrift } from './drift';
import { AIR_THRUST, thrustTick } from './flight';
import { forwardSpeed, type KartInput, type KartState } from './kart';
import { BOOST, HANDLING, OVERBOOST, SIM } from './tuning';

const BURN = BOOST.burn / SIM.tickRate;
const DELAY = Math.round(BOOST.recoverDelay * SIM.tickRate);
const HEATS = OVERBOOST.full / (OVERBOOST.seconds * SIM.tickRate);
const COOLS = OVERBOOST.full / (OVERBOOST.cool * SIM.tickRate);
const LOCKOUT = Math.round(OVERBOOST.lockout * SIM.tickRate);

/**
 * Decides whether the rocket fires this tick, and pays for it. Runs once per tick for a kart in play, before it moves.
 * Practice, the server and every browser's prediction all come through here.
 * A free boost from a drift goes first and costs nothing. A held E carries on from the tank once it ends.
 * A held E that empties the tank runs on as emergency thrust, until it is let go or overheats.
 * In the air only E counts, without W, and only while there is thrust left.
 * `recover` is the fuel per second that comes back while driving without it.
 */
export function stepBoost(k: KartState, input: KartInput, grounded: boolean, recover: number = BOOST.recover) {
  releaseDrift(k, input);
  // Its clock runs on even while the kart cannot use it, so it can never be saved up.
  const free = k.burst > 0;
  if (free) k.burst--;

  const locked = k.overheat > 0;
  if (locked) k.overheat--;
  if (k.fuel >= OVERBOOST.rearm) k.reserve = 1;
  // Only straight on from burning the last of the fuel. A drift boost ending on an empty tank is not that.
  const emergency = k.fuel <= 0 && !locked && (k.boosting === 3 || (k.boosting === 1 && k.reserve > 0));

  // An empty tank needs a fresh press, or the last drops would stutter in and out while the key is held.
  // So does a lockout, or the rocket would start by itself when it ends.
  if (!input.boost) k.boostLock = 0;
  else if (locked || (k.fuel <= 0 && !emergency)) k.boostLock = 1;

  // It never starts while rolling backwards, but being thrown back off a wall does not cut it either. That would chop one burst into several.
  const forward = input.throttle && !input.brake && ((k.boosting > 0 && k.boosting !== AIR_THRUST) || forwardSpeed(k) > -HANDLING.reverseThreshold);
  if (!grounded) k.boosting = input.boost && !k.boostLock && k.fuel > 0 && k.airThrust > 0 ? AIR_THRUST : 0;
  else if (!forward || locked) k.boosting = 0;
  else if (free) k.boosting = 2;
  else if (emergency && input.boost) k.boosting = 3;
  else k.boosting = Number(!!input.boost && !k.boostLock);
  if (k.boosting === 3) {
    k.reserve = 0;
    k.heat += HEATS;
    if (k.heat > OVERBOOST.full - HEATS / 2) {
      k.heat = OVERBOOST.full;
      k.overheat = LOCKOUT;
    }
  } else coolDown(k, 1);

  if (k.boosting) {
    if (k.boosting === 1) k.fuel -= BURN;
    else if (k.boosting === AIR_THRUST) {
      k.fuel -= BALANCE.air.burn / SIM.tickRate;
      const tick = thrustTick();
      k.airThrust = k.airThrust < tick * 1.5 ? 0 : k.airThrust - tick;
    }
    // Fractions of a tick's worth are rounding, not fuel.
    if (k.fuel < BURN / 2) k.fuel = 0;
    k.boostWait = DELAY;
  } else if (!grounded) return;
  else if (k.boostWait > 0) k.boostWait--;
  else if (Math.hypot(k.vx, k.vz) > BOOST.recoverSpeed) k.fuel = Math.min(BOOST.tank, k.fuel + recover / SIM.tickRate);
}

/** Lets heat fade for some ticks. It never touches the lockout. */
function coolDown(k: KartState, ticks: number) {
  k.heat = Math.max(0, k.heat - COOLS * ticks);
}

/** Catches heat and lockout up with the match, for a kart that was off the track for some ticks. */
export function restBoost(k: KartState, ticks: number) {
  coolDown(k, ticks);
  k.overheat = Math.max(0, k.overheat - ticks);
}

/** For the HUD: how hot the rocket is, from 0 to 1. */
export const heatShare = (k: KartState): number => k.heat / OVERBOOST.full;

/** Seconds until anything can boost again after overheating. */
export const lockoutLeft = (k: KartState): number => k.overheat / SIM.tickRate;

/** For the HUD: how full the tank is, from 0 to 1. */
export const fuelShare = (k: KartState): number => k.fuel / BOOST.tank;

/** For trails and sound: how hard the rocket is firing, from 0 to 1. Read it from the simulated kart, not an interpolated copy. */
export const boostPower = (k: KartState): number => Number(k.boosting > 0);

/** What is pushing the kart now. `fuel` is the E key, `drift` is a free boost, `overboost` is emergency thrust on an empty tank, `air` is E in the air. */
export type BoostSource = 'none' | 'fuel' | 'drift' | 'overboost' | 'air';
export const boostSource = (k: KartState): BoostSource => (['none', 'fuel', 'drift', 'overboost', 'air'] as const)[k.boosting];
