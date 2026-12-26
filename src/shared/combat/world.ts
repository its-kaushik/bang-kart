import { createEvents, createKart, NO_INPUT } from '../kart';
import { driftTier } from '../drift';
import { TRICKS } from '../flight';
import { FLIPS } from '../jump';
import type { ArenaMap, Spawn } from '../map';
import { driveKart, sameLevel } from '../relief';
import { SIM } from '../tuning';
import { COMBAT, DEFENCE, PICKUPS, ticks, type WeaponId } from './config';
import { stepContacts } from './contacts';
import { clearBurn, clearItems, clearWeapon, settleDamage } from './damage';
import { stepDodges, watchDodges } from './dodge';
import { stepBurns, stepFires } from './fire';
import { stepPads, type From } from './pads';
import { recovery, settleRewards } from './rewards';
import { stepMines, stepProjectiles } from './projectiles';
import { createStuntLog, restStunts } from './stunts';
import type { CombatInput, Fighter, World } from './types';
import { WEAPON_IDS, WEAPONS } from './weapons';

export const NO_COMBAT_INPUT: Readonly<CombatInput> = { ...NO_INPUT, fire: false };

const ground = (map: ArenaMap) => ({
  arena: {
    solids: map.solids,
    cover: [...map.solids.map((s) => (s.kind === 'wall' ? { ...s, height: 100 } : s)), ...(map.overhead ?? []).filter((s) => s.blocks)],
    spawns: map.spawns,
    pickups: map.pickups,
    pads: map.pads,
    relief: map.relief,
    overhead: map.overhead,
    airspace: map.airspace,
    domes: map.domes,
  },
  pickups: map.pickups.map((p, id) => ({ id, x: p.x, y: p.y ?? 0, z: p.z, wait: 0, holds: null })),
  pads: map.pads.map((p, id) => ({ id, kind: p.kind, x: p.x, y: p.y ?? 0, z: p.z, wait: 0 })),
});

/** Moves a world to another map and clears its floor. Fighters stay, and must be placed again. */
export function changeMap(world: World, map: ArenaMap) {
  Object.assign(world, ground(map));
  world.projectiles.length = world.mines.length = world.fires.length = world.pending.length = world.rewards.length = world.rams.length = world.dodges.length = world.events.length = 0;
}

export function createWorld(map: ArenaMap, seed = 1): World {
  return {
    ...ground(map),
    tick: 0,
    rng: seed >>> 0,
    nextId: 1,
    fighters: [],
    projectiles: [],
    mines: [],
    fires: [],
    pending: [],
    rewards: [],
    rams: [],
    dodges: [],
    events: [],
  };
}

export interface FighterOptions { name: string; at: Spawn; collects?: boolean; home?: Spawn | null }

export function addFighter(world: World, o: FighterOptions): Fighter {
  const f: Fighter = {
    id: world.nextId++, name: o.name, kart: createKart(o.at.x, o.at.z, o.at.yaw, o.at.y), contact: createEvents(),
    hp: COMBAT.maxHp, alive: true, away: false, respawn: 0, protection: 0, weapon: null, guard: null, ammo: 0, cooldown: 0, shield: 0,
    flaming: false, flameOn: false, heat: 0, swing: 0, struck: [], uses: 0, announced: false,
    burn: 0, burnFrom: 0, trailing: 0, scorched: false, fireHeld: false, rammedBy: 0, rammedAt: 0, stunts: createStuntLog(), kos: 0, deaths: 0, collects: o.collects ?? true, home: o.home ?? null,
  };
  world.fighters.push(f);
  return f;
}

/** Trades the two slots for as long as `act` runs, so every item works the same in either. */
function inGuard(f: Fighter, act: () => void) {
  const trade = () => {
    const { weapon, ammo, cooldown, announced } = f;
    const g = f.guard!;
    Object.assign(f, { weapon: g.weapon, ammo: g.ammo, cooldown: g.cooldown, announced: g.announced });
    Object.assign(g, { weapon, ammo, cooldown, announced });
  };
  trade();
  act();
  trade();
}

