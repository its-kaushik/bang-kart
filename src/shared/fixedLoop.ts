import { SIM } from './tuning';

/** Converts irregular frame times into whole simulation ticks. */
export class FixedLoop {
  private accumulator = 0;

  /** Runs due ticks and returns how far (0..1) we are into the next one. */
  advance(frameSeconds: number, tick: () => void): number {
    this.accumulator += Math.min(Math.max(frameSeconds, 0), SIM.maxCatchUp);
    // The epsilon stops rounding from pushing a due tick into the next frame.
    while (this.accumulator >= SIM.dt - 1e-9) {
      this.accumulator -= SIM.dt;
      tick();
    }
    return Math.min(Math.max(this.accumulator / SIM.dt, 0), 1);
  }

  reset() {
    this.accumulator = 0;
  }
}
