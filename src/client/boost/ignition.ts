import { THRUST_OFF } from './view';

/** Seconds the kick of a fresh boost lasts. */
const LENGTH = 0.35;
/** Seconds the thrust has to be off before it can kick again. Tapping, or a correction from the server, stays one boost. */
const REST = 0.25;

/** Spots the start of a boost. Sound, exhaust and camera each keep one, so they all agree on what a start is. */
export class Ignition {
  private off = Infinity;
  private seen = false;
  private left = 0;

  /** Call once per drawn frame. True on the frame a boost starts. A boost already burning when first seen is not a start. */
  step(dt: number, power: number) {
    const on = power > THRUST_OFF;
    const starts = on && this.seen && this.off >= REST;
    this.seen = true;
    this.off = on ? 0 : this.off + dt;
    this.left = starts ? LENGTH : Math.max(0, this.left - dt);
    return starts;
  }

  /** From 1 at the start down to 0. */
  get level() {
    return this.left / LENGTH;
  }

  /** Rises from 0 and falls back, for anything that must not jump. */
  get swell() {
    return 4 * this.level * (1 - this.level);
  }

  reset() {
    this.off = Infinity;
    this.seen = false;
    this.left = 0;
  }
}
