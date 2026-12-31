import type { HustleWeapon } from './view';

/** What practice says when one of these is picked. The buttons themselves come from the list of items. */
export const HUSTLE_HELP: Record<HustleWeapon, string> = {
  ruko: 'Space, get close to shots, then tap to fire one or hold for all',
  paisa: 'Space, then take a crate. Tap keeps ×2, holding 5 s risks it',
};
