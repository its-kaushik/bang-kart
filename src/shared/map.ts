import type { Box } from './collision';
import type { Relief } from './relief';

/**
 * Depot 07. Single source for what is drawn, what is solid and where karts start.
 * The floor spans x -50..50 and z -40..40. -X is the gantry end, +X the dispatch end.
 * Solids are point-symmetric about the centre so neither end has an advantage.
 */
export type SolidKind = 'wall' | 'container' | 'barrier' | 'crate' | 'gantryLeg' | 'shedPillar'
  /** `slab` is the planks of a bridge. Shots meet it, and karts drive on top of it. */
  | 'cover' | 'rail' | 'slab';

/**
 * What a kart coming down on top of a solid meets. `land` is ground like any other. So is `perch`, but the flight ceiling is
 * not raised to go with it. `slide` holds a kart up while it is eased off the side, and does not count as ground. `none` has
 * no top of its own: it is out of reach, or covered by something else. `sky` stops a kart at any height. It is for the edge
 * of an arena, and for posts taller than anyone can fly. Anything else must be as tall as it looks.
 */
export type Roof = 'land' | 'perch' | 'slide' | 'sky' | 'none';
const ROOFS: Record<SolidKind, Roof> = {
  wall: 'sky', gantryLeg: 'sky', shedPillar: 'sky', container: 'land', crate: 'slide', barrier: 'slide', rail: 'slide', cover: 'none', slab: 'none',
};
export const roofOf = (s: Solid): Roof => s.roof ?? ROOFS[s.kind];
/** Whether a kart can stand on it, and gets its jump back there. */
export const isGround = (s: Solid): boolean => roofOf(s) === 'land' || roofOf(s) === 'perch';

export interface Solid extends Box {
  kind: SolidKind;
  /** When it differs from the usual one for its kind. For karts only. Shots go by `height`. */
  roof?: Roof;
  /** For something in `overhead`: shots and blasts meet it too. */
  blocks?: boolean;
  /** When its top is one part of a round floor: all of that floor. Only for drawing on it. */
  top?: { x: number; z: number; rx: number; rz: number };
  /** Containers only: one colour per stacked level, bottom first. */
  colors?: number[];
}

/** The rounded top of something built from a ring of solids. Karts slide off it. */
export interface Dome { x: number; z: number; rx: number; rz: number; height: number }

export interface Spawn { x: number; z: number; yaw: number; /** Height, when it is not on the lowest floor. */ y?: number }

export interface PickupPoint { x: number; z: number; y?: number }

/** A strip on the floor that refills the boost tank. Sizes and refills are in PADS. */
export type PadKind = 'small' | 'large';
export interface PadPoint { x: number; z: number; y?: number; kind: PadKind }

export interface ArenaMap {
  id: string;
  /** Goes up whenever the layout changes, so a page and a server that disagree can tell. */
  revision: number;
  name: string;
  halfX: number;
  halfZ: number;
  solids: Solid[];
  /** The first is the practice start. */
  spawns: Spawn[];
  pickups: PickupPoint[];
  pads: PadPoint[];
  /** Ramps and decks. Without one the whole map is flat. */
  relief?: Relief;
  /** Hangs too low for the camera, and stops a kart that jumps. Karts on the ground pass under it. */
  overhead?: Solid[];
  /** The same, but only for karts that jump. The camera passes through. */
  airspace?: Solid[];
  domes?: Dome[];
}

export const CONTAINER = { length: 12.2, short: 6.1, width: 2.44, height: 2.6 } as const;

export const PAINT = {
  red: 0xd9402b, orange: 0xf07f22, yellow: 0xf6b820, green: 0x2f9e63,
  teal: 0x1fa3a3, blue: 0x2b62c9, pink: 0xe0487f, cream: 0xf0e2c4,
} as const;
const P = PAINT;

const HALF_X = 50;
const HALF_Z = 40;
const CHAMFER = 7;
const QUARTER = Math.PI / 2;
const solids: Solid[] = [];

const mirrored = (s: Solid, colors = s.colors) => {
  solids.push(s, { ...s, x: -s.x, z: -s.z, colors });
};

function container(x: number, z: number, yaw: number, colors: number[], mirrorColors: number[], length: number = CONTAINER.length) {
  mirrored({
    kind: 'container', x, z, yaw, hx: length / 2, hz: CONTAINER.width / 2,
    height: CONTAINER.height * colors.length, colors,
    // Every roof is ground. From the floor a double jump reaches the first level, and from there the second.
    ...(colors.length > 1 && { roof: 'perch' as const }),
  }, mirrorColors);
}

// Perimeter, with cut corners so a missed turn deflects instead of trapping.
const WALL_H = 1;
mirrored({ kind: 'wall', x: 0, z: HALF_Z + 0.5, yaw: 0, hx: HALF_X + 1, hz: 0.5, height: WALL_H });
mirrored({ kind: 'wall', x: HALF_X + 0.5, z: 0, yaw: 0, hx: 0.5, hz: HALF_Z, height: WALL_H });
const cut = CHAMFER / 2 - 0.354;
const cutHalf = CHAMFER / Math.SQRT2;
mirrored({ kind: 'wall', x: HALF_X - cut, z: HALF_Z - cut, yaw: Math.PI / 4, hx: cutHalf, hz: 0.5, height: WALL_H });
mirrored({ kind: 'wall', x: HALF_X - cut, z: -HALF_Z + cut, yaw: -Math.PI / 4, hx: cutHalf, hz: 0.5, height: WALL_H });

