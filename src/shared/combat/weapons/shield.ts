import { endTowOf } from '../cable';
import { SHIELD as S, ticks } from '../config';
import type { Weapon } from './weapon';
import { spend } from './weapon';

export const shield: Weapon = {
  name: 'Energy Shield',
  ammo: ticks(S.duration),
  unit: 'ticks',
  step(world, f, { pressed }) {
    if (f.shield > 0) {
      f.shield--;
      spend(world, f, 0);
    } else if (pressed) {
      f.shield = f.ammo;
      endTowOf(world, f.id, 'shield');
      world.events.push({ type: 'fire', fighter: f.id, weapon: 'shield' });
    }
  },
};
