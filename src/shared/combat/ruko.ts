import { noseOf } from '../flight';
import { floorAt, groundBelow } from '../relief';
import { SIM } from '../tuning';
import { flyBomb } from './airstrike';
import { bodies } from './bodies';
import { AIRSTRIKE, COMBAT, CONTROL, GRENADE, ROCKET, RUKO as K, ticks } from './config';
import { allied, explode } from './damage';
import { flyRocket } from './projectiles';
import { createHit, exposed, meetKarts, meetsBody, meetsFalling, sweepCover } from './sweep';
import type { Fighter, HeldKind, HeldShot, Projectile, World } from './types';
import { throwGrenade } from './weapons/grenade';

const hit = createHit();
export const DURATION = ticks(K.duration);
/** Ticks of a press that let everything go. */
export const HOLD = ticks(K.hold);
/** `Ruko.held` of a long press that found nothing to let go. It has to be let go first. */
export const SPENT = 255;

const LIFE: Record<HeldKind, number> = { rocket: ticks(ROCKET.life), grenade: ticks(GRENADE.fuse), controlUday: ticks(CONTROL.life), bomb: ticks(AIRSTRIKE.turnedLife) };
/** A grenade this near to what is under it rolls or lies there, and is no longer in the air. */
const RESTING = 0.1;

// Asking

/** Seconds until it lets everything go by itself, or 0 when it is off. Call between ticks. */
export const rukoLeft = (world: World, f: Fighter): number => (f.ruko ? Math.max(0, f.ruko.until - world.tick) / SIM.tickRate : 0);
/** How far the press is from a volley, from 0 to 1. */
export const volleyShare = (f: Fighter): number => (f.ruko && f.ruko.held !== SPENT ? Math.min(1, f.ruko.held / HOLD) : 0);
/** Seconds of flight or fuse left to a held shot once it is let go. */
export const shotLeft = (h: HeldShot): number => Math.max(0, LIFE[h.kind] - h.age) / SIM.tickRate;
export const isHeld = (world: World, shot: number): boolean => world.fighters.some((f) => f.ruko?.shots.some((h) => h.id === shot));

/** Whether this kart would catch this shot if it came near enough. */
export function catchable(world: World, f: Fighter, p: Projectile): boolean {
  if (!f.alive || !f.ruko || f.ruko.shots.length >= K.capacity || p.freed !== undefined || p.owner === f.id || allied(world, f, p.owner)) return false;
  if (p.kind === 'grenade') return p.y - GRENADE.radius - groundBelow(world.arena, p.x, p.y, p.z) > RESTING;
  return p.kind === 'rocket' || p.kind === 'controlUday' || p.kind === 'bomb';
}

// Catching

/** How this shot moves on this tick, and the share of it until something else stops it: cover, the ground or a kart. */
function courseOf(world: World, p: Projectile) {
  const c = { ...p };
  let end = 1;
  if (p.kind === 'grenade') {
    c.vy -= GRENADE.gravity * SIM.dt;
    const [ex, ey, ez] = [c.vx * SIM.dt, c.vy * SIM.dt, c.vz * SIM.dt];
    sweepCover(world.arena, c.x, c.y, c.z, ex, ey, ez, GRENADE.radius, hit);
    end = hit.t;
    const over = c.y - GRENADE.radius - floorAt(world.arena, c.x, c.y, c.z);
    if (over + ey * end < 0) end = Math.min(end, Math.max(0, over) / -ey);
    // Karts do not stop it. It only bounces off them.
    return { c, end };
  }
  if (p.kind === 'bomb') ({ end } = flyBomb(world.arena, c));
  else ({ end } = flyRocket(world.arena, c));
  if (p.kind === 'controlUday') return { c, end: Math.min(end, meetKarts(world, c, COMBAT.hitRadius, end)[0]?.t ?? 1) };
  for (const o of bodies(world, p.owner)) {
    if (!o.alive || (o.id === p.owner && (!p.bomb || p.bomb.turned))) continue;
    const t = p.bomb ? meetsFalling(c, o.kart, COMBAT.hitRadius) : meetsBody(c, o.kart, COMBAT.hitRadius);
    if (t < 0 || t >= end) continue;
    const go = t * SIM.dt;
    if (!p.bomb || exposed(world.arena, c.x + c.vx * go, c.y + c.vy * go, c.z + c.vz * go, o)) end = t;
  }
  return { c, end };
}

/** When a shot that is closing in enters the field on this tick, from 0 to 1, or -1. The kart has already moved, and the shot has not. */
function enters(p: Projectile, f: Fighter): number {
  const { dt } = SIM;
  const k = f.kart;
  const [x, y, z] = [p.x - (k.x - k.vx * dt), p.y - (k.y - k.vy * dt + COMBAT.bodyHeight), p.z - (k.z - k.vz * dt)];
  const [ex, ey, ez] = [(p.vx - k.vx) * dt, (p.vy - k.vy) * dt, (p.vz - k.vz) * dt];
  const b = x * ex + y * ey + z * ez;
  if (b >= 0) return -1;
  const c = x * x + y * y + z * z - K.radius ** 2;
  if (c <= 0) return 0;
  const a = ex * ex + ey * ey + ez * ez;
  const root = b * b - a * c;
  const t = root < 0 ? -1 : (-b - Math.sqrt(root)) / a;
  return t <= 1 ? t : -1;
}

