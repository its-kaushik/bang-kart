import type { BodyId } from '../bodies';
import { drive, noise, normalise, random, RATE } from './synth';

/** One kart's engine. Everything that sets it apart from the others is here. */
export interface Engine {
  label: string;
  /** Bursts per second as recorded. Playback speed then moves it between `idle` and `top`. */
  hz: number;
  idle: number;
  top: number;
  /** Relative strength of each burst in turn. Uneven values make it lumpy. */
  beat: number[];
  /** How far each burst strays from perfect timing and strength, 0 to 1. */
  rough: number;
  /** What each burst rings at: [pitch, strength, seconds]. */
  ring: [number, number, number][];
  hiss: number;
  grit: number;
  gain: number;
  /** How quickly the revs climb. */
  eager: number;
}

export const ENGINES: Record<BodyId, Engine> = {
  apex: {
    label: 'Apex: racing kart', hz: 78, idle: 0.62, top: 2.1, beat: [1, 0.86, 0.95, 0.82], rough: 0.05,
    ring: [[160, 1, 0.012], [430, 0.7, 0.007], [1050, 0.35, 0.004]], hiss: 0.12, grit: 2.2, gain: 0.2, eager: 7,
  },
  viper: {
    label: 'Viper: high-revving two-stroke', hz: 118, idle: 0.55, top: 2.35, beat: [1, 0.92], rough: 0.04,
    ring: [[260, 0.8, 0.008], [720, 1, 0.006], [1700, 0.5, 0.003]], hiss: 0.16, grit: 2.8, gain: 0.19, eager: 9,
  },
  ruckus: {
    label: 'Ruckus: lumpy off-road twin', hz: 52, idle: 0.6, top: 1.95, beat: [1, 0.5, 0.9, 0.35], rough: 0.13,
    ring: [[120, 1, 0.02], [310, 0.8, 0.011], [840, 0.3, 0.005]], hiss: 0.2, grit: 3, gain: 0.22, eager: 6,
  },
  phantom: {
    label: 'Phantom: electric hum', hz: 110, idle: 0.6, top: 2.6, beat: [1], rough: 0,
    ring: [[220, 1, 0.05], [440, 0.55, 0.05], [660, 0.4, 0.05], [1320, 0.28, 0.04]], hiss: 0, grit: 0.9, gain: 0.17, eager: 10,
  },
  checkout: {
    label: 'Checkout: rattly lawnmower', hz: 36, idle: 0.75, top: 2.3, beat: [1, 0.72, 0.9], rough: 0.2,
    ring: [[190, 1, 0.012], [560, 0.8, 0.008], [2450, 0.4, 0.012], [3300, 0.25, 0.01]], hiss: 0.25, grit: 2, gain: 0.27, eager: 6,
  },
  bunker: {
    label: 'Bunker: heavy diesel', hz: 44, idle: 0.55, top: 1.6, beat: [1, 0.9, 0.96, 0.8, 0.93, 0.85], rough: 0.08,
    ring: [[88, 1, 0.03], [205, 0.9, 0.016], [520, 0.4, 0.006], [1500, 0.22, 0.003]], hiss: 0.3, grit: 3.2, gain: 0.17, eager: 4,
  },
};

/**
 * A seamless loop of engine bursts. Each burst rings on past the end and into the start.
 * `load` is the sound under power; without it the engine is softer and duller.
 */
export function renderEngine(e: Engine, load: boolean) {
  const cycles = Math.max(1, Math.round((1.2 * e.hz) / e.beat.length));
  const bursts = cycles * e.beat.length;
  const n = Math.round((bursts / e.hz) * RATE);
  const out = new Float32Array(n);
  const [r, hiss] = [random(7), noise(8)];
  const length = Math.round(Math.max(...e.ring.map(([, , fall]) => fall)) * 6 * RATE);
  // Every burst rings the same way, so one is worked out and then stamped at each beat.
  const burst = new Float32Array(length);
  e.ring.forEach(([hz, amp, fall], k) => {
    const level = amp * (load ? 1 : 0.6 ** k);
    for (let i = 0; i < length; i++) burst[i] += Math.sin((Math.PI * 2 * hz * i) / RATE) * level * Math.exp(-i / (fall * RATE));
  });
  for (let b = 0; b < bursts; b++) {
    const start = Math.round((b / bursts) * n + (r() - 0.5) * e.rough * (RATE / e.hz)) + n;
    const power = e.beat[b % e.beat.length] * (1 + (r() - 0.5) * e.rough * 2);
    let air = e.hiss * power * (load ? 1 : 0.4);
    for (let i = 0; i < length; i++) {
      out[(start + i) % n] += burst[i] * power + (air > 1e-4 ? air * hiss() : 0);
      air *= 0.994;
    }
  }
  normalise(out);
  for (let i = 0; i < n; i++) out[i] = drive(out[i], load ? e.grit : e.grit * 0.6);
  return normalise(out);
}

export interface Revs { speed: number; throttle: boolean; brake: boolean; handbrake: boolean }
/** Where the engine wants to be, from 0 at idle to 1 flat out. */
export function targetRevs({ speed, throttle, brake, handbrake }: Revs, topSpeed: number, reverseSpeed: number) {
  if (speed < -0.3) return Math.min(0.5, 0.12 + (-speed / reverseSpeed) * 0.3);
  const rolling = Math.min(1, Math.max(0, speed) / topSpeed) * 0.82;
  if (!throttle || brake) return rolling * 0.85;
  // Pulling away, or spinning the wheels in a slide, revs ahead of the road.
  return Math.min(1, rolling + 0.18 + (handbrake ? 0.08 : 0));
}
