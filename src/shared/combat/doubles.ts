import { navOf } from '../bots/nav';
import { segmentHitsBox } from '../collision';
import { noseOf } from '../flight';
import { canJump, endFlip } from '../jump';
import { createEvents, forwardSpeed, NO_INPUT, type KartInput, type KartState } from '../kart';
import type { Solid } from '../map';
import { clamp, wrapAngle } from '../math';
import { driveKart, fitsAt, floorAt, inRamp, RELIEF, sameLevel } from '../relief';
import { BOOST, HANDLING, SIM } from '../tuning';
import { isHidden } from './cloak';
import { COMBAT, DECOYS as D, GRENADE, LANDMINE, PICKUPS, ROCKET, RUKO, TOW, UTHA, ticks } from './config';
import { allied, fighterById } from './damage';
import { roll } from './dice';
import { liftOf, ownLift } from './lift';
import type { Start } from './parcels';
import { carriedBy } from './parcels';
import { flyGrenade, flyRocket } from './projectiles';
import { popDouble, splitOf } from './split';
import { clearLine, meetsBody } from './sweep';
import { towOf } from './tow';
import type { CombatInput, Double, Fake, Fighter, Mind, Parcel, Projectile, Split, SwapOrder, SwapRefusal, World } from './types';
import { ROCKET_LIFE } from './weapons/rocket';
import { throwGrenade } from './weapons/grenade';
import { announce } from './weapons/weapon';

export { splitLeft, splitOf } from './split';

const DURATION = ticks(D.duration);
const RETRY = ticks(D.retry);
const FUSE = ticks(GRENADE.fuse);
const GAP = ticks(D.gap);
const TOWED = ticks(D.tow);
const REACH = HANDLING.radius * 2;
/** Deepest inside something solid that still counts as touching it. */
const TOUCH = 0.12;

// Coming out

/** Presses on this tick, settled together once everyone has fired. */
const asked = new Set<number>();
export const askSplit = (f: Fighter) => void asked.add(f.id);

/** Where they are looked for, from the way the kart faces: beside it first, and in front and behind only when there is no room. */
const SIDES = [Math.PI / 2, -Math.PI / 2, 2.4, -2.4, 0.8, -0.8, Math.PI, 0];
/** Which way each of them turns as it comes out, by its role. */
const TURNS = [0.35, -0.6, 1];

/** Room for one more next to this kart: on the same ground or in the same air, with nothing solid in between and nobody there. */
function findRoom(world: World, f: Fighter, n: number): { x: number; y: number; z: number } | null {
  const { arena } = world;
  const k = f.kart;
  const others = [...world.fighters.filter((o) => o.alive).map((o) => o.kart), ...world.splits.flatMap((s) => s.doubles.map((d) => d.kart))];
  const y0 = k.y + COMBAT.bodyHeight;
  for (const far of D.reach) for (let i = 0; i < SIDES.length; i++) {
    const a = k.yaw + SIDES[(i + n) % SIDES.length];
    const [x, z] = [k.x + Math.sin(a) * far, k.z + Math.cos(a) * far];
    let { y } = k;
    if (!k.air) {
      y = floorAt(arena, x, k.y + RELIEF.step, z);
      // On top of a crate, or at an edge, there may be nothing beside it.
      if (k.y > RELIEF.step && y < k.y - RELIEF.step * 2) continue;
      if (Math.abs(y - k.y) > RELIEF.step * 2) continue;
    }
    if (others.some((o) => sameLevel(o.y, y) && Math.hypot(o.x - x, o.z - z) < D.apart)) continue;
    if (!fitsAt({ ...k, x, y, z }, arena) || !clearLine(arena, k.x, y0, k.z, x, y + COMBAT.bodyHeight, z)) continue;
    return { x, y, z };
  }
  return null;
}

