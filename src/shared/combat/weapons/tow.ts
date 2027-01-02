import { TOW as T } from '../config';
import { mockTowOf, popDouble } from '../split';
import { askFling, fireHook, hookOf, towOf } from '../tow';
import type { Weapon } from './weapon';
import { announce, useUp } from './weapon';

/** Fires a hook, then throws whoever it caught. It keeps the slot in between, with no ammo. */
export const tow: Weapon = {
  name: 'Delhi Traffic Police',
  noun: 'thrown kart',
  power: 5,
  ammo: T.ammo,
  unit: 'rounds',
  step(world, f, { fresh, authority }) {
    const on = towOf(world, f);
    if (!f.ammo) {
      if (on) {
        if (fresh) askFling(on.tow);
        return;
      }
      const mock = mockTowOf(world, f);
      if (mock) {
        // Thrown, it comes apart. It only looks like a throw.
        if (!fresh || !authority) return;
        popDouble(world, mock, f.id, 'tow', 'tow');
        useUp(world, f);
      // Missed, or gone in some other way. A browser waits to be told, or a catch would look like a miss.
      } else if (authority && !hookOf(world, f)) useUp(world, f);
      return;
    }
    // One cable per kart, so whoever is on one keeps theirs for later.
    if (!fresh || f.cooldown > 0 || on) return;
    const id = world.nextId++;
    announce(world, f);
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'tow', shot: id });
    f.protection = 0;
    f.ammo = 0;
    fireHook(world, f, id);
  },
};
