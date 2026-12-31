import type { Hit } from '../sweep';
import { createHit } from '../sweep';
import { finishItem } from '../damage';
import type { Fighter, StrikeOrder, World } from '../types';

export interface Trigger {
  /** Fire is down now. */
  held: boolean;
  /** Fire went down on this tick. */
  pressed: boolean;
  /** The same, but not for a key that was held all through a menu or a lost line. */
  fresh: boolean;
  /** The keys were taken away on this tick, rather than let go. */
  dropped: boolean;
  /** Ticks by which news of fire going down or up on this tick was late. 0 except on the server. */
  late: number;
  /** Fire is only thought to be down. Whatever cannot be taken back has to wait. False except on the server. */
  unsure: boolean;
  /** An airstrike is being confirmed. */
  order?: StrikeOrder;
  /** Off in a browser that guesses ahead, for what only the server may decide. */
  authority: boolean;
}

/** One equippable weapon. Add a file, then list it in `weapons/index.ts`. */
export interface Weapon {
  name: string;
  /** What a knockout message calls it, when that differs from the name. */
  noun?: string;
  /** The owner's Phase 2B number. */
  power?: number;
  /** Starting `Fighter.ammo`. */
  ammo: number;
  /** How to read `Fighter.ammo`: a count of rounds, or ticks of use. */
  unit: 'rounds' | 'ticks';
  /** Runs every tick while equipped. */
  step(world: World, f: Fighter, trigger: Trigger): void;
}

/** Shared scratch. Never keep a reference between calls. */
export const hit: Hit = createHit();

/** Reports the first use of the equipped item, once per pickup. */
export function announce(world: World, f: Fighter) {
  if (f.announced || !f.weapon) return;
  f.announced = true;
  world.events.push({ type: 'activate', fighter: f.id, weapon: f.weapon });
}

/** Takes the finished item out of the slot, or puts the next copy of it there. */
export const useUp = finishItem;

/** Common bookkeeping for firing: ends spawn protection, spends ammo and empties the slot. */
export function spend(world: World, f: Fighter, cooldown: number) {
  // A shield is no attack.
  if (f.weapon !== 'shield') f.protection = 0;
  f.cooldown = cooldown;
  f.ammo--;
  if (f.ammo <= 0) useUp(world, f);
}
