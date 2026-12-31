import type { CombatEvent } from './types';

/**
 * Whether this fighter's player may be told of an event. The server leaves out the rest for each of them. Practice has no server,
 * so there it is up to whoever plays the events.
 *
 * Going into hiding is a secret, and so is which of the four karts is real. A mock knockout is a joke on one person.
 */
export function heardBy(e: CombatEvent, fighter: number): boolean {
  switch (e.type) {
    case 'activate': case 'fire': case 'copyNext': return e.weapon !== 'stealth' || e.fighter === fighter;
    case 'swap': case 'swapDenied': return e.fighter === fighter;
    case 'mockKo': return e.attacker === fighter;
    default: return true;
  }
}
