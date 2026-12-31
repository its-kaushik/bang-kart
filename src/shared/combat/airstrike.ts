import type { KartState } from '../kart';
import { segmentHitsBox } from '../collision';
import { flightCeiling } from '../flight';
import { wrapAngle } from '../math';
import { floorAt } from '../relief';
import { SIM } from '../tuning';
import { bodies } from './bodies';
import { AIRSTRIKE as A, COMBAT, ticks } from './config';
import { explode } from './damage';
import { createHit, exposed, meetsFalling, sweepCover } from './sweep';
import type { Arena, Body, Fighter, Projectile, Strike, StrikeOrder, World } from './types';
import { justFreed, ROCKET_SAFE } from './weapons/rocket';

const hit = createHit();
export const HOLD = ticks(A.hold);
export const AIM_TICKS = ticks(A.aimTime);
const WARNING = ticks(A.warning);
const TURNED_LIFE = ticks(A.turnedLife);

// Aiming

/** The view from above is open. */
export const isAiming = (f: Fighter): boolean => !!f.aim && f.aim.held >= HOLD;
export const aimLeft = (f: Fighter): number => (isAiming(f) ? (HOLD + AIM_TICKS - f.aim!.held) / SIM.tickRate : 0);

// The perimeter goes round the middle of every map, so whatever is outside has a wall between.
const walls = new WeakMap<Arena, Arena['cover']>();
const wallsOf = (arena: Arena) => {
  let list = walls.get(arena);
  if (!list) walls.set(arena, list = arena.cover.filter((s) => s.kind === 'wall'));
  return list;
};
/** Whether a bomb may land here: finite, and inside the perimeter. */
export const isLegal = (arena: Arena, x: number, z: number): boolean =>
  Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) < 1000 && Math.abs(z) < 1000 && !wallsOf(arena).some((s) => segmentHitsBox(0, 1, 0, x, 1, z, s, A.radius));

/** The point itself, or the furthest legal one on the way to it from the middle of the map. */
export function toLegal(arena: Arena, x: number, z: number): { x: number; z: number } {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { x: 0, z: 0 };
  if (isLegal(arena, x, z)) return { x, z };
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (isLegal(arena, x * mid, z * mid)) lo = mid;
    else hi = mid;
  }
  return { x: x * lo, z: z * lo };
}

/** Where the target starts. */
export const aimStart = (arena: Arena, k: KartState, yaw: number) => toLegal(arena, k.x + Math.sin(yaw) * A.ahead, k.z + Math.cos(yaw) * A.ahead);

/** What to send to call the strike being aimed at this place, or null when that is not possible. */
export const strikeOrder = (world: World, f: Fighter, x: number, z: number): StrikeOrder | null =>
  (f.alive && f.weapon === 'airstrike' && isAiming(f) && isLegal(world.arena, x, z) ? { token: f.aims, x, z, yaw: f.aim!.yaw } : null);

/** Everything the server checks about an order that depends on the match. */
export const mayStrike = (world: World, f: Fighter, o: StrikeOrder): boolean =>
  f.alive && f.weapon === 'airstrike' && isAiming(f) && o.token === f.aims && isLegal(world.arena, o.x, o.z)
  && Number.isFinite(o.yaw) && Math.abs(wrapAngle(o.yaw - f.aim!.yaw)) <= A.headingSlack;

// The run

const heights = new WeakMap<Arena, number>();
/** Where bombs enter the match: out of reach of the highest a kart can fly, and above everything that can stop them. */
export function dropHeight(arena: Arena): number {
  let top = heights.get(arena);
  if (top === undefined) {
    const kart = flightCeiling(arena) + COMBAT.kartHeight;
    heights.set(arena, top = Math.max(kart, ...arena.cover.filter((s) => s.kind !== 'wall').map((s) => s.height)) + A.radius + 0.7);
  }
  return top;
}

/** The world tick on which a bomb enters the match. */
export const releaseTick = (s: Strike, index: number): number => s.at + WARNING + Math.round((index * A.run * SIM.tickRate) / (A.bombs - 1));

export interface Mark { index: number; x: number; y: number; z: number }
type Lane = { x: number; z: number; yaw: number };
const spot = (s: Lane, index: number): [number, number] => {
  const along = (index / (A.bombs - 1) - 0.5) * A.length;
  return [s.x + Math.sin(s.yaw) * along, s.z + Math.cos(s.yaw) * along];
};