// West island, mirrored into the east island. Pairs of rows make chunky blocks.
container(-29, -25.25, 0, [P.red, P.yellow], [P.blue, P.cream]);
container(-29, -22.75, 0, [P.teal], [P.orange]);
container(-13.25, -21, QUARTER, [P.orange], [P.teal]);
container(-10.75, -21, QUARTER, [P.blue, P.pink], [P.red, P.green]);
container(-22, -8.25, 0, [P.green, P.cream], [P.yellow, P.blue]);
container(-22, -5.75, 0, [P.pink], [P.green]);
container(-37.25, 3, QUARTER, [P.blue], [P.pink]);
container(-34.75, 3, QUARTER, [P.yellow, P.red], [P.teal, P.orange]);

// Open loading yards with a single angled container and low cover.
container(-21, 18, 0.45, [P.teal], [P.red], CONTAINER.short);
mirrored({ kind: 'crate', x: -32, z: 19, yaw: 0.2, hx: 0.9, hz: 0.9, height: 1.5 });
mirrored({ kind: 'crate', x: -30.1, z: 20.2, yaw: 0.5, hx: 0.75, hz: 0.75, height: 1.2 });
mirrored({ kind: 'barrier', x: -10, z: 22, yaw: -0.5, hx: 1.6, hz: 0.32, height: 0.9 });

// Exposed central crossing: only shin-high cover.
mirrored({ kind: 'barrier', x: -8, z: 5, yaw: 0.8, hx: 1.6, hz: 0.32, height: 0.9 });
mirrored({ kind: 'barrier', x: 6.5, z: 8.5, yaw: 0.35, hx: 1.6, hz: 0.32, height: 0.9 });

// Landmark supports. The beams they carry pass above the perimeter road.
mirrored({ kind: 'gantryLeg', x: -38.2, z: -15, yaw: 0, hx: 0.5, hz: 0.5, height: 11 });
mirrored({ kind: 'gantryLeg', x: -38.2, z: -9, yaw: 0, hx: 0.5, hz: 0.5, height: 11 });
for (const s of solids) if (s.kind === 'gantryLeg' && s.x > 0) Object.assign(s, { kind: 'shedPillar', height: 7 });

export const DEPOT_07: ArenaMap = {
  id: 'depot-07',
  revision: 3,
  name: 'Depot 07',
  halfX: HALF_X,
  halfZ: HALF_Z,
  solids,
  overhead: [
    // The container hanging from the gantry, and the dispatch canopy. Nobody can fly over either.
    { kind: 'container', x: -47, z: -12, yaw: 0, hx: CONTAINER.short / 2, hz: CONTAINER.width / 2, height: 8.9, base: 6.3, blocks: true },
    { kind: 'cover', x: 46, z: 12, yaw: 0, hx: 9, hz: 4.7, height: 7.4, base: 6.9, blocks: true },
    // The crane's cab.
    { kind: 'cover', x: -41, z: -9, yaw: 0, hx: 0.95, hz: 0.95, height: 10.95, base: 9.05, blocks: true },
  ],
  airspace: [
    // The brace between the two gantry legs, which slopes down towards the middle of the map.
    ...Array.from({ length: 6 }, (_, i) => {
      const [z, y] = [-14.6 + (i + 0.5) * (5.2 / 6), 10 - (i + 0.5) * (5.2 / 6)];
      return { kind: 'gantryLeg' as const, x: -38.2, z, yaw: 0, hx: 0.15, hz: 0.45, height: y + 0.6, base: y - 0.6 };
    }),
  ],
  spawns: [
    { x: -26, z: 34, yaw: QUARTER }, { x: 26, z: -34, yaw: -QUARTER },
    { x: -26, z: -34, yaw: QUARTER }, { x: 26, z: 34, yaw: -QUARTER },
    { x: -44, z: -4, yaw: Math.PI }, { x: 44, z: 4, yaw: 0 },
    { x: 0, z: 15, yaw: Math.PI }, { x: 0, z: -15, yaw: 0 },
  ],
  // Mystery crates: two on the long straights, two in the end lanes, four around the crossing.
  pickups: [
    { x: -4, z: 34 }, { x: 4, z: -34 }, { x: -44, z: -20 }, { x: 44, z: 20 },
    { x: -26, z: 0 }, { x: 26, z: 0 }, { x: -12, z: 10 }, { x: 12, z: -10 },
  ],
  pads: [
    // Large ones in the open middle band, in view of every lane that meets there.
    { x: -16, z: 1.5, kind: 'large' }, { x: 16, z: -1.5, kind: 'large' },
    // Drift exits of the four corners, off the racing line of the straights.
    { x: -39, z: -31, kind: 'small' }, { x: 39, z: 31, kind: 'small' },
    { x: -43, z: 24, kind: 'small' }, { x: 43, z: -24, kind: 'small' },
    // The narrow cut between the container stacks, and the back of the loading yards.
    { x: -18.7, z: -24, kind: 'small' }, { x: 18.7, z: 24, kind: 'small' },
    { x: -13, z: 28.5, kind: 'small' }, { x: 13, z: -28.5, kind: 'small' },
  ],
};
