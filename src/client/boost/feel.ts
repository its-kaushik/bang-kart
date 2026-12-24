import { clamp, damp } from '../../shared/math';
import type { Tier } from '../drift/view';
import { Ignition } from './ignition';

/**
 * Degrees of extra view, and how quickly they arrive and leave, per second. `burst` and `punch` are what the free
 * boost of each drift tier adds to the steady view and to the kick. `most` caps everything together.
 */
export const FEEL = { fov: 5, kick: 2, rise: 7, fall: 3.5, burst: [0, 0, 1, 2], punch: [0, 0.5, 1.5, 3], most: 9.5 } as const;

/**
 * The camera's share of a boost: a slightly wider view with a soft kick at the start. It never moves, turns or
 * shakes the camera, so aim and wall avoidance stay as they are. Reduced motion leaves the view alone.
 */
export class BoostFeel {
  private amount = 0;
  private extra = 0;
  private punch = 0;
  private ignition = new Ignition();
  /** A drift may be let go while the rocket is still burning, so its kick is timed on its own. */
  private release = new Ignition();

  /** `tier` is the free boost of a drift now firing, or 0. */
  update(dt: number, power: number, calm: boolean, tier: Tier = 0) {
    const fresh = this.ignition.step(dt, power);
    if (this.release.step(dt, Number(tier > 0))) this.punch = FEEL.punch[tier] + (fresh ? 0 : FEEL.kick);
    const goal = calm ? 0 : clamp(power, 0, 1);
    this.amount += (goal - this.amount) * damp(goal > this.amount ? FEEL.rise : FEEL.fall, dt);
    const more = calm ? 0 : FEEL.burst[tier];
    this.extra += (more - this.extra) * damp(more > this.extra ? FEEL.rise : FEEL.fall, dt);
    this.fov = calm ? 0 : Math.min(FEEL.most, FEEL.fov * this.amount + this.extra + FEEL.kick * this.ignition.swell + this.punch * this.release.swell);
  }

  /** Degrees to add to the field of view. */
  fov = 0;

  reset() {
    this.amount = this.extra = this.punch = this.fov = 0;
    this.ignition.reset();
    this.release.reset();
  }
}
