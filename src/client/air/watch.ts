import type { AirRules, Flip } from './view';

export type AirCue = { kind: 'jump' | 'double' } | { kind: 'flip'; flip: Flip } | { kind: 'land'; /** Speed it came down at, in m/s. */ fall: number };

/** Leaving the ground faster than this, in m/s, is a jump. Rolling off a ledge starts from nothing. */
const JUMPING = 1.5;
/** Seconds before the same moment can come round again. Every real jump takes longer, and a correction is shorter. */
const AGAIN = 0.4, LAND_AGAIN = 0.25;
/** Seconds a spent action must be back, in mid-air, before it is believed: the server refused the first one. */
const REFUSED = 0.25;

/**
 * Turns the state of a kart in the air into moments that happen once: it jumped, it used its second action, it landed.
 * Pose, effects and sound share these rules, so they agree. It reads state and never replayed events, which means that
 * a late snapshot or a corrected guess cannot repeat a moment.
 */
export class AirWatch {
  private seen = false;
  private up = false;
  private jumped = false;
  private used = false;
  private back = 0;
  private fall = 0;
  private sinceJump = Infinity;
  private sinceSecond = Infinity;
  private sinceLand = Infinity;

  /** Call once per drawn frame. What was already going on when a kart is first seen is not news. */
  step(dt: number, v: AirRules | null): AirCue | null {
    if (!v) { this.reset(); return null; }
    const first = !this.seen;
    this.seen = true;
    this.sinceJump += dt;
    this.sinceSecond += dt;
    this.sinceLand += dt;
    if (!v.up) {
      const lands = this.up && this.fall > 0 && this.sinceLand >= LAND_AGAIN;
      const { fall } = this;
      this.up = this.jumped = this.used = false;
      this.back = this.fall = 0;
      if (!lands) return null;
      this.sinceLand = 0;
      return { kind: 'land', fall };
    }
    this.up = true;
    this.fall = Math.max(0, -v.rise);
    const used = v.spare === false;
    if (first) {
      this.jumped = true;
      this.used = used;
      return null;
    }
    if (used) {
      this.back = 0;
      if (this.used) return null;
      this.used = this.jumped = true;
      if (this.sinceSecond < AGAIN) return null;
      this.sinceSecond = 0;
      return v.flip ? { kind: 'flip', flip: v.flip } : { kind: 'double' };
    }
    if (this.used && (this.back += dt) >= REFUSED) this.used = false;
    if (this.jumped || v.rise <= JUMPING) return null;
    this.jumped = true;
    if (this.sinceJump < AGAIN) return null;
    this.sinceJump = 0;
    return { kind: 'jump' };
  }

  reset() {
    this.seen = this.up = this.jumped = this.used = false;
    this.back = this.fall = 0;
    this.sinceJump = this.sinceSecond = this.sinceLand = Infinity;
  }
}
