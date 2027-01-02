import type { HustleScene } from '../hustle/view';

/**
 * What the pictures, HUD and sounds of Utha Le Re Baba need to know. The rest of this folder knows nothing of the rules:
 * `link.ts` translates them. Times are in seconds and places in metres.
 */
export type UthaWeapon = 'utha';
export interface Spot { x: number; y: number; z: number }

/** Whether a press of Space would start the dive now, or there is not enough room below yet. */
export type Aim = 'ready' | 'low';
/** Where the caster would come down. Only ever drawn for the caster. */
export interface MarkView extends Spot { aim: Aim }
/** A dive that can no longer be taken back. The place is where it will really land, which a push can move. `left` is the rest of the warning, and 0 once the kart is on its way down. */
export interface SlamView extends Spot { left: number; warn: number }
export interface LiftView {
  id: number;
  /** The caster. */
  fighter: number;
  left: number; total: number;
  /** Everyone else who is still light. Landing does not take anybody off this list. */
  riders: readonly number[];
  /** None on the ground, or over nothing. */
  mark: MarkView | null;
  slam: SlamView | null;
}
export interface UthaView { lifts: readonly LiftView[] }
export const GROUNDED: UthaView = { lifts: [] };

/** How far each ring of damage reaches, and the cast itself. */
export const REACH = { cast: 12, near: 4, far: 8 } as const;

/** A fall that ends faster than this, in m/s, was a slam. Its landing has a sound and a shake of its own. */
export const SLAM_FALL = 28;

/** Things that happen once. `use` is one number for each cast. */
export type UthaNews =
  | ({ kind: 'lift'; use: number; fighter: number; riders: readonly number[] } & Spot)
  /** Certain now. `go` tells one from the next, as a lift can have more than one. */
  | ({ kind: 'lock'; use: number; fighter: number; go: number } & Spot)
  | ({ kind: 'slam'; use: number; fighter: number; /** Landed on somebody. */ direct: boolean } & Spot)
  /** A locked slam came to nothing, but the lift goes on. */
  | { kind: 'abort'; use: number; fighter: number }
  /** The caster was knocked out or has left, so everyone drops. */
  | ({ kind: 'cancel'; use: number; fighter: number; why: 'ko' | 'lost'; riders: readonly number[] } & Spot)
  /** Time ran out. */
  | { kind: 'fade'; use: number; fighter: number }
  /** Space was pressed without room for it. Only the caster is told. */
  | { kind: 'refuse'; use: number; fighter: number };

/** Lets each piece of news through once, in case a guess and the server's word, or a replay, both report it. */
export class OnceOnly {
  private seen: string[] = [];
  first(e: UthaNews) {
    // These two can truly happen again in one lift, and carry nothing to tell them apart.
    if (e.kind === 'refuse' || e.kind === 'abort') return true;
    const key = `${e.kind} ${e.use} ${e.kind === 'lock' ? e.go : ''}`;
    if (this.seen.includes(key)) return false;
    this.seen.push(key);
    if (this.seen.length > 96) this.seen.shift();
    return true;
  }
  clear() { this.seen.length = 0; }
}
/** Notices each dive as its warning runs out. The rules have no event for that. A dive that was already on its way at first sight is not news. */
export class DiveWatch {
  private was = new Map<number, Stage>();
  step(lifts: readonly LiftView[]): LiftView[] {
    if (!lifts.length) { this.was.clear(); return []; }
    const begun = lifts.filter((v) => stageOf(v) === 'dive' && this.was.get(v.id) === 'warn');
    this.was.clear();
    for (const v of lifts) this.was.set(v.id, stageOf(v));
    return begun;
  }
  clear() { this.was.clear(); }
}

/** The part of a lift that somebody plays in, or null. */
export const roleOf = (v: LiftView, id: number): 'caster' | 'rider' | null => (v.fighter === id ? 'caster' : v.riders.includes(id) ? 'rider' : null);
export type Stage = 'float' | 'warn' | 'dive';
export const stageOf = (v: Pick<LiftView, 'slam'>): Stage => (!v.slam ? 'float' : v.slam.left > 0 ? 'warn' : 'dive');
/** Which ring of damage a kart is in, measured in every direction, as the rules do. */
export function ringOf(at: Spot, k: Spot): 'near' | 'far' | null {
  const d = Math.hypot(at.x - k.x, at.y - k.y, at.z - k.z);
  return d <= REACH.near ? 'near' : d <= REACH.far ? 'far' : null;
}
/** Seconds left at which the clock ticks. */
const TICKS = [1.5, 1, .5] as const;
export const ticksBetween = (from: number, to: number) => TICKS.some((t) => t < from && t >= to);

export type UthaScene = HustleScene;
