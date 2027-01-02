import { cancelDrift } from '../drift';
import { takeOff } from '../flight';
import { endFlip } from '../jump';
import { createEvents, NO_INPUT, type KartEvents, type KartState } from '../kart';
import { lerp } from '../math';
import { plungeKart, RELIEF, type Ground } from '../relief';
import { HANDLING, JUMP, SIM } from '../tuning';
import { bodies, doubleById, isDouble } from './bodies';
import { COMBAT, UTHA as U, ticks } from './config';
import { allied, fighterById, hurt, push } from './damage';
import { endLift, liftOf, ownLift, stopSlam } from './lift';
import type { Start } from './parcels';
import { barRam } from './ram';
import { exposed } from './sweep';
import type { Arena, CombatInput, Fighter, Lift, Slam, World } from './types';
import { announce } from './weapons/weapon';

const S = U.slam;
const DURATION = ticks(U.duration);
const WARNING = ticks(S.warning);
const LONGEST = ticks(S.longest);
/** Speed upwards that takes a kart as high as it should go, in the gravity it will have. */
const LIFT = Math.sqrt(2 * RELIEF.gravity * U.gravity * U.rise);
const REACH = HANDLING.radius * 2;

// Lifting

/** Presses on this tick, settled together once everyone has fired. */
const asked = new Set<number>();
export const askLift = (f: Fighter) => void asked.add(f.id);

/** Upwards only: speed across is kept, and nobody who already rises that fast gets more. It counts as leaving the ground like a jump, and gives nothing back. */
function raise(k: KartState) {
  if (k.air) {
    k.vy = Math.max(k.vy, LIFT);
    return;
  }
  // On a ramp the ground itself rises, as for a jump.
  k.vy = LIFT + Math.max(0, k.vy) * JUMP.climb;
  takeOff(k);
  cancelDrift(k);
}

/** Calls the lifts asked for on this tick. The lower id goes first, however the karts are listed. Whoever is lifted by then keeps theirs for later. */
export function castAsked(world: World) {
  if (!asked.size) return;
  for (const id of [...asked].sort((a, b) => a - b)) {
    const f = fighterById(world, id);
    if (!f?.alive || f.weapon !== 'utha' || !f.ammo || liftOf(world, f)) continue;
    const { x, y, z } = f.kart;
    const others = world.fighters.filter((o) => o !== f && o.alive && !o.protection && !allied(world, o, f.id) && !liftOf(world, o)
      && Math.hypot(o.kart.x - x, o.kart.y - y, o.kart.z - z) <= U.radius && exposed(world.arena, x, y + COMBAT.bodyHeight, z, o));
    const l: Lift = { id: world.nextId++, owner: id, at: world.tick, until: world.tick + DURATION, members: [id, ...others.map((o) => o.id)], slam: null };
    announce(world, f);
    world.events.push({ type: 'fire', fighter: id, weapon: 'utha', shot: l.id });
    world.events.push({ type: 'lift', use: l.id, fighter: id, members: l.members, until: l.until, x, y, z });
    f.protection = 0;
    f.ammo = 0;
    world.lifts.push(l);
    for (const o of [f, ...others]) raise(o.kart);
    // Doubles go up as well, or they would be found out. Those of whoever called it stay with them.
    for (const o of bodies(world, 0)) {
      if (!isDouble(o) || o.lifted || Math.hypot(o.kart.x - x, o.kart.y - y, o.kart.z - z) > U.radius || !exposed(world.arena, x, y + COMBAT.bodyHeight, z, o)) continue;
      o.lifted = l.id;
      raise(o.kart);
    }
  }
  asked.clear();
}

// Aiming

/** What a kart gives up as its slam is locked. */
function brace(k: KartState) {
  endFlip(k);
  k.burst = 0;
  // No tricks out of a slam.
  k.spoilt = 1;
}