/**
 * What one tick of flight meets: the share of the tick until something solid, and whether there was anything.
 * `go` moves the bomb that far or less.
 */
export function flyBomb(arena: Arena, p: Projectile) {
  const { dt } = SIM;
  if (p.bomb!.turned) p.vy -= A.gravity * dt;
  const [ex, ey, ez] = [p.vx * dt, p.vy * dt, p.vz * dt];
  let solid = sweepCover(arena, p.x, p.y, p.z, ex, ey, ez, A.radius, hit);
  let end = hit.t;
  const over = (t: number) => p.y + ey * t - A.radius - floorAt(arena, p.x + ex * t, p.y, p.z + ez * t);
  if (over(end) < 0) {
    // The ground is flat or nearly so over the length of one tick.
    const [from, to] = [Math.max(0, over(0)), over(end)];
    end *= from / (from - to);
    solid = true;
  }
  const go = (share: number) => {
    p.x += ex * share;
    p.y += ey * share;
    p.z += ez * share;
  };
  return { solid, end, go };
}

/** Where a bomb comes down with no kart in its way, and in how many ticks. Changes nothing. */
function landing(arena: Arena, from: Projectile) {
  const p = { ...from };
  let n = 0;
  for (; n < 600; n++) {
    const { solid, end, go } = flyBomb(arena, p);
    go(end);
    if (solid || (p.bomb!.turned && ++p.age >= TURNED_LIFE)) break;
  }
  return { x: p.x, y: p.y, z: p.z, ticks: n + 1 };
}

const bombAt = (arena: Arena, s: Strike, index: number): Projectile => {
  const [x, z] = spot(s, index);
  return { id: s.id + 1 + index, kind: 'bomb', owner: s.owner, x, y: dropHeight(arena), z, vx: 0, vy: -A.fall, vz: 0, age: 0, launch: A.fall, bomb: { strike: s.id, index, turned: false } };
};
const lane = (l: Lane): Strike => ({ id: 0, owner: 0, at: 0, ...l });

type Landing = ReturnType<typeof landing>;
const known = new WeakMap<Arena, { x: number; z: number; yaw: number; list: (Landing | null)[] }[]>();
/**
 * Where every bomb of a strike lands if nobody touches it, or null for those past the edge of the map. `ticks` is from its
 * release. The map stands still, so this is worked out once, however many bots and pictures ask.
 */
function landings(arena: Arena, s: Strike): readonly (Landing | null)[] {
  let cache = known.get(arena);
  if (!cache) known.set(arena, cache = []);
  const old = cache.find((o) => o.x === s.x && o.z === s.z && o.yaw === s.yaw);
  if (old) return old.list;
  const list = Array.from({ length: A.bombs }, (_, i) => (isLegal(arena, ...spot(s, i)) ? landing(arena, bombAt(arena, s, i)) : null));
  cache.push({ x: s.x, z: s.z, yaw: s.yaw, list });
  // More than can be under way in the rooms of one map at a time is only slower.
  if (cache.length > 32) cache.shift();
  return list;
}

/** Where the bombs of a run would land, first to last. Those past the edge of the map are left out, and never dropped. */
export function strikeMarks(arena: Arena, at: Lane): Mark[] {
  const marks: Mark[] = [];
  for (let index = 0; index < A.bombs; index++) {
    const mark = isLegal(arena, ...spot(at, index)) && landing(arena, bombAt(arena, lane(at), index));
    if (mark) marks.push({ index, x: mark.x, y: mark.y - A.radius, z: mark.z });
  }
  return marks;
}

export interface LiveMark extends Mark { /** Of the bomb. */ id: number; falling: boolean; /** Until it lands. */ ticks: number }
/** Everything a strike still has to come, first to last. */
export function strikeView(world: World, s: Strike): LiveMark[] {
  const { arena } = world;
  const live: LiveMark[] = [];
  const all = landings(arena, s);
  for (let index = 0; index < A.bombs; index++) {
    const id = s.id + 1 + index;
    const wait = releaseTick(s, index) - world.tick;
    const falling = wait <= 0;
    const p = falling ? world.projectiles.find((o) => o.id === id && o.freed === undefined) : undefined;
    if (falling && !p) continue;
    // One that was turned round has a new way to go. The rest fall as they always would have.
    const at = p?.bomb!.turned ? landing(arena, p) : all[index];
    if (!at) continue;
    // Its first tick of falling is the tick it is let go on.
    const ticks = !p ? at.ticks + wait - 1 : p.bomb!.turned ? at.ticks : at.ticks - p.age;
    live.push({ index, id, x: at.x, y: at.y - A.radius, z: at.z, falling, ticks });
  }
  return live;
}

