/** Cosmetics are visual only. Nothing here reads or changes the simulation. */
export { HEADGEAR, type HeadgearId } from './fits';
export { mountHeadgear, type HeadgearMotion } from './headgear';
export { WHEELS, createWheel, mountWheels, type WheelStyle } from './wheels';
export { PAINTS, type PaintId } from './finishes';
export { applyPaint } from './paint';
export type { KartParts } from './hosts';

/** The control that puts each category back to the original look. */
export const DEFAULTS = {
  headgear: { id: 'none', name: 'None' },
  wheels: { id: 'stock', name: 'Stock' },
  paint: { id: 'original', name: 'Original' },
} as const;
