import { aimLeft, aimStart, dropHeight, isAiming, isLegal, releaseTick, strikeMarks, strikeView, threatTo, toLegal } from '../../shared/combat/airstrike';
import { AIRSTRIKE, CONTROL } from '../../shared/combat/config';
import { decoysLeft, reversedLeft } from '../../shared/combat/control';
import type { CombatEvent, Fighter, World } from '../../shared/combat/types';
import { SIM } from '../../shared/tuning';

/**
 * What the pictures, HUD and sounds of Control Uday and the Airstrike need to know. This file is the only link to the
 * rules: the `read…` functions at the end translate them. Times are in seconds and places in metres.
 */

/** Both weapons, so that their icons and models can be listed before and after the rules know them. */
export type TrickWeapon = 'controlUday' | 'airstrike';

/** A confusion shot in the air. Its path is straight. Only the picture spirals. */
export interface UdayShotView { id: number; owner: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
/** Someone whose steering is reversed. */
export interface DazeView { /** One number for each hit. */ id: number; fighter: number; left: number; total: number }
/** A fake crate that only the player sees. */
export interface DecoyView { /** The hit it belongs to, and which of its crates it is. */ daze: number; n: number; x: number; y: number; z: number }

export interface Lane {
  x: number; z: number; yaw: number;
  long: number; wide: number;
  /** How far a blast reaches from its middle. */
  reach: number;
}
export interface Spot { x: number; y: number; z: number }
/** Where a bomb still to come will land. */
export interface MarkView extends Spot {
  /** Which of the eight it is. */
  n: number;
  /** Until it lands. */
  left: number;
  /** A bat or a horn has sent it somewhere else. */
  turned: boolean;
}
/** An accepted strike. */
export interface StrikeView {
  id: number;
  caller: number;
  lane: Lane;
  /** Seconds since it was accepted, from the server's clock. */
  age: number;
  /** Seconds after that at which the first and the last bomb leave the jet, and how high it is then. */
  first: number; last: number; drop: number;
  marks: readonly MarkView[];
}
export interface BombView { id: number; strike: number; n: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; turned: boolean }
/** A blast could reach the player where they are now. */
export interface ThreatView { strike: number; left: number }
export interface TrickView {
  shots: readonly UdayShotView[]; dazes: readonly DazeView[]; decoys: readonly DecoyView[];
  strikes: readonly StrikeView[]; bombs: readonly BombView[]; threat: ThreatView | null;
}
export const QUIET: TrickView = { shots: [], dazes: [], decoys: [], strikes: [], bombs: [], threat: null };

/** Things that happen once. */
export type TrickNews =
  | { kind: 'shoot'; id: number; fighter: number }
  | { kind: 'daze'; id: number; by: number; target: number; x: number; y: number; z: number }
  /** Stopped by a wall, out of time, or `refused` by a shield, spawn protection or someone already dizzy. */
  | { kind: 'fizzle'; id: number; refused: boolean; x: number; y: number; z: number }
  | { kind: 'pop'; id: number; n: number; fighter: number; x: number; y: number; z: number }
  | { kind: 'call'; id: number; caller: number }
  | { kind: 'boom'; id: number; x: number; y: number; z: number; radius: number }
  /** A bat or a horn turned a shot or a bomb round. */
  | { kind: 'turn'; id: number; bomb: boolean; by: number; x: number; y: number; z: number };

const keyOf = (e: TrickNews) => `${e.kind} ${e.id} ${e.kind === 'pop' ? e.n : e.kind === 'turn' ? e.by : ''}`;
/** Lets each piece of news through once, in case a guess and the server's word, or a replay, both report it. */
export class OnceOnly {
  private seen: string[] = [];
  first(e: TrickNews) {
    const key = keyOf(e);
    if (this.seen.includes(key)) return false;
    this.seen.push(key);
    // Several strikes at once bring eight blasts each.
    if (this.seen.length > 96) this.seen.shift();
    return true;
  }
  clear() { this.seen.length = 0; }
}

/** (along, across) of a place in a lane, from its middle. Along runs the way the jet flies, and across to its left. */
export function inLane(l: Pick<Lane, 'x' | 'z' | 'yaw'>, x: number, z: number) {
  const [s, c, dx, dz] = [Math.sin(l.yaw), Math.cos(l.yaw), x - l.x, z - l.z];
  return { along: dx * s + dz * c, across: dx * c - dz * s };
}
export const fromLane = (l: Pick<Lane, 'x' | 'z' | 'yaw'>, along: number, across: number) => {
  const [s, c] = [Math.sin(l.yaw), Math.cos(l.yaw)];
  return { x: l.x + along * s + across * c, z: l.z + along * c - across * s };
};
/**
 * The way out sideways: its direction in the world, and how many metres are left to go. `side` is 1 for left of the run and
 * -1 for right. The nearer one, unless that is not `free`. It keeps to `last` in the middle, or the arrow would swing about.
 */
export function wayOut(lane: Lane, x: number, z: number, last = 0, free: (x: number, z: number) => boolean = () => true) {
  const { along, across } = inLane(lane, x, z), out = lane.reach + 1.2, near = Math.abs(across) < 1 && last ? last : across < 0 ? -1 : 1;
  const open = (side: number) => { const p = fromLane(lane, along, side * (out + .5)); return free(p.x, p.z); };
  const side = open(near) || !open(-near) ? near : -near;
  return { side, yaw: lane.yaw + side * Math.PI / 2, far: Math.max(0, out - across * side) };
}

/** Metres along the lane that the jet has reached. It is over each mark as that bomb is let go, and much faster before and after. */
export function jetAt(s: Pick<StrikeView, 'lane' | 'age' | 'first' | 'last'>) {
  const { lane: { long }, age, first, last } = s, steady = -long / 2 + (age - first) / Math.max(.1, last - first) * long;
  const early = Math.max(0, first - age), late = Math.max(0, age - last);
  return steady - 26 * early ** 2 + 28 * late ** 2;
}

// Aiming

export interface AimNow { /** Direction of the run, fixed as aiming opened. */ yaw: number; left: number; total: number }
/** What aiming asks of the rules. They decide what is legal and where the marks are. */
export interface AimRules {
  /** Null whenever the player is not aiming, whatever the reason. */
  now(): AimNow | null;
  start(yaw: number): { x: number; z: number };
  legal(x: number, z: number): boolean;
  pull(x: number, z: number): { x: number; z: number };
  plan(x: number, z: number, yaw: number): { lane: Lane; spots: readonly Spot[] };
}

// The link to the rules.

const secs = (n: number) => n / SIM.tickRate;
const laneOf = (s: { x: number; z: number; yaw: number }): Lane => ({ x: s.x, z: s.z, yaw: s.yaw, long: AIRSTRIKE.length, wide: AIRSTRIKE.width, reach: AIRSTRIKE.blast.radius });
/** Pictures, HUD and sounds all ask on every frame, and the answer only changes with a tick. */
const asked = new WeakMap<World, { key: string; view: TrickView }>();

export function readTricks(world: World, me: Fighter): TrickView {
  const key = `${world.tick} ${me.id} ${me.alive} ${me.control?.popped} ${world.projectiles.length} ${world.strikes.length}`, old = asked.get(world);
  if (old?.key === key) return old.view;
  const { arena, projectiles, strikes, fighters, tick } = world, threat = strikes.length ? threatTo(world, me) : null;
  const view: TrickView = {
    shots: projectiles.filter((p) => p.kind === 'controlUday'),
    dazes: fighters.flatMap((f) => { const left = f.alive ? reversedLeft(world, f) : 0; return left ? [{ id: f.control!.id, fighter: f.id, left, total: CONTROL.duration }] : []; }),
    // Only the player's own. What others see is their business.
    decoys: decoysLeft(world, me).map(({ index, x, y, z }) => ({ daze: me.control!.id, n: index, x, y, z })),
    strikes: strikes.map((s) => ({
      id: s.id, caller: s.owner, lane: laneOf(s), age: secs(tick - s.at), first: secs(releaseTick(s, 0) - s.at), last: secs(releaseTick(s, AIRSTRIKE.bombs - 1) - s.at), drop: dropHeight(arena),
      marks: strikeView(world, s).map(({ index, x, y, z, ticks, falling }) => ({ n: index, x, y, z, left: secs(ticks), turned: falling && !!projectiles.find((p) => p.id === s.id + 1 + index)?.bomb?.turned })),
    })),
    bombs: projectiles.flatMap(({ id, x, y, z, vx, vy, vz, bomb: b }) => (b ? [{ id, strike: b.strike, n: b.index, x, y, z, vx, vy, vz, turned: b.turned }] : [])),
    threat: threat && { strike: threat.strike, left: secs(threat.ticks) },
  };
  asked.set(world, { key, view });
  return view;
}

/** Null whenever the player is not aiming, whatever the reason. */
export const readAim = (me: Fighter): AimNow | null => (me.alive && isAiming(me) ? { yaw: me.aim!.yaw, left: aimLeft(me), total: AIRSTRIKE.aimTime } : null);

/** The rules' own answers for aiming in this world. */
export const aimRules = (world: World, me: () => Fighter): AimRules => ({
  now: () => readAim(me()),
  start: (yaw) => aimStart(world.arena, me().kart, yaw),
  legal: (x, z) => isLegal(world.arena, x, z),
  pull: (x, z) => toLegal(world.arena, x, z),
  plan: (x, z, yaw) => ({ lane: laneOf({ x, z, yaw }), spots: strikeMarks(world.arena, { x, z, yaw }) }),
});

export function readTrickNews(e: CombatEvent, _world: World): TrickNews | null {
  switch (e.type) {
    case 'fire': return e.weapon === 'controlUday' && e.shot !== undefined ? { kind: 'shoot', id: e.shot, fighter: e.fighter } : null;
    case 'controlHit': return { kind: 'daze', id: e.shot, by: e.attacker, target: e.target, x: e.x, y: e.y, z: e.z };
    case 'controlMiss': return { kind: 'fizzle', id: e.shot, refused: e.reason === 'blocked' || e.reason === 'immune', x: e.x, y: e.y, z: e.z };
    case 'decoyPop': return { kind: 'pop', id: e.control, n: e.index, fighter: e.fighter, x: e.x, y: e.y, z: e.z };
    case 'strikeCall': return { kind: 'call', id: e.strike, caller: e.fighter };
    case 'explosion': return e.weapon === 'airstrike' && e.source !== undefined ? { kind: 'boom', id: e.source, x: e.x, y: e.y, z: e.z, radius: e.radius } : null;
    case 'batHit': case 'hornPush':
      return (e.target === 'controlUday' || e.target === 'bomb') && e.shot !== undefined ? { kind: 'turn', id: e.shot, bomb: e.target === 'bomb', by: e.fighter, x: e.x, y: e.y, z: e.z } : null;
    default: return null;
  }
}
