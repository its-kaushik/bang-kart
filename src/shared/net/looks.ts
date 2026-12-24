import type { RoomView } from './protocol';

const COLOUR_IDS = ['factory', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'white', 'black'] as const;

/**
 * Cosmetic IDs as plain data, so the server can check them without loading any models.
 * `tests/net/basics.test.ts` fails if these stop matching the client's registries.
 */
export const LOOK_IDS = {
  driver: ['rookie', 'cyber-ninja', 'astronaut', 'skull-rider', 'raccoon', 'frog', 'shark', 'capybara', 'monitor-head', 'goldfish', 'banana', 'alien'],
  body: ['apex', 'viper', 'ruckus', 'phantom', 'checkout', 'bunker'],
  headgear: ['none', 'turbo-prop', 'glitch-halo', 'duck-pilot', 'crooked-crown', 'wind-up', 'periscope'],
  wheels: ['stock', 'pole-position', 'neon-circuit', 'road-spikes', 'jelly-pop', 'lava-flow', 'donut-drift'],
  paint: ['original', 'carbon-phantom', 'liquid-chrome', 'neon-tokyo', 'molten-core', 'galaxy', 'comic-chaos'],
  primary: COLOUR_IDS,
  secondary: COLOUR_IDS,
  trail: ['none', 'afterburner', 'live-wire', 'starfall', 'pixel-rush', 'ink-splash', 'quack-attack'],
  elimination: ['standard', 'comic-boom', 'rip', 'alien-abduction', 'chicken-burst', 'black-hole', 'soul-departure'],
  victory: ['none', 'trophy-flex', 'deal-with-it', 'money-rain', 'gigachad', 'grave-dancing', 'accidental-launch'],
} as const;

export type LookSlot = keyof typeof LOOK_IDS;
export type Look = { [K in LookSlot]: (typeof LOOK_IDS)[K][number] };
/** The animated cosmetics. A kart only carries these choices, and other code plays them. */
export type FlairSlot = 'trail' | 'elimination' | 'victory';
export type Flair = Pick<Look, FlairSlot>;
export const LOOK_SLOTS = Object.keys(LOOK_IDS) as LookSlot[];

/** The first ID in each list is its default. */
export const DEFAULT_LOOK: Readonly<Look> = {
  driver: 'rookie', body: 'apex', headgear: 'none', wheels: 'stock', paint: 'original', primary: 'factory', secondary: 'factory',
  trail: 'none', elimination: 'standard', victory: 'none',
};

/** Keeps the known IDs. Anything missing or unknown falls back to that slot's default. */
export function cleanLook(raw: unknown): Look {
  const from = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const look: Record<string, string> = {};
  for (const slot of LOOK_SLOTS) {
    const id = Object.hasOwn(from, slot) ? from[slot] : undefined;
    look[slot] = (LOOK_IDS[slot] as readonly unknown[]).includes(id) ? (id as string) : DEFAULT_LOOK[slot];
  }
  return look as Look;
}

/** A room whose looks this build can draw, even when the server knows cosmetics that it does not. */
export const cleanRoom = (room: RoomView): RoomView => ({
  ...room,
  members: room.members.map((m) => ({ ...m, look: cleanLook(m.look) })),
  results: room.results?.map((r) => ({ ...r, look: cleanLook(r.look) })) ?? null,
});

export const sameLook = (a: Look, b: Look) => LOOK_SLOTS.every((slot) => a[slot] === b[slot]);
