import { PAISA as P } from '../config';
import type { Weapon } from './weapon';
import { announce } from './weapon';

/** Spent at once, and then it waits in the slot for a crate. What comes of that is in `../paisa.ts`. */
export const paisa: Weapon = {
  name: '25 Din Mein Paisa Double',
  noun: 'bad investment',
  power: 4,
  ammo: P.ammo,
  unit: 'rounds',
  step(world, f, { fresh }) {
    if (!fresh || !f.ammo) return;
    const id = world.nextId++;
    announce(world, f);
    world.events.push({ type: 'fire', fighter: f.id, weapon: 'paisa', shot: id });
    // No attack, so it costs no protection.
    f.ammo = 0;
    f.stack = { id, stage: 'armed', copies: 0, full: 0, held: 0, lock: false };
  },
};
