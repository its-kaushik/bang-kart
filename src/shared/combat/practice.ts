import { forwardSpeed } from '../kart';
import { clamp, wrapAngle } from '../math';
import { SIM } from '../tuning';
import type { Spawn } from '../map';
import { clearStrikes, HOLD } from './airstrike';
import { LANDMINE, ticks, type WeaponId } from './config';
import type { CombatInput, Fighter, World } from './types';
import { addFighter, equip, NO_COMBAT_INPUT, spawnFighter } from './world';

/** Practice dummies. They drive with the same controls as a player, and only shoot when ordered to. */
export interface Dummy {
  fighter: Fighter;
  route: readonly (readonly [number, number])[];
  /** Cruising speed in m/s. */
  speed: number;
  next: number;
  stuck: number;
  reverse: number;
  /** A shot being wound up. `wait` is ticks until it fires, `at` is who it is aimed at. */
  order: { weapon: WeaponId; wait: number; at: Fighter | null; /** Where that one was last in plain view. */ seen?: { x: number; z: number } } | null;
}

/** How long a practice shot warns before it fires, and for how long before firing the aim is locked. */
export const TELEGRAPH = 1.2;
const LOCK = ticks(0.25);
/** Seconds until a dummy presses again: from its hook to its throw, from its lift to its slam, and from hiding to its dash. */
const AGAIN: Partial<Record<WeaponId, number>> = { tow: 2, utha: 0.9, stealth: 1.5 };

export interface DummyPlan { name: string; x: number; z: number; y?: number; yaw: number; speed?: number; route?: [number, number][] }

const TURN = Math.PI / 2;
export const DEPOT_DUMMIES: readonly DummyPlan[] = [
  { name: 'Dummy 1', x: 12, z: 33, yaw: -TURN },
  { name: 'Dummy 2', x: 2, z: 0, yaw: 0.6 },
  {
    name: 'Dummy 3', x: 20, z: 37, yaw: TURN, speed: 13,
    route: [[38, 37], [46, 28], [46, -28], [38, -36], [-38, -36], [-46, -28], [-46, 28], [-38, 37]],
  },
  {
    name: 'Dummy 4', x: -30, z: 11, yaw: -TURN, speed: 9,
    route: [[-38, 15], [-38, 28], [-15, 28], [-14.8, 22], [-14, 11], [-30, 11]],
  },
  {
    name: 'Dummy 5', x: 30, z: -11, yaw: TURN, speed: 9,
    route: [[38, -15], [38, -28], [15, -28], [14.8, -22], [14, -11], [30, -11]],
  },
];

const homeOf = ({ x, z, yaw, y }: DummyPlan): Spawn => ({ x, z, yaw, ...(y && { y }) });

export const addDummies = (world: World, plans = DEPOT_DUMMIES): Dummy[] => plans.map((p) => {
  const at = homeOf(p);
  return {
    fighter: addFighter(world, { name: p.name, at, home: at, collects: false }),
    route: p.route ?? [], speed: p.speed ?? 0, next: 0, stuck: 0, reverse: 0, order: null,
  };
});

/**
 * Has a dummy use a real weapon after a warning. It goes through the same controls, launch and flight as a
 * player's shot. Returns false when the dummy is destroyed or already winding one up.
 */
export function orderDummy(d: Dummy, weapon: WeaponId, at: Fighter | null, seconds: number = TELEGRAPH): boolean {
  if (!d.fighter.alive || d.order) return false;
  equip(d.fighter, weapon);
  d.order = { weapon, at, wait: Math.max(1, ticks(seconds)) };
  return true;
}

function followOrder(d: Dummy): CombatInput {
  const { fighter, order } = d;
  if (!order) return NO_COMBAT_INPUT;
  const { kart } = fighter;
  // In hiding, someone is only where they were last seen. From the start of an order that is straight ahead.
  if (order.at?.alive && !order.at.cloak) order.seen = { x: order.at.kart.x, z: order.at.kart.z };
  const { seen } = order;
  if (order.at?.alive && seen && order.wait > LOCK) kart.yaw = Math.atan2(seen.x - kart.x, seen.z - kart.z);
  const fire = --order.wait <= 0;
  // Held down to aim first, then called on wherever its target is by then.
  if (order.weapon === 'airstrike') {
    if (!fire) return { ...NO_COMBAT_INPUT, fire: order.wait <= HOLD };
    d.order = null;
    const { x, z } = seen ?? { x: kart.x + Math.sin(kart.yaw) * 15, z: kart.z + Math.cos(kart.yaw) * 15 };
    return { ...NO_COMBAT_INPUT, strike: { token: fighter.aims, x, z, yaw: fighter.aim?.yaw ?? 0 } };
  }
  // A second press, to throw whoever it caught, to slam, or to dash.
  const { weapon } = order;
  const again = AGAIN[weapon];
  if (fire) d.order = again && fighter.ammo ? { weapon, at: null, wait: ticks(again) } : null;
  return { ...NO_COMBAT_INPUT, fire };
}

export function steerDummy(d: Dummy): CombatInput {
  if (!d.fighter.alive || (d.order && d.order.weapon in AGAIN && d.fighter.weapon !== d.order.weapon)) d.order = null;
  if (d.order?.at) return followOrder(d);
  const drive = followRoute(d);
  if (!d.order) return drive;
  const { fire, strike } = followOrder(d);
  return { ...drive, fire, strike };
}