/** One tick of a slam. `n` counts from 1, the first after it was locked. */
const plunge = (k: KartState, input: CombatInput | typeof NO_INPUT, g: Ground, ev: KartEvents, n: number) =>
  plungeKart(k, input, g, SIM.dt, ev, n > WARNING ? S.speed : 0, S.across);

export interface SlamSpot {
  /** Where it lands. `y` is the surface. */
  x: number;
  y: number;
  z: number;
  /** Clear height above that. */
  drop: number;
  /** From the press to the landing. */
  ticks: number;
  /** Whether a press is accepted. */
  ready: boolean;
}

/** This near to its mark is on it, in metres. */
const OFF = 0.3;
/** Further than a slam gets across. */
const FAR = S.across * (S.warning + S.longest) + REACH;
const ev = createEvents();

/** Runs a slam to its landing from its tick `n` on, `to` its mark if it has one. Moves `k`, and returns the tick it landed on, or 0. */
function follow(arena: Arena, k: KartState, n: number, to?: Slam): number {
  const g: Ground = { ...arena, solids: arena.solids.filter((s) => Math.hypot(s.x - k.x, s.z - k.z) < FAR + Math.hypot(s.hx, s.hz)) };
  for (; n <= WARNING + LONGEST; n++) {
    if (to && n === WARNING + 1) correct(arena, k, to);
    if (plunge(k, NO_INPUT, g, ev, n)) return n;
  }
  return 0;
}

/**
 * Where a slam locked now would land. The server locks this very point, and the dive then goes through the same steps against
 * the same solids. So walls, decks and ribs in the way count here too. Changes nothing. Null on the ground, and when it would meet nothing.
 */
export function slamSpot(arena: Arena, from: KartState): SlamSpot | null {
  if (!from.air) return null;
  const k = { ...from };
  brace(k);
  const n = follow(arena, k, 1);
  if (!n) return null;
  const drop = from.y - k.y;
  // Down before the dive began, as on a ramp that rises to meet it, it would be no slam.
  return { x: k.x, y: k.y, z: k.z, drop, ticks: n, ready: n > WARNING && drop >= S.clearance - 1e-6 };
}

/** Pushed about in the warning, a kart sets out for its mark again, as far as its speed across allows. Otherwise it is on its way there, and nothing changes. */
function correct(arena: Arena, k: KartState, to: Slam) {
  const end = { ...k };
  if (follow(arena, end, WARNING + 1) && Math.hypot(end.x - to.x, end.y - to.y, end.z - to.z) < OFF) return;
  const left = Math.max(SIM.dt, (k.y - to.y) / S.speed);
  k.vx = (to.x - k.x) / left;
  k.vz = (to.z - k.z) / left;
}

/**
 * Where a locked slam comes down as things are now, for pictures. That is its mark, until something pushes the kart. Call between ticks.
 * It takes the very steps that are left, so whoever has the kart and the lift knows it without being told. Null when it will come to nothing.
 */
export function slamLanding(world: World, l: Lift): { x: number; y: number; z: number } | null {
  const f = fighterById(world, l.owner);
  if (!l.slam || !f?.alive) return null;
  const k = { ...f.kart };
  const n = follow(world.arena, k, world.tick + 1 - l.slam.at, l.slam);
  return n > WARNING ? { x: k.x, y: k.y, z: k.z } : null;
}

/** The second press. Without room for it nothing changes. */
export function lockSlam(world: World, f: Fighter, l: Lift) {
  const { x, y, z } = f.kart;
  const spot = slamSpot(world.arena, f.kart);
  if (!spot?.ready) {
    world.events.push({ type: 'slamDenied', use: l.id, fighter: f.id, x, y, z });
    return;
  }
  brace(f.kart);
  // Being thrown and slamming would make two hits of one contact.
  f.flung = null;
  // Rounded as in a snapshot, so that every browser and the server head for the same place.
  l.slam = { at: world.tick, go: world.tick + WARNING, x: Math.fround(spot.x), y: Math.fround(spot.y), z: Math.fround(spot.z), struck: 0 };
  world.events.push({ type: 'slamLock', use: l.id, fighter: f.id, go: l.slam.go, x: l.slam.x, y: l.slam.y, z: l.slam.z });
}

