import { MAARO as M } from '../config';
import { DURATION, HOLD, letGo } from '../maaro';
import type { Weapon } from './weapon';
import { announce, useUp } from './weapon';

/** One press takes damage in, and a second lets it out: tapped for a burst, held for a blast. Time does it otherwise. */
export const maaro: Weapon = {
  name: 'Maaro Mujhe Maaro',
  noun: 'payback',
  power: 9,
  ammo: M.ammo,
  unit: 'rounds',
  step(world, f, { held, fresh, dropped, late }) {
    const a = f.absorb;
    if (!a) {
      if (!fresh || f.cooldown > 0 || !f.ammo) return;
      const id = world.nextId++;
      announce(world, f);
      world.events.push({ type: 'fire', fighter: f.id, weapon: 'maaro', shot: id });
      f.protection = 0;
      f.ammo = 0;
      f.absorb = { id, until: world.tick + DURATION, charge: 0, held: 0 };
      return;
    }
    const release = (aimed: boolean, auto = false) => {
      letGo(world, f, aimed, auto);
      useUp(world, f);
    };
    // First, so that a key on the last tick changes nothing.
    if (world.tick >= a.until) release(false, true);
    // Taken away is not let go.
    else if (dropped) a.held = 0;
    else if (a.held && !held) release(a.held - late >= HOLD);
    else if (a.held) a.held++;
    else if (fresh) a.held = 1 + late;
  },
};
