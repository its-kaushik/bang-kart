import { catchTiming, LEG, sizeOf } from '../../shared/combat/chappal';
import { PARCEL } from '../../shared/combat/config';
import { secondsLeft } from '../../shared/combat/parcels';
import type { CombatEvent, Fighter, World } from '../../shared/combat/types';
import { SIM } from '../../shared/tuning';

/**
 * What the pictures, HUD and sounds of the Legendary Chappal and Pass the Parcel need to know. This file is the only
 * link to the rules: the `read…` functions at the end translate them. Times are in seconds and places in metres.
 */

/** Both weapons, so that their icons and models can be listed before and after the rules know them. */
export type MemeWeapon = 'chappal' | 'parcel';
/** Catches it takes to turn a chappal to gold. Only for counting pips. The rules decide what is gold. */
export const GOLD = 5;

/** Flying out, coming home, or sent off by somebody's bat. */
export type Leg = 'out' | 'back' | 'batted';
export interface ChappalView {
  /** One number for each throw. */
  id: number;
  /** Who threw it, and has to catch it. */
  thrower: number;
  /** Catches so far, 0 to 5. Five is the golden one. */
  level: number;
  leg: Leg;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Size from the rules, where 1 is the first throw. */
  size: number;
  /** Until it reaches its thrower, while it is coming back. */
  arrives: number | null;
  /** Pressing fire right now would catch it. */
  open: boolean;
  /** Its thrower pressed too early, and can only duck now. */
  fumbled: boolean;
}
/** The chappal in someone's slot. `away` while it is in the air. */
export interface HeldChappal { level: number; away: boolean }