/** Lets out those that have room. The rest follow from wherever the kart is by then, and get no more time for it. */
function emerge(world: World, s: Split, f: Fighter, first: boolean) {
  s.waiting = s.waiting.filter((w) => {
    const at = findRoom(world, f, w.role);
    if (!at) return true;
    const k: KartState = { ...f.kart, ...at, drift: 0, driftGap: 0, burst: 0, autoLevel: 1, spoilt: 1 };
    endFlip(k);
    const turn = TURNS[w.role] * (roll(world) < 0.5 ? 1 : -1);
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    k.yaw = wrapAngle(k.yaw + turn);
    [k.vx, k.vz] = [k.vx * c + k.vz * n, k.vz * c - k.vx * n];
    const { tick } = world;
    const mind: Mind = {
      thinkAt: 0, place: -1, to: null, chosenAt: 0, still: 0, backing: 0, shots: 0, fireAt: 0,
      jumpAt: tick + ticks(0.6 + roll(world) * 1.8), jumps: 0, slideAt: tick + ticks(0.8 + roll(world) * 2), armAt: tick + ticks(0.6 + w.role * 0.9 + roll(world)),
    };
    s.doubles.push({ id: w.id, owner: f.id, slot: w.slot, role: w.role, alive: true, kart: k, hp: f.hp, weapon: null, input: { ...NO_INPUT }, lifted: liftOf(world, f)?.id ?? 0, tow: null, mind });
    if (!first) world.events.push({ type: 'doubleIn', use: s.id, double: w.id, fighter: f.id, ...at });
    return false;
  });
}

