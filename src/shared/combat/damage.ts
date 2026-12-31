import { cancelDrift } from '../drift';
import { endFlight } from '../flight';
import { endFlip } from '../jump';
import { DRIFT } from '../tuning';
import { isDouble } from './bodies';
import { dropTow } from './cable';
import { endCloak } from './cloak';
import { dropLift } from './lift';
import { COMBAT, MAARO, MAX_KNOCK_SPEED, ticks, type Blast, type WeaponId } from './config';
import { dropSplit } from './split';
import { exposed } from './sweep';
import type { Body, Fighter, PendingDamage, World } from './types';

export const fighterById = (world: World, id: number) => world.fighters.find((f) => f.id === id);

/** Whether this kart is on the same side as another. Nobody is their own ally, so your own blast still hurts. */
export const allied = (world: World, f: Body, other: number) =>
  !!f.team && f.id !== other && fighterById(world, other)?.team === f.team;

/** Records damage. It takes effect when the tick settles. On a double it is wasted. */
export function hurt(world: World, target: Body, attacker: number, weapon: WeaponId, amount: number, x: number, z: number, burn = false) {
  if (isDouble(target)) {
    if (target.alive && amount > 0) world.wasted.push({ double: target.id, attacker, weapon, amount, x, z });
  } else if (target.alive && amount > 0 && !allied(world, target, attacker)) world.pending.push({ target: target.id, attacker, weapon, amount, x, z, burn });
}

function shove(f: Fighter, x: number, z: number, speed: number) {
  let dx = f.kart.x - x;
  let dz = f.kart.z - z;
  const d = Math.hypot(dx, dz);
  if (d > 1e-3) {
    dx /= d;
    dz /= d;
  } else {
    dx = Math.sin(f.kart.yaw);
    dz = Math.cos(f.kart.yaw);
  }
  if (speed >= DRIFT.crash) cancelDrift(f.kart);
  f.kart.vx += dx * speed;
  f.kart.vz += dz * speed;
  f.kart.grip = Math.min(f.kart.grip, COMBAT.knockGrip);
}

/** Harmless push along a unit direction, for bats and horns. */
export function push(f: Body, dx: number, dz: number, speed: number) {
  const k = f.kart;
  if (speed >= DRIFT.crash) cancelDrift(k);
  k.vx += dx * speed;
  k.vz += dz * speed;
  const over = Math.hypot(k.vx, k.vz) / MAX_KNOCK_SPEED;
  if (over > 1) {
    k.vx /= over;
    k.vz /= over;
  }
  k.grip = Math.min(k.grip, COMBAT.knockGrip);
}

export interface ExplosionOptions {
  owner: number;
  weapon: WeaponId;
  blast: Blast;
  /** What went off, when that has an id of its own. */
  source?: number;
  /** Kart struck directly, and what that costs it. */
  direct?: { target: Body; damage: number };
  /** The owner was still too close to launch safely. */
  spareOwner?: boolean;
}

/** Damages and shoves every exposed kart once, using the highest damage that applies to it. A double only takes a direct hit. */
export function explode(world: World, x: number, y: number, z: number, o: ExplosionOptions) {
  world.events.push({ type: 'explosion', weapon: o.weapon, x, y, z, radius: o.blast.radius, ...(o.source && { source: o.source }) });
  for (const f of world.fighters) {
    if (!f.alive || (o.spareOwner && f.id === o.owner)) continue;
    const direct = o.direct?.target === f ? o.direct.damage : 0;
    const d = Math.hypot(f.kart.x - x, f.kart.z - z, f.kart.y + COMBAT.bodyHeight - y);
    if (!direct && (d >= o.blast.radius || !exposed(world.arena, x, y, z, f))) continue;
    const share = d <= o.blast.inner ? 1 : Math.max(0, 1 - (d - o.blast.inner) / (o.blast.radius - o.blast.inner));
    hurt(world, f, o.owner, o.weapon, Math.max(direct, o.blast.damage * share), x, z);
    shove(f, x, z, o.blast.knockback * share);
  }
  if (o.direct && isDouble(o.direct.target)) hurt(world, o.direct.target, o.owner, o.weapon, o.direct.damage, x, z);
}

