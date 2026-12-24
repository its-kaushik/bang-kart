import type { DriftView, Tier } from './view';

/** Seconds something must have stopped before it can count as starting again. A correction from the server is shorter. */
const REST = 0.25;
/** No drift can earn a tier this soon after a release, so one that seems to is a correction. */
const SOONEST = 0.4;
/** A free boost never gains time, so a jump this big in its share left is a second one. */
const RENEWED = 0.3;

export interface DriftCue { kind: 'start' | 'tier' | 'release'; tier: Tier }

/**
 * Turns the state of a drift into moments that happen once: it began, it reached a tier, it was let go. Sparks,
 * sound and the gauge each keep one, so they agree. It reads state and never replayed events, which means that
 * a late snapshot or a corrected guess cannot repeat a moment.
 */
export class DriftWatch {
  private seen = false;
  private best: Tier = 0;
  private still = Infinity;
  private quiet = Infinity;
  private left = 0;
  private released = Infinity;

  /** Call once per drawn frame. What was already going on when a kart is first seen is not news. */
  step(dt: number, v: DriftView | null): DriftCue | null {
    this.released += dt;
    const burst = v?.burst ?? 0, sliding = v?.sliding ?? false, tier = sliding ? v!.tier : 0;
    const lets = burst > 0 && this.seen && (this.quiet >= REST || v!.left > this.left + RENEWED);
    this.quiet = burst ? 0 : this.quiet + dt;
    // Remembered through a short gap, or the same boost coming back would look like a new one.
    if (burst) this.left = v!.left;

    const starts = sliding && this.seen && this.still >= REST && this.released >= REST;
    if (sliding ? this.still >= REST : this.still + dt >= REST) this.best = 0;
    this.still = sliding ? 0 : this.still + dt;
    const rises = tier > this.best && this.seen && this.released >= SOONEST;
    if (tier > this.best) this.best = tier;
    this.seen = true;

    if (lets) {
      this.released = 0;
      // The next drift starts from nothing, however soon it begins.
      this.best = 0;
      this.still = Infinity;
      return { kind: 'release', tier: burst };
    }
    if (rises) return { kind: 'tier', tier };
    return starts ? { kind: 'start', tier: 0 } : null;
  }

  reset() {
    this.seen = false;
    this.best = 0;
    this.still = this.quiet = this.released = Infinity;
    this.left = 0;
  }
}
