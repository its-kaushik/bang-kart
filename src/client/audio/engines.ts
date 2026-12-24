import type { BodyId } from '../bodies';
import index from './recordings.json';

/** Sound only. The driver inputs and simulation never depend on this gearbox. */
export interface Engine {
  label: string;
  gears: number;
  gain: number;
  eager: number;
}

export const ENGINES: Record<BodyId, Engine> = {
  apex: { label: 'Apex: Porsche 911 ST', gears: 4, gain: 0.61, eager: 9 },
  viper: { label: 'Viper: McLaren 570S exhaust', gears: 4, gain: 0.57, eager: 12 },
  ruckus: { label: 'Ruckus: Arctic Cat SVX 450', gears: 3, gain: 0.55, eager: 10 },
  phantom: { label: 'Phantom: Niro electric drive', gears: 1, gain: 0.45, eager: 8 },
  checkout: { label: 'Checkout: Piaggio Ape', gears: 2, gain: 0.5, eager: 8 },
  bunker: { label: 'Bunker: M5 tracked tractor', gears: 3, gain: 0.6, eager: 6 },
};

/** Numbered takes run from the quietest running state to a hard pull. */
export const layersOf = (body: BodyId) => Object.keys(index).filter((k) => k.startsWith(`engine_${body}_`)).sort();
const LAYERS = Object.fromEntries(Object.keys(ENGINES).map((id) => [id, layersOf(id as BodyId)]));
export const MOST_LAYERS = Math.max(...Object.values(LAYERS).map((layers) => layers.length));

/** Crossfade adjacent driving takes at constant power. Pitch follows the throttle
 * within a take, returning to the recorded speed at each take's centre. */
export function blend(body: BodyId, revs: number) {
  const layers = LAYERS[body];
  const position = Math.min(1, Math.max(0, revs)) * (layers.length - 1);
  return layers.map((key, i) => {
    const offset = Math.max(-1, Math.min(1, position - i));
    const share = Math.abs(offset) === 1 ? 0 : Math.cos(offset * Math.PI / 2);
    return { key, rate: 1 + 0.12 * offset, share };
  });
}

export interface Revs { speed: number; throttle: boolean; brake: boolean; handbrake: boolean }

/** Picks a gear for the sound only. It holds on a little before changing down, so it never flickers. */
export function shift(gear: number, share: number, gears: number) {
  if (gear < gears - 1 && share > (gear + 1) / gears - 0.03) return gear + 1;
  if (gear > 0 && share < gear / gears - 0.1) return gear - 1;
  return gear;
}

/** Where the engine wants to be, from 0 at idle to 1 flat out. */
export function targetRevs({ speed, throttle, brake, handbrake }: Revs, gear: number, gears: number, topSpeed: number, reverseSpeed: number) {
  if (speed < -0.3) return Math.min(0.55, 0.15 + (-speed / reverseSpeed) * 0.35);
  const along = Math.min(1, Math.max(0, Math.max(0, speed) / topSpeed * gears - gear));
  // Each change up drops the revs to the middle, then they climb again.
  const rolling = gear === 0 ? along * 0.88 : 0.5 + along * 0.38;
  if (!throttle || brake) return rolling * 0.88;
  // Pulling away, or spinning the wheels in a slide, revs ahead of the road.
  return Math.min(1, rolling + 0.12 + (handbrake ? 0.1 : 0));
}