/** A parcel that has been fired and has not stuck to anyone yet. */
export interface ParcelShotView { id: number; owner: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
export interface ParcelView {
  id: number;
  /** Whose kart it is on, or null when it lies on the ground at (x, y, z). */
  carrier: number | null;
  x: number; y: number; z: number;
  /** Until it goes off, from the tick set when it first stuck. Never restarts. */
  left: number;
  /** Reach of the blast, for the warning on the ground. */
  radius: number;
}
export interface MemeView { chappals: readonly ChappalView[]; shots: readonly ParcelShotView[]; parcels: readonly ParcelView[] }

/** Things that happen once. */
export type MemeNews =
  | { kind: 'throw'; id: number; fighter: number; level: number }
  /** It hit a rival. `by` gets the credit. */
  | { kind: 'slap'; id: number; by: number; target: number; level: number; x: number; y: number; z: number }
  /** `level` counts this catch. */
  | { kind: 'catch'; id: number; fighter: number; level: number }
  /** Nobody caught it, and it struck its thrower. */
  | { kind: 'miss'; id: number; fighter: number; level: number; x: number; y: number; z: number }
  /** Blocked or timed out, or `spent`: gold or a batted one that has done its work. */
  | { kind: 'lost'; id: number; fighter: number; spent: boolean; level: number; x: number; y: number; z: number }
  /** (dx, dz) is where it goes now. */
  | { kind: 'batted'; id: number; by: number; level: number; x: number; y: number; z: number; dx: number; dz: number }
  | { kind: 'launch'; id: number; fighter: number }
  | { kind: 'stick'; id: number; by: number; target: number }
  | { kind: 'whiff'; id: number; x: number; y: number; z: number }
  /** `n` counts the passes of this parcel, so that a second pass between the same two is not taken for a repeat. */
  | { kind: 'pass'; id: number; from: number; to: number; n: number }
  | { kind: 'drop'; id: number; x: number; y: number; z: number }
  | { kind: 'blast'; id: number; carrier: number | null; x: number; y: number; z: number; radius: number };

const keyOf = (n: MemeNews) => {
  const more = n.kind === 'slap' ? n.target : n.kind === 'catch' ? n.level : n.kind === 'pass' ? n.n : '';
  return `${n.kind} ${n.id} ${more}`;
};
/** Gold comes back too, but nobody can catch it and it hurts no one on the way in. */
export const catchable = (v: ChappalView) => v.leg === 'back' && v.arrives !== null && !v.fumbled && v.level < GOLD;

/** Lets each piece of news through once, in case a guess and the server's word, or a replay, both report it. */
export class Once {
  private seen: string[] = [];
  first(n: MemeNews) {
    const key = keyOf(n);
    if (this.seen.includes(key)) return false;
    this.seen.push(key);
    if (this.seen.length > 48) this.seen.shift();
    return true;
  }
  clear() { this.seen.length = 0; }
}

// The link to the rules. See phase-3d1/CONTRACT.md.

const LEGS: Record<0 | 1 | 2, Leg> = { [LEG.out]: 'out', [LEG.back]: 'back', [LEG.batted]: 'batted' };

export function readMeme(world: World): MemeView {
  const now: { chappals: ChappalView[]; shots: ParcelShotView[]; parcels: ParcelView[] } = { chappals: [], shots: [], parcels: [] };
  for (const p of world.projectiles) {
    const { id, owner, x, y, z, vx, vy, vz, chappal: c } = p;
    if (p.kind === 'parcel') now.shots.push({ id, owner, x, y, z, vx, vy, vz });
    if (!c) continue;
    const timing = catchTiming(world, p);
    now.chappals.push({ id, thrower: c.thrower, level: c.catches, leg: LEGS[c.leg], x, y, z, vx, vy, vz, size: sizeOf(c.catches), arrives: timing && timing.ticks * SIM.dt, open: !!timing?.open, fumbled: c.fumbled });
  }
  for (const p of world.parcels) now.parcels.push({ id: p.id, carrier: p.carrier || null, x: p.x, y: p.y, z: p.z, left: secondsLeft(world, p), radius: PARCEL.blast.radius });
  return now;
}
export const readHeld = (f: Fighter): HeldChappal | null => (f.weapon === 'chappal' ? { level: f.catches, away: !f.ammo } : null);

export function readMemeNews(e: CombatEvent, world: World): MemeNews | null {
  switch (e.type) {
    case 'fire':
      if (e.shot === undefined) return null;
      if (e.weapon === 'parcel') return { kind: 'launch', id: e.shot, fighter: e.fighter };
      return e.weapon === 'chappal' ? { kind: 'throw', id: e.shot, fighter: e.fighter, level: world.fighters.find((f) => f.id === e.fighter)?.catches ?? 0 } : null;
    case 'chappalHit': return { kind: 'slap', id: e.shot, by: e.attacker, target: e.target, level: e.catches, x: e.x, y: e.y, z: e.z };
    case 'chappalCatch': return { kind: 'catch', id: e.shot, fighter: e.fighter, level: e.catches };
    case 'chappalEnd': {
      const at = { id: e.shot, fighter: e.fighter, level: e.catches, x: e.x, y: e.y, z: e.z };
      return e.reason === 'missed' ? { kind: 'miss', ...at } : { kind: 'lost', ...at, spent: e.reason === 'spent' };
    }
    case 'batHit': case 'hornPush': {
      if (e.target !== 'chappal' || e.shot === undefined) return null;
      const p = world.projectiles.find((o) => o.id === e.shot), yaw = world.fighters.find((f) => f.id === e.fighter)?.kart.yaw ?? 0;
      return { kind: 'batted', id: e.shot, by: e.fighter, level: p?.chappal?.catches ?? 0, x: e.x, y: e.y, z: e.z, dx: p?.vx ?? Math.sin(yaw), dz: p?.vz ?? Math.cos(yaw) };
    }
    case 'parcelStick': return { kind: 'stick', id: e.parcel, by: e.attacker, target: e.target };
    case 'parcelMiss': return { kind: 'whiff', id: e.parcel, x: e.x, y: e.y, z: e.z };
    case 'parcelPass': return { kind: 'pass', id: e.parcel, from: e.from, to: e.to, n: e.passes };
    case 'parcelDrop': return { kind: 'drop', id: e.parcel, x: e.x, y: e.y, z: e.z };
    case 'explosion':
      if (e.weapon !== 'parcel' || e.source === undefined) return null;
      return { kind: 'blast', id: e.source, carrier: world.fighters.find((f) => Math.hypot(f.kart.x - e.x, f.kart.z - e.z) < 0.5)?.id ?? null, x: e.x, y: e.y, z: e.z, radius: e.radius };
    default: return null;
  }
}
