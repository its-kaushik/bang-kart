import { PADS, ticks } from '../../shared/combat/config';
import type { World } from '../../shared/combat/types';

export type PadSize = 'small' | 'large';

/** What the screen and the speakers need to know about one boost pad. They only read it. */
export interface PadView {
  id: number;
  size: PadSize;
  x: number;
  /** Height of the ground it lies on. */
  y: number;
  z: number;
  /** Share of the cooldown served. 1 means ready to take. */
  charge: number;
}
export type ReadPads = (w: World) => readonly PadView[];

/** The only link between the pad rules and how pads look. */
export const readPads: ReadPads = (w) => w.pads.map(({ id, kind, x, y, z, wait }) => ({ id, size: kind, x, y, z, charge: 1 - wait / ticks(PADS[kind].cooldown) }));
