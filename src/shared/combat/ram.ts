import { clamp, lerp } from '../math';
import { RAM } from '../tuning';
import { ticks } from './config';
import { fighterById, push } from './damage';
import type { Fighter, World } from './types';

const REST = ticks(RAM.rest);
const CARRY = ticks(RAM.carry);
const NOSE = Math.cos(RAM.facing);
const QUARTER = Math.cos(RAM.quarter);

/** Counts down the pairs that have rammed. Touching or staying close starts the wait again. */
export function stepRams(world: World) {
  if (!world.rams.length) return;
  world.rams = world.rams.filter((p) => {
    const [a, b] = [fighterById(world, p.a), fighterById(world, p.b)];
    const close = a?.alive && b?.alive && Math.hypot(a.kart.x - b.kart.x, a.kart.z - b.kart.z) < RAM.clear;
    p.wait = close ? REST : p.wait - 1;
    return p.wait > 0;
  });
}

/** Keeps two karts from ramming each other until they have been apart, when their crash has already been dealt with. */
export function barRam(world: World, a: Fighter, b: Fighter) {
  const [low, high] = [Math.min(a.id, b.id), Math.max(a.id, b.id)];
  const old = world.rams.find((p) => p.a === low && p.b === high);
  if (old) old.wait = REST;
  else world.rams.push({ a: low, b: high, wait: REST });
}

/** Whether `f` is on the ground and boosting nose first into something in direction (nx, nz), and bringing enough of the speed itself. */
function attacking({ kart: k }: Fighter, nx: number, nz: number): boolean {
  return k.boosting > 0 && !k.air && k.vx * nx + k.vz * nz >= RAM.attack && Math.sin(k.yaw) * nx + Math.cos(k.yaw) * nz >= NOSE;
}

function knock(target: Fighter, by: Fighter, dx: number, dz: number, speed: number, tick: number) {
  push(target, dx, dz, speed);
  target.kart.shoved = CARRY;
  target.rammedBy = by.id;
  target.rammedAt = tick;
}

/**
 * Decides whether two karts that have just met are ramming, from their speeds before the bump. Returns what to do once the
 * bump is settled, or null for an ordinary one. (nx, nz) points from `a` to `b`, and `closing` is their speed along it.
 */
export function judgeRam(world: World, a: Fighter, b: Fighter, nx: number, nz: number, closing: number): (() => void) | null {
  if (closing < RAM.closing) return null;
  // Someone who has just respawned cannot be rammed. Their own protection stays on if they ram: only firing a weapon ends it.
  const forth = !b.protection && attacking(a, nx, nz);
  const back = !a.protection && attacking(b, -nx, -nz);
  if (!forth && !back) return null;
  const mutual = forth && back;
  const lead = mutual ? (a.kart.vx + b.kart.vx) * nx + (a.kart.vz + b.kart.vz) * nz || b.id - a.id : Number(forth) - Number(back);
  const [attacker, target] = lead > 0 ? [a, b] : [b, a];
  const [dx, dz] = lead > 0 ? [nx, nz] : [-nx, -nz];
  const hostile = mutual ? [a, b] : [attacker];
  const [low, high] = [Math.min(a.id, b.id), Math.max(a.id, b.id)];
  if (world.rams.some((p) => p.a === low && p.b === high)) return null;

  const over = attacker.kart.boosting === 3;
  const hard = clamp((closing - RAM.closing) / (RAM.hardest - RAM.closing), 0, 1);
  const { yaw } = target.kart;
  const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
  const along = fx * dx + fz * dz;
  const side = along > QUARTER ? 'rear' as const : along < -QUARTER ? 'front' as const : 'side' as const;

  return () => {
    world.rams.push({ a: low, b: high, wait: REST });
    for (const f of hostile) world.rewards.push({ fighter: f.id, reason: 'ram' });
    const [least, most] = mutual ? RAM.recoil : RAM.knock;
    const speed = lerp(least, most, hard);
    if (side === 'rear') {
      // Sent on the way it was already facing, rather than off to the side.
      const n = Math.hypot(dx + fx, dz + fz);
      knock(target, attacker, (dx + fx) / n, (dz + fz) / n, speed, world.tick);
    } else knock(target, attacker, dx, dz, speed, world.tick);
    if (mutual) knock(attacker, target, -dx, -dz, speed, world.tick);
    // The nose swings the way the kart is thrown. Not in the air, where nothing would stop the turn.
    if (side === 'side' && !target.kart.air) target.kart.yawRate += Math.sign(dx * fz - dz * fx) * lerp(RAM.spin[0], RAM.spin[1], hard);
    const [p, q] = [a.kart, b.kart];
    world.events.push({
      type: 'ram', attacker: attacker.id, target: target.id, side, mutual, over, speed: closing, knock: speed,
      x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2, nx: dx, nz: dz,
    });
  };
}
