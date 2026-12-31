import { STEALTH as S } from '../config';
import { endCloak } from '../cloak';
import { commitDash, DURATION } from '../stealth';
import type { Weapon } from './weapon';
import { announce } from './weapon';

/** One press hides the kart. A second one sends it off along its nose. It keeps the slot, with no ammo, until all of that is over. */
export const stealth: Weapon = {
  name: 'Mr. India',
  noun: 'ambush',
  power: 8,
  ammo: S.ammo,
  unit: 'rounds',
  step(world, f, { fresh }) {
    const c = f.cloak;
    if (!c) {
      if (!fresh || f.cooldown > 0 || !f.ammo) return;
      const id = world.nextId++;
      announce(world, f);
      world.events.push({ type: 'fire', fighter: f.id, weapon: 'stealth', shot: id });
      f.protection = 0;
      f.ammo = 0;
      f.cloak = { id, until: world.tick + DURATION, dash: null };
    // Committed in time, it is finished whatever the clock says.
    } else if (c.dash) return;
    // First, so that a key on the last tick changes nothing.
    else if (world.tick >= c.until) endCloak(world, f, 'timeout');
    else if (fresh) commitDash(world, f);
  },
};
