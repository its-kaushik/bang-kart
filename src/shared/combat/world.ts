import { createEvents, createKart, NO_INPUT, stepKart } from '../kart';
import type { ArenaMap, Spawn } from '../map';
import { SIM } from '../tuning';
import { COMBAT, PICKUPS, ticks, type WeaponId } from './config';
import { stepContacts } from './contacts';
import { clearBurn, clearWeapon, settleDamage } from './damage';
import { stepBurns, stepFires } from './fire';
import { stepMines, stepProjectiles } from './projectiles';
import type { CombatInput, Fighter, World } from './types';
import { WEAPON_IDS, WEAPONS } from './weapons';

export const NO_COMBAT_INPUT: Readonly<CombatInput> = { ...NO_INPUT, fire: false };

export function createWorld(map: ArenaMap, seed = 1): World {
  return {
    arena: {
      solids: map.solids,
      cover: map.solids.map((s) => (s.kind === 'wall' ? { ...s, height: 100 } : s)),
      spawns: map.spawns,
      pickups: map.pickups,
    },
    tick: 0,
    rng: seed >>> 0,
    nextId: 1,
    fighters: [],
    projectiles: [],
    mines: [],
    fires: [],
    pickups: map.pickups.map((p, id) => ({ id, x: p.x, z: p.z, wait: 0 })),
    pending: [],
    events: [],
  };
}

export interface FighterOptions { name: string; at: Spawn; collects?: boolean; home?: Spawn | null }

export function addFighter(world: World, o: FighterOptions): Fighter {
  const f: Fighter = {
    id: world.nextId++, name: o.name, kart: createKart(o.at.x, o.at.z, o.at.yaw), contact: createEvents(),
    hp: COMBAT.maxHp, alive: true, respawn: 0, protection: 0, weapon: null, ammo: 0, cooldown: 0, shield: 0,
    flaming: false, flameOn: false, heat: 0, swing: 0, struck: [], uses: 0, announced: false,
    burn: 0, burnFrom: 0, trailing: 0, scorched: false, fireHeld: false, kos: 0, deaths: 0, collects: o.collects ?? true, home: o.home ?? null,
  };
  world.fighters.push(f);
  return f;
}

/** Puts a weapon in the slot, replacing whatever was there. Null empties it. */
export function equip(f: Fighter, weapon: WeaponId | null) {
  clearWeapon(f);
  f.weapon = weapon;
  if (weapon) f.uses++;
  f.ammo = weapon ? WEAPONS[weapon].ammo : 0;
}

/** Returns a kart to play with full health and an empty slot. */
export function spawnFighter(world: World, f: Fighter, at: Spawn, protection = 0) {
  Object.assign(f.kart, createKart(at.x, at.z, at.yaw));
  Object.assign(f.contact, createEvents());
  clearWeapon(f);
  clearBurn(f);
  f.hp = COMBAT.maxHp;
  f.alive = true;
  f.respawn = 0;
  f.protection = ticks(protection);
  world.events.push({ type: 'respawn', fighter: f.id });
}

/** The clear spawn furthest from live karts and mines. A fighter's own home wins when it is free. */
export function chooseSpawn(world: World, f: Fighter): Spawn {
  const room = (s: Spawn) => {
    let nearest = Infinity;
    for (const o of world.fighters) if (o !== f && o.alive) nearest = Math.min(nearest, Math.hypot(o.kart.x - s.x, o.kart.z - s.z));
    for (const m of world.mines) if (Math.hypot(m.x - s.x, m.z - s.z) < COMBAT.spawnClearance) nearest = 0;
    return nearest;
  };
  if (f.home && room(f.home) >= COMBAT.spawnClearance) return f.home;
  return world.arena.spawns.reduce((best, s) => (room(s) > room(best) ? s : best));
}

/** Seeded, so a server and a replay hand out the same weapons. */
function random(world: World): number {
  world.rng = (world.rng + 0x6d2b79f5) >>> 0;
  let t = world.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function randomWeapon(world: World): WeaponId {
  const total = WEAPON_IDS.reduce((sum, id) => sum + PICKUPS.odds[id], 0);
  let roll = random(world) * total;
  for (const id of WEAPON_IDS) if ((roll -= PICKUPS.odds[id]) < 0) return id;
  return WEAPON_IDS[0];
}

function stepPickups(world: World) {
  for (const p of world.pickups) {
    if (p.wait > 0) {
      if (--p.wait === 0) world.events.push({ type: 'pickupReady', pickup: p.id });
      continue;
    }
    // The closest empty-handed kart gets it. Exactly one ever does.
    let taker: Fighter | null = null;
    let nearest: number = PICKUPS.radius;
    for (const f of world.fighters) {
      if (!f.alive || !f.collects || f.weapon) continue;
      const d = Math.hypot(f.kart.x - p.x, f.kart.z - p.z);
      if (d >= nearest) continue;
      nearest = d;
      taker = f;
    }
    if (!taker) continue;
    const weapon = randomWeapon(world);
    equip(taker, weapon);
    p.wait = ticks(PICKUPS.respawn);
    world.events.push({ type: 'pickup', pickup: p.id, fighter: taker.id, weapon });
  }
}

/**
 * Advances everything by one tick. The same world and inputs always give the same result.
 * Read `world.events` before the next call; it is emptied each time.
 */
export function stepWorld(world: World, inputs: ReadonlyMap<number, CombatInput>) {
  world.tick++;
  world.events.length = 0;

  for (const f of world.fighters) {
    if (f.alive) {
      if (f.cooldown > 0) f.cooldown--;
      if (f.protection > 0) f.protection--;
      stepKart(f.kart, inputs.get(f.id) ?? NO_COMBAT_INPUT, world.arena.solids, SIM.dt, f.contact);
    } else if (--f.respawn <= 0) spawnFighter(world, f, chooseSpawn(world, f), COMBAT.protection);
  }
  stepContacts(world);

  for (const f of world.fighters) {
    const held = inputs.get(f.id)?.fire ?? false;
    f.flaming = false;
    if (f.alive && f.weapon) WEAPONS[f.weapon].step(world, f, { held, pressed: held && !f.fireHeld });
    f.fireHeld = held;
  }
  stepFires(world);
  stepBurns(world);
  stepProjectiles(world);
  stepMines(world);
  settleDamage(world);
  // After damage, so a knockout or reset also ends the flames.
  for (const f of world.fighters) {
    if (f.flaming === f.flameOn) continue;
    f.flameOn = f.flaming;
    world.events.push({ type: f.flaming ? 'flameStart' : 'flameStop', fighter: f.id });
  }
  // Last, so a crate cannot be used on the tick it is collected.
  stepPickups(world);
}
