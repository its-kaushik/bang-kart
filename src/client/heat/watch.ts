import type { HeatView } from './view';

/** Heat at which the engine complains, each a little louder than the last. */
export const WARN = [.5, .72, .9] as const;
/** Seconds something must have stopped before it can start again. A correction from the server is shorter. */
const REST = .25;
/** A lock that vanishes with more than this left was taken back by a correction or a respawn. It did not run out. */
const RAN_OUT = .5;

export type HeatCue = { kind: 'over' | 'overheat' | 'ready' } | { kind: 'warn'; level: 1 | 2 | 3 };

/**
 * Turns the state of the heat into moments that happen once. Effects, sound and the gauges each keep one, so they
 * agree. It reads state and never replayed events, so a correction cannot repeat a moment.
 */
export class HeatWatch {
  private seen = false;
  private idle = Infinity;
  private open = Infinity;
  private last = 0;
  private warned = 0;

  /** Call once per drawn frame. What was already going on when a kart is first seen is not news. */
  step(dt: number, v: HeatView | null): HeatCue | null {
    if (!v) { this.reset(); return null; }
    const { seen } = this, locked = v.lock > 0;
    this.seen = true;
    if (locked) {
      const starts = seen && this.open >= REST;
      this.open = 0;
      this.last = v.lock;
      this.idle = Infinity;
      this.warned = 0;
      return starts ? { kind: 'overheat' } : null;
    }
    const was = this.open;
    this.open += dt;
    // Waits out a flicker first, so "ready" is never said while the lock is still on.
    if (this.last && this.open >= .06) {
      const done = this.last <= RAN_OUT;
      this.last = 0;
      if (done) return { kind: 'ready' };
      // Taken back: overheating for real a moment later is still news.
      if (was < REST) this.open = Infinity;
    }
    if (v.heat < WARN[0] * .6) this.warned = 0;
    const starts = v.over && seen && this.idle >= REST;
    this.idle = v.over ? 0 : this.idle + dt;
    const level = v.over ? WARN.filter((w) => v.heat >= w).length : 0;
    if (starts) { this.warned = level; return { kind: 'over' }; }
    if (level > this.warned) {
      this.warned = level;
      if (seen) return { kind: 'warn', level: level as 1 | 2 | 3 };
    }
    return null;
  }

  reset() {
    this.seen = false;
    this.idle = this.open = Infinity;
    this.last = this.warned = 0;
  }
}
