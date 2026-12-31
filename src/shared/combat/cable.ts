import { TOW, ticks } from './config';
import { clearWeapon, fighterById } from './damage';
import type { Fighter, Tow, TowEnd, World } from './types';
import { RAM } from '../tuning';

/** Kept apart from tow.ts and free of anything that needs the arena, because damage itself has to end cables. */

const IMMUNITY = ticks(TOW.immunity);
const CARRY = ticks(RAM.carry);

/** Takes a cable away and lets its kart go, at the speed it has. The caller says why. */
export function unhook(world: World, t: Tow) {
  world.tows = world.tows.filter((o) => o !== t);
  const [owner, target] = [fighterById(world, t.owner), fighterById(world, t.target)];
  if (target) {
    target.towRest = IMMUNITY;
    // Faster than its own engine allows, it eases off as after a ram.
    if (target.alive) target.kart.shoved = Math.max(target.kart.shoved, CARRY);
  }
  if (owner?.alive && owner.weapon === 'tow' && !owner.ammo) {
    world.events.push({ type: 'weaponEmpty', fighter: owner.id, weapon: 'tow' });
    clearWeapon(owner);
  }
  return { owner, target };
}

/** Ends a cable without throwing anybody. */
export function endTow(world: World, t: Tow, reason: TowEnd) {
  const { owner, target } = unhook(world, t);
  const [a, b] = [owner?.kart ?? target?.kart, target?.kart ?? owner?.kart];
  world.events.push({
    type: 'towEnd', tow: t.id, fighter: t.owner, target: t.target, reason,
    x: ((a?.x ?? 0) + (b?.x ?? 0)) / 2, y: ((a?.y ?? 0) + (b?.y ?? 0)) / 2, z: ((a?.z ?? 0) + (b?.z ?? 0)) / 2,
  });
}

/** Ends the cable this kart is on. With `role`, only when it is at that end. */
export function endTowOf(world: World, fighter: number, reason: TowEnd, role?: 'owner' | 'target') {
  for (const t of world.tows) if ((role !== 'target' && t.owner === fighter) || (role !== 'owner' && t.target === fighter)) endTow(world, t, reason);
}

/** Forgets everything about cables and throws for a kart that is knocked out, reset or taken away. */
export function dropTow(world: World, f: Fighter) {
  endTowOf(world, f.id, 'lost');
  f.flung = null;
  f.towRest = 0;
}
