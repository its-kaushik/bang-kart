import { RUKO as K } from '../config';
import { DURATION, HOLD, letGo, SPENT } from '../ruko';
import type { Weapon } from './weapon';
import { announce, useUp } from './weapon';

/** One press opens the field. After that a tap lets go of the oldest shot, and a hold of all of them. Time does that otherwise. */
export const ruko: Weapon = {
  name: 'Ruko Zara, Sabar Karo',
  noun: 'returned shot',
  power: 1,
  ammo: K.ammo,
  unit: 'rounds',
  step(world, f, { held, fresh, dropped, late, unsure }) {
    const r = f.ruko;
    if (!r) {
      if (!fresh || f.cooldown > 0 || !f.ammo) return;
      const id = world.nextId++;
      announce(world, f);
      world.events.push({ type: 'fire', fighter: f.id, weapon: 'ruko', shot: id });
      f.protection = 0;
      f.ammo = 0;
      f.ruko = { id, until: world.tick + DURATION, held: 0, shots: [] };
      return;
    }
    const end = (mode: 'all' | 'auto') => {
      letGo(world, f, mode);
      useUp(world, f);
    };
    // First, so that a key on the last tick changes nothing.
    if (world.tick >= r.until) return end('auto');
    // Taken away is not let go.
    if (dropped) r.held = 0;
    else if (r.held && !held) {
      const pressed = r.held === SPENT ? 0 : r.held - late;
      r.held = 0;
      if (!pressed || !r.shots.length) return;
      if (pressed >= HOLD) end('all');
      else letGo(world, f, 'one');
    } else if (held && r.held !== SPENT && (r.held || fresh)) {
      r.held = Math.min(SPENT - 1, r.held ? r.held + 1 : 1 + late);
      if (r.held < HOLD || unsure) return;
      if (r.shots.length) end('all');
      else r.held = SPENT;
    }
  },
};
