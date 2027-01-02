import { SIM } from '../tuning';
import { DECOYS, ticks, type WeaponId } from './config';
import { fighterById, finishItem } from './damage';
import type { Double, Fighter, Split, SplitEnd, World } from './types';

/** Who has doubles out, and how that ends. Kept apart from doubles.ts and free of anything that needs the arena, because damage itself has to end it. */

const REST = ticks(DECOYS.rest);

/** The doubles this driver has out. */
export const splitOf = (world: World, f: { id: number }): Split | undefined => (world.splits.length ? world.splits.find((s) => s.owner === f.id) : undefined);
/** Seconds left. Call between ticks. */
export const splitLeft = (world: World, s: Split): number => Math.max(0, s.until - world.tick) / SIM.tickRate;
/** The double this fighter's hook has hold of. */
export function mockTowOf(world: World, f: Fighter): Double | undefined {
  for (const s of world.splits) for (const d of s.doubles) if (d.tow?.by === f.id) return d;
  return undefined;
}

/** Any that are left vanish. The item is used up, unless its driver is out. */
export function endSplit(world: World, s: Split, reason: SplitEnd) {
  world.splits = world.splits.filter((o) => o !== s);
  for (const d of s.doubles) d.alive = false;
  const owner = fighterById(world, s.owner);
  world.events.push({ type: 'splitEnd', use: s.id, fighter: s.owner, reason, x: owner?.kart.x ?? 0, y: owner?.kart.y ?? 0, z: owner?.kart.z ?? 0 });
  if (!owner?.alive || owner.weapon !== 'decoys' || owner.ammo) return;
  // Only kept when another copy follows.
  owner.cooldown = REST;
  finishItem(world, owner);
}

/** For a driver who is knocked out, reset or taken away. */
export function dropSplit(world: World, f: Fighter, reason: 'ko' | 'lost') {
  const s = splitOf(world, f);
  if (s) endSplit(world, s, reason);
}

/** Ends those whose time is up or whose driver is gone. Runs before anybody drives. While a driver's line is down, they go on. */
export function checkSplits(world: World) {
  for (const s of world.splits) {
    const owner = fighterById(world, s.owner);
    if (!owner || (!owner.alive && !owner.away) || owner.weapon !== 'decoys' || owner.ammo) endSplit(world, s, 'lost');
    else if (world.tick >= s.until) endSplit(world, s, 'timeout');
  }
}

/** Takes one double away. Its attacker, and nobody else, is told of a knockout. Nothing is ever paid for it. */
export function popDouble(world: World, d: Double, attacker: number, weapon: WeaponId, reason: 'hit' | 'dash' | 'tow') {
  const s = world.splits.find((o) => o.id < d.id && d.id <= o.id + DECOYS.count);
  if (!s || !d.alive) return;
  d.alive = false;
  s.doubles = s.doubles.filter((o) => o !== d);
  const at = { x: d.kart.x, y: d.kart.y, z: d.kart.z };
  world.events.push({ type: 'doublePop', use: s.id, double: d.id, fighter: s.owner, attacker, weapon, reason, ...at });
  world.events.push({ type: 'mockKo', attacker, fighter: s.owner, double: d.id, weapon, ...at });
  if (!s.doubles.length && !s.waiting.length) endSplit(world, s, 'spent');
}

/** Lets real hits on doubles show, once everything real is settled. Whoever was knocked out on the same tick has taken theirs along. */
export function settleWasted(world: World) {
  for (const { double, attacker, weapon, amount, x, z, dash } of world.wasted) {
    const s = world.splits.find((o) => o.id < double && double <= o.id + DECOYS.count);
    const d = s?.doubles.find((o) => o.id === double);
    if (!s || !d) continue;
    const taken = Math.min(amount, d.hp);
    d.hp -= taken;
    if (d.hp < 1e-6) d.hp = 0;
    world.events.push({ type: 'doubleHit', use: s.id, double, fighter: s.owner, attacker, weapon, amount: taken, hp: d.hp, x, z });
    if (!d.hp || dash) popDouble(world, d, attacker, weapon, dash ? 'dash' : 'hit');
  }
  world.wasted.length = 0;
}
