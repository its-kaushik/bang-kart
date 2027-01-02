import { cancelDrift } from '../drift';
import { noseOf, takeOff } from '../flight';
import { createEvents, NO_INPUT, type KartState } from '../kart';
import { clamp, lerp, smoothstep } from '../math';
import { driveKart, floorAt, hug, inRamp, sameLevel, slopeAt } from '../relief';
import { HANDLING, SIM } from '../tuning';
import { isDouble } from './bodies';
import { endTow, unhook } from './cable';
import { COMBAT, MAX_KNOCK_SPEED, ROCKET, TOW as T, ticks } from './config';
import { allied, fighterById, hurt } from './damage';
import { hookDouble } from './doubles';
import { gravityAt, stopSlam } from './lift';
import type { Start } from './parcels';
import { barRam } from './ram';
import { clearLine, createHit, exposed, meetKarts, sweepCircle, sweepCover } from './sweep';
import type { Arena, Fighter, Projectile, Tow, TowMiss, World } from './types';

const hit = createHit();
const DURATION = ticks(T.duration);
const REEL = ticks(T.reel);
const SETTLE = ticks(T.settle);
const WINDOW = ticks(T.fling.window);
const REACH = HANDLING.radius * 2;
/** Speed into something solid that ends a throw. Anything less is brushing past. */
const CRASH = 1;

// Asking

export function towOf(world: World, f: Fighter): { tow: Tow; role: 'owner' | 'target' } | undefined {
  const tow = world.tows.find((t) => t.owner === f.id || t.target === f.id);
  return tow && { tow, role: tow.owner === f.id ? 'owner' : 'target' };
}
/** Seconds until it lets go. Call between ticks. */
export const towLeft = (world: World, t: Tow): number => Math.max(0, t.until - world.tick) / SIM.tickRate;

/** How far apart the two may be on this tick before the cable pulls. */
export const cableLength = (t: Tow, tick: number): number => lerp(t.from, T.length, smoothstep(0, REEL, tick - t.at));

/** Whether these two pass through each other, because one has just thrown the other. */
export const passing = (a: Fighter, b: Fighter): boolean => a.flung?.by === b.id || b.flung?.by === a.id;

/**
 * What the cable does to the kart on it, as an acceleration towards the towing kart in m/s², along (dx, dz) from there to here.
 * It works like elastic: the kart is drawn in at a speed that grows with the stretch. Slack, it does nothing at all.
 */
function pullOf(world: World, t: Tow): { a: number; dx: number; dz: number; target: KartState } | null {
  const [p, k] = [fighterById(world, t.owner)?.kart, fighterById(world, t.target)?.kart];
  if (!p || !k) return null;
  const [x, y, z] = [k.x - p.x, k.y - p.y, k.z - p.z];
  const d = Math.hypot(x, y, z);
  const stretch = d - cableLength(t, world.tick);
  if (stretch <= 0 || d < 1e-6) return null;
  const away = ((k.vx - p.vx) * x + (k.vy - p.vy) * y + (k.vz - p.vz) * z) / d;
  const wanted = Math.min(T.drawSpeed, stretch * T.draw);
  const a = clamp((wanted + away) * T.stiffness, world.tick - t.at < SETTLE ? -T.brake : 0, T.pull);
  return { a, dx: x / d, dz: z / d, target: k };
}

/** How tight the cable is, from 0 to 1. */
export const tension = (world: World, t: Tow): number => Math.max(0, pullOf(world, t)?.a ?? 0) / T.pull;

export interface Launch { vx: number; vy: number; vz: number; /** Across, in m/s. */ speed: number; /** 0 for a kart that just hangs there, 1 for a full swing. */ swing: number }

/**
 * The throw, if it came now. It goes the way the kart swings round the towing one, plus some of that one's own motion.
 * Without much of a swing the towing kart's nose decides, so a throw from standing still goes where it points.
 */
