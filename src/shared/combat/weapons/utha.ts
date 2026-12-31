import { UTHA as U } from '../config';
import { liftOf, ownLift } from '../lift';
import { askLift, lockSlam } from '../slam';
import type { Weapon } from './weapon';
import { useUp } from './weapon';

/** One press lifts everyone near. A second, in the air, slams down. It keeps the slot in between, with no ammo, until all of that is over. */
export const utha: Weapon = {
  name: 'Utha Le Re Baba',
  noun: 'divine slam',
  power: 10,
  ammo: U.ammo,
  unit: 'rounds',
  step(world, f, { fresh, authority }) {
    if (f.ammo) {
      // One lift at a time, so whoever is in one keeps theirs for later.
      if (fresh && !f.cooldown && !liftOf(world, f)) askLift(f);
      return;
    }
    const l = ownLift(world, f);
    if (!l) {
      // Cleared away with everything else, as at the start of a drill.
      if (authority) useUp(world, f);
    } else if (fresh && !l.slam) lockSlam(world, f, l);
  },
};
