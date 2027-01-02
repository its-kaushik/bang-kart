import { dashPath, heartbeat, isHidden } from '../../shared/combat/stealth';
import type { StealthRules } from './link';

/** The rules' own answers. With null, link.ts works them out for previews and tests. */
export const OWN: StealthRules | null = { isHidden, dashPath, heartbeat };
