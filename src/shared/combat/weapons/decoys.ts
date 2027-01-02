import { DECOYS as D } from '../config';
import { askSplit } from '../doubles';
import { splitOf } from '../split';
import type { Weapon } from './weapon';
import { announce, useUp } from './weapon';

/** One press sends out three doubles. Changing places with one of them is an order of its own, not a press. See `CombatInput.swap`. */
export const decoys: Weapon = {
  name: 'Teen Guna Lagaan',
  noun: 'double',
  power: 14,
  ammo: D.ammo,
  unit: 'rounds',
  step(world, f, { fresh, authority }) {
    if (!f.ammo) {
      // Cleared away with everything else, or over while its driver was not there.
      if (authority && !splitOf(world, f)) useUp(world, f);
      return;
    }
    if (!fresh || f.cooldown > 0) return;
    if (authority) return askSplit(f);
    // A browser waits to be told where they come out.
    announce(world, f);
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'decoys', shot: world.nextId });
    f.protection = 0;
    f.ammo = 0;
  },
};
