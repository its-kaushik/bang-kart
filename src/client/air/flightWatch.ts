import { Quaternion } from 'three';
import { damp } from '../../shared/math';
import { Ignition } from '../boost/ignition';
import type { AirView, Flip } from './view';

export type FlightCue = { kind: 'ignite' } | { kind: 'dry' }
  /** One more whole turn, however it was made. Nobody has judged it yet. */
  | { kind: 'trick'; trick: Flip; times: number };

const TURN = Math.PI * 2;
/** Share of a turn that counts as a whole one. The rules allow the same slack. */
const WHOLE = .968;
/** Radians per second that no kart reaches by itself, so anything faster is a correction. */
const LEAP = 16;

const step = new Quaternion(), inverse = new Quaternion();

/**
 * Turns the state of a flying kart into moments that happen once: the rocket lit, the allowance ran out, a turn was completed.
 * Like AirWatch it reads state and never events, so a corrected guess cannot repeat a moment. What it calls a trick is only
 * an attempt. Whether it counts, and what it pays, is for the rules to say.
 */
export class FlightWatch {
  /** How fast the kart is turning over now, in radians per second, eased. Only roll and pitch count. */
  spin = 0;
  private last: Quaternion | null = null;
  private pitch = 0;
  private roll = 0;
  private done = new Map<Flip, number>();
  private scripted = false;
  private full = false;
  private ignition = new Ignition();

  step(dt: number, v: AirView | null): FlightCue[] {
    if (!v) { this.reset(); return []; }
    const f = v.flight ?? null, out: FlightCue[] = [];
    // Stepped on the ground as well: a boost carried over a jump is not a new one.
    const lit = this.ignition.step(dt, f?.thrust ?? 0);
    if (!v.up) { this.land(); return out; }
    if (lit) out.push({ kind: 'ignite' });
    if (f) {
      if (f.left > .05) this.full = true;
      else if (this.full && f.left <= .001) { this.full = false; out.push({ kind: 'dry' }); }
      this.turn(dt, f.attitude, out);
    }
    // A flip from Build 04 has its own clock and leaves the attitude alone.
    if (v.flip && v.turn > .75) {
      if (!this.scripted) this.count(v.flip, out);
      this.scripted = true;
    } else if (!v.flip) this.scripted = false;
    return out;
  }

  private turn(dt: number, q: Quaternion, out: FlightCue[]) {
    if (!this.last) { this.last = q.clone(); return; }
    if (dt <= 0) return;
    step.copy(inverse.copy(this.last).invert()).multiply(q);
    this.last.copy(q);
    if (step.w < 0) step.set(-step.x, -step.y, -step.z, -step.w);
    const half = Math.acos(Math.min(1, step.w)), scale = half > 1e-5 ? 2 * half / Math.sin(half) : 2;
    if (half * 2 > LEAP * dt + .05) return;
    const [x, z] = [step.x * scale, step.z * scale];
    this.spin += (Math.hypot(x, z) / dt - this.spin) * damp(12, dt);
    this.pitch = this.along(this.pitch + x, 'front', 'back', out);
    this.roll = this.along(this.roll + z, 'right', 'left', out);
  }

  private along(sum: number, plus: Flip, minus: Flip, out: FlightCue[]) {
    if (Math.abs(sum) < TURN * WHOLE) return sum;
    this.count(sum > 0 ? plus : minus, out);
    return sum - Math.sign(sum) * TURN;
  }

  private count(trick: Flip, out: FlightCue[]) {
    const times = (this.done.get(trick) ?? 0) + 1;
    this.done.set(trick, times);
    out.push({ kind: 'trick', trick, times });
  }

  private land() {
    this.last = null;
    this.spin = this.pitch = this.roll = 0;
    this.scripted = this.full = false;
    this.done.clear();
  }

  reset() {
    this.land();
    this.ignition.reset();
  }
}