/** Puts as much of a rival's hit as still fits into Maaro, and says how much that was. What came out of another Maaro never goes in. */
function absorb(world: World, f: Fighter, { attacker, weapon, amount, x, z }: PendingDamage): number {
  const a = f.absorb;
  if (!a || weapon === 'maaro' || attacker === f.id) return 0;
  const taken = Math.min(amount, MAARO.most - a.charge);
  if (taken <= 0) return 0;
  a.charge += taken;
  // Flames come in fractions, so absorb the rounding.
  if (a.charge > MAARO.most - 1e-6) a.charge = MAARO.most;
  world.events.push({ type: 'absorb', target: f.id, attacker, weapon, amount: taken, charge: a.charge, x, z });
  return taken;
}

/** Applies all damage found this tick at once, so two karts can knock each other out. */
export function settleDamage(world: World) {
  for (const p of world.pending) {
    const f = fighterById(world, p.target);
    if (!f?.alive) continue;
    const { target, attacker, weapon, x, z } = p;
    if (p.fatal) {
      world.events.push({ type: 'damage', target, attacker, weapon, amount: f.hp, x, z, burn: false });
      f.hp = 0;
      knockOut(world, f, attacker, weapon);
      continue;
    }
    if (f.shield > 0 || f.protection > 0) {
      world.events.push({ type: 'blocked', target, attacker, weapon, x, z });
      continue;
    }
    const amount = p.amount - absorb(world, f, p);
    if (amount <= 0) continue;
    f.hp -= amount;
    // Per-tick flame damage adds up in fractions, so absorb the rounding.
    if (f.hp < 1e-6) f.hp = 0;
    world.events.push({ type: 'damage', target, attacker, weapon, amount, x, z, burn: p.burn });
    if (f.hp === 0) knockOut(world, f, attacker, weapon);
  }
  world.pending.length = 0;
}

function knockOut(world: World, f: Fighter, attacker: number, weapon: WeaponId) {
  world.events.push({ type: 'ko', target: f.id, attacker, weapon, vx: f.kart.vx, vz: f.kart.vz });
  f.alive = false;
  f.respawn = ticks(COMBAT.respawnDelay);
  f.deaths++;
  f.kart.vx = f.kart.vz = f.kart.yawRate = f.kart.vy = f.kart.boosting = f.kart.burst = 0;
  cancelDrift(f.kart);
  endFlip(f.kart);
  endFlight(f.kart);
  f.kart.airThrust = 1;
  f.kart.boostLock = 1;
  endCloak(world, f, 'ko');
  dropSplit(world, f, 'ko');
  clearWeapon(f);
  f.stall = 0;
  clearBurn(f);
  dropTow(world, f);
  dropLift(world, f, 'ko');
  f.control = null;
  // Knocking yourself out scores nothing.
  const scorer = attacker === f.id ? undefined : fighterById(world, attacker);
  if (!scorer) return;
  scorer.kos++;
  world.rewards.push({ fighter: scorer.id, reason: 'ko', ...(scorer.kart.air > 0 && { air: true as const }) });
}

export function clearWeapon(f: Fighter) {
  f.weapon = null;
  f.ammo = 0;
  f.cooldown = 0;
  f.shield = 0;
  f.flaming = false;
  f.heat = 0;
  f.swing = 0;
  f.struck = [];
  f.catches = 0;
  f.aim = null;
  f.absorb = null;
  f.ruko = null;
  f.stack = null;
  f.cloak = null;
  f.announced = false;
}

/** One complete use of the item is over. The next copy of the same pickup takes its place, or the slot is empty. */
export function finishItem(world: World, f: Fighter) {
  const { weapon, stack: s, cooldown, announced } = f;
  if (!weapon) return;
  clearWeapon(f);
  if (s?.stage !== 'kept' || s.copies < 2) {
    world.events.push({ type: 'weaponEmpty', fighter: f.id, weapon });
    return;
  }
  // Still the same pickup, so its voice line is not due again, and its pause between shots goes on.
  Object.assign(f, { weapon, cooldown, announced, ammo: s.full, stack: { ...s, copies: s.copies - 1, held: 0, lock: true } });
  world.events.push({ type: 'copyNext', investment: s.id, fighter: f.id, weapon, copies: s.copies - 1 });
}

export function clearBurn(f: Fighter) {
  f.burn = f.burnFrom = f.trailing = 0;
  f.scorched = false;
}
