import { AIM_TICKS, callStrike, HOLD, mayStrike } from '../airstrike';
import { AIRSTRIKE as A } from '../config';
import { strikeWaits } from '../paisa';
import type { Weapon } from './weapon';
import { announce, spend } from './weapon';

/** Held to aim, and called by an order of its own. Letting go, by hand or because the keys were lost, only ends the aim. */
export const airstrike: Weapon = {
  name: 'Airstrike',
  noun: 'airstrike',
  power: 7,
  ammo: A.ammo,
  unit: 'rounds',
  step(world, f, { held, pressed, order, authority }) {
    if (order) {
      // A browser waits for the server's word, so that nothing is announced that then does not happen.
      if (authority && mayStrike(world, f, order)) {
        const s = callStrike(world, f, order);
        announce(world, f);
        world.events.push({ type: 'fire', fighter: f.id, weapon: 'airstrike', shot: s.id });
        world.events.push({ type: 'strikeCall', strike: s.id, fighter: f.id, at: s.at, x: s.x, z: s.z, yaw: s.yaw });
        spend(world, f, 0);
      } else f.aim = null;
      return;
    }
    if (pressed && !strikeWaits(world, f)) f.aim = { held: 0, yaw: 0 };
    if (!f.aim) return;
    if (!held || f.aim.held >= HOLD + AIM_TICKS) {
      f.aim = null;
      return;
    }
    f.aim.held++;
    if (f.aim.held === HOLD) {
      f.aim.yaw = f.kart.yaw;
      f.aims++;
    }
  },
};
