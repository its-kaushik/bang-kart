/** How each body rides a jump and a landing. Only for show: every kart jumps, falls and steers the same. */
export interface Ride {
  /** Metres the chassis sinks on a hard landing, and hangs above its wheels in the air. */
  down: number; up: number;
  /** Spring and damper of that. A low damper bounces more than once. */
  spring: number; damper: number;
  /** Share of their height that the tyres, or the belts, give. */
  squash: number;
  /** Trolley wheels that shake after touchdown, and a basket that sways with them. */
  wobble: number;
  /** No wheels: the whole kart sinks towards the road and floats back up. */
  hover?: boolean;
  /** Belts instead of tyres, so all the running gear gives together. */
  belts?: boolean;
  /** Size of the dust it throws. */
  dust: number;
}

const RIDES: Record<string, Ride> = {
  apex: { down: .1, up: .075, spring: 250, damper: 14, squash: .2, wobble: 0, dust: 1 },
  // Low and stiff: one short dip, then planted.
  viper: { down: .055, up: .04, spring: 420, damper: 30, squash: .12, wobble: 0, dust: .8 },
  // Long springs that take two goes to settle.
  ruckus: { down: .17, up: .16, spring: 150, damper: 8, squash: .25, wobble: 0, dust: 1.2 },
  phantom: { down: .15, up: .05, spring: 70, damper: 8.5, squash: 0, wobble: 0, hover: true, dust: .9 },
  checkout: { down: .05, up: .04, spring: 380, damper: 11, squash: .08, wobble: 1, dust: .7 },
  // Sinks slowly into its belts and does not bounce.
  bunker: { down: .085, up: .05, spring: 190, damper: 24, squash: .1, wobble: 0, belts: true, dust: 1.45 },
};
export const rideOf = (body: string): Ride => (Object.hasOwn(RIDES, body) ? RIDES[body] : RIDES.apex);
