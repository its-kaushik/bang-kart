import { sameLevel } from '../relief';
import { SIM } from '../tuning';
import { FLAMETHROWER as F, ticks } from './config';
import { allied, hurt } from './damage';
import { exposed } from './sweep';
import type { Fighter, World } from './types';

const LIFE = ticks(F.trail.life);
export const BURN = ticks(F.burnTime);

/** Lights a kart, or tops its burn back up. Shields and spawn protection stop it. */
export function ignite(world: World, target: Fighter, attacker: number, source: 'flame' | 'trail') {
  if (target.shield > 0 || target.protection > 0 || allied(world, target, attacker)) return;
  // Direct flames outrank burning floor for the credit.
  if (source === 'trail' && target.scorched) return;
  if (target.burn === 0) world.events.push({ type: 'ignite', target: target.id, attacker, source });
  target.burn = BURN;
  target.burnFrom = attacker;
  if (source === 'trail') return;
  target.scorched = true;
  // Only a direct hit leaves fire behind, and only a direct hit renews that. So fire cannot spread for ever.
  target.trailing = BURN;
}

/** Ages burning floor, lights whoever drives through it, then lays more behind directly lit karts. */
export function stepFires(world: World) {
  world.fires = world.fires.filter((s) => ++s.age < LIFE);
  for (const s of world.fires) {
    for (const f of world.fighters) {
      if (!f.alive || f.id === s.victim || f.id === s.owner) continue;
      if (!sameLevel(f.kart.y, s.y) || Math.hypot(f.kart.x - s.x, f.kart.z - s.z) > F.trail.radius) continue;
      if (exposed(world.arena, s.x, s.y + 0.3, s.z, f)) ignite(world, f, s.owner, 'trail');
    }
  }
  for (const f of world.fighters) {
    if (!f.alive || f.trailing === 0) continue;
    f.trailing--;
    const { x, y, z, air } = f.kart;
    // Nothing to burn up there.
    if (air) continue;
    const last = world.fires.findLast((s) => s.victim === f.id);
    if (last && Math.hypot(last.x - x, last.y - y, last.z - z) < F.trail.spacing) continue;
    world.fires.push({ id: world.nextId++, owner: f.burnFrom, victim: f.id, x, y, z, age: 0 });
    if (world.fires.length > F.trail.max) world.fires.shift();
  }
}

/** Lingering damage, which waits while the flames themselves are on the kart. */
export function stepBurns(world: World) {
  for (const f of world.fighters) {
    if (!f.alive || f.burn === 0) continue;
    if (f.scorched) {
      f.scorched = false;
      continue;
    }
    f.burn--;
    // Protected karts burn out without being hurt.
    if (f.shield > 0 || f.protection > 0) continue;
    hurt(world, f, f.burnFrom, 'flamethrower', F.burnPerSecond * SIM.dt, f.kart.x, f.kart.z, true);
  }
}