export function launchOf(arena: Arena, owner: KartState, target: KartState): Launch {
  const F = T.fling;
  const [x, z] = [target.x - owner.x, target.z - owner.z];
  const d = Math.hypot(x, z);
  const [nose, side] = [Math.sin(owner.yaw), Math.cos(owner.yaw)];
  // Along the circle, one way or the other.
  const [tx, tz] = d > 1e-3 ? [z / d, -x / d] : [0, 0];
  const round = (target.vx - owner.vx) * tx + (target.vz - owner.vz) * tz;
  const pace = Math.abs(round);
  const weak = 1 - smoothstep(F.weak, F.strong, pace);
  let vx = tx * round * (1 - weak) + owner.vx * F.momentum + nose * F.nose * weak;
  let vz = tz * round * (1 - weak) + owner.vz * F.momentum + side * F.nose * weak;
  let n = Math.hypot(vx, vz);
  if (n < 1e-3) [vx, vz, n] = [nose, side, 1];
  const swing = clamp(pace / F.fullSwing, 0, 1);
  const carried = Math.max(0, (owner.vx * vx + owner.vz * vz) / n) * F.momentum;
  const speed = Math.min(F.fast, MAX_KNOCK_SPEED, lerp(F.slow, F.fast, swing) + carried);
  vx *= speed / n;
  vz *= speed / n;
  // Up a ramp, on top of what the ramp itself rises by.
  const vy = Math.max(0, target.air ? target.vy : slopeAt(arena, target.x, target.y, target.z) * vx) + F.up;
  return { vx, vy, vz, speed, swing };
}

function launch(k: KartState, { vx, vy, vz }: Launch) {
  Object.assign(k, { vx, vy, vz });
  k.grip = Math.min(k.grip, COMBAT.knockGrip);
  cancelDrift(k);
  if (!k.air) takeOff(k);
}

const ev = createEvents();
const flight = new Float64Array(WINDOW * 3);
export interface FlingEnd { launch: Launch; end: 'landed' | 'solid' | 'spent'; seconds: number }
/**
 * Where a throw would take the kart now if its driver did nothing, up to where it stops counting. Fills `path` with points
 * spread evenly over that time, and changes nothing else. Null when either kart is gone.
 */
export function flingPath(world: World, t: Tow, path: { x: number; y: number; z: number }[]): FlingEnd | null {
  const [p, target] = [fighterById(world, t.owner)?.kart, fighterById(world, t.target)];
  if (!p || !target) return null;
  const from = target.kart;
  const l = launchOf(world.arena, p, from);
  const k = { ...from };
  launch(k, l);
  let n = 0;
  let end: FlingEnd['end'] = 'spent';
  const keep = () => {
    flight.set([k.x, k.y, k.z], n * 3);
    n++;
  };
  keep();
  while (n < WINDOW && end === 'spent') {
    // `n` is also how many ticks from now this one is.
    driveKart(k, NO_INPUT, world.arena, SIM.dt, ev, undefined, false, false, gravityAt(world, target, world.tick + n));
    keep();
    if (ev.impact > CRASH) end = 'solid';
    else if (ev.landed) end = 'landed';
  }
  path.forEach((to, i) => {
    const at = path.length > 1 ? (i / (path.length - 1)) * (n - 1) : 0;
    const [low, high] = [Math.floor(at) * 3, Math.ceil(at) * 3];
    const share = at - Math.floor(at);
    to.x = lerp(flight[low], flight[high], share);
    to.y = lerp(flight[low + 1], flight[high + 1], share);
    to.z = lerp(flight[low + 2], flight[high + 2], share);
  });
  return { launch: l, end, seconds: (n - 1) / SIM.tickRate };
}

// One tick, in the order these are called

/** Pulls every kart on a tight cable, before it drives. The driver keeps all of their controls. */
export function pullTows(world: World) {
  for (const t of world.tows) {
    const p = world.tick < t.until && pullOf(world, t);
    if (!p) continue;
    const { target: k, a, dx, dz } = p;
    const before = Math.hypot(k.vx, k.vz);
    k.vx -= dx * a * SIM.dt;
    k.vz -= dz * a * SIM.dt;
    // Only what the cable adds is held back, never a boost of their own.
    const over = Math.hypot(k.vx, k.vz) / Math.max(T.topSpeed, before);
    if (over > 1) {
      k.vx /= over;
      k.vz /= over;
    }
    if (a > 0) k.grip = Math.min(k.grip, T.grip);
  }
}

/** Whether this kart may be dragged faster than it could drive, whichever way it faces. */
export const isTowed = (world: World, f: Fighter): boolean => world.tows.some((t) => t.target === f.id);

/**
 * Lets thrown karts hit the first rival in their way, once. Runs before anyone is pushed apart. Everything is judged from
 * where the karts were and where they went, so the order they are listed in does not matter.
 */