export interface LooseMark { /** Of the bomb. */ id: number; strike: number; index: number; owner: number; x: number; y: number; z: number; /** Until it lands. */ ticks: number }
/** Where the bombs come down that a Ruko let go. They belong to no strike any more. */
export const looseMarks = (world: World): LooseMark[] => world.projectiles.flatMap((p) => {
  if (!p.bomb || p.freed === undefined) return [];
  const { x, y, z, ticks } = landing(world.arena, p);
  return [{ id: p.id, strike: p.bomb.strike, index: p.bomb.index, owner: p.owner, x, y: y - A.radius, z, ticks }];
});

/** The first bomb whose blast would reach this kart where it is now. Null when there is none, or something solid is in between. */
export function threatTo(world: World, f: Fighter): { strike: number; ticks: number } | null {
  if (!f.alive) return null;
  const reach = A.blast.radius + COMBAT.hitRadius;
  let first: { strike: number; ticks: number } | null = null;
  for (const s of world.strikes) {
    // Too far from the middle for any that has not been turned round.
    if (!world.projectiles.some((p) => p.bomb?.turned) && Math.hypot(f.kart.x - s.x, f.kart.z - s.z) > A.length / 2 + reach) continue;
    for (const m of strikeView(world, s)) {
      if (first && m.ticks >= first.ticks) continue;
      if (Math.hypot(f.kart.x - m.x, f.kart.z - m.z) < reach && (f.kart.y > m.y || exposed(world.arena, m.x, m.y + A.radius, m.z, f))) first = { strike: s.id, ticks: m.ticks };
    }
  }
  return first;
}

/** Calls it. The order has been checked. Ids for all of its bombs are set aside at once, so everyone knows them by the same ones. */
export function callStrike(world: World, f: Fighter, o: StrikeOrder): Strike {
  // Rounded as in a snapshot, so that the bombs fall where every browser shows them.
  const s: Strike = { id: world.nextId, owner: f.id, at: world.tick, x: Math.fround(o.x), z: Math.fround(o.z), yaw: Math.fround(f.aim!.yaw) };
  world.nextId += 1 + A.bombs;
  world.strikes.push(s);
  return s;
}

export function clearStrikes(world: World) {
  world.strikes.length = 0;
  world.projectiles = world.projectiles.filter((p) => !p.bomb);
}

/** Lets go of the bombs that are due. Runs before anything flies. */
export function stepStrikes(world: World) {
  if (!world.strikes.length) return;
  world.strikes = world.strikes.filter((s) => {
    for (let i = 0; i < A.bombs; i++) if (releaseTick(s, i) === world.tick && isLegal(world.arena, ...spot(s, i))) world.projectiles.push(bombAt(world.arena, s, i));
    return world.tick < releaseTick(s, A.bombs - 1) || world.projectiles.some((p) => p.bomb?.strike === s.id && p.freed === undefined);
  });
}

/** Returns false once the bomb is gone. It goes off at the first thing it meets, whoever that is. */
export function stepBomb(world: World, p: Projectile): boolean {
  const { solid, end, go } = flyBomb(world.arena, p);
  let direct: Body | undefined;
  let first = end;
  for (const f of bodies(world, p.owner)) {
    // Whoever turned it round is safe from a direct hit, as with a rocket.
    if (!f.alive || (p.bomb!.turned && f.id === p.owner)) continue;
    const t = meetsFalling(p, f.kart, COMBAT.hitRadius);
    if (t < 0 || t > first || (direct && t === first)) continue;
    const go = t * SIM.dt;
    if (!exposed(world.arena, p.x + p.vx * go, p.y + p.vy * go, p.z + p.vz * go, f)) continue;
    first = t;
    direct = f;
  }
  go(first);
  p.age++;
  if (!direct && !solid && !(p.bomb!.turned && p.age >= TURNED_LIFE)) return true;
  explode(world, p.x, p.y, p.z, {
    owner: p.owner, weapon: 'airstrike', blast: A.blast, source: p.id, spareOwner: (p.bomb!.turned && p.age <= ROCKET_SAFE) || justFreed(world, p),
    direct: direct && { target: direct, damage: A.directDamage },
  });
  return false;
}
