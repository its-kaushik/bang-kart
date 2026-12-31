import type { WeaponId } from '../../shared/combat/config';
import type { MemeKart } from '../meme/chappalFx';
import type { BrawlScene } from '../brawl/maaroFx';

/**
 * What the pictures, HUD and sounds of Ruko Zara and Paisa Double need to know. The rest of this folder knows nothing of
 * the rules: `link.ts` translates them. Times are in seconds and places in metres.
 */

/** Both weapons, so that their icons and models can be listed before and after the rules know them. */
export type HustleWeapon = 'ruko' | 'paisa';

export interface Spot { x: number; y: number; z: number }
/** Shots that can be caught, each with its own model. */
export type HeldKind = 'rocket' | 'grenade' | 'controlUday' | 'bomb';
export interface HeldShot { /** The id it flew with, and will fly with again. */ id: number; kind: HeldKind }

/** Someone with Ruko Zara switched on. */
export interface QueueView {
  id: number; fighter: number; left: number; total: number;
  /** Metres within which it catches. */
  radius: number;
  /** Oldest first. That is the one a tap fires. */
  shots: readonly HeldShot[]; most: number;
  /** Seconds into the press that may become a volley, or null while there is none, and how many it needs. */
  held: number | null; needs: number;
}
/** Where a bomb that was let go will land, whatever became of its strike. */
export interface LandingView extends Spot { id: number; yaw: number; radius: number; left: number }

/** `armed` waits for a crate, `offer` has ×2 in the hand, `risk` is holding on for more. */
export type Stage = 'armed' | 'offer' | 'risk';
export interface StakeView {
  id: number; fighter: number; stage: Stage;
  /** What the crate held. Null while waiting for one. */
  weapon: WeaponId | null;
  /** Seconds the gamble has been held for, and how many it needs. */
  held: number; needs: number;
}
/** More than one use of a weapon in one slot. `left` counts this one. */
export interface CopiesView { fighter: number; weapon: WeaponId; left: number; /** The next one cannot be used yet: the airstrike before it is still coming down. */ waits?: boolean }

export interface HustleView { queues: readonly QueueView[]; landings: readonly LandingView[]; stakes: readonly StakeView[]; copies: readonly CopiesView[] }
export const STILL: HustleView = { queues: [], landings: [], stakes: [], copies: [] };

export type Outcome = 'jackpot' | 'safe' | 'scammed' | 'bankrupt';
/** The four ends of the gamble, as the brief has them, in percent. */
export const CHANCES: readonly { outcome: Outcome; percent: number; label: string }[] = [
  { outcome: 'jackpot', percent: 40, label: '×4' }, { outcome: 'safe', percent: 30, label: '×2' }, { outcome: 'scammed', percent: 20, label: 'Zero' }, { outcome: 'bankrupt', percent: 10, label: 'KO' },
];

/** Things that happen once. `use` is one number for each use of Ruko Zara, and `id` one for each investment. */
export type HustleNews =
  | { kind: 'freeze'; use: number; fighter: number; radius: number }
  /** `count` includes this one. The place is where it was stopped. */
  | ({ kind: 'catch'; use: number; fighter: number; shot: number; count: number } & Spot)
  /** One shot is on its way again. The place is where it leaves the kart. */
  | ({ kind: 'loose'; use: number; fighter: number; shot: number } & Spot)
  /** All of them at once, oldest first. `auto` when time ran out. */
  | ({ kind: 'volley'; use: number; fighter: number; shots: readonly number[]; auto: boolean } & Spot)
  /** Over, with nothing left in the queue. */
  | { kind: 'thaw'; use: number; fighter: number }
  | { kind: 'invest'; id: number; fighter: number }
  | { kind: 'double'; id: number; fighter: number; weapon: WeaponId }
  /** ×2 was kept without a gamble. */
  | { kind: 'bank'; id: number; fighter: number }
  | { kind: 'result'; id: number; fighter: number; outcome: Outcome; weapon: WeaponId }
  /** One copy is used up and the next is in the slot. `left` counts that one. */
  | { kind: 'next'; id: number; fighter: number; weapon: WeaponId; left: number };

const keyOf = (e: HustleNews) => ('use' in e ? `${e.kind} ${e.use} ${'shot' in e ? e.shot : ''}` : `${e.kind} ${e.id} ${e.kind === 'next' ? e.left : ''}`);
/** Lets each piece of news through once, in case a guess and the server's word, or a replay, both report it. */
export class OnceOnly {
  private seen: string[] = [];
  first(e: HustleNews) {
    const key = keyOf(e);
    if (this.seen.includes(key)) return false;
    this.seen.push(key);
    if (this.seen.length > 160) this.seen.shift();
    return true;
  }
  clear() { this.seen.length = 0; }
}

/** Seconds a press has to last before it looks like a gamble. A tap keeps ×2 and should not flash the odds. */
export const TEMPTED = .2;
/** Seconds before the end at which the clock ticks and everything starts to shake. */
export const LAST = 1;
/** Seconds left at each tick of the last second, closer and closer together. */
const TICKS = [1, .78, .59, .43, .3, .19, .1] as const;
/** Whether the clock ticks on the way from `from` to `to` seconds left. */
export const ticksBetween = (from: number, to: number) => TICKS.some((t) => t < from && t >= to);

/** How ridiculous a gamble is by now, from 0 to 1. It climbs slowly, then all at once. */
export const greed = (s: Pick<StakeView, 'stage' | 'held' | 'needs'>) => (s.stage === 'risk' ? Math.min(1, s.held / s.needs) : 0);
/** Beats of the heart up to this many seconds in. They start at one a second and end at more than four. */
export const beatsAt = (held: number) => held + .34 * held * held;

export interface HustleScene extends BrawlScene {
  /** Where a kart is, or was when it was knocked out: a gamble can end in just that. Null when it has left. */
  last(id: number): MemeKart | null;
}
