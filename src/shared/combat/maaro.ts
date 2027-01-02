import { noseOf } from '../flight';
import { floorAt, hug, inRamp } from '../relief';
import { SIM } from '../tuning';
import { bodies } from './bodies';
import { COMBAT, MAARO as M, ROCKET, ticks } from './config';
import { allied, hurt, push } from './damage';
import { createHit, exposed, sweepCover } from './sweep';
import type { Fighter, World } from './types';

const hit = createHit();
export const DURATION = ticks(M.duration);
/** Ticks of the second press that make it a blast. */
export const HOLD = ticks(M.hold);

/** Seconds until it goes off by itself, or 0 when it is off. Call between ticks. */
export const absorbLeft = (world: World, f: Fighter): number => (f.absorb ? Math.max(0, f.absorb.until - world.tick) / SIM.tickRate : 0);
export const chargeShare = (f: Fighter): number => (f.absorb ? f.absorb.charge / M.most : 0);
/** How far the second press is from aiming the blast, from 0 to 1. */
export const holdShare = (f: Fighter): number => (f.absorb ? Math.min(1, f.absorb.held / HOLD) : 0);
/** Letting go now would fire the blast. */
export const aimsBlast = (f: Fighter): boolean => holdShare(f) === 1;

export interface Beam { x: number; y: number; z: number; tx: number; ty: number; tz: number; /** The kart that stops it, or 0. */ target: number; solid: boolean }

/** The beam is followed in short straight pieces, so that on the ground it can hug a ramp as shots do. */
const PIECE = 0.5;
const PIECES = Math.round(M.blast.length / PIECE);

/** Where a blast fired now would go. It stops at the first rival, shielded or not, and at anything solid. Changes nothing. */
export function blastPath(world: World, f: Fighter): Beam {
  const { arena } = world;
  const k = f.kart;
  const [nx, ny, nz] = noseOf(k);
  let [x, y, z] = [k.x, k.y + ROCKET.height, k.z];
  const beam: Beam = { x, y, z, tx: x, ty: y, tz: z, target: 0, solid: false };
  const [ex, ey, ez] = [nx * PIECE, ny * PIECE, nz * PIECE];
  for (let i = 0; i < PIECES && !beam.target && !beam.solid; i++) {
    if (!k.air) y = hug(arena, x, y, z, ROCKET.height);
    beam.solid = sweepCover(arena, x, y, z, ex, ey, ez, ROCKET.radius, hit);
    let share = hit.t;
    if (ey) {
      const over = (t: number) => y + ey * t - floorAt(arena, x + ex * t, y, z + ez * t);
      if (over(share) < 0) {
        const [a, b] = [Math.max(0, over(0)), over(share)];
        share *= a / (a - b);
        beam.solid = true;
      }
      if (arena.relief && inRamp(arena.relief, x, y, z, x + ex * share, y + ey * share, z + ez * share)) [beam.solid, share] = [true, 0];
    }
    x += ex * share;
    y += ey * share;
    z += ez * share;
    let nearest = Infinity;
    for (const o of bodies(world, f.id)) {
      if (o === f || !o.alive || allied(world, o, f.id)) continue;
      const [dx, dy, dz] = [o.kart.x - x, o.kart.y - y, o.kart.z - z];
      // Only what this piece has just reached, so that the nearest is found first and nobody beyond the end.
      const along = dx * nx + (dy + COMBAT.bodyHeight) * ny + dz * nz;
      if (along > COMBAT.hitRadius || along < -COMBAT.hitRadius || along >= nearest) continue;
      // The rest is to the side: from the middle of the beam to the outside of the kart. Nobody behind the muzzle.
      const flat = Math.max(0, Math.hypot(dx - nx * along, dz - nz * along) - COMBAT.hitRadius);
      const low = dy - ny * along;
      const up = Math.max(0, low, -low - COMBAT.kartHeight);
      const ahead = (o.kart.x - k.x) * nx + (o.kart.y - k.y) * ny + (o.kart.z - k.z) * nz;
      if (ahead <= 0 || Math.hypot(flat, up) > M.blast.width / 2 || !exposed(arena, x, y, z, o)) continue;
      nearest = along;
      beam.target = o.id;
    }
  }
  if (beam.target) beam.solid = false;
  return Object.assign(beam, { tx: x, ty: y, tz: z });
}

/** Lets it all out, one way or the other, and hits everyone it reaches once. The caller empties the slot. */
export function letGo(world: World, f: Fighter, aimed: boolean, auto: boolean) {
  const { id: use, charge } = f.absorb!;
  const [x, y, z] = [f.kart.x, f.kart.y + COMBAT.bodyHeight, f.kart.z];
  const full = charge / M.most;
  const say = { type: 'maaroRelease' as const, use, fighter: f.id, auto, charge };
  if (charge <= 0) {
    world.events.push({ ...say, mode: 'fizzle', target: 0, solid: false, x, y, z, tx: x, ty: y, tz: z });
    return;
  }
  if (aimed) {
    const beam = blastPath(world, f);
    world.events.push({ ...say, mode: 'blast', ...beam });
    const o = bodies(world, f.id).find((p) => p.id === beam.target);
    if (!o) return;
    hurt(world, o, f.id, 'maaro', Math.min(M.blast.most, charge * M.blast.share), x, z);
    push(o, Math.sin(f.kart.yaw), Math.cos(f.kart.yaw), M.blast.shove * full);
    return;
  }
  world.events.push({ ...say, mode: 'burst', target: 0, solid: false, x, y, z, tx: x, ty: y, tz: z });
  for (const o of world.fighters) {
    if (o === f || !o.alive) continue;
    const [dx, dz] = [o.kart.x - x, o.kart.z - z];
    const share = 1 - Math.hypot(dx, dz, o.kart.y - f.kart.y) / M.burst.radius;
    if (share <= 0 || !exposed(world.arena, x, y, z, o)) continue;
    hurt(world, o, f.id, 'maaro', charge * M.burst.share * share, x, z);
    const flat = Math.hypot(dx, dz);
    const [ux, uz] = flat > 1e-3 ? [dx / flat, dz / flat] : [Math.sin(f.kart.yaw), Math.cos(f.kart.yaw)];
    push(o, ux, uz, M.burst.shove * full * share);
  }
}