/** Two entries closer than this share of a tick are the same moment. Rounding must not decide who gets a shot. */
const moment = (t: number) => Math.round(t * 1e6);

/** Takes shots out of the air. The earliest contact wins, then the lower kart, so the order of any list never matters. Runs before anything flies. */
export function stepFields(world: World) {
  const open = world.fighters.filter((f) => f.alive && f.ruko);
  if (!open.length) return;
  const met: { f: Fighter; p: Projectile; c: Projectile; t: number }[] = [];
  for (const p of world.projectiles) {
    let course: ReturnType<typeof courseOf> | undefined;
    for (const f of open) {
      // Further than anything closes in within one tick.
      if (Math.hypot(p.x - f.kart.x, p.z - f.kart.z) > K.radius + 4 || !catchable(world, f, p)) continue;
      course ??= courseOf(world, p);
      const { c, end } = course;
      const t = enters(c, f);
      const go = t * SIM.dt;
      if (t >= 0 && t <= end && exposed(world.arena, c.x + c.vx * go, c.y + c.vy * go, c.z + c.vz * go, f)) met.push({ f, p, c, t });
    }
  }
  if (!met.length) return;
  met.sort((m, n) => moment(m.t) - moment(n.t) || m.f.id - n.f.id || m.p.id - n.p.id);
  const gone = new Set<Projectile>();
  for (const { f, p, c, t } of met) {
    const { id: use, shots } = f.ruko!;
    if (gone.has(p) || shots.length >= K.capacity) continue;
    gone.add(p);
    const kind = p.kind as HeldKind;
    shots.push({
      id: p.id, kind, from: p.from ?? p.owner, age: p.age, launch: p.launch,
      // A bomb goes on as fast as it falls, however slowly a horn has sent it this way.
      speed: p.bomb ? p.launch : Math.max(p.launch, Math.hypot(p.vx, p.vy, p.vz)),
      ...(p.bomb && { bomb: { strike: p.bomb.strike, index: p.bomb.index } }),
    });
    const go = t * SIM.dt;
    world.events.push({ type: 'rukoCatch', use, fighter: f.id, shot: p.id, kind, owner: p.owner, count: shots.length, x: c.x + c.vx * go, y: c.y + c.vy * go, z: c.z + c.vz * go });
  }
  world.projectiles = world.projectiles.filter((p) => !gone.has(p));
}

// Letting go

/** Angles of a volley, evenly to both sides. */
const angleOf = (i: number, n: number) => (n < 2 ? 0 : (i - (n - 1) / 2) * Math.min(K.gap, (2 * K.fan) / (n - 1)));

/**
 * Sends one held shot on its way, for the credit of whoever lets it go. It goes along the nose, pitch included in the air,
 * and a grenade is thrown the way grenades are. Its age goes on from where it stopped.
 */
function send(world: World, f: Fighter, h: HeldShot, turn: number) {
  const { arena } = world;
  const k = { ...f.kart, yaw: f.kart.yaw + turn };
  const shot = { id: h.id, kind: h.kind, owner: f.id, from: h.from, age: h.age, launch: h.launch, freed: world.tick };
  if (h.kind === 'grenade') {
    // From over the middle of the kart, where nothing solid can be.
    world.projectiles.push({ ...throwGrenade({ ...f, kart: k }, h.id), ...shot });
    return;
  }
  const bomb = h.bomb && { ...h.bomb, turned: true };
  const [nx, ny, nz] = noseOf({ ...k, pitch: (k.air ? k.pitch : 0) + (bomb ? K.bombLoft : 0) });
  const y = k.y + (bomb ? K.bombHeight : ROCKET.height);
  // Out to the muzzle first, so it cannot appear on the far side of a thin barrier.
  const blocked = sweepCover(arena, k.x, y, k.z, nx * ROCKET.muzzle, ny * ROCKET.muzzle, nz * ROCKET.muzzle, bomb ? AIRSTRIKE.radius : ROCKET.radius, hit);
  const out = ROCKET.muzzle * hit.t;
  const at = { x: k.x + nx * out, y: y + ny * out, z: k.z + nz * out };
  if (!blocked) world.projectiles.push({ ...shot, ...at, vx: nx * h.speed, vy: ny * h.speed, vz: nz * h.speed, ...(bomb && { bomb }) });
  else if (h.kind === 'controlUday') world.events.push({ type: 'controlMiss', shot: h.id, fighter: f.id, target: 0, reason: 'solid', ...at });
  else explode(world, at.x, at.y, at.z, { owner: f.id, weapon: bomb ? 'airstrike' : 'rocket', blast: bomb ? AIRSTRIKE.blast : ROCKET.blast, source: h.id, spareOwner: true });
}

/** Lets go of the oldest, or of all. The caller empties the slot when that ends it. */
export function letGo(world: World, f: Fighter, mode: 'one' | 'all' | 'auto') {
  const r = f.ruko!;
  const shots = r.shots.splice(0, mode === 'one' ? 1 : r.shots.length);
  const { x, y, z } = f.kart;
  world.events.push({ type: 'rukoRelease', use: r.id, fighter: f.id, mode, shots: shots.map((h) => h.id), x, y: y + COMBAT.bodyHeight, z });
  shots.forEach((h, i) => send(world, f, h, angleOf(i, shots.length)));
}