// Diving

/** Moves a kart whose slam is locked, in place of its own driving. Returns false for everyone else. */
export function driveSlam(world: World, f: Fighter, input: CombatInput): boolean {
  const slam = world.lifts.length ? ownLift(world, f)?.slam : undefined;
  if (!slam) return false;
  const n = world.tick - slam.at;
  if (n === WARNING + 1) correct(world.arena, f.kart, slam);
  plunge(f.kart, input, world.arena, f.contact, n);
  return true;
}

/** When a diving kart comes down on another during this tick, from 0 to 1, or -1: its wheels pass the other's roof while the two overlap. From the side it is no such hit. */
function comesDown(p: Start, k: KartState, q: Start, o: KartState): number {
  const [from, to] = [p.y - q.y - COMBAT.kartHeight, k.y - o.y - COMBAT.kartHeight];
  if (from < 0 || to > 0 || from === to) return -1;
  const t = from / (from - to);
  const [x, z] = [p.x - q.x, p.z - q.z];
  return Math.hypot(x + (k.x - o.x - x) * t, z + (k.z - o.z - z) * t) < REACH ? t : -1;
}

/** Notes whom each diving kart comes down on, and settles those that have landed. Runs once everybody has moved, and before anyone is pushed apart. `from` is where they started the tick. */
export function stepSlams(world: World, from: ReadonlyMap<number, Start>) {
  for (const l of world.lifts) {
    const { slam } = l;
    const f = fighterById(world, l.owner);
    if (!slam || !f) continue;
    if (world.tick <= slam.go) {
      if (f.contact.landed) stopSlam(world, f, 'landed');
      continue;
    }
    const p = from.get(f.id);
    if (!slam.struck && p) {
      let first = Infinity;
      for (const o of bodies(world, f.id)) {
        const q = from.get(o.id);
        if (o === f || !o.alive || !q || allied(world, o, f.id)) continue;
        const t = comesDown(p, f.kart, q, o.kart);
        if (t < 0 || t > first || (t === first && o.id > slam.struck) || !exposed(world.arena, f.kart.x, f.kart.y + COMBAT.bodyHeight, f.kart.z, o)) continue;
        [first, slam.struck] = [t, o.id];
      }
    }
    // Still on its way down unless something has stopped it.
    if (f.contact.landed || f.kart.vy === 0) land(world, f, l, slam.struck);
    else if (world.tick >= slam.go + LONGEST) stopSlam(world, f, 'spent');
  }
}

/** Hits everyone in reach once, with the most that applies to them. */
function land(world: World, f: Fighter, l: Lift, struck: number) {
  const { x, y, z, yaw } = f.kart;
  const target = fighterById(world, struck);
  world.events.push({ type: 'slamImpact', use: l.id, fighter: f.id, target: target?.alive || doubleById(world, struck) ? struck : 0, x, y, z });
  const double = doubleById(world, struck);
  if (double) hurt(world, double, f.id, 'utha', S.direct, x, z);
  for (const o of world.fighters) {
    if (o === f || !o.alive) continue;
    const [dx, dz] = [o.kart.x - x, o.kart.z - z];
    const d = Math.hypot(dx, o.kart.y - y, dz);
    const direct = o === target;
    if (!direct && (d > S.far || !exposed(world.arena, x, y + COMBAT.bodyHeight, z, o))) continue;
    hurt(world, o, f.id, 'utha', direct ? S.direct : d <= S.near ? S.inner : S.outer, x, z);
    const flat = Math.hypot(dx, dz);
    const [ux, uz] = flat > 1e-3 ? [dx / flat, dz / flat] : [Math.sin(yaw), Math.cos(yaw)];
    push(o, ux, uz, lerp(S.shove[0], S.shove[1], direct ? 0 : d / S.far));
  }
  // The same contact does not also pay for a ram.
  if (target) barRam(world, f, target);
  endLift(world, l, 'slam');
}
