import { BALANCE } from '../balance';
import { createEvents, type KartState } from '../kart';
import { driveKart } from '../relief';
import { SIM } from '../tuning';
import { COMBAT, DODGE, ROCKET as R, ticks } from './config';
import { isReversed } from './control';
import { gravityAt } from './lift';
import { flyRocket } from './projectiles';
import { isHeld } from './ruko';
import { meetsBody } from './sweep';
import { isTowed } from './tow';
import type { CombatInput, Dodge, Fighter, Projectile, World } from './types';

/** Further off than this, no rocket can arrive within the window. */
const reach = () => (R.speed * 2 + 40) * BALANCE.dodge.window + COMBAT.hitRadius;
const ev = createEvents();

const guarded = (f: Fighter) => f.shield > 0 || f.protection > 0;

/** Runs a copy of the rocket and of the kart without its jump, to see whether they would have met in time. */
function wouldHit(world: World, f: Fighter, rocket: Projectile, before: KartState, input: CombatInput, reversed: boolean, towed: boolean): boolean {
  const [p, k] = [{ ...rocket }, { ...before }];
  const still = { ...input, jump: false };
  const window = ticks(BALANCE.dodge.window);
  for (let t = 0; t < window; t++) {
    driveKart(k, still, world.arena, SIM.dt, ev, undefined, reversed, towed, gravityAt(world, f, world.tick + t));
    const flight = flyRocket(world.arena, p);
    const met = meetsBody(p, k, COMBAT.hitRadius);
    if (met >= 0 && met <= flight.end) return true;
    if (flight.blocked) return false;
    flight.go(1);
  }
  return false;
}

/** Call when a kart has just jumped or flipped. `before` is the kart as it was before that tick. */
export function watchDodges(world: World, f: Fighter, before: KartState, input: CombatInput) {
  if (guarded(f)) return;
  const far = reach();
  for (const p of world.projectiles) {
    if (p.kind !== 'rocket' || p.owner === f.id || Math.hypot(p.x - before.x, p.z - before.z) > far) continue;
    if (world.dodges.some((d) => d.rocket === p.id && d.fighter === f.id) || !wouldHit(world, f, p, before, input, isReversed(world, f), isTowed(world, f))) continue;
    world.dodges.push({ rocket: p.id, fighter: f.id, owner: p.owner, vx: p.vx, vz: p.vz, near: Infinity, passed: false, over: false });
  }
}

/** Least distance this tick between a rocket and the outside of a kart's hit volume. Zero inside it. */
function clearance(p: Projectile, k: KartState): number {
  let least = Infinity;
  const STEPS = 6;
  for (let i = 0; i <= STEPS; i++) {
    const back = (i / STEPS) * SIM.dt;
    const flat = Math.hypot(p.x - p.vx * back - (k.x - k.vx * back), p.z - p.vz * back - (k.z - k.vz * back));
    const up = p.y - (k.y - k.vy * back);
    least = Math.min(least, Math.hypot(Math.max(0, flat - COMBAT.hitRadius), Math.max(0, up - COMBAT.kartHeight, -COMBAT.underbody - up)));
  }
  return least;
}

/**
 * Follows every rocket someone jumped away from, and pays once it is gone for good: past the kart, and too far off or already
 * burst without hurting it. Runs after the rockets have moved and before damage is settled. An entry stays for as long
 * as its rocket flies, so the same rocket can never pay the same kart twice.
 */
export function stepDodges(world: World) {
  if (!world.dodges.length) return;
  const pay = (d: Dodge, { kart: k }: Fighter) => {
    d.over = true;
    if (d.near <= DODGE.clearance) world.rewards.push({ fighter: d.fighter, reason: 'dodge', rocket: d.rocket, x: k.x, y: k.y, z: k.z });
  };
  world.dodges = world.dodges.filter((d) => {
    const f = world.fighters.find((o) => o.id === d.fighter);
    const p = world.projectiles.find((o) => o.id === d.rocket);
    if (!f) return false;
    if (!f.alive || guarded(f)) d.over = true;
    if (!p) {
      // Held by a Ruko, it is not gone for good. Nor can it pay again once that lets it go.
      if (isHeld(world, d.rocket)) return d.over = true;
      const hurt = world.pending.some((h) => h.target === f.id && h.weapon === 'rocket' && h.attacker === d.owner);
      if (!d.over && d.passed && !hurt) pay(d, f);
      return false;
    }
    // Turned round by a bat or a horn, whoever swung it.
    if (p.owner !== d.owner || p.vx !== d.vx || p.vz !== d.vz) d.over = true;
    if (d.over) return true;
    const { kart: k } = f;
    d.near = Math.min(d.near, clearance(p, k));
    d.passed = (p.x - k.x) * (p.vx - k.vx) + (p.z - k.z) * (p.vz - k.vz) > 0;
    if (d.passed && Math.hypot(p.x - k.x, p.z - k.z, k.y + COMBAT.bodyHeight - p.y) >= R.blast.radius) pay(d, f);
    return true;
  });
}
