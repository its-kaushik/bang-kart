import type { KartState } from '../kart';
import { floorAt, hug, inRamp } from '../relief';
import { SIM } from '../tuning';
import { CHAPPAL as C, COMBAT, ticks } from './config';
import { fighterById, hurt } from './damage';
import { createHit, exposed, meetKarts, sweepCover } from './sweep';
import type { Arena, Fighter, Projectile, World } from './types';
import { useUp } from './weapons/weapon';

export const LEG = { out: 0, back: 1, batted: 2 } as const;

const hit = createHit();
const LIFE = ticks(C.life);
const WINDOW = ticks(C.window);
const MIN_RETURN = ticks(C.minReturn);
/** This close to its thrower, it has arrived. */
const ARRIVED = COMBAT.hitRadius;
/** Kept between it and a wall it is stopped by. */
const SKIN = 1e-3;

export const isGold = (catches: number) => catches >= C.gold;
/** How much larger and faster than the first throw. */
export const sizeOf = (catches: number) => Math.min(C.maxGrow, 1 + C.grow * catches);
export const damageOf = (catches: number) => (isGold(catches) ? C.goldDamage : Math.min(C.maxDamage, C.damage + C.perCatch * catches));

/** The one this fighter has in the air and may still get back. */
export const thrownBy = (world: World, f: Fighter) =>
  world.projectiles.find((p) => p.chappal && p.owner === f.id && p.chappal.leg !== LEG.batted);

/** The way from the chappal to its thrower, and how far that is. `moved` is how much of this tick the kart has already driven and the chappal has not. */
function homeward(p: Projectile, k: KartState, moved: number) {
  const x = k.x - k.vx * moved - p.x;
  const y = k.y + C.height - k.vy * moved - p.y;
  const z = k.z - k.vz * moved - p.z;
  return { x, y, z, far: Math.hypot(x, y, z) };
}

/** Ticks until it reaches its thrower with nothing in the way. */
function arrival(p: Projectile, k: KartState, moved: number): number {
  const steps = Math.ceil((homeward(p, k, moved).far - ARRIVED) / (p.launch * SIM.dt) - 1e-6);
  return Math.max(1, steps, MIN_RETURN - (p.age - p.chappal!.turned));
}

function timing(world: World, p: Projectile, f: Fighter, moved: number) {
  const s = p.chappal!;
  const left = arrival(p, f.kart, moved);
  // Nothing arrives through a wall, so there is nothing to catch either.
  return { ticks: left, open: left <= WINDOW && !s.fumbled && !isGold(s.catches) && exposed(world.arena, p.x, p.y, p.z, f) };
}

/** For showing the catch: when it arrives, and whether a press now would catch it. Null unless it is on its way back. Call between ticks. */
export function catchTiming(world: World, p: Projectile): { ticks: number; open: boolean } | null {
  const f = p.chappal?.leg === LEG.back ? fighterById(world, p.owner) : undefined;
  return f?.alive ? timing(world, p, f, 0) : null;
}

/** A fresh press of fire while it is in the air. */
export function tryCatch(world: World, f: Fighter, p: Projectile) {
  const s = p.chappal!;
  if (s.leg !== LEG.back || s.fumbled || isGold(s.catches)) return;
  const { open, ticks: left } = timing(world, p, f, SIM.dt);
  if (!open) {
    // One try. Hammering the key must not catch it. Behind cover there was nothing to try for.
    if (left > WINDOW) s.fumbled = true;
    return;
  }
  world.projectiles.splice(world.projectiles.indexOf(p), 1);
  f.catches = s.catches + 1;
  f.ammo = 1;
  f.cooldown = ticks(C.rest);
  world.events.push({ type: 'chappalCatch', shot: p.id, fighter: f.id, catches: f.catches, x: p.x, y: p.y, z: p.z });
}