export function stepFlings(world: World, from: ReadonlyMap<number, Start>) {
  for (const f of world.fighters) {
    const s = f.flung;
    if (!s) continue;
    if (!f.alive || world.tick >= s.until) {
      f.flung = null;
      continue;
    }
    const p = from.get(f.id);
    let first: { o: Fighter; t: number; speed: number } | null = null;
    for (const o of world.fighters) {
      const q = from.get(o.id);
      if (!p || !q || o === f || !o.alive || o.id === s.by || allied(world, o, s.by)) continue;
      const [x, y, z] = [q.x - p.x, q.y - p.y, q.z - p.z];
      const [ex, ey, ez] = [o.kart.x - f.kart.x - x, o.kart.y - f.kart.y - y, o.kart.z - f.kart.z - z];
      const t = sweepCircle(x, z, ex, ez, REACH);
      if (t < 0 || !sameLevel(y + ey * t, 0)) continue;
      const [rx, rz] = [x + ex * t, z + ez * t];
      const speed = -(rx * ex + rz * ez) / (Math.hypot(rx, rz) || 1) / SIM.dt;
      // Side by side at the start, and leaving, is no hit.
      if (speed <= 0 || !exposed(world.arena, f.kart.x, f.kart.y + COMBAT.bodyHeight, f.kart.z, o)) continue;
      if (!first || moment(t) < moment(first.t) || (moment(t) === moment(first.t) && o.id < first.o.id)) first = { o, t, speed };
    }
    if (first) {
      const { o, speed } = first;
      const { damage, selfDamage } = T.fling;
      f.flung = null;
      world.events.push({
        type: 'towHit', tow: s.tow, fighter: s.by, thrown: f.id, target: o.id, speed,
        x: (f.kart.x + o.kart.x) / 2, y: (f.kart.y + o.kart.y) / 2, z: (f.kart.z + o.kart.z) / 2,
      });
      hurt(world, o, s.by, 'tow', damage, f.kart.x, f.kart.z);
      hurt(world, f, s.by, 'tow', selfDamage, o.kart.x, o.kart.z);
      // The same crash does not also pay for a ram.
      barRam(world, f, o);
    } else if (f.contact.landed || f.contact.impact > CRASH) f.flung = null;
  }
}

/** Throws asked for on this tick, by cable. */
const asked = new Set<number>();

/** Ends cables that are due or broken, before anyone may fire. In a browser only time does that: the rest is for the server to say. */
export function checkTows(world: World, authority: boolean) {
  asked.clear();
  for (const t of world.tows) {
    const [a, b] = [fighterById(world, t.owner), fighterById(world, t.target)];
    if (!a?.alive || !b?.alive || a.weapon !== 'tow' || a.ammo) {
      endTow(world, t, 'lost');
      continue;
    }
    if (world.tick >= t.until) {
      endTow(world, t, 'timeout');
      continue;
    }
    if (!authority) continue;
    const [p, k] = [a.kart, b.kart];
    if (Math.hypot(k.x - p.x, k.y - p.y, k.z - p.z) > T.snap) endTow(world, t, 'stretched');
    else if (!exposed(world.arena, p.x, p.y + COMBAT.bodyHeight, p.z, b)) endTow(world, t, 'cut');
  }
}

/** The owner wants to throw. It happens once everyone has fired, if the cable is still there. */
export const askFling = (t: Tow) => void asked.add(t.id);

export function throwAsked(world: World) {
  if (!asked.size) return;
  // All worked out first, so no throw changes another.
  const due = world.tows.filter((t) => asked.has(t.id)).map((t) => ({ t, l: launchOf(world.arena, fighterById(world, t.owner)!.kart, fighterById(world, t.target)!.kart) }));
  for (const { t, l } of due) {
    const { target } = unhook(world, t);
    const k = target!.kart;
    stopSlam(world, target!, 'thrown');
    launch(k, l);
    target!.flung = { tow: t.id, by: t.owner, until: world.tick + WINDOW };
    world.events.push({ type: 'towFling', tow: t.id, fighter: t.owner, target: t.target, x: k.x, y: k.y, z: k.z, vx: l.vx, vy: l.vy, vz: l.vz });
  }
  asked.clear();
}

/** Fires the hook. Right up against something it goes nowhere. */
export function fireHook(world: World, f: Fighter, id: number) {
  const [nx, ny, nz] = noseOf(f.kart);
  const { x, z } = f.kart;
  const y = f.kart.y + ROCKET.height;
  const blocked = sweepCover(world.arena, x, y, z, nx * T.muzzle, ny * T.muzzle, nz * T.muzzle, T.radius, hit);
  const out = T.muzzle * hit.t;
  const p: Projectile = { id, kind: 'hook', owner: f.id, age: 0, x: x + nx * out, y: y + ny * out, z: z + nz * out, vx: nx * T.speed, vy: ny * T.speed, vz: nz * T.speed, launch: T.speed };
  if (blocked) miss(world, p, 'solid');
  else world.projectiles.push(p);
}

export const hookOf = (world: World, f: Fighter) => world.projectiles.find((p) => p.kind === 'hook' && p.owner === f.id);

