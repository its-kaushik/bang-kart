import { driftProgress, driftTier, isDrifting } from '../../shared/drift';
import type { KartState } from '../../shared/kart';
import { DRIFT, SIM } from '../../shared/tuning';
import { trade } from '../trade';

/** 0 is no charge. 1 is blue, 2 orange and 3 purple. */
export type Tier = 0 | 1 | 2 | 3;

/** What the screen and the speakers need to know about one kart's drift. They only read it. */
export interface DriftView {
  /** The rules count this as a drift, whether or not it has earned a tier yet. */
  sliding: boolean;
  /** Highest tier earned by this drift. */
  tier: Tier;
  /** Progress from that tier to the next, from 0 to 1. Stays at 1 on the last. */
  toNext: number;
  /** Tier of the free boost whose clock is running, or 0. */
  burst: Tier;
  /** That free boost is pushing the kart now. Braking or leaving the ground stops the push but not the clock. */
  firing: boolean;
  /** Share of that free boost still to come, from 1 down to 0. */
  left: number;
}
/** `was` is the tier shown on the last frame. The state only holds the time left, which cannot tell a purple boost near its end from a blue one. */
export type ReadDrift = (k: KartState, was: Tier) => DriftView | null;

const LENGTHS = DRIFT.tiers.map((t) => Math.round(t.boost * SIM.tickRate));

/** The only link between the drift rules and everything a drift looks and sounds like. */
export const readDrift: ReadDrift = (k, was) => {
  // The shortest boost that could still have this long to go, or the one already showing.
  const fits = k.burst ? LENGTHS.findIndex((n) => k.burst <= n) + 1 || LENGTHS.length : 0;
  // While overheated its clock runs without any thrust, so there is nothing to show unless it outlasts the lock.
  const burst = (k.burst && !k.overheat ? Math.max(was, fits) : 0) as Tier;
  return {
    sliding: isDrifting(k), tier: driftTier(k) as Tier, toNext: driftProgress(k),
    burst, firing: k.boosting === 2, left: burst ? Math.min(1, k.burst / LENGTHS[burst - 1]) : 0,
  };
};

/** The drift of every kart, read once per drawn frame so that sparks, sound, camera and gauge all show the same thing. */
export class Drifts {
  private now = new Map<number, DriftView | null>();
  constructor(private read: ReadDrift = readDrift) {}

  update(id: number, k: KartState, alive: boolean) {
    const v = alive ? this.read(k, this.now.get(id)?.burst ?? 0) : null;
    this.now.set(id, v);
    return v;
  }
  of(id: number) { return this.now.get(id) ?? null; }
  /** These two bodies have changed drivers, and keep what is theirs. */
  trade(a: number, b: number) { trade(this.now, a, b); }
  drop(id: number) { this.now.delete(id); }
  clear() { this.now.clear(); }
}
