/** Where each body meets the road at the back, in kart metres, and what it does to it. Taken from ../bodies. */
export interface Feet { x: number; z: number; /** Height of the hub that arcs jump around, and its radius. */ hub: number; kind: 'tyre' | 'hover' | 'track' }

const FEET: Record<string, Feet> = {
  apex: { x: 0.66, z: -0.64, hub: 0.41, kind: 'tyre' },
  viper: { x: 0.674, z: -0.65, hub: 0.275, kind: 'tyre' },
  ruckus: { x: 0.688, z: -0.694, hub: 0.388, kind: 'tyre' },
  // Two pads a hand above the road. Nothing touches it.
  phantom: { x: 0.592, z: -0.68, hub: 0.24, kind: 'hover' },
  // Small trolley castors.
  checkout: { x: 0.69, z: -0.84, hub: 0.207, kind: 'tyre' },
  // The back end of each belt.
  bunker: { x: 0.715, z: -0.8, hub: 0.32, kind: 'track' },
};
export const feetOf = (body: string): Feet => (Object.hasOwn(FEET, body) ? FEET[body] : FEET.apex);