function miss(world: World, p: Projectile, reason: TowMiss, target = 0) {
  world.events.push({ type: 'towMiss', shot: p.id, fighter: p.owner, target, reason, x: p.x, y: p.y, z: p.z });
}

/** What a hook meets this tick, as shares of it. `solid` also covers the ground. */
function flyHook(world: World, p: Projectile) {
  const { arena } = world;
  const { dt } = SIM;
  if (!p.vy) p.y = hug(arena, p.x, p.y, p.z, ROCKET.height);
  const [ex, ey, ez] = [p.vx * dt, p.vy * dt, p.vz * dt];
  let solid = sweepCover(arena, p.x, p.y, p.z, ex, ey, ez, T.radius, hit);
  let end = hit.t;
  if (ey) {
    const over = (t: number) => p.y + ey * t - T.radius - floorAt(arena, p.x + ex * t, p.y, p.z + ez * t);
    if (over(end) < 0) {
      const [a, b] = [Math.max(0, over(0)), over(end)];
      end *= a / (a - b);
      solid = true;
    }
    if (arena.relief && inRamp(arena.relief, p.x, p.y, p.z, p.x + ex * end, p.y + ey * end, p.z + ez * end)) [solid, end] = [true, 0];
  }
  const left = T.range / (T.speed * dt) - p.age;
  const spent = left <= end;
  if (spent) [solid, end] = [false, left];
  return { p, solid, spent, end, met: meetKarts(world, p, COMBAT.hitRadius, end)[0] };
}

/** Two impacts closer than this share of a tick are the same moment. Rounding must not decide who wins. */
const moment = (t: number) => Math.round(t * 1e6);

/** Moves all hooks and latches them. The earliest to arrive wins, then the lower id, so two that reach for each other agree on it. */
export function stepHooks(world: World, authority: boolean) {
  const hooks = world.projectiles.filter((p) => p.kind === 'hook');
  if (!hooks.length) return;
  const gone = new Set<Projectile>();
  const flights = hooks.map((p) => {
    // Its owner is out, or has something else in hand.
    const owner = fighterById(world, p.owner);
    if (p.swatted || !owner?.alive || owner.weapon !== 'tow' || owner.ammo) {
      gone.add(p);
      miss(world, p, p.swatted ? 'swatted' : 'expired');
      return null;
    }
    return flyHook(world, p);
  }).filter((h) => h !== null).sort((a, b) => moment(a.met?.t ?? a.end) - moment(b.met?.t ?? b.end) || a.p.id - b.p.id);

  for (const { p, solid, spent, end, met } of flights) {
    const share = (met ? met.t : end) * SIM.dt;
    p.x += p.vx * share;
    p.y += p.vy * share;
    p.z += p.vz * share;
    if (!met) {
      p.age++;
      if (!solid && !spent) continue;
      gone.add(p);
      miss(world, p, solid ? 'solid' : 'expired');
      continue;
    }
    // A browser leaves it hanging on the kart until the server has answered.
    if (!authority) continue;
    gone.add(p);
    if (isDouble(met.fighter)) {
      if (met.fighter.tow) miss(world, p, 'busy');
      else hookDouble(world, p, met.fighter);
      continue;
    }
    const f = met.fighter as Fighter;
    const [owner, busy] = [fighterById(world, p.owner)!, (o: Fighter) => !!towOf(world, o)];
    if (f.shield || f.protection) miss(world, p, 'blocked', f.id);
    else if (busy(f) || busy(owner)) miss(world, p, 'busy', f.id);
    else if (f.towRest) miss(world, p, 'immune', f.id);
    else latch(world, p, owner, f);
  }
  world.projectiles = world.projectiles.filter((p) => !gone.has(p));
}

function latch(world: World, p: Projectile, owner: Fighter, target: Fighter) {
  const [a, b] = [owner.kart, target.kart];
  const until = world.tick + DURATION;
  world.tows.push({ id: p.id, owner: owner.id, target: target.id, at: world.tick, until, from: Math.fround(Math.max(T.length, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z))) });
  world.events.push({ type: 'towLatch', tow: p.id, fighter: owner.id, target: target.id, until, x: p.x, y: p.y, z: p.z });
}

/** Whether a hook would take hold of this kart now, as far as anyone can see. */
export const canHook = (world: World, f: Fighter): boolean => f.alive && !f.shield && !f.protection && !f.towRest && !towOf(world, f);
/** Nothing solid between two karts for a cable to catch on. */
export const cableClear = (arena: Arena, a: KartState, b: KartState): boolean =>
  clearLine(arena, a.x, a.y + COMBAT.bodyHeight, a.z, b.x, b.y + COMBAT.bodyHeight, b.z);
