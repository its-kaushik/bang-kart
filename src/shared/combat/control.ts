import { circleVsBox, type Contact } from '../collision';
import type { KartState } from '../kart';
import { floorAt, meetsKart, sameLevel, slopeAt } from '../relief';
import { HANDLING, SIM } from '../tuning';
import { COMBAT, CONTROL as C, PICKUPS, ticks } from './config';
import { fighterById } from './damage';
import { flyRocket } from './projectiles';
import { meetKarts } from './sweep';
import type { Arena, ControlEffect, Fighter, Projectile, World } from './types';

const LIFE = ticks(C.life);
const DURATION = ticks(C.duration);
const IMMUNITY = ticks(C.immunity);

/** Whether the tick being run has this kart's steering swapped. */
export const isReversed = (world: World, f: Fighter): boolean => !!f.control && world.tick <= f.control.until;
/** Seconds of swapped steering still to come. Call between ticks. */
export const reversedLeft = (world: World, f: Fighter): number => (f.control ? Math.max(0, f.control.until - world.tick) / SIM.tickRate : 0);

/** Flies like a rocket, and swaps the steering of the first rival it meets. Only with `authority` does it take effect. */
export function stepControlShot(world: World, p: Projectile, authority: boolean): boolean {
  const { blocked, end, go } = flyRocket(world.arena, p);
  const [met] = meetKarts(world, p, COMBAT.hitRadius, end);
  go(met ? met.t : end);
  p.age++;
  if (!met && !blocked && p.age < LIFE) return true;
  const { id, owner, x, y, z } = p;
  // Nobody is at the wheel of a double.
  const f = met && fighterById(world, met.fighter.id);
  const miss = (reason: 'solid' | 'expired' | 'blocked' | 'immune') => {
    world.events.push({ type: 'controlMiss', shot: id, fighter: owner, target: f?.id ?? 0, reason, x, y, z });
    return false;
  };
  if (!met) return miss(blocked ? 'solid' : 'expired');
  if (!f) return miss('immune');
  if (f.shield || f.protection) return miss('blocked');
  if (f.control) return miss('immune');
  if (!authority) return false;
  const until = world.tick + DURATION;
  // Rounded as in a snapshot, so that every browser puts the fake crates in the same places as the server.
  const [kx, ky, kz, yaw] = [f.kart.x, f.kart.y, f.kart.z, f.kart.yaw].map(Math.fround);
  f.control = { id, attacker: owner, until, x: kx, y: ky, z: kz, yaw, popped: 0 };
  world.events.push({ type: 'controlHit', shot: id, attacker: owner, target: f.id, until, x, y, z });
  return false;
}

export interface Decoy { index: number; x: number; y: number; z: number }

const contact: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
/** Ways to turn from where the kart was heading, and distances, in order of how tempting they are. */
const TURNS = [0.45, 0.7, 0.25, 1, 1.35, 0.1, 1.65];
const REACHES = [13, 10.5, 16, 8.5, 19];
const STRIDE = 0.5;
/** Largest change of height in one stride that wheels roll over. */
const STEP = 0.6;

/** Height of the ground at the end of a straight drive from where the kart was hit, or null when something is in the way. */
function driveTo(arena: Arena, from: ControlEffect, x: number, z: number): number | null {
  const far = Math.hypot(x - from.x, z - from.z);
  const near = arena.solids.filter((s) => Math.hypot(s.x - from.x, s.z - from.z) < far + Math.hypot(s.hx, s.hz) + C.decoys.wall);
  const free = (px: number, pz: number, y: number, room: number) =>
    !near.some((s) => meetsKart(s, { air: 0, y } as KartState) && circleVsBox(px, pz, room, s, contact));
  let ground = floorAt(arena, from.x, from.y, from.z);
  // Hit in the air or on a roof, it first has to come down.
  let down = false;
  const steps = Math.ceil(far / STRIDE);
  for (let i = 0; i <= steps; i++) {
    const [px, pz] = [from.x + ((x - from.x) * i) / steps, from.z + ((z - from.z) * i) / steps];
    const next = floorAt(arena, px, ground + STEP, pz);
    if (Math.abs(next - ground) > STEP) return null;
    ground = next;
    if (free(px, pz, ground, HANDLING.radius + 0.1)) down = true;
    else if (down || from.y <= ground + STEP || !free(px, pz, from.y, HANDLING.radius)) return null;
  }
  return Math.abs(slopeAt(arena, x, ground, z)) < 0.05 && free(x, z, ground, C.decoys.wall) ? ground : null;
}

const known = new WeakMap<Arena, { key: string; list: Decoy[] }[]>();

/**
 * Where the fake crates of one effect stand: on open ground at the victim's level, straight ahead or to the side, one on
 * each side when there is room. Follows from the effect and the map alone, so nobody has to be told. There may be fewer than two.
 */
export function decoysOf(arena: Arena, c: ControlEffect): readonly Decoy[] {
  const key = `${c.id} ${c.x} ${c.z}`;
  let cache = known.get(arena);
  if (!cache) known.set(arena, cache = []);
  const old = cache.find((o) => o.key === key);
  if (old) return old.list;

  const D = C.decoys;
  const list: Decoy[] = [];
  const clear = (points: readonly { x: number; z: number; y?: number }[], x: number, y: number, z: number, gap: number) =>
    !points.some((p) => sameLevel(p.y ?? 0, y) && Math.hypot(p.x - x, p.z - z) < gap);
  const first = c.id % 2 ? 1 : -1;
  const find = (side: number) => {
    for (const turn of TURNS) for (const far of REACHES) {
      const a = c.yaw + side * turn;
      const [x, z] = [c.x + Math.sin(a) * far, c.z + Math.cos(a) * far];
      if (list.some((o) => Math.hypot(o.x - x, o.z - z) < D.apart)) continue;
      const y = driveTo(arena, c, x, z);
      if (y === null || !clear(arena.pickups, x, y, z, D.crate) || !clear(arena.pads, x, y, z, D.pad) || !clear(arena.spawns, x, y, z, D.spawn)) continue;
      list.push({ index: list.length, x, y, z });
      return;
    }
  };
  for (const side of [first, -first, first]) if (list.length < D.count) find(side);
  cache.push({ key, list });
  // Eight karts can be affected at a time.
  if (cache.length > 16) cache.shift();
  return list;
}

/** The fake crates this kart's driver should see now. For nobody else's eyes. */
export const decoysLeft = (world: World, f: Fighter): readonly Decoy[] =>
  (f.alive && f.control && reversedLeft(world, f) ? decoysOf(world.arena, f.control).filter((d) => !(f.control!.popped >> d.index & 1)) : []);

/** Pops fake crates that have been driven through, and forgets effects that are over. Without `authority`, only for `guess`. */
export function stepControl(world: World, guess: Fighter | undefined, authority: boolean) {
  for (const f of world.fighters) {
    const c = f.control;
    if (!c) continue;
    if (world.tick >= c.until + IMMUNITY) {
      f.control = null;
      continue;
    }
    if (!f.alive || (!authority && f !== guess) || world.tick > c.until) continue;
    for (const d of decoysOf(world.arena, c)) {
      if (c.popped >> d.index & 1 || !sameLevel(f.kart.y, d.y) || Math.hypot(f.kart.x - d.x, f.kart.z - d.z) >= PICKUPS.radius) continue;
      c.popped |= 1 << d.index;
      world.events.push({ type: 'decoyPop', fighter: f.id, control: c.id, index: d.index, x: d.x, y: d.y, z: d.z });
    }
  }
}
