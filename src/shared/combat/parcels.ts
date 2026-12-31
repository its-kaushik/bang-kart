import { fallTo, RELIEF, sameLevel } from '../relief';
import { HANDLING, SIM } from '../tuning';
import { COMBAT, PARCEL as P, ticks } from './config';
import { isDouble } from './bodies';
import { allied, explode, fighterById } from './damage';
import type { From } from './pads';
import { exposed, sweepCircle } from './sweep';
import { passing } from './tow';
import type { Body, Fighter, Parcel, Projectile, World } from './types';

/** Where a kart was at the start of the tick, with its height. */
export interface Start extends From { y: number }

const FUSE = ticks(P.fuse);
// Counted down once on the tick it is set.
const LOCK = ticks(P.lock) + 1;
const REACH = HANDLING.radius * 2;
/** Karts are left this much apart, or less, after touching. Any closer at the start of a tick, and they never parted. */
const TOUCHING = REACH + 0.01;
/** Height of its middle above the ground, once dropped. */
const LYING = 0.3;

export const carriedBy = (world: World, fighter: number): Parcel | undefined => world.parcels.find((p) => p.carrier === fighter);
export const secondsLeft = (world: World, p: Parcel): number => Math.max(0, p.due - world.tick) / SIM.tickRate;

/** Whether this kart can be given a parcel at all. */
export const canCarry = (world: World, f: Fighter): boolean => f.alive && !f.shield && !f.protection && !carriedBy(world, f.id);

function ride(p: Parcel, f: Body) {
  p.x = f.kart.x;
  p.y = f.kart.y + COMBAT.bodyHeight;
  p.z = f.kart.z;
}

/** Sticks a shot to a kart and lights the fuse. Returns false when it will not stick. */
export function stickParcel(world: World, shot: Projectile, f: Body): boolean {
  // It falls through a double, and is gone.
  if (isDouble(f) || !canCarry(world, f as Fighter)) return false;
  const p: Parcel = { id: shot.id, attacker: shot.owner, passer: shot.owner, carrier: f.id, x: 0, y: 0, z: 0, due: world.tick + FUSE, lock: LOCK, barred: 0, passes: 0 };
  ride(p, f);
  world.parcels.push(p);
  world.events.push({ type: 'parcelStick', parcel: p.id, attacker: p.attacker, target: f.id, due: p.due, x: p.x, y: p.y, z: p.z });
  return true;
}

/**
 * When two karts came together during this tick, from 0 to 1, or -1 when they did not, met too gently, or were touching all along.
 * They may meet from the side or, in the air, from above. Runs before contacts push them apart.
 */
function meeting(a: Fighter, b: Fighter, from: ReadonlyMap<number, Start>): number {
  const [p, q] = [from.get(a.id), from.get(b.id)];
  if (!p || !q || !sameLevel(a.kart.y, b.kart.y)) return -1;
  const [x, z] = [b.kart.x - a.kart.x, b.kart.z - a.kart.z];
  const d = Math.hypot(x, z);
  if (d >= REACH) return -1;
  const [ox, oy, oz] = [q.x - p.x, q.y - p.y, q.z - p.z];
  const beside = Math.hypot(ox, oz) > TOUCHING;
  const above = !sameLevel(p.y, q.y);
  if (!beside && !above) return -1;
  const across = d > 1e-6 ? ((a.kart.vx - b.kart.vx) * x + (a.kart.vz - b.kart.vz) * z) / d : 0;
  const down = (Math.abs(oy) - Math.abs(b.kart.y - a.kart.y)) / SIM.dt;
  if (Math.max(beside ? across : 0, above ? down : 0) < P.closing) return -1;
  const side = beside ? Math.max(0, sweepCircle(ox, oz, x - ox, z - oz, REACH)) : 0;
  const top = above ? (Math.abs(oy) - RELIEF.level) / (down * SIM.dt) : 0;
  return Math.max(side, top);
}

/**
 * Hands parcels on between karts that have just run into each other. Everything is judged from where the karts were and how
 * they moved, before any bump, so the order they are listed in never matters: the earliest contact wins, then the lower ids.
 * A parcel that is due goes off where it is.
 */
export function passParcels(world: World, from: ReadonlyMap<number, Start>) {
  const met: { p: Parcel; to: Fighter; t: number }[] = [];
  for (const p of world.parcels) {
    const a = p.carrier && !p.lock && world.tick < p.due ? fighterById(world, p.carrier) : undefined;
    if (!a?.alive) continue;
    for (const b of world.fighters) {
      if (b === a || b.id === p.barred || !canCarry(world, b) || allied(world, b, a.id) || passing(a, b)) continue;
      const t = meeting(a, b, from);
      if (t >= 0 && exposed(world.arena, a.kart.x, a.kart.y + COMBAT.bodyHeight, a.kart.z, b)) met.push({ p, to: b, t });
    }
  }
  met.sort((m, n) => m.t - n.t || m.p.id - n.p.id || m.to.id - n.to.id);
  for (const { p, to } of met) {
    if (p.lock || carriedBy(world, to.id)) continue;
    const giver = p.carrier;
    p.passer = p.barred = giver;
    p.carrier = to.id;
    p.lock = LOCK;
    p.passes++;
    ride(p, to);
    world.events.push({ type: 'parcelPass', parcel: p.id, from: giver, to: to.id, passes: p.passes, x: p.x, y: p.y, z: p.z });
  }
}

/** Leaves a kart's parcel where that kart last was. Nobody can pick it up again. */
export function dropParcels(world: World, fighter: number) {
  for (const p of world.parcels) {
    if (p.carrier !== fighter) continue;
    p.carrier = p.barred = p.lock = 0;
    world.events.push({ type: 'parcelDrop', parcel: p.id, fighter, x: p.x, y: p.y, z: p.z });
  }
}

/** Carries parcels along, and sets off those that are due. Runs before damage is settled. */
export function stepParcels(world: World) {
  if (!world.parcels.length) return;
  world.parcels = world.parcels.filter((p) => {
    let carrier = p.carrier ? fighterById(world, p.carrier) : undefined;
    if (p.carrier && !carrier?.alive) {
      dropParcels(world, p.carrier);
      carrier = undefined;
    }
    if (p.lock) p.lock--;
    if (carrier) {
      ride(p, carrier);
      const other = p.barred ? fighterById(world, p.barred) : undefined;
      if (!other?.alive || Math.hypot(other.kart.x - p.x, other.kart.z - p.z) >= P.clear || !sameLevel(other.kart.y, carrier.kart.y)) p.barred = 0;
    } else p.y = fallTo(world.arena, p.x, p.y - LYING, p.z, SIM.dt) + LYING;
    if (world.tick < p.due) return true;
    explode(world, p.x, p.y, p.z, {
      owner: p.passer, weapon: 'parcel', blast: P.blast, source: p.id, direct: carrier && { target: carrier, damage: P.damage },
    });
    return false;
  });
}
