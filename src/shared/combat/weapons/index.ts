import { PICKUPS, type WeaponId } from '../config';
import { airstrike } from './airstrike';
import { bat } from './bat';
import { chappal } from './chappal';
import { controlUday } from './controlUday';
import { decoys } from './decoys';
import { flamethrower } from './flamethrower';
import { grenade } from './grenade';
import { horn } from './horn';
import { landmine } from './landmine';
import { maaro } from './maaro';
import { machineGun } from './machineGun';
import { paisa } from './paisa';
import { parcel } from './parcel';
import { rocket } from './rocket';
import { ruko } from './ruko';
import { shield } from './shield';
import { stealth } from './stealth';
import { tow } from './tow';
import { utha } from './utha';
import type { Weapon } from './weapon';

export const WEAPONS: Readonly<Record<WeaponId, Weapon>> = { rocket, machineGun, grenade, landmine, flamethrower, shield, bat, horn, chappal, parcel, controlUday, airstrike, tow, maaro, ruko, paisa, utha, stealth, decoys };
/** Everything, in the order of the development number keys, starting at 1. Snapshots number them the same way, so only ever add at the end. */
export const ITEM_IDS = Object.keys(WEAPONS) as WeaponId[];
/** What crates can hold. */
export const WEAPON_IDS = ITEM_IDS.filter((id) => PICKUPS.odds[id] > 0);
