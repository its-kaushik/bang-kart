import { PICKUPS, type WeaponId } from '../config';
import { bat } from './bat';
import { flamethrower } from './flamethrower';
import { grenade } from './grenade';
import { horn } from './horn';
import { landmine } from './landmine';
import { machineGun } from './machineGun';
import { rocket } from './rocket';
import { shield } from './shield';
import type { Weapon } from './weapon';

export const WEAPONS: Readonly<Record<WeaponId, Weapon>> = { rocket, machineGun, grenade, landmine, flamethrower, shield, bat, horn };
/** Everything, in the order of the development number keys, starting at 1. */
export const ITEM_IDS = Object.keys(WEAPONS) as WeaponId[];
/** What crates can hold. */
export const WEAPON_IDS = ITEM_IDS.filter((id) => PICKUPS.odds[id] > 0);
