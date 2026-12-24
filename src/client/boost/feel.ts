import { clamp, damp } from '../../shared/math';
import { Ignition } from './ignition';

/** Degrees of extra view, and how quickly they arrive and leave, per second. */
export const FEEL = { fov: 5, kick: 2, rise: 7, fall: 3.5 } as const;

/**
 * The camera's share of a boost: a slightly wider view with a soft kick at the start. It never moves, turns or
 * shakes the camera, so aim and wall avoidance stay as they are. Reduced motion leaves the view alone.
 */
export class BoostFeel {
  private amount = 0;
  private ignition = new Ignition();

  update(dt: number, power: number, calm: boolean) {
    this.ignition.step(dt, power);
    const goal = calm ? 0 : clamp(power, 0, 1);
    this.amount += (goal - this.amount) * damp(goal > this.amount ? FEEL.rise : FEEL.fall, dt);
    this.fov = calm ? 0 : FEEL.fov * this.amount + FEEL.kick * this.ignition.swell;
  }

  /** Degrees to add to the field of view. */
  fov = 0;

  reset() {
    this.amount = this.fov = 0;
    this.ignition.reset();
  }
}