/** Whether the slot this item goes in is empty. */
const fits = (f: Fighter, id: WeaponId) => !(f.guard && DEFENCE.has(id) ? f.guard : f).weapon;
/** Whether a crate has anything for this kart. */
const hasRoom = (f: Fighter) => !f.weapon || (!!f.guard && !f.guard.weapon);

/** Puts a weapon in its slot, replacing whatever was there. Null empties them all. */
export function equip(f: Fighter, weapon: WeaponId | null) {
  if (!weapon) clearItems(f);
  else if (f.guard && DEFENCE.has(weapon)) inGuard(f, () => load(f, weapon));
  else load(f, weapon);
}

function load(f: Fighter, weapon: WeaponId) {
  clearWeapon(f);
  f.weapon = weapon;
  f.uses++;
  f.ammo = WEAPONS[weapon].ammo;
}

/** Returns a kart to play with full health and an empty slot. */
export function spawnFighter(world: World, f: Fighter, at: Spawn, protection = 0) {
  // A boost cut short by a knockout or a reset does not carry on in the next life. It takes a fresh press. So does Q.
  const boostLock = Number(f.kart.boosting > 0 || f.kart.boostLock > 0);
  const { autoLevel } = f.kart;
  Object.assign(f.kart, createKart(at.x, at.z, at.yaw, at.y), { boostLock, jumpHeld: 1, autoLevel });
  Object.assign(f.contact, createEvents());
  clearItems(f);
  clearBurn(f);
  f.hp = COMBAT.maxHp;
  f.alive = true;
  f.away = false;
  f.respawn = f.rammedBy = f.rammedAt = 0;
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

/** With `f`, only what that kart has room for, so a crate is never wasted. */
function randomWeapon(world: World, f?: Fighter): WeaponId {
  const odds = world.odds ?? PICKUPS.odds;
  const ids = f ? WEAPON_IDS.filter((id) => fits(f, id)) : WEAPON_IDS;
  const total = ids.reduce((sum, id) => sum + odds[id], 0);
  let roll = random(world) * total;
  for (const id of ids) if ((roll -= odds[id]) < 0) return id;
  return ids[0];
}

/** Online, a kart this close to a crate is about to take it, so its browser may know what it holds. */
const REVEAL = 14;

/**
 * Draws the contents of crates that an empty-handed kart is about to reach, so collecting can be shown at once.
 * The rest stay undrawn, and nobody can look ahead.
 */
export function revealCrates(world: World) {
  for (const p of world.pickups) {
    if (p.wait || p.holds) continue;
    if (world.fighters.some((f) => f.alive && f.collects && hasRoom(f) && sameLevel(f.kart.y, p.y) && Math.hypot(f.kart.x - p.x, f.kart.z - p.z) < REVEAL)) p.holds = randomWeapon(world);
  }
}

/** With `guess`, only that fighter collects, and only when the contents are already known. */
function stepPickups(world: World, guess?: Fighter) {
  for (const p of world.pickups) {
    if (p.wait > 0) {
      // Only the server says when a crate is back.
      if (guess) p.wait = Math.max(1, p.wait - 1);
      else if (--p.wait === 0) world.events.push({ type: 'pickupReady', pickup: p.id });
      continue;
    }
    // The closest kart with room for it gets it. Exactly one ever does.
    let taker: Fighter | null = null;
    let nearest: number = PICKUPS.radius;
    for (const f of world.fighters) {
      if (!f.alive || !f.collects || !hasRoom(f) || (p.holds && !fits(f, p.holds)) || !sameLevel(f.kart.y, p.y)) continue;
      const d = Math.hypot(f.kart.x - p.x, f.kart.z - p.z);
      if (d >= nearest) continue;
      nearest = d;
      taker = f;
    }
    if (!taker || (guess && (taker !== guess || !p.holds))) continue;
    const weapon = p.holds ?? randomWeapon(world, taker);
    p.holds = null;
    equip(taker, weapon);
    p.wait = ticks(PICKUPS.respawn);
    world.events.push({ type: 'pickup', pickup: p.id, fighter: taker.id, weapon });
  }
}

/** Scratch for one tick: where each kart started it. */
const from = new Map<number, From>();

/**
 * Advances everything by one tick. The same world and inputs always give the same result.
 * Read `world.events` before the next call; it is emptied each time.
 *
 * An online client guesses ahead with `authority` off. Everything still moves and fires the same way, but
 * nobody is hurt or respawns until the server says so. Only `guess`, the local player, may collect a crate or a pad.
 */
export function stepWorld(world: World, inputs: ReadonlyMap<number, CombatInput>, authority = true, guess?: Fighter) {
  world.tick++;
  world.events.length = 0;
  from.clear();

  for (const f of world.fighters) {
    if (f.alive) {
      if (f.cooldown > 0) f.cooldown--;
      if (f.guard && f.guard.cooldown > 0) f.guard.cooldown--;
      if (f.protection > 0) f.protection--;
      from.set(f.id, { x: f.kart.x, z: f.kart.z });
      const tier = driftTier(f.kart);
      const idle = !f.kart.burst;
      const { x, y, z } = f.kart;
      const input = inputs.get(f.id) ?? NO_COMBAT_INPUT;
      // Only a fresh press can be a dodge.
      const before = authority && input.jump && !f.kart.jumpHeld && world.projectiles.length ? { ...f.kart } : null;
      driveKart(f.kart, input, world.arena, SIM.dt, f.contact, recovery(f));
      if (authority) restStunts(f);
      if (idle && f.kart.burst) world.events.push({ type: 'driftBoost', fighter: f.id, tier });
      const { leap, landed, trick, clean } = f.contact;
      if (before && leap) watchDodges(world, f, before, input);
      if (leap >= 3) world.events.push({ type: 'flip', fighter: f.id, flip: FLIPS[leap - 3], x, y, z });
      else if (leap) world.events.push({ type: 'jump', fighter: f.id, second: leap === 2, x, y, z });
      if (landed) world.events.push({ type: 'land', fighter: f.id, speed: landed, x: f.kart.x, y: f.kart.y, z: f.kart.z });
      if (trick) world.rewards.push({ fighter: f.id, reason: 'stunt', trick: TRICKS[trick - 1], clean: clean > 0, x: f.kart.x, y: f.kart.y, z: f.kart.z });
    } else if (f.away) continue;
    else if (!authority) f.respawn = Math.max(1, f.respawn - 1);
    else if (--f.respawn <= 0) spawnFighter(world, f, chooseSpawn(world, f), COMBAT.protection);
  }
  stepContacts(world);

  for (const f of world.fighters) {
    const input = inputs.get(f.id);
    const defend = input?.guard ?? false;
    // With a single slot, the defence control also works for a defence item.
    const held = (input?.fire ?? false) || (defend && !f.guard && !!f.weapon && DEFENCE.has(f.weapon));
    f.flaming = false;
    if (f.alive && f.weapon) WEAPONS[f.weapon].step(world, f, { held, pressed: held && !f.fireHeld });
    f.fireHeld = held;
    const { guard } = f;
    if (!guard) continue;
    const pressed = defend && !guard.held;
    if (f.alive && guard.weapon) inGuard(f, () => WEAPONS[f.weapon!].step(world, f, { held: defend, pressed }));
    guard.held = defend;
  }
  stepFires(world);
  stepBurns(world);
  stepProjectiles(world);
  stepMines(world);
  if (authority) {
    stepDodges(world);
    settleDamage(world);
    settleRewards(world);
  } else world.pending.length = world.rewards.length = 0;
  // After damage, so a knockout or reset also ends the flames.
  for (const f of world.fighters) {
    if (f.flaming === f.flameOn) continue;
    f.flameOn = f.flaming;
    world.events.push({ type: f.flaming ? 'flameStart' : 'flameStop', fighter: f.id });
  }
  // Last, so a crate cannot be used on the tick it is collected.
  if (authority) {
    stepPickups(world);
    stepPads(world, from);
  } else if (guess) {
    stepPickups(world, guess);
    stepPads(world, from, guess);
  }
}
