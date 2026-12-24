import { forwardSpeed, type KartInput, type KartState } from './kart';
import { BOOST, HANDLING, SIM } from './tuning';

const BURN = BOOST.burn / SIM.tickRate;
const RECOVER = BOOST.recover / SIM.tickRate;
const DELAY = Math.round(BOOST.recoverDelay * SIM.tickRate);

/**
 * Decides whether the rocket fires this tick, and pays for it. Runs once per tick for a kart in play, before it moves.
 * Practice, the server and every browser's prediction all come through here.
 */
export function stepBoost(k: KartState, input: KartInput, grounded: boolean) {
  // An empty tank needs a fresh press, or the last drops would stutter in and out while the key is held.
  if (!input.boost) k.boostLock = 0;
  else if (k.fuel <= 0) k.boostLock = 1;

  // It never starts while rolling backwards, but being thrown back off a wall does not cut it either. That would chop one burst into several.
  const forward = input.throttle && !input.brake && (k.boosting > 0 || forwardSpeed(k) > -HANDLING.reverseThreshold);
  k.boosting = Number(!!input.boost && !k.boostLock && forward && grounded);
  if (k.boosting) {
    k.fuel -= BURN;
    // Fractions of a tick's worth are rounding, not fuel.
    if (k.fuel < BURN / 2) k.fuel = 0;
    k.boostWait = DELAY;
  } else if (!grounded) return;
  else if (k.boostWait > 0) k.boostWait--;
  else if (Math.hypot(k.vx, k.vz) > BOOST.recoverSpeed) k.fuel = Math.min(BOOST.tank, k.fuel + RECOVER);
}

/** For the HUD: how full the tank is, from 0 to 1. */
export const fuelShare = (k: KartState): number => k.fuel / BOOST.tank;

/** For trails and sound: how hard the rocket is firing, from 0 to 1. Read it from the simulated kart, not an interpolated copy. */
export const boostPower = (k: KartState): number => k.boosting;