/** Moves it along its velocity until something solid, a ramp included. Returns whether it was stopped. `p` is left where it was: `go` moves it. */
function glide(arena: Arena, p: Projectile, radius: number) {
  const { dt } = SIM;
  const [ex, ey, ez] = [p.vx * dt, p.vy * dt, p.vz * dt];
  let blocked = sweepCover(arena, p.x, p.y, p.z, ex, ey, ez, radius, hit);
  let { t: end } = hit;
  const to = { x: p.x, y: p.y, z: p.z };
  const advance = (share: number, up: number) => {
    const skin = blocked ? SKIN : 0;
    to.x += ex * share + hit.nx * skin;
    to.y += up * share + hit.ny * skin;
    to.z += ez * share + hit.nz * skin;
  };
  advance(end, ey);
  // Coming down on a deck or a roof, it slides on along the top.
  if (blocked && hit.ny > 0.5) {
    const left = 1 - end;
    blocked = sweepCover(arena, to.x, to.y, to.z, ex * left, 0, ez * left, radius, hit);
    advance(left * hit.t, 0);
    end += left * hit.t;
  }
  // It skims the floor, or a slope that rises under it, and stops at a ramp it would have to go through.
  to.y = Math.max(to.y, floorAt(arena, to.x, Math.max(p.y, to.y), to.z) + radius);
  if (arena.relief && inRamp(arena.relief, p.x, p.y, p.z, to.x, to.y, to.z)) {
    blocked = true;
    Object.assign(to, { x: p.x, y: p.y, z: p.z });
  }
  return { blocked, end, to };
}

/** Returns false once it is gone. `settle` is off when only the server can say that it struck its thrower. */
export function stepChappal(world: World, p: Projectile, settle: boolean): boolean {
  const s = p.chappal!;
  const { dt } = SIM;
  const { arena } = world;
  const thrower = s.leg === LEG.batted ? undefined : fighterById(world, p.owner);
  // It belongs to one pickup in one life. When that is over, so is this.
  if (s.leg !== LEG.batted && !(thrower?.alive && thrower.weapon === 'chappal' && thrower.ammo === 0)) return false;
  p.age++;
  const gold = isGold(s.catches);
  const end = (reason: 'missed' | 'lost' | 'spent') => {
    world.events.push({ type: 'chappalEnd', shot: p.id, fighter: s.thrower, reason, catches: s.catches, x: p.x, y: p.y, z: p.z });
    if (thrower) useUp(world, thrower);
    return false;
  };

  if (thrower && s.leg === LEG.back) {
    const { vx, vy, vz } = thrower.kart;
    const way = homeward(p, thrower.kart, dt);
    // It keeps pace with its thrower and closes in on top of that, so nobody outruns it.
    const pull = way.far > 1e-6 ? Math.min(p.launch, Math.max(0, way.far - ARRIVED) / dt) / way.far : 0;
    Object.assign(p, { vx: vx + way.x * pull, vy: vy + way.y * pull, vz: vz + way.z * pull });
  } else p.y = hug(arena, p.x, p.y, p.z, C.height);

  const size = C.radius * sizeOf(s.catches);
  const { blocked, end: limit, to } = glide(arena, p, size);
  let met = meetKarts(world, p, COMBAT.hitRadius + size, limit).filter((m) => !s.struck.includes(m.fighter.id));
  // Out, or batted, it stops at the first. Gold goes through everyone, and any goes through them on its way back.
  const stops = !gold && s.leg !== LEG.back && met.length > 0;
  if (stops) met = met.slice(0, 1);
  for (const { fighter, t } of met) {
    const [x, y, z] = [p.x + p.vx * dt * t, p.y + p.vy * dt * t, p.z + p.vz * dt * t];
    s.struck.push(fighter.id);
    world.events.push({ type: 'chappalHit', shot: p.id, attacker: p.owner, target: fighter.id, catches: s.catches, x, y, z });
    hurt(world, fighter, p.owner, 'chappal', damageOf(s.catches), x, z);
  }
  if (stops) {
    const { t } = met[0];
    p.x += p.vx * dt * t;
    p.y += p.vy * dt * t;
    p.z += p.vz * dt * t;
  } else Object.assign(p, to);

  if (s.leg === LEG.batted) return stops || blocked || p.age >= LIFE ? end('spent') : true;
  if (p.age >= LIFE) return end('lost');
  if (s.leg === LEG.out) {
    if (stops || blocked || p.age * p.launch * dt >= C.range - 1e-6) {
      s.leg = LEG.back;
      s.turned = p.age;
    }
    return true;
  }
  const home = thrower!;
  if (!settle || p.age - s.turned < MIN_RETURN || homeward(p, home.kart, 0).far > ARRIVED + 1e-3 || !exposed(arena, p.x, p.y, p.z, home)) return true;
  if (gold) return end('spent');
  hurt(world, home, home.id, 'chappal', C.selfDamage, p.x, p.z);
  return end('missed');
}
