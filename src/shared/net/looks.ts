const COLOUR_IDS = ['factory', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'white', 'black'] as const;

/**
 * Cosmetic IDs as plain data, so the server can check them without loading any models.
 * `tests/net/looks.test.ts` fails if these stop matching the client's registries.
 */
export const LOOK_IDS = {
  driver: ['rookie', 'cyber-ninja', 'astronaut', 'skull-rider', 'raccoon', 'frog', 'shark', 'capybara', 'monitor-head', 'goldfish', 'banana', 'alien'],
  body: ['apex', 'viper', 'ruckus', 'phantom', 'checkout', 'bunker'],
  headgear: ['none', 'turbo-prop', 'glitch-halo', 'duck-pilot', 'crooked-crown', 'wind-up', 'periscope'],
  wheels: ['stock', 'pole-position', 'neon-circuit', 'road-spikes', 'jelly-pop', 'lava-flow', 'donut-drift'],
  paint: ['original', 'carbon-phantom', 'liquid-chrome', 'neon-tokyo', 'molten-core', 'galaxy', 'comic-chaos'],
  primary: COLOUR_IDS,
  secondary: COLOUR_IDS,
} as const;

export type LookSlot = keyof typeof LOOK_IDS;
export type Look = { [K in LookSlot]: (typeof LOOK_IDS)[K][number] };
export const LOOK_SLOTS = Object.keys(LOOK_IDS) as LookSlot[];

/** The first ID in each list is its default. */
export const DEFAULT_LOOK: Readonly<Look> = { driver: 'rookie', body: 'apex', headgear: 'none', wheels: 'stock', paint: 'original', primary: 'factory', secondary: 'factory' };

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

export const sameLook = (a: Look, b: Look) => LOOK_SLOTS.every((slot) => a[slot] === b[slot]);
