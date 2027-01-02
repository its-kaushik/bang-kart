import { swapTarget } from '../../shared/combat/doubles';
import type { DecoyRules } from './link';

/** The rules' own answers. With null, nothing is picked for a swap. */
export const OWN: DecoyRules | null = { swapTarget };
