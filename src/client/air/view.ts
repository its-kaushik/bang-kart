import { flipOf } from '../../shared/jump';
import type { KartState } from '../../shared/kart';
import { FLIP } from '../../shared/tuning';
import { AirWatch, type AirCue } from './watch';

/** Which way a kart goes over. Left and right are the driver's own. */
export type Flip = 'front' | 'back' | 'left' | 'right';

/** What the rules know about one kart in the air. */
export interface AirRules {
  /** The wheels are off the ground. */
  up: boolean;
  /** Vertical speed in m/s, positive upwards. */
  rise: number;
  /** The second action, a double jump or a flip, is still to be had. Null while the rules have none. */
  spare: boolean | null;
  /** The flip in progress, or null. */
  flip: Flip | null;
  /** How far through that flip the rules are, from 0 to 1, and the seconds a whole one lasts. */
  turn: number;
  seconds: number;
}
/** What the screen and the speakers need to know. They only read it. */
export interface AirView extends AirRules {
  /** Metres from the wheels to whatever is under them, and how steep that is, as rise per metre towards +x. */
  above: number;
  slope: number;
}
export type ReadAir = (k: KartState) => AirRules;

/** The only link between the jump rules and everything a jump looks and sounds like. */
export const readAir: ReadAir = (k) => {
  const flip = flipOf(k, 0);
  return { up: k.air > 0, rise: k.vy, spare: k.airActions > 0, flip: flip?.kind ?? null, turn: flip?.progress ?? 0, seconds: FLIP.seconds };
};

/** How hard a landing looks and sounds, from 0 to 1, by the speed it came down at. Rolling off a kerb is nothing. */
export const landingForce = (fall: number) => Math.min(1, Math.max(0, (fall - 2.2) / 10.5));

interface Entry { view: AirView | null; watch: AirWatch; cue: AirCue | null }

/** The air state of every kart, read once per drawn frame so that pose, effects, camera and gauge all show the same thing. */
export class Airs {
  private now = new Map<number, Entry>();
  constructor(private read: ReadAir = readAir) {}

  /** `above` and `slope` are of the surface under where the kart is drawn. */
  update(dt: number, id: number, k: KartState, above: number, slope: number, alive: boolean): Entry {
    let e = this.now.get(id);
    if (!e) this.now.set(id, e = { view: null, watch: new AirWatch(), cue: null });
    e.view = alive ? { ...this.read(k), above: Math.max(0, above), slope } : null;
    e.cue = e.watch.step(dt, e.view);
    return e;
  }
  of(id: number) { return this.now.get(id)?.view ?? null; }
  drop(id: number) { this.now.delete(id); }
  clear() { this.now.clear(); }
}