function followRoute(d: Dummy): CombatInput {
  const { kart, alive } = d.fighter;
  if (!alive || !d.route.length) {
    d.next = d.stuck = d.reverse = 0;
    return NO_COMBAT_INPUT;
  }
  let [x, z] = d.route[d.next];
  if (Math.hypot(x - kart.x, z - kart.z) < 3.5) {
    d.next = (d.next + 1) % d.route.length;
    [x, z] = d.route[d.next];
  }
  const error = wrapAngle(Math.atan2(x - kart.x, z - kart.z) - kart.yaw);
  const speed = forwardSpeed(kart);

  // Back off for a moment after being shoved into something.
  d.stuck = d.reverse === 0 && speed < 1 ? d.stuck + 1 : 0;
  if (d.stuck > SIM.tickRate) d.reverse = SIM.tickRate * 0.8;
  if (d.reverse > 0) {
    d.reverse--;
    return { ...NO_COMBAT_INPUT, brake: true, steer: clamp(error * 3, -1, 1) };
  }
  const target = Math.abs(error) > 0.6 ? Math.min(6, d.speed) : d.speed;
  return { ...NO_COMBAT_INPUT, throttle: speed < target, brake: speed > target + 3, steer: clamp(-error * 3, -1, 1) };
}

/** Where everyone stands for one practice drill. Anything not mentioned keeps doing what it was doing. */
export interface Drill {
  player: Spawn;
  dummies: { index: number; at: Spawn; speed?: number; route?: [number, number][] }[];
  /** An armed mine belonging to the first dummy. */
  mine?: { x: number; z: number; y?: number };
}

const facing = (x: number, z: number, tx: number, tz: number): Spawn => ({ x, z, yaw: Math.atan2(tx - x, tz - z) });

export const DRILLS = {
  /** North straight. Dummy 1 fires rockets from 30 m, Dummy 2 throws grenades from 15 m. */
  lane: {
    player: { x: -22, z: 31, yaw: TURN },
    dummies: [{ index: 0, at: facing(8, 31, -22, 31) }, { index: 1, at: facing(-8, 26, -22, 31) }],
  },
  /** One dummy in the open, one behind the low barrier in the yard, and an armed mine. */
  cover: {
    player: facing(-13, 27.4, -10, 22),
    dummies: [{ index: 0, at: facing(-15.5, 19.5, -13, 27.4) }, { index: 1, at: facing(-9, 20.2, -13, 27.4) }],
    mine: { x: -13.8, z: 22.6 },
  },
  /** Two karts circle nose to tail past the player, so the second drives through the first one's fire. */
  fire: {
    player: { x: -22, z: 31, yaw: TURN },
    dummies: [
      { index: 0, at: { x: -16, z: 31, yaw: 0 }, speed: 7, route: [[-16, 35.5], [-7, 35.5], [-7, 26.5], [-16, 26.5]] },
      { index: 1, at: { x: -16, z: 26.5, yaw: 0 }, speed: 7, route: [[-16, 35.5], [-7, 35.5], [-7, 26.5], [-16, 26.5]] },
    ],
  },
} satisfies Record<string, Drill>;

/** Parks an armed mine that belongs to a dummy. */
export function parkMine(world: World, owner: Fighter, x: number, z: number, y = 0) {
  world.mines.push({ id: world.nextId++, owner: owner.id, x, y, z, vx: 0, vz: 0, age: ticks(LANDMINE.armTime), ownerLeft: true });
}

/** Clears the floor and moves everyone into place, at full health. */
export function startDrill(world: World, player: Fighter, dummies: Dummy[], drill: Drill) {
  world.projectiles.length = world.mines.length = world.fires.length = world.parcels.length = world.strikes.length = world.tows.length = world.lifts.length = world.splits.length = world.fakes.length = 0;
  // Knocked out, they come straight back to the drill.
  player.home = drill.player;
  spawnFighter(world, player, drill.player);
  for (const p of drill.dummies) {
    const d = dummies[p.index];
    spawnFighter(world, d.fighter, p.at);
    d.fighter.home = p.at;
    Object.assign(d, { route: p.route ?? [], speed: p.speed ?? 0, next: 0, stuck: 0, reverse: 0, order: null });
  }
  if (drill.mine) parkMine(world, dummies[drill.dummies[0].index].fighter, drill.mine.x, drill.mine.z, drill.mine.y);
}

/** Puts every dummy back to its usual spot and route. */
export function endDrill(world: World, player: Fighter, dummies: Dummy[], plans = DEPOT_DUMMIES) {
  player.home = null;
  clearStrikes(world);
  world.parcels.length = world.splits.length = world.fakes.length = 0;
  dummies.forEach((d, i) => {
    const { route, speed } = plans[i];
    d.fighter.home = homeOf(plans[i]);
    d.fighter.collects = false;
    d.fighter.team = undefined;
    d.fighter.name = plans[i].name;
    spawnFighter(world, d.fighter, d.fighter.home);
    Object.assign(d, { route: route ?? [], speed: speed ?? 0, next: 0, stuck: 0, reverse: 0, order: null });
  });
}

/** What a map offers in practice: the usual dummies, and where each drill takes place. */
export interface Course { dummies: readonly DummyPlan[]; drills: Record<keyof typeof DRILLS, Drill> }
export const DEPOT_COURSE: Course = { dummies: DEPOT_DUMMIES, drills: DRILLS };
