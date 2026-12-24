import type { DriverId } from '../drivers';

export const HEADGEAR = [
  { id: 'turbo-prop', name: 'Turbo Prop' },
  { id: 'glitch-halo', name: 'Glitch Halo' },
  { id: 'duck-pilot', name: 'Duck Pilot' },
  { id: 'crooked-crown', name: 'Crooked Crown' },
  { id: 'wind-up', name: 'Wind-Up' },
  { id: 'periscope', name: 'Periscope' },
] as const;
export type HeadgearId = typeof HEADGEAR[number]['id'];

/** Where a hat sits. Centimetres from the centre of the face, radians for the tilt. */
export interface Seat {
  y: number; x?: number; z?: number; scale?: number; pitch?: number; yaw?: number; roll?: number;
  /** Follow the driver's loose accent, such as a fruit, instead of the face. */
  perch?: boolean;
  /** Take that accent off while the hat is on. */
  hideAccent?: boolean;
}
interface Fit { seat: Seat; hats?: Partial<Record<HeadgearId, Partial<Seat>>>; /** An open top that needs closing under a hat. */ lid?: boolean }

const TILT = -.22;

export const FITS: Record<DriverId, Fit> = {
  rookie: { seat: { y: 33, z: -6 }, hats: {
    'glitch-halo': { y: 51 }, 'crooked-crown': { y: 24, z: -3, roll: TILT, scale: 1.05 } } },
  'cyber-ninja': { seat: { y: 29 }, hats: {
    'glitch-halo': { y: 50 }, 'crooked-crown': { y: 25, roll: TILT, scale: .92 } } },
  astronaut: { seat: { y: 30 }, hats: {
    'turbo-prop': { y: 31 }, 'glitch-halo': { y: 48 }, 'crooked-crown': { y: 24, roll: TILT } } },
  'skull-rider': { seat: { y: 39, z: 1 }, hats: {
    'glitch-halo': { y: 57 }, 'crooked-crown': { y: 24, roll: TILT, scale: 1.02 }, 'duck-pilot': { y: 39 } } },
  raccoon: { seat: { y: 33 }, hats: {
    'glitch-halo': { y: 49 }, 'crooked-crown': { y: 25, roll: TILT } } },
  frog: { seat: { y: 40, z: -3 }, hats: {
    'glitch-halo': { y: 54 }, 'crooked-crown': { y: 34, roll: TILT, scale: .92 }, 'duck-pilot': { y: 39 } } },
  shark: { seat: { y: 24, z: 9, pitch: .1 }, hats: {
    // On the tip of the fin, the only spot where the blades can turn freely.
    'turbo-prop': { y: 41, z: -20, pitch: 0, scale: .9 },
    'glitch-halo': { y: 54, z: -6, pitch: 0 }, 'crooked-crown': { y: 18, z: -1, pitch: 0, roll: TILT, scale: 1.12 } } },
  capybara: { seat: { y: 23 }, hats: {
    'turbo-prop': { y: 38, perch: true }, 'wind-up': { y: 38, perch: true },
    'glitch-halo': { y: 52 }, 'crooked-crown': { y: 21, roll: TILT, scale: .96 },
    'duck-pilot': { hideAccent: true }, periscope: { hideAccent: true } } },
  'monitor-head': { seat: { y: 27, z: 8 }, hats: {
    'glitch-halo': { y: 44, z: 2 }, 'crooked-crown': { y: 27, roll: TILT } } },
  goldfish: { lid: true, seat: { y: 27.6 }, hats: {
    'glitch-halo': { y: 44 }, 'crooked-crown': { y: 26, roll: TILT, scale: 1.1 } } },
  banana: { seat: { y: 46, x: 12, z: -18, scale: .86 }, hats: {
    'glitch-halo': { y: 58, x: 6, z: -10, scale: 1 }, 'crooked-crown': { y: 27, x: 5, z: -7, roll: TILT, scale: .84 } } },
  alien: { seat: { y: 29 }, hats: {
    'turbo-prop': { y: 29 }, 'glitch-halo': { y: 53 }, 'crooked-crown': { y: 27, roll: TILT, scale: .6 }, 'duck-pilot': { scale: .8 },
    'wind-up': { scale: .95 } } },
};
