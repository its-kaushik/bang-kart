import { floorAt, fallTo, hug, inRamp, mineLift, slopeAt } from '../relief';
import { SIM } from '../tuning';
import { COMBAT, GRENADE as G, LANDMINE as L, MINE_DRAG, PARCEL, ROCKET as R, ticks } from './config';
import { bodies } from './bodies';
import { stepBomb } from './airstrike';
import { stepChappal } from './chappal';
import { stepControlShot } from './control';
import { allied, explode, fighterById } from './damage';
import { stickParcel } from './parcels';
import { stepHooks } from './tow';
import { createHit, exposed, meetKarts, meetsBody, sweepCircle, sweepCover } from './sweep';
import type { Arena, Body, Fighter, Mine, Projectile, World } from './types';
import { justFreed, ROCKET_LIFE, ROCKET_SAFE } from './weapons/rocket';
import { throwGrenade } from './weapons/grenade';

const hit = createHit();
const FUSE = ticks(G.fuse);
const ARMED = ticks(L.armTime);
const MINE_LIFE = ticks(L.life);

/** Earliest kart met this tick, allowing for the kart's own movement. Returns its time or -1. */
function sweepKarts(world: World, p: Projectile, radius: number, limit: number, found: { fighter: Body | null }) {
  let best = -1;
  found.fighter = null;
  for (const f of bodies(world, p.owner)) {
    if (!f.alive || f.id === p.owner) continue;
    const t = meetsBody(p, f.kart, radius);
    if (t < 0 || t > limit || (best >= 0 && t >= best)) continue;
    best = t;
    found.fighter = f;
  }
  return best;
}
const found: { fighter: Body | null } = { fighter: null };

/** Several can be let go at once and burst side by side, so each has to be told apart. */
const sourceOf = (p: Projectile) => (p.freed === undefined ? {} : { source: p.id });

/** What cover does to a rocket this tick: how far it gets, from 0 to 1, and `go` to move it that far or less. */
export function flyRocket(arena: Arena, p: Projectile) {
  const { dt } = SIM;
  // Rockets skim whatever they were fired along, so they climb and descend ramps. Off an edge they fly level.
  // Only those let go by a pilot, along the nose, have a slope of their own.
  if (!p.vy) p.y = hug(arena, p.x, p.y, p.z, R.height);
  const [ex, ey, ez] = [p.vx * dt, p.vy * dt, p.vz * dt];
  let blocked = sweepCover(arena, p.x, p.y, p.z, ex, ey, ez, R.radius, hit);
  let end = hit.t;
  if (ey) {
    const over = (t: number) => p.y + ey * t - R.radius - floorAt(arena, p.x + ex * t, p.y, p.z + ez * t);
    if (over(end) < 0) {
      const [a, b] = [Math.max(0, over(0)), over(end)];
      end *= a / (a - b);
      blocked = true;
    }
    if (arena.relief && inRamp(arena.relief, p.x, p.y, p.z, p.x + ex * end, p.y + ey * end, p.z + ez * end)) [blocked, end] = [true, 0];
  }
  const go = (share: number) => {
    p.x += ex * share;
    p.y += ey * share;
    p.z += ez * share;
  };
  return { blocked, end, go };
}

/** Returns false once the rocket is gone. */
function stepRocket(world: World, p: Projectile): boolean {
  const { blocked, end, go } = flyRocket(world.arena, p);
  const t = sweepKarts(world, p, COMBAT.hitRadius, end, found);
  go(t >= 0 ? t : end);
  p.age++;
  if (t < 0 && !blocked && p.age < ROCKET_LIFE) return true;
  explode(world, p.x, p.y, p.z, {
    owner: p.owner, weapon: 'rocket', blast: R.blast, spareOwner: p.age <= ROCKET_SAFE || justFreed(world, p), ...sourceOf(p),
    direct: found.fighter ? { target: found.fighter, damage: R.directDamage } : undefined,
  });
  return false;
}

