import { createEvents, createKart, NO_INPUT } from '../kart';
import { driftTier } from '../drift';
import { TRICKS } from '../flight';
import { FLIPS } from '../jump';
import type { ArenaMap, Spawn } from '../map';
import { driveKart, sameLevel } from '../relief';
import { SIM } from '../tuning';
import { dropTow } from './cable';
import { endCloak } from './cloak';
import { COMBAT, PICKUPS, ticks, type WeaponId } from './config';
import { stepStrikes } from './airstrike';
import { stepContacts } from './contacts';
import { isReversed, stepControl } from './control';
import { clearBurn, clearWeapon, settleDamage } from './damage';
import { roll as random } from './dice';
import { driveDoubles, splitAsked, stepFakes, stepSwaps } from './doubles';
import { stepDodges, watchDodges } from './dodge';
import { stepBurns, stepFires } from './fire';
import { stepPads } from './pads';
import { canCollect, givePrize, isArmed, isOffered, stepOffer } from './paisa';
import { recovery, settleRewards } from './rewards';
import { dropParcels, passParcels, stepParcels, type Start } from './parcels';
import { checkLifts, dropLift, gravityAt } from './lift';
import { stepMines, stepProjectiles } from './projectiles';
import { stepFields } from './ruko';
import { castAsked, driveSlam, stepSlams } from './slam';
import { checkSplits, dropSplit, settleWasted } from './split';
import { driveDash, settleDashes, stalled, stepDashes } from './stealth';
import { createStuntLog, restStunts } from './stunts';
import { checkTows, isTowed, pullTows, stepFlings, throwAsked } from './tow';
import type { CombatInput, Fighter, World } from './types';
import { WEAPON_IDS, WEAPONS } from './weapons';

export const NO_COMBAT_INPUT: Readonly<CombatInput> = { ...NO_INPUT, fire: false };

