import { releaseDrift } from './drift';
import { forwardSpeed, type KartInput, type KartState } from './kart';
import { BOOST, HANDLING, SIM } from './tuning';

const BURN = BOOST.burn / SIM.tickRate;
const RECOVER = BOOST.recover / SIM.tickRate;
const DELAY = Math.round(BOOST.recoverDelay * SIM.tickRate);

/**
 * Decides whether the rocket fires this tick, and pays for it. Runs once per tick for a kart in play, before it moves.
 * Practice, the server and every browser's prediction all come through here.
 * A free boost from a drift goes first and costs nothing. A held E carries on from the tank once it ends.
 */
export function stepBoost(k: KartState, input: KartInput, grounded: boolean) {
  releaseDrift(k, input);
  // Its clock runs on even while the kart cannot use it, so it can never be saved up.
  const free = k.burst > 0;
  if (free) k.burst--;

  // An empty tank needs a fresh press, or the last drops would stutter in and out while the key is held.
  if (!input.boost) k.boostLock = 0;
  else if (k.fuel <= 0) k.boostLock = 1;

  // It never starts while rolling backwards, but being thrown back off a wall does not cut it either. That would chop one burst into several.
  const forward = input.throttle && !input.brake && (k.boosting > 0 || forwardSpeed(k) > -HANDLING.reverseThreshold);
  if (!forward || !grounded) k.boosting = 0;
  else if (free) k.boosting = 2;
  else k.boosting = Number(!!input.boost && !k.boostLock);
  if (k.boosting) {
    if (!free) k.fuel -= BURN;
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
export const boostPower = (k: KartState): number => Number(k.boosting > 0);

/** What is pushing the kart now. `fuel` is the E key, `drift` is a free boost. */
export type BoostSource = 'none' | 'fuel' | 'drift';
export const boostSource = (k: KartState): BoostSource => (['none', 'fuel', 'drift'] as const)[k.boosting];
