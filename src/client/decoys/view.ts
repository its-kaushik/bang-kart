import type { HustleScene } from '../hustle/view';
import type { KartInput, KartState } from '../../shared/kart';

/**
 * What the pictures, HUD and sounds of Teen Guna Lagaan need to know. The rest of this folder knows nothing of the
 * rules: `link.ts` translates them. Times are in seconds and places in metres. A clone is called a double here,
 * because "decoy" already means the fake crates of Control Uday.
 */
export type DecoyWeapon = 'decoys';
export interface Spot { x: number; y: number; z: number }
export type FakeKind = 'rocket' | 'grenade';

/**
 * Doubles have negative numbers on screen, so that none is ever taken for a fighter. Whatever is kept for each kart is
 * kept for each double under this number.
 */
export const keyOf = (double: number) => -double;
export const isDouble = (key: number) => key < 0;

export interface DoubleView { key: number; /** Which of the four visible bodies it is, 0 to 3. */ slot: number; kart: KartState; hp: number; weapon: FakeKind | null; input: KartInput; towed: number | null }
export interface TroupeView { /** One number for each use. */ id: number; fighter: number; left: number; total: number; /** The body the real driver is in. Never show it to anybody else. */ slot: number; swapped: boolean; doubles: readonly DoubleView[] }
export type Refusal = 'gone' | 'tethered' | 'diving' | 'sealed' | 'occupied' | 'blocked';
/** The double a press would change places with now. Only ever made for the player's own. */
export interface PickView { key: number; why: Refusal | null }
export interface FakeView { id: number; owner: number; kind: FakeKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number }
export interface DecoyView { troupes: readonly TroupeView[]; pick: PickView | null; fakes: readonly FakeView[] }
export const ALONE: DecoyView = { troupes: [], pick: null, fakes: [] };

/** Things that happen once. `use` is one number for each activation. */
export type DecoyNews =
  | ({ kind: 'split'; use: number; fighter: number } & Spot)
  /** One that had no room at first. */
  | ({ kind: 'late'; use: number; key: number; fighter: number } & Spot)
  | { kind: 'hurt'; use: number; key: number; fighter: number; by: number; amount: number; hp: number; x: number; z: number }
  | ({ kind: 'pop'; use: number; key: number; fighter: number; by: number; how: 'hit' | 'dash' | 'tow' } & Spot)
  /** Sent to the attacker alone, along with the pop. */
  | ({ kind: 'mock'; key: number; fighter: number; by: number; /** The weapon that did it. */ weapon: string } & Spot)
  | ({ kind: 'end'; use: number; fighter: number } & Spot)
  /** Sent to the driver alone, both of them. */
  | ({ kind: 'swap'; use: number; key: number; fighter: number } & Spot)
  | { kind: 'refused'; use: number; key: number; fighter: number; why: Refusal }
  | ({ kind: 'found'; key: number; fighter: number; weapon: FakeKind } & Spot)
  | ({ kind: 'shoot'; shot: number; key: number; fighter: number; weapon: FakeKind } & Spot)
  /** `seen` when a Ruko was not taken in. */
  | ({ kind: 'dud'; shot: number; fighter: number; weapon: FakeKind; seen: boolean } & Spot)
  | ({ kind: 'reeled'; tow: number; key: number; fighter: number } & Spot);

const nameOf = (e: DecoyNews) => ('shot' in e ? `${e.kind} ${e.shot}` : e.kind === 'mock' ? `mock ${e.key}` : e.kind === 'reeled' ? `reeled ${e.tow}` : e.kind === 'split' || e.kind === 'end' || e.kind === 'swap' ? `${e.kind} ${e.use}` : e.kind === 'late' || e.kind === 'pop' ? `${e.kind} ${e.key}` : null);
/** Lets each piece of news through once, in case a replay reports it again. Hits, finds and refusals may repeat. */
export class OnceOnly {
  private seen: string[] = [];
  first(e: DecoyNews) {
    const key = nameOf(e);
    if (key === null) return true;
    if (this.seen.includes(key)) return false;
    this.seen.push(key);
    if (this.seen.length > 192) this.seen.shift();
    return true;
  }
  clear() { this.seen.length = 0; }
}

/** Seconds for which the attacker believes in a mock knockout. */
export const BELIEVED = .5;
/** Everything about one mock knockout that has to happen together, in order. */
export interface Hoax { key: number; fighter: number; left: number; x: number; y: number; z: number }
/** The mock knockouts that the player still believes in. A real one ends them all at once, so that it is never in doubt. */
export class Hoaxes {
  readonly now: Hoax[] = [];
  add(e: { key: number; fighter: number } & Spot) { if (!this.now.some((h) => h.key === e.key)) this.now.push({ key: e.key, fighter: e.fighter, left: BELIEVED, x: e.x, y: e.y, z: e.z }); }
  has(key: number) { return this.now.some((h) => h.key === key); }
  /** Those that have just been found out. */
  step(dt: number): Hoax[] {
    for (const h of this.now) h.left -= dt;
    const out = this.now.filter((h) => h.left <= 0);
    if (out.length) this.now.splice(0, this.now.length, ...this.now.filter((h) => h.left > 0));
    return out;
  }
  hurry() { for (const h of this.now) h.left = 0; }
  clear() { this.now.length = 0; }
}

export type DecoyScene = HustleScene;