const ground = (map: ArenaMap) => ({
  arena: {
    map,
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
  world.projectiles.length = world.mines.length = world.parcels.length = world.strikes.length = world.tows.length = world.lifts.length = world.splits.length = world.fakes.length = world.wasted.length = world.fires.length = world.pending.length = world.rewards.length = world.rams.length = world.dodges.length = world.events.length = 0;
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
    parcels: [],
    strikes: [],
    tows: [],
    lifts: [],
    splits: [],
    fakes: [],
    wasted: [],
    fires: [],
    pending: [],
    rewards: [],
    rams: [],
    dodges: [],
    events: [],
  };
}

export interface FighterOptions { name: string; at: Spawn; collects?: boolean; home?: Spawn | null; manualRespawn?: boolean }

export function addFighter(world: World, o: FighterOptions): Fighter {
  const f: Fighter = {
    id: world.nextId++, name: o.name, kart: createKart(o.at.x, o.at.z, o.at.yaw, o.at.y), contact: createEvents(),
    hp: COMBAT.maxHp, alive: true, away: false, respawn: 0, manualRespawn: o.manualRespawn ?? false, protection: 0, weapon: null, ammo: 0, cooldown: 0, shield: 0,
    flaming: false, flameOn: false, heat: 0, swing: 0, struck: [], catches: 0, aim: null, aims: 0, control: null, absorb: null, ruko: null, stack: null, flung: null, cloak: null, stall: 0, towRest: 0, uses: 0, announced: false,
    burn: 0, burnFrom: 0, trailing: 0, scorched: false, fireHeld: false, fireLost: false, rammedBy: 0, rammedAt: 0, stunts: createStuntLog(), kos: 0, deaths: 0, collects: o.collects ?? true, home: o.home ?? null,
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
  // Moved while still alive, it leaves its parcel behind.
  dropParcels(world, f.id);
  dropTow(world, f);
  dropLift(world, f, 'lost');
  endCloak(world, f, 'lost');
  dropSplit(world, f, 'lost');
  // A boost cut short by a knockout or a reset does not carry on in the next life. It takes a fresh press. So does Q.
  const boostLock = Number(f.kart.boosting > 0 || f.kart.boostLock > 0);
  const { autoLevel } = f.kart;
  Object.assign(f.kart, createKart(at.x, at.z, at.yaw, at.y), { boostLock, jumpHeld: 1, autoLevel });
  Object.assign(f.contact, createEvents());
  clearWeapon(f);
  clearBurn(f);
  f.control = null;
  f.stall = 0;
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

const PRIZES = WEAPON_IDS.filter((id) => id !== 'paisa');
function randomWeapon(world: World, from = WEAPON_IDS): WeaponId {
  const total = from.reduce((sum, id) => sum + PICKUPS.odds[id], 0);
  let roll = random(world) * total;
  for (const id of from) if ((roll -= PICKUPS.odds[id]) < 0) return id;
  return from[0];
}

/** Online, a kart this close to a crate is about to take it, so its browser may know what it holds. */
const REVEAL = 14;

/**
 * Draws the contents of crates that a kart with room for one is about to reach, so collecting can be shown at once.
 * The rest stay undrawn, and nobody can look ahead.
 */
export function revealCrates(world: World) {
  for (const p of world.pickups) {
    if (p.wait || p.holds) continue;
    if (world.fighters.some((f) => canCollect(f) && sameLevel(f.kart.y, p.y) && Math.hypot(f.kart.x - p.x, f.kart.z - p.z) < REVEAL)) p.holds = randomWeapon(world);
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
      if (!canCollect(f) || !sameLevel(f.kart.y, p.y)) continue;
      const d = Math.hypot(f.kart.x - p.x, f.kart.z - p.z);
      if (d >= nearest) continue;
      nearest = d;
      taker = f;
    }
    if (!taker || (guess && (taker !== guess || !p.holds))) continue;
    const investment = isArmed(taker) ? taker.stack!.id : 0;
    const again = !!investment && p.holds === 'paisa';
    // An investment is never the prize of another. Only the server draws, and only now that the crate is won.
    if (guess && again) continue;
    const weapon = again || !p.holds ? randomWeapon(world, investment ? PRIZES : WEAPON_IDS) : p.holds;
    p.holds = null;
    equip(taker, weapon);
    p.wait = ticks(PICKUPS.respawn);
    world.events.push({ type: 'pickup', pickup: p.id, fighter: taker.id, weapon });
    if (investment) givePrize(world, taker, investment);
  }
}

/** Scratch for one tick: where each kart started it. */
const from = new Map<number, Start>();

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
  checkLifts(world);
  checkSplits(world);
  if (authority && world.splits.length) stepSwaps(world, inputs);
  pullTows(world);

  for (const f of world.fighters) {
    if (f.alive) {
      if (f.cooldown > 0) f.cooldown--;
      if (f.protection > 0) f.protection--;
      if (f.towRest > 0) f.towRest--;
      from.set(f.id, { x: f.kart.x, y: f.kart.y, z: f.kart.z });
      const tier = driftTier(f.kart);
      const idle = !f.kart.burst;
      const { x, y, z } = f.kart;
      const input = stalled(f, inputs.get(f.id) ?? NO_COMBAT_INPUT);
      // Only a fresh press can be a dodge.
      const before = authority && input.jump && !f.kart.jumpHeld && world.projectiles.length ? { ...f.kart } : null;
      if (!driveSlam(world, f, input) && !driveDash(world, f, input)) driveKart(f.kart, input, world.arena, SIM.dt, f.contact, recovery(f), isReversed(world, f), isTowed(world, f), gravityAt(world, f));
      if (authority) restStunts(f);
      if (idle && f.kart.burst) world.events.push({ type: 'driftBoost', fighter: f.id, tier });
      const { leap, landed, trick, clean } = f.contact;
      if (before && leap) watchDodges(world, f, before, input);
      if (leap >= 3) world.events.push({ type: 'flip', fighter: f.id, flip: FLIPS[leap - 3], x, y, z });
      else if (leap) world.events.push({ type: 'jump', fighter: f.id, second: leap === 2, x, y, z });
      if (landed) world.events.push({ type: 'land', fighter: f.id, speed: landed, x: f.kart.x, y: f.kart.y, z: f.kart.z });
      if (trick) world.rewards.push({ fighter: f.id, reason: 'stunt', trick: TRICKS[trick - 1], clean: clean > 0, x: f.kart.x, y: f.kart.y, z: f.kart.z });
    } else if (f.away) continue;
    else {
      // A press only counts once the wait was already over, so one made early has to be made again.
      const ready = f.respawn === 0;
      f.respawn = Math.max(0, f.respawn - 1);
      const asked = ready && !f.fireHeld && !!inputs.get(f.id)?.fire;
      if (authority && (f.manualRespawn ? asked : !f.respawn)) spawnFighter(world, f, chooseSpawn(world, f), COMBAT.protection);
    }
  }
  if (world.splits.length) driveDoubles(world, from, authority);
  if (authority) passParcels(world, from);
  stepFlings(world, from);
  stepSlams(world, from);
  stepDashes(world, from);
  stepContacts(world);
  checkTows(world, authority);

  for (const f of world.fighters) {
    const input = inputs.get(f.id);
    const held = input?.fire ?? false;
    // Keys that were taken away have to be seen up before they count as fresh.
    if (input?.dropped) f.fireLost = true;
    else if (!held) f.fireLost = false;
    const pressed = held && !f.fireHeld;
    f.flaming = false;
    if (f.alive && f.weapon) {
      const trigger = { held, pressed, fresh: pressed && !f.fireLost, dropped: !!input?.dropped, late: input?.late ?? 0, unsure: !!input?.unsure, order: input?.strike, authority };
      // Still down from the gamble, or from the copy before. Keys that were taken away have not come up.
      if (f.stack?.lock && !trigger.dropped && (!held || trigger.fresh)) f.stack.lock = false;
      if (isOffered(f)) stepOffer(world, f, trigger);
      else WEAPONS[f.weapon].step(world, f, f.stack?.lock ? { ...trigger, held: false, pressed: false, fresh: false } : trigger);
    }
    f.fireHeld = held;
  }
  throwAsked(world);
  castAsked(world);
  splitAsked(world);
  settleDashes(world);
  stepFires(world);
  stepBurns(world);
  stepStrikes(world);
  stepFields(world);
  stepProjectiles(world, authority, guess);
  stepFakes(world, authority);
  stepControl(world, authority ? undefined : guess, authority);
  stepMines(world);
  stepParcels(world);
  if (authority) {
    stepDodges(world);
    settleDamage(world);
    settleRewards(world);
    settleWasted(world);
  } else world.pending.length = world.rewards.length = world.wasted.length = 0;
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