/** Moves a grenade one tick, bouncing off the floor and cover. Reports the hardest bounce speed. */
export function flyGrenade(arena: Arena, p: Projectile): number {
  p.vy -= G.gravity * SIM.dt;
  let left: number = SIM.dt;
  let hardest = 0;
  // A few contacts per tick settle corners.
  for (let i = 0; i < 4 && left > 1e-6; i++) {
    const [ex, ey, ez] = [p.vx * left, p.vy * left, p.vz * left];
    sweepCover(arena, p.x, p.y, p.z, ex, ey, ez, G.radius, hit);
    let touched = hit.t < 1;
    const rest = floorAt(arena, p.x, p.y, p.z) + G.radius;
    if (p.y + ey < rest) {
      const floor = ey < 0 ? Math.max(0, (rest - p.y) / ey) : 0;
      if (floor < hit.t) {
        const slope = slopeAt(arena, p.x, p.y, p.z);
        const n = Math.hypot(1, slope);
        Object.assign(hit, { t: floor, nx: slope ? -slope / n : 0, ny: 1 / n, nz: 0 });
        touched = true;
      }
    }
    p.x += ex * hit.t + hit.nx * (touched ? 1e-4 : 0);
    p.y += ey * hit.t + hit.ny * (touched ? 1e-4 : 0);
    p.z += ez * hit.t + hit.nz * (touched ? 1e-4 : 0);
    if (!touched) break;
    hardest = Math.max(hardest, reflect(p, hit.nx, hit.ny, hit.nz));
    left *= 1 - hit.t;
  }
  // Rolling uphill, it must not sink into the ramp.
  if (arena.relief) p.y = Math.max(p.y, floorAt(arena, p.x, p.y, p.z) + G.radius);
  return hardest;
}

function reflect(p: Projectile, nx: number, ny: number, nz: number): number {
  const into = -(p.vx * nx + p.vy * ny + p.vz * nz);
  if (into <= 0) return 0;
  // Resting contact neither bounces nor drags, so it rolls smoothly to a stop.
  const hard = into > 1;
  const back = into * (hard ? 1 + G.bounce : 1);
  p.vx += nx * back;
  p.vy += ny * back;
  p.vz += nz * back;
  const keep = hard ? G.slide : 0.97;
  if (ny > 0.5) {
    p.vx *= keep;
    p.vz *= keep;
  }
  return hard ? into : 0;
}

function stepGrenade(world: World, p: Projectile): boolean {
  const t = sweepKarts(world, p, COMBAT.hitRadius, 1, found);
  if (t >= 0 && found.fighter) {
    const k = found.fighter.kart;
    const d = Math.hypot(p.x - k.x, p.z - k.z) || 1;
    const nx = (p.x - k.x) / d;
    const nz = (p.z - k.z) / d;
    const into = -((p.vx - k.vx) * nx + (p.vz - k.vz) * nz);
    if (into > 0) {
      p.vx += nx * into * (1 + G.kartBounce);
      p.vz += nz * into * (1 + G.kartBounce);
      world.events.push({ type: 'bounce', x: p.x, y: p.y, z: p.z, speed: into });
    }
  }
  const speed = flyGrenade(world.arena, p);
  if (speed > 0) world.events.push({ type: 'bounce', x: p.x, y: p.y, z: p.z, speed });
  if (++p.age < FUSE) return true;
  explode(world, p.x, p.y, p.z, { owner: p.owner, weapon: 'grenade', blast: G.blast, spareOwner: justFreed(world, p), ...sourceOf(p) });
  return false;
}

/** Where a grenade thrown now would go off, plus evenly spaced points on the way. Changes nothing. */
export function predictGrenade(arena: Arena, f: Fighter, path: { x: number; y: number; z: number }[]): Projectile {
  const p = throwGrenade(f, -1);
  for (let i = 0; i < FUSE; i++) {
    const slot = Math.floor((i * path.length) / FUSE);
    if (slot < path.length) Object.assign(path[slot], { x: p.x, y: p.y, z: p.z });
    flyGrenade(arena, p);
  }
  return p;
}