/** Sends out the doubles asked for on this tick, the lower id first. */
export function splitAsked(world: World) {
  if (!asked.size) return;
  for (const id of [...asked].sort((a, b) => a - b)) {
    const f = fighterById(world, id);
    if (!f?.alive || f.weapon !== 'decoys' || !f.ammo || splitOf(world, f)) continue;
    // The real one is in none of the four in particular.
    const slots = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(roll(world) * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    const s: Split = {
      id: world.nextId, owner: id, until: world.tick + DURATION, slot: slots[3], swapped: false, doubles: [],
      waiting: Array.from({ length: D.count }, (_, i) => ({ id: world.nextId + 1 + i, slot: slots[i], role: i })),
    };
    world.nextId += 1 + D.count;
    announce(world, f);
    const { x, y, z } = f.kart;
    world.events.push({ type: 'fire', fighter: id, weapon: 'decoys', shot: s.id });
    world.events.push({ type: 'split', use: s.id, fighter: id, until: s.until, x, y, z });
    f.protection = 0;
    f.ammo = 0;
    world.splits.push(s);
    emerge(world, s, f, true);
  }
  asked.clear();
}

// Changing places

/** Planks, walls, and whatever else stands taller than `DECOYS.over`. A crate, a barrier or a rail can be hopped, and does not count. */
const seals = (s: Solid) => s.kind === 'slab' || s.kind === 'wall' || s.height - (s.base ?? 0) > D.over;

/** Why this driver cannot change places with this double right now, or null when they can. */
function refusal(world: World, f: Fighter, d: Double | undefined): SwapRefusal | null {
  if (!d?.alive || d.tow) return 'gone';
  if (towOf(world, f) || f.flung) return 'tethered';
  if (ownLift(world, f)?.slam) return 'diving';
  const { arena } = world;
  const [a, b] = [f.kart, d.kart];
  if (!fitsAt(b, arena, TOUCH)) return 'blocked';
  const line = [a.x, a.y + COMBAT.bodyHeight, a.z, b.x, b.y + COMBAT.bodyHeight, b.z] as const;
  if ((arena.relief && inRamp(arena.relief, ...line)) || arena.solids.some((s) => seals(s) && segmentHitsBox(...line, s, 0))) return 'sealed';
  if (world.fighters.some((o) => o !== f && o.alive && sameLevel(o.kart.y, b.y) && Math.hypot(o.kart.x - b.x, o.kart.z - b.z) < D.clear)) return 'occupied';
  // Nobody is sent onto a mine.
  if (world.mines.some((m) => sameLevel(m.y, b.y) && Math.hypot(m.x - b.x, m.z - b.z) < LANDMINE.triggerRadius)) return 'blocked';
  return null;
}

/** The double nearest to where the nose points, and why it could not be taken, for its driver only. Null once the swap is used, or with nobody left. */
export function swapTarget(world: World, f: Fighter): { double: Double; reason: SwapRefusal | null } | null {
  const s = f.alive ? splitOf(world, f) : undefined;
  if (!s || s.swapped) return null;
  const [nx, ny, nz] = noseOf(f.kart.air ? f.kart : { ...f.kart, pitch: 0 });
  let best: Double | undefined;
  let most = -Infinity;
  for (const d of s.doubles) {
    const [x, y, z] = [d.kart.x - f.kart.x, d.kart.y - f.kart.y, d.kart.z - f.kart.z];
    const along = (x * nx + y * ny + z * nz) / (Math.hypot(x, y, z) || 1);
    if (along > most) [most, best] = [along, d];
  }
  return best ? { double: best, reason: refusal(world, f, best) } : null;
}

/** What to send to change places with the double that is marked now. */
export function swapOrder(world: World, f: Fighter): SwapOrder | null {
  const at = swapTarget(world, f);
  return at && { token: splitOf(world, f)!.id, target: at.double.id };
}

/** Everything about where a kart is and how it moves. All that is not listed here stays with its driver. */
const MOTION = ['x', 'y', 'z', 'yaw', 'vx', 'vy', 'vz', 'yawRate', 'steer', 'grip', 'air', 'airTime', 'fromX', 'fromZ', 'pitch', 'roll', 'pitchRate', 'rollRate', 'dive'] as const satisfies readonly (keyof KartState)[];

function exchange(s: Split, f: Fighter, d: Double) {
  const [a, b] = [f.kart, d.kart];
  const flew = a.air;
  for (const k of [a, b]) {
    endFlip(k);
    k.drift = k.driftGap = 0;
  }
  for (const key of MOTION) [a[key], b[key]] = [b[key], a[key]];
  [s.slot, d.slot] = [d.slot, s.slot];
  for (const k of [a, b]) {
    // No tricks out of a swap.
    k.spoilt = k.air ? 1 : 0;
    k.spunPitch = k.spunRoll = k.fronts = k.backs = k.rolls = 0;
    const over = Math.hypot(k.vx, k.vz) / (k.boosting ? BOOST.topSpeed : HANDLING.topSpeed);
    if (over > 1) {
      k.vx /= over;
      k.vz /= over;
    }
  }
  // Wheels on the ground count as landed. In the air it has whatever was left before.
  if (flew && !a.air) a.airActions = 1;
}

/**
 * Settles the swaps asked for on this tick, from where everyone stood after the last. An order for another cast, or after the swap
 * was used, is an echo and does nothing. One for a double that has gone is refused, and never becomes one for another.
 */
export function stepSwaps(world: World, inputs: ReadonlyMap<number, CombatInput>) {
  for (const s of world.splits) {
    const o = inputs.get(s.owner)?.swap;
    const f = fighterById(world, s.owner);
    if (!o || !f?.alive || o.token !== s.id || s.swapped || o.target <= s.id || o.target > s.id + D.count) continue;
    const d = s.doubles.find((one) => one.id === o.target);
    const reason = refusal(world, f, d);
    if (reason) {
      world.events.push({ type: 'swapDenied', use: s.id, fighter: f.id, double: o.target, reason });
      continue;
    }
    exchange(s, f, d!);
    s.swapped = true;
    const { x, y, z } = f.kart;
    world.events.push({ type: 'swap', use: s.id, fighter: f.id, double: d!.id, x, y, z });
  }
}

// Driving

const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(b.x - a.x, b.z - a.z);

/** The nearest rival of its driver that anyone could see. */
function foeOf(world: World, d: Double): Fighter | null {
  let best: Fighter | null = null;
  for (const o of world.fighters) {
    if (o.id === d.owner || !o.alive || isHidden(world, o) || allied(world, o, d.owner)) continue;
    if (!best || near(d.kart, o.kart) < near(d.kart, best.kart)) best = o;
  }
  return best;
}

/** Chooses where to go next. Each kind has a way of its own, so no two of them follow one another. */
function plan(world: World, d: Double, m: Mind) {
  const { arena, tick } = world;
  const nav = navOf(arena.map);
  const k = d.kart;
  const here = nav.near(k.x, k.y, k.z);
  const foe = foeOf(world, d);
  m.to = null;
  if (d.role === 0 && foe && sameLevel(foe.kart.y, k.y) && near(k, foe.kart) > 5 && nav.straight(k.x, k.y, k.z, foe.kart.x, foe.kart.z)) {
    m.to = [foe.kart.x, foe.kart.z];
    return;
  }
  const places = [...arena.pickups, ...arena.pads];
  if (!places.length || here < 0) return;
  const arrived = m.place >= 0 && near(k, places[m.place]) < 3;
  if (m.place < 0 || arrived || tick > m.chosenAt + ticks(3.5)) {
    const old = m.place;
    let least = Infinity;
    places.forEach((p, i) => {
      const far = nav.route(p.x, p.y ?? 0, p.z)[here];
      if (i === old || !Number.isFinite(far) || far < 4) return;
      const cost = (d.role === 0 && foe ? near(p, foe.kart) * 1.5 + far * 0.3 : d.role === 2 && foe ? far * 0.4 - near(p, foe.kart) : far) + roll(world) * 14;
      if (cost < least) [least, m.place] = [cost, i];
    });
    m.chosenAt = tick;
  }
  if (m.place < 0) return;
  const p = places[m.place];
  m.to = nav.ahead(here, nav.route(p.x, p.y ?? 0, p.z), 14) ?? [p.x, p.z];
}

/** The keys one of them presses on this tick. Only whole keys, as a person's. */
function think(world: World, d: Double): KartInput {
  const m = d.mind!;
  const { tick } = world;
  const k = d.kart;
  if (tick >= m.thinkAt) {
    m.thinkAt = tick + ticks(0.16 + roll(world) * 0.16);
    plan(world, d, m);
  }
  // The driving keys would tip its nose.
  if (k.air) return { ...NO_INPUT };
  const speed = forwardSpeed(k);
  m.still = !m.backing && Math.abs(speed) < 1 ? m.still + 1 : 0;
  if (m.still > ticks(0.4)) m.backing = ticks(0.5);
  const sway = Math.sin(tick * (0.03 + d.role * 0.011) + d.id * 2.4) * (d.role === 2 ? 0.35 : 0.14);
  const error = wrapAngle((m.to ? Math.atan2(m.to[0] - k.x, m.to[1] - k.z) - k.yaw : 0) + sway);
  const turn = Math.abs(error);
  const steer = turn < 0.07 ? 0 : -Math.sign(error);
  if (m.backing > 0) {
    m.backing--;
    return { ...NO_INPUT, brake: true, steer: -steer };
  }
  const input: KartInput = { ...NO_INPUT, throttle: turn < 1.3 || speed < 7, brake: turn >= 1.3 && speed > 11, steer };
  const lively = d.role === 2 ? 1 : 2.2;
  if (tick >= m.slideAt) {
    input.handbrake = turn > 0.3 && speed > 12;
    if (tick > m.slideAt + ticks(0.5)) m.slideAt = tick + ticks((1 + roll(world) * 2) * lively);
  }
  input.boost = !input.handbrake && turn < 0.12 && speed > 14 && k.fuel > 35;
  if (tick >= m.jumpAt && speed > 9 && canJump(k)) {
    input.jump = !k.jumpHeld;
    m.jumpAt = tick + ticks((1.1 + roll(world) * 1.6) * lively);
  }
  return input;
}

/** What it shows of an item. Nothing of this is real: the crate stays, and the shot is a `Fake`. */
function pretend(world: World, d: Double) {
  const m = d.mind!;
  const { tick, arena } = world;
  const k = d.kart;
  if (!d.weapon) {
    if (m.shots >= D.shots) return;
    const crate = world.pickups.find((p) => !p.wait && sameLevel(p.y, k.y) && near(p, k) < PICKUPS.radius);
    if (!crate && tick < m.armAt) return;
    d.weapon = roll(world) < 0.6 ? 'rocket' : 'grenade';
    m.fireAt = tick + ticks(0.4 + roll(world) * 0.5);
    if (crate) world.events.push({ type: 'fakePickup', double: d.id, fighter: d.owner, weapon: d.weapon, x: crate.x, y: crate.y, z: crate.z });
    return;
  }
  if (tick < m.fireAt || k.air) return;
  const foe = foeOf(world, d);
  if (!foe) return;
  const far = near(k, foe.kart);
  const off = Math.abs(wrapAngle(Math.atan2(foe.kart.x - k.x, foe.kart.z - k.z) - k.yaw));
  // Sooner or later it lets go of it anyway, like anyone who has had enough.
  const tired = tick > m.fireAt + ticks(1.8);
  const good = off < 0.16 && far > 7 && far < (d.weapon === 'rocket' ? 36 : 20) && sameLevel(foe.kart.y, k.y);
  if (!good && !(tired && off < 1)) return;
  const id = world.nextId++;
  const [fx, fz] = [Math.sin(k.yaw), Math.cos(k.yaw)];
  let shot: Fake;
  if (d.weapon === 'grenade') {
    const { x, y, z, vx, vy, vz } = throwGrenade(d, id);
    shot = { id, owner: d.owner, kind: 'grenade', x, y, z, vx, vy, vz, age: 0 };
  } else shot = { id, owner: d.owner, kind: 'rocket', x: k.x + fx * ROCKET.muzzle, y: k.y + ROCKET.height, z: k.z + fz * ROCKET.muzzle, vx: fx * ROCKET.speed, vy: 0, vz: fz * ROCKET.speed, age: 0 };
  // Right up against something it waits for a better moment.
  if (!clearLine(arena, k.x, shot.y, k.z, shot.x, shot.y, shot.z)) {
    world.nextId--;
    return;
  }
  world.fakes.push(shot);
  world.events.push({ type: 'fakeFire', shot: id, double: d.id, fighter: d.owner, weapon: d.weapon, x: shot.x, y: shot.y, z: shot.z });
  d.weapon = null;
  m.shots++;
  m.armAt = tick + GAP;
}

/** Draws in one that is on a hook. Nothing pulls back at the other end. */
function reel(world: World, d: Double) {
  const by = fighterById(world, d.tow!.by);
  if (!by?.alive) {
    d.tow = null;
    return;
  }
  const k = d.kart;
  const [x, z] = [by.kart.x - k.x, by.kart.z - k.z];
  const far = Math.hypot(x, z);
  const speed = clamp((far - TOW.length) * TOW.draw, 0, TOW.drawSpeed);
  if (!speed) return;
  k.vx += (by.kart.vx + (x / far) * speed - k.vx) * 0.2;
  k.vz += (by.kart.vz + (z / far) * speed - k.vz) * 0.2;
  k.grip = Math.min(k.grip, TOW.grip);
}

const contact = createEvents();

/** Moves every double. Only with `authority` do they think and more of them come out. A browser holds the keys they last had. */
export function driveDoubles(world: World, from: Map<number, Start>, authority: boolean) {
  for (const s of world.splits) {
    const owner = fighterById(world, s.owner);
    if (authority && s.waiting.length && owner?.alive && (s.until - world.tick) % RETRY === 0) emerge(world, s, owner, false);
    for (const d of s.doubles) {
      const k = d.kart;
      if (authority && d.tow && world.tick >= d.tow.until) {
        popDouble(world, d, d.tow.by, 'tow', 'tow');
        continue;
      }
      from.set(d.id, { x: k.x, y: k.y, z: k.z });
      if (d.tow) reel(world, d);
      if (authority && d.mind) d.input = think(world, d);
      driveKart(k, d.input, world.arena, SIM.dt, contact, undefined, false, !!d.tow, liftedBy(world, d) ? RELIEF.gravity * UTHA.gravity : RELIEF.gravity);
      if (authority && d.mind) pretend(world, d);
    }
  }
  if (world.splits.length) makeWay(world);
}

const liftedBy = (world: World, d: Double) => d.lifted > 0 && world.lifts.some((l) => l.id === d.lifted && world.tick < l.until);

/** Doubles ease out of the way of karts and of each other. Nobody real is ever moved by one. */
function makeWay(world: World) {
  const all = world.splits.flatMap((s) => s.doubles);
  const most = D.yield * SIM.dt;
  const aside = (k: KartState, o: KartState, share: number) => {
    const [x, z] = [k.x - o.x, k.z - o.z];
    const d = Math.hypot(x, z);
    if (d >= REACH || !sameLevel(k.y, o.y)) return;
    const [ux, uz] = d > 1e-3 ? [x / d, z / d] : [Math.cos(o.yaw), -Math.sin(o.yaw)];
    const step = Math.min(most, REACH - d) * share;
    k.x += ux * step;
    k.z += uz * step;
  };
  all.forEach((d, i) => {
    for (const f of world.fighters) if (f.alive) aside(d.kart, f.kart, 1);
    for (let j = i + 1; j < all.length; j++) {
      aside(d.kart, all[j].kart, 0.5);
      aside(all[j].kart, d.kart, 0.5);
    }
  });
}

/** Every double that has to show its driver's parcel. */
export const fakeParcels = (world: World): { double: Double; parcel: Parcel }[] => world.splits.flatMap((s) => {
  const parcel = carriedBy(world, s.owner);
  return parcel ? s.doubles.map((double) => ({ double, parcel })) : [];
});

/** A hook has met one. */
export function hookDouble(world: World, p: Projectile, d: Double) {
  d.tow = { by: p.owner, until: world.tick + TOWED };
  world.events.push({ type: 'mockTow', tow: p.id, fighter: p.owner, double: d.id, until: d.tow.until, x: p.x, y: p.y, z: p.z });
}

// Fake shots

/** Flies them like the real ones, up to the first thing in the way. Nobody is hurt, pushed or paid. */
export function stepFakes(world: World, authority: boolean) {
  if (!world.fakes.length) return;
  world.fakes = world.fakes.filter((s) => {
    const p = s as unknown as Projectile;
    const end = (reason: 'burst' | 'ruko') => {
      if (authority) world.events.push({ type: 'fakeEnd', shot: s.id, fighter: s.owner, weapon: s.kind, reason, x: s.x, y: s.y, z: s.z });
      return false;
    };
    if (s.kind === 'grenade') flyGrenade(world.arena, p);
    else {
      const { blocked, end: limit, go } = flyRocket(world.arena, p);
      let first = limit;
      let met = false;
      for (const f of world.fighters) {
        const t = f.alive && f.id !== s.owner ? meetsBody(p, f.kart, COMBAT.hitRadius) : -1;
        if (t >= 0 && t <= first) [first, met] = [t, true];
      }
      go(first);
      if (met || blocked) return end('burst');
    }
    s.age++;
    if (world.fighters.some((f) => f.alive && f.ruko && f.id !== s.owner && Math.hypot(f.kart.x - s.x, f.kart.y + COMBAT.bodyHeight - s.y, f.kart.z - s.z) < RUKO.radius)) return end('ruko');
    return s.age < (s.kind === 'rocket' ? ROCKET_LIFE : FUSE) || end('burst');
  });
}
