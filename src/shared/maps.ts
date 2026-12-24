import { BELL_CRATE, BELLSHOT_BAY } from './arenas/bellshot/layout';
import { BELLSHOT_COURSE } from './arenas/bellshot/course';
import { DEPOT_COURSE, type Course } from './combat/practice';
import { DEPOT_07, type ArenaMap } from './map';

/** Every map that can be chosen, in menu order. The first is the default. */
export const MAPS: readonly ArenaMap[] = [DEPOT_07, BELLSHOT_BAY];
export const DEFAULT_MAP = MAPS[0].id;

export const isMap = (id: unknown): id is string => MAPS.some((m) => m.id === id);
/** Anything unknown, such as an old saved choice, becomes the default. */
export const findMap = (id: unknown): ArenaMap => MAPS.find((m) => m.id === id) ?? MAPS[0];

export const courseOf = (map: ArenaMap): Course => (map === BELLSHOT_BAY ? BELLSHOT_COURSE : DEPOT_COURSE);
/** The crate that rings the ship's bell, on the map that has one. */
export const bellCrateOf = (map: ArenaMap): number => (map === BELLSHOT_BAY ? BELL_CRATE : -1);
