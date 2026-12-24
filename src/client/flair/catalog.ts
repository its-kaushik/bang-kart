/** Names, order and placement for the animated cosmetics. No rendering in here. */

const named = <T extends string>(...entries: [T, string][]) => entries.map(([id, name]) => ({ id, name }));

export const TRAILS = named(
  ['afterburner', 'Afterburner'], ['live-wire', 'Live Wire'], ['starfall', 'Starfall'],
  ['pixel-rush', 'Pixel Rush'], ['ink-splash', 'Ink Splash'], ['quack-attack', 'Quack Attack'],
);
export type TrailId = typeof TRAILS[number]['id'];

export const ELIMINATIONS = named(
  ['comic-boom', 'Comic Boom'], ['rip', 'RIP'], ['alien-abduction', 'Alien Abduction'],
  ['chicken-burst', 'Chicken Burst'], ['black-hole', 'Black Hole'], ['soul-departure', 'Soul Departure'],
);
export type EliminationId = typeof ELIMINATIONS[number]['id'];

/** The choice that leaves a kart as it is today. */
export const FLAIR_DEFAULTS = { trail: { id: 'none', name: 'None' }, elimination: { id: 'standard', name: 'Standard' } } as const;

export const isTrail = (id: string): id is TrailId => TRAILS.some((t) => t.id === id);
export const isElimination = (id: string): id is EliminationId => ELIMINATIONS.some((e) => e.id === id);

/** Seconds. Every elimination is over before the game's 2 s respawn. */
export const SHOW = 1.85;

/**
 * What the usual knockout should still do under each effect. `wreck` is the flying debris and `blast` the
 * fireball. Effects that carry the whole kart away need both off, or there
 * would be two karts. The lettering and the chickens replace the debris, which flies
 * at the chase camera and would hide them.
 */
export const KEEPS: Record<EliminationId, { wreck: boolean; blast: boolean }> = {
  'comic-boom': { wreck: false, blast: false },
  rip: { wreck: true, blast: true },
  'alien-abduction': { wreck: false, blast: false },
  'chicken-burst': { wreck: false, blast: false },
  'black-hole': { wreck: false, blast: false },
  'soul-departure': { wreck: true, blast: true },
};

export interface Exit { x: number; y: number; z: number; /** Climb of the jet per metre back. */ rise: number; size: number }
const pair = (x: number, y: number, z: number, rise: number, size: number): Exit[] => [-1, 1].map((s) => ({ x: s * x, y, z, rise, size }));

/** Where each body lets a trail out, in kart metres. Taken from the exhausts and motors in ../bodies. */
export const EXITS: Record<string, readonly Exit[]> = {
  apex: pair(0.29, 1.08, -1.12, 0.3, 1),
  viper: pair(0.175, 0.27, -1.16, 0.05, 1),
  ruckus: pair(0.32, 0.5, -1.0, 0.08, 1.05),
  phantom: pair(0.29, 0.52, -1.14, 0.03, 1.25),
  checkout: pair(0.12, 0.3, -0.93, 0.06, 0.9),
  bunker: pair(0.315, 1.27, -0.84, 0.45, 1),
};
export const exitsOf = (body: string) => (Object.hasOwn(EXITS, body) ? EXITS[body] : EXITS.apex);
/** Rear contact patches, for effects that leave the road. */
export const WHEELS_AT = 0.66;
