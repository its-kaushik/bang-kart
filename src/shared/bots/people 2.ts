import { LOOK_IDS, LOOK_SLOTS, type Look } from '../net/looks';

const NAMES = [
  'Auto Raja', 'Nimbu Nitro', 'Drift Didi', 'Samosa Slam', 'Masala Max', 'Turbo Tota', 'Chai Break', 'Pothole Pro',
  'Kachori Kick', 'Jugaad Jet', 'Vada Vroom', 'Idli Idol', 'Horn OK Please', 'Golgappa Gun', 'Jalebi Turn', 'Lassi Launch',
];

/** A name nobody in the room has yet, when there is one left. */
export function botName(taken: readonly string[], random: () => number = Math.random): string {
  const free = NAMES.filter((n) => !taken.includes(n));
  const from = free.length ? free : NAMES;
  return from[Math.floor(random() * from.length)];
}

/** Everything in the Garage, at random. */
export const botLook = (random: () => number = Math.random): Look =>
  Object.fromEntries(LOOK_SLOTS.map((slot) => [slot, LOOK_IDS[slot][Math.floor(random() * LOOK_IDS[slot].length)]])) as Look;
