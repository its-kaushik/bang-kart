import { COLOURS, FACTORY, inksOf } from './coat';
import { PAINTS, type PaintId } from './finishes';
import { HEADGEAR } from './fits';
import { factoryColours } from './paint';
import { WHEELS } from './wheels';

/** Cosmetics are visual only. Nothing here reads or changes the simulation. */
export { HEADGEAR, type HeadgearId } from './fits';
export { mountHeadgear, type HeadgearMotion } from './headgear';
export { WHEELS, createWheel, mountWheels, type WheelStyle } from './wheels';
export { PAINTS, type PaintId } from './finishes';
export { COLOURS, FACTORY, hexOf } from './coat';
export { applyPaint, factoryColours, wrapPanel } from './paint';
export type { KartParts } from './hosts';

/** The control that puts each category back to the original look. */
export const DEFAULTS = {
  headgear: { id: 'none', name: 'None' },
  wheels: { id: 'stock', name: 'Stock' },
  paint: { id: 'original', name: 'Original' },
} as const;

/** Everything the Style tab chooses. Plain IDs, one per slot. */
export interface Style { headgear: string; wheels: string; paint: string; primary: string; secondary: string }
export const PLAIN: Readonly<Style> = {
  headgear: DEFAULTS.headgear.id, wheels: DEFAULTS.wheels.id, paint: DEFAULTS.paint.id, primary: FACTORY, secondary: FACTORY,
};
const KNOWN: Record<keyof Style, readonly { id: string; name: string }[]> = {
  headgear: HEADGEAR, wheels: WHEELS, paint: PAINTS, primary: COLOURS, secondary: COLOURS,
};
export const STYLE_SLOTS = Object.keys(PLAIN) as (keyof Style)[];

/** Replaces only the slots whose ID is unknown with their default. */
export function cleanStyle(style: Partial<Record<keyof Style, string>>): Style {
  const out = { ...PLAIN };
  for (const slot of STYLE_SLOTS) if (KNOWN[slot].some((o) => o.id === style[slot])) out[slot] = style[slot]!;
  return out;
}

/** What a slot shows on screen, such as "Duck Pilot" or "None". */
export function nameOf(slot: 'headgear' | 'wheels' | 'paint', id: string) {
  return KNOWN[slot].find((o) => o.id === id)?.name ?? DEFAULTS[slot].name;
}

/** The two colours a paint starts with on a body. */
export function ownColours(paint: string, bodyId: string) {
  return PAINTS.some((p) => p.id === paint) ? inksOf(paint as PaintId) : factoryColours(bodyId);
}