const PARCEL_LIFE = ticks(PARCEL.life);

/** Flies like a rocket, and sticks to the first rival it meets. */
function stepParcelShot(world: World, p: Projectile, authority: boolean): boolean {
  const { blocked, end, go } = flyRocket(world.arena, p);
  const [met] = meetKarts(world, p, COMBAT.hitRadius, end);
  go(met ? met.t : end);
  p.age++;
  if (!met && !blocked && p.age < PARCEL_LIFE) return true;
  const stuck = met && authority && stickParcel(world, p, met.fighter);
  if (!stuck) {
    const { id, owner, x, y, z } = p;
    world.events.push({ type: 'parcelMiss', parcel: id, fighter: owner, reason: met ? 'refused' : blocked ? 'solid' : 'expired', x, y, z });
  }
  return false;
}

/** Without `authority`, only `guess` can be struck by their own chappal, and a parcel or a control shot takes hold of nobody. */
export function stepProjectiles(world: World, authority = true, guess?: Fighter) {
  world.projectiles = world.projectiles.filter((p) => {
    switch (p.kind) {
      case 'rocket': return stepRocket(world, p);
      case 'grenade': return stepGrenade(world, p);
      case 'chappal': return stepChappal(world, p, authority || p.owner === guess?.id);
      case 'parcel': return stepParcelShot(world, p, authority);
      case 'controlUday': return stepControlShot(world, p, authority);
      case 'bomb': return stepBomb(world, p);
      // Together, below.
      case 'hook': return true;
    }
  });
  stepHooks(world, authority);
}

/** Slides a pushed mine, stopping it against cover. */
function slideMine(world: World, m: Mine) {
  m.y = fallTo(world.arena, m.x, m.y, m.z, SIM.dt);
  const speed = Math.hypot(m.vx, m.vz);
  if (speed === 0) return;
  const { dt } = SIM;
  const blocked = sweepCover(world.arena, m.x, m.y + mineLift(world.arena, m.y), m.z, m.vx * dt, 0, m.vz * dt, 0.35, hit);
  m.x += m.vx * dt * hit.t;
  m.z += m.vz * dt * hit.t;
  const keep = blocked ? 0 : Math.max(0, 1 - (MINE_DRAG * dt) / speed);
  m.vx *= keep;
  m.vz *= keep;
}

export function stepMines(world: World) {
  world.mines = world.mines.filter((m) => {
    m.age++;
    const [fromX, fromZ] = [m.x, m.z];
    slideMine(world, m);
    const owner = fighterById(world, m.owner);
    if (!m.ownerLeft) {
      m.ownerLeft = !owner?.alive || Math.hypot(owner.kart.x - m.x, owner.kart.z - m.z) > L.triggerRadius + 0.5;
    }
    if (m.age >= ARMED) {
      for (const f of world.fighters) {
        if (!f.alive || f.protection > 0 || (f.id === m.owner && !m.ownerLeft) || allied(world, f, m.owner)) continue;
        const above = f.kart.y - m.y;
        if (above > L.triggerHeight || above < -COMBAT.kartHeight) continue;
        const { x, z, vx, vz } = f.kart;
        const [ex, ez] = [vx * SIM.dt, vz * SIM.dt];
        // Both may be moving.
        if (sweepCircle(x - ex - fromX, z - ez - fromZ, ex - (m.x - fromX), ez - (m.z - fromZ), L.triggerRadius) < 0) continue;
        if (!exposed(world.arena, m.x, m.y + 0.3, m.z, f)) continue;
        explode(world, m.x, m.y + 0.3, m.z, { owner: m.owner, weapon: 'landmine', blast: L.blast });
        return false;
      }
    }
    if (m.age < MINE_LIFE) return true;
    world.events.push({ type: 'mineExpired', x: m.x, y: m.y, z: m.z });
    return false;
  });
}
