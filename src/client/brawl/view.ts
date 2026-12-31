import { COMBAT, MAARO, TOW } from '../../shared/combat/config';
import { fighterById } from '../../shared/combat/damage';
import { absorbLeft, aimsBlast, blastPath, chargeShare } from '../../shared/combat/maaro';
import { flingPath, launchOf, tension, towLeft } from '../../shared/combat/tow';
import type { CombatEvent, Fighter, Tow, World } from '../../shared/combat/types';
import { SIM } from '../../shared/tuning';

/**
 * What the pictures, HUD and sounds of Delhi Traffic Police and Maaro Mujhe Maaro need to know. This file is the only link
 * to the rules: the `read…` functions at the end translate them. Times are in seconds and places in metres.
 */

/** Both weapons, so that their icons and models can be listed before and after the rules know them. */
export type BrawlWeapon = 'tow' | 'maaro';

export interface Spot { x: number; y: number; z: number }

/** A hook on its way out. */
export interface HookView extends Spot { id: number; owner: number; vx: number; vy: number; vz: number }
/** A rival on the cable. */
export interface TowView {
  id: number; owner: number; target: number; left: number; total: number;
  /** How taut the cable is: 0 hangs loose, 1 is about to snap. */
  tension: number;
  /** Speed of the captive round the owner, in m/s. */
  swing: number;
}
/** Someone who has been let fly and can still hit a third kart. */
export interface FlungView { /** The tow it came from. */ id: number; fighter: number; by: number; left: number; total: number }
/** Someone banking damage. */
export interface SpongeView {
  id: number; fighter: number; left: number; total: number;
  /** 0 to 1. */
  charge: number;
  /** Seconds into the second press, or null while it has not begun. */
  held: number | null;
  /** Seconds of that press after which it aims. */
  needs: number;
}
/** Where a fling would go now. Only for whoever holds the cable. */
export interface LaunchView {
  /** From the captive to the first obstruction. */
  path: readonly Spot[];
  /** 0 to 1, from a standing throw to the fastest swing. */
  power: number;
  blocked: boolean;
}
/** Where the blast would go now. Only for whoever is aiming it. */
export interface BeamView { from: Spot; to: Spot; width: number }

export interface BrawlView {
  hooks: readonly HookView[]; tows: readonly TowView[]; flung: readonly FlungView[]; sponges: readonly SpongeView[];
  launch: LaunchView | null; beam: BeamView | null;
}
export const CALM: BrawlView = { hooks: [], tows: [], flung: [], sponges: [], launch: null, beam: null };

/** Things that happen once. `id` is one number for each use of an item. */
export type BrawlNews =
  | { kind: 'shoot'; id: number; fighter: number }
  | ({ kind: 'latch'; id: number; owner: number; target: number } & Spot)
  /** The hook met nobody, or was `refused` by a shield, spawn protection or a bat. */
  | ({ kind: 'miss'; id: number; owner: number; refused: boolean } & Spot)
  /** Time ran out, or one of the two is gone. Nobody is thrown. */
  | { kind: 'letgo'; id: number; owner: number; target: number }
  /** The cable was cut by a wall, a shield, a horn or distance. Nobody is thrown. */
  | { kind: 'snap'; id: number; owner: number; target: number }
  | ({ kind: 'fling'; id: number; owner: number; target: number; vx: number; vy: number; vz: number } & Spot)
  /** The thrown kart hit a third one. */
  | ({ kind: 'crash'; id: number; by: number; thrown: number; target: number } & Spot)
  | { kind: 'brace'; id: number; fighter: number }
  /** Damage went into the bank. (x, z) is where it came from, and `charge` includes it. */
  | { kind: 'soak'; id: number; fighter: number; amount: number; charge: number; x: number; z: number }
  | ({ kind: 'burst'; id: number; fighter: number; charge: number; radius: number } & Spot)
  /** The blast, from the nose to whatever stopped it. */
  | ({ kind: 'blast'; id: number; fighter: number; charge: number; width: number; to: Spot; /** It ended on a kart. */ hit: boolean } & Spot)
  /** Let go with nothing in the bank. */
  | ({ kind: 'fizzle'; id: number; fighter: number } & Spot);

/** The bank only ever grows, so its level tells one hit from the next. */
const keyOf = (e: BrawlNews) => `${e.kind} ${e.id} ${e.kind === 'soak' ? Math.round(e.charge * 1000) : e.kind === 'crash' ? e.target : ''}`;
/** Lets each piece of news through once, in case a guess and the server's word, or a replay, both report it. */
export class OnceOnly {
  private seen: string[] = [];
  first(e: BrawlNews) {
    const key = keyOf(e);
    if (this.seen.includes(key)) return false;
    this.seen.push(key);
    if (this.seen.length > 128) this.seen.shift();
    return true;
  }
  clear() { this.seen.length = 0; }
}

/** Second press held for long enough that letting go fires the blast. */
export const aims = (s: SpongeView) => s.held !== null && s.held >= s.needs;
/** Seconds before the end at which everyone is warned that the bank opens by itself. */
export const LAST = MAARO.warning;

// The link to the rules.

