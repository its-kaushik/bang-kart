/** Mixing rules with no browser audio in them, so they can be tested directly. */

export interface Ears { x: number; z: number; /** Direction the camera faces. */ yaw: number }

export const RANGE = { voice: 25, effect: 45 } as const;
/** Everything is at full strength within this distance. */
const NEAR = 3;
/** Other players start quieter than you do. */
const REMOTE = 0.7;

/** Loudness and left-right position of a sound in the arena. `pan` runs from -1 (left) to 1 (right). */
export function place(ears: Ears, x: number, z: number, range: number): { gain: number; pan: number } {
  const [dx, dz] = [x - ears.x, z - ears.z];
  const d = Math.hypot(dx, dz);
  const fade = Math.min(1, Math.max(0, (range - d) / (range - NEAR)));
  // World yaw grows to the left. Sounds right beside you stay near the middle.
  const side = Math.sin(ears.yaw - Math.atan2(dx, dz));
  return { gain: REMOTE * fade ** 1.5, pan: 0.85 * side * Math.min(1, d / 5) };
}

/** Pause after any line before another player's may start. */
const QUIET = 0.5;

/**
 * Decides who may speak. There is only ever one line at a time: yours cuts in, anyone else's waits for silence.
 * A refused line is dropped, never queued, because a late joke is worse than none.
 */
export class VoiceGate {
  private until = -Infinity;
  private uses = new Map<number, number>();

  /** Each pickup may speak once, however often its activation is reported. */
  firstUse(owner: number, use: number): boolean {
    if (use <= (this.uses.get(owner) ?? -1)) return false;
    this.uses.set(owner, use);
    return true;
  }

  request(now: number, seconds: number, mine: boolean): boolean {
    if (!mine && now < this.until + QUIET) return false;
    this.until = now + seconds;
    return true;
  }

  speaking(now: number) {
    return now < this.until;
  }

  clear() {
    this.until = -Infinity;
  }
}
