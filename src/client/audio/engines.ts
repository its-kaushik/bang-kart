import type { BodyId } from '../bodies';
import index from './recordings.json';

const recordings: Record<string, { loop?: number; hz?: number }> = index;

/** One kart's engine: real recordings of one vehicle held at several speeds, blended as the revs change. */
export interface Engine {
  label: string;
  /** Firing pitch at idle and flat out, on the scale of the recordings' own `hz`. */
  idle: number;
  top: number;
  gears: number;
  gain: number;
  /** How quickly the revs move. */
  eager: number;
}

export const ENGINES: Record<BodyId, Engine> = {
  apex: { label: 'Apex: V8 muscle car', idle: 10.8, top: 56, gears: 4, gain: 0.62, eager: 9 },
  viper: { label: 'Viper: superbike', idle: 43, top: 330, gears: 4, gain: 0.58, eager: 12 },
  ruckus: { label: 'Ruckus: dirt bike', idle: 27, top: 80, gears: 3, gain: 0.52, eager: 10 },
  phantom: { label: 'Phantom: electric motors', idle: 105, top: 330, gears: 1, gain: 0.42, eager: 8 },
  checkout: { label: 'Checkout: 50 cc moped', idle: 46, top: 142, gears: 2, gain: 0.5, eager: 8 },
  bunker: { label: 'Bunker: armoured car', idle: 13.3, top: 36, gears: 3, gain: 0.66, eager: 6 },
};

/** File names of an engine's recordings, slowest first. */
export const layersOf = (body: BodyId) => Object.keys(recordings).filter((k) => k.startsWith(`engine_${body}_`))
  .sort((a, b) => recordings[a].hz! - recordings[b].hz!);
const LAYERS = Object.fromEntries(Object.keys(ENGINES).map((id) => [id, layersOf(id as BodyId).map((key) => ({ key, hz: recordings[key].hz! }))]));

/** Which recordings to play, how fast and how loud, for revs from 0 to 1. At most two are heard at once. */
export function blend(body: BodyId, revs: number) {
  const { idle, top } = ENGINES[body];
  const hz = idle * (top / idle) ** revs;
  const layers = LAYERS[body];
  const above = layers.findIndex((l) => l.hz > hz);
  return layers.map((l, i) => {
    let share = 0;
    if (above === -1) share = Number(i === layers.length - 1);
    else if (above === 0) share = Number(i === 0);
    else if (i === above || i === above - 1) {
      const a = Math.log(hz / layers[above - 1].hz) / Math.log(layers[above].hz / layers[above - 1].hz);
      share = i === above ? a : 1 - a;
    }
    // Two recordings are never in step, so it is their power that has to add up.
    return { key: l.key, rate: hz / l.hz, share: Math.sqrt(share) };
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