/** Points of the flight that the arrow follows. */
const ARROW = 14;
/** The blast leaves from the nose, not from the middle of the kart, where the rules measure it. */
const NOSE = 1.9;
/** The flight of a throw takes many small steps, and nothing it depends on changes between ticks. */
const flight = { world: null as World | null, tick: -1, tow: -1, path: Array.from({ length: ARROW }, () => ({ x: 0, y: 0, z: 0 })), view: null as LaunchView | null };
function readLaunch(world: World, tow: Tow): LaunchView | null {
  if (flight.world !== world || flight.tick !== world.tick || flight.tow !== tow.id) {
    const end = flingPath(world, tow, flight.path);
    Object.assign(flight, { world, tick: world.tick, tow: tow.id, view: end && { path: flight.path, power: end.launch.swing, blocked: end.end === 'solid' } });
  }
  return flight.view;
}
function fromNose(x: number, y: number, z: number, to: Spot): Spot {
  const [dx, dy, dz] = [to.x - x, to.y - y, to.z - z], far = Math.hypot(dx, dy, dz) || 1, on = Math.min(NOSE, far * .5) / far;
  return { x: x + dx * on, y: y + dy * on, z: z + dz * on };
}
const seconds = (n: number) => Math.max(0, n) / SIM.tickRate;

export function readBrawl(world: World, me: Fighter): BrawlView {
  const held = world.tows.find((t) => t.owner === me.id), aiming = me.alive && me.absorb && aimsBlast(me) ? blastPath(world, me) : null;
  const to = aiming && { x: aiming.tx, y: aiming.ty, z: aiming.tz };
  return {
    hooks: world.projectiles.filter((p) => p.kind === 'hook').map(({ id, owner, x, y, z, vx, vy, vz }) => ({ id, owner, x, y, z, vx, vy, vz })),
    // A steady load is only a fifth to two fifths of the strongest pull, and has to look and sound tight already.
    tows: world.tows.map((t) => {
      const [a, b] = [fighterById(world, t.owner), fighterById(world, t.target)];
      return { id: t.id, owner: t.owner, target: t.target, left: towLeft(world, t), total: TOW.duration, tension: Math.sqrt(tension(world, t)), swing: a && b ? launchOf(world.arena, a.kart, b.kart).swing * TOW.fling.fullSwing : 0 };
    }),
    flung: world.fighters.flatMap(({ id, alive, flung }) => (alive && flung ? { id: flung.tow, fighter: id, by: flung.by, left: seconds(flung.until - world.tick), total: TOW.fling.window } : [])),
    sponges: world.fighters.flatMap((f) => (f.alive && f.absorb ? { id: f.absorb.id, fighter: f.id, left: absorbLeft(world, f), total: MAARO.duration, charge: chargeShare(f), held: f.absorb.held ? seconds(f.absorb.held) : null, needs: MAARO.hold } : [])),
    launch: held ? readLaunch(world, held) : null,
    beam: aiming && to && { from: fromNose(aiming.x, aiming.y, aiming.z, to), to, width: MAARO.blast.width },
  };
}

export function readBrawlNews(e: CombatEvent, world: World): BrawlNews | null {
  switch (e.type) {
    case 'fire':
      if (e.shot === undefined) return null;
      return e.weapon === 'tow' ? { kind: 'shoot', id: e.shot, fighter: e.fighter } : e.weapon === 'maaro' ? { kind: 'brace', id: e.shot, fighter: e.fighter } : null;
    case 'towLatch': return { kind: 'latch', id: e.tow, owner: e.fighter, target: e.target, x: e.x, y: e.y, z: e.z };
    case 'towMiss': return { kind: 'miss', id: e.shot, owner: e.fighter, refused: e.reason !== 'solid' && e.reason !== 'expired', x: e.x, y: e.y, z: e.z };
    case 'towFling': return { kind: 'fling', id: e.tow, owner: e.fighter, target: e.target, x: e.x, y: e.y, z: e.z, vx: e.vx, vy: e.vy, vz: e.vz };
    // A knockout has a show of its own. The cable is simply let down.
    case 'towEnd': return e.reason === 'lost' ? null : { kind: e.reason === 'timeout' ? 'letgo' : 'snap', id: e.tow, owner: e.fighter, target: e.target };
    case 'towHit': return { kind: 'crash', id: e.tow, by: e.fighter, thrown: e.thrown, target: e.target, x: e.x, y: e.y, z: e.z };
    case 'absorb': return { kind: 'soak', id: fighterById(world, e.target)?.absorb?.id ?? -world.tick, fighter: e.target, amount: e.amount, charge: e.charge / MAARO.most, x: e.x, z: e.z };
    case 'maaroRelease': {
      const use = { id: e.use, fighter: e.fighter }, charge = e.charge / MAARO.most, to = { x: e.tx, y: e.ty, z: e.tz };
      if (e.mode === 'blast') return { kind: 'blast', ...use, charge, width: MAARO.blast.width, ...fromNose(e.x, e.y, e.z, to), to, hit: e.target > 0 };
      // Drawn from the ground up.
      const at = { x: e.x, y: e.y - COMBAT.bodyHeight, z: e.z };
      return e.mode === 'burst' ? { kind: 'burst', ...use, charge, radius: MAARO.burst.radius, ...at } : { kind: 'fizzle', ...use, ...at };
    }
    default: return null;
  }
}
