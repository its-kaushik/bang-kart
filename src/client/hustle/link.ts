import type { WeaponId } from '../../shared/combat/config';
import { SIM } from '../../shared/tuning';
import { STILL, TEMPTED, type HeldKind, type HustleNews, type HustleView, type Outcome, type Spot, type StakeView } from './view';

/**
 * The only link from Ruko Zara and Paisa Double to the rules. It names the parts of their state and events that it reads,
 * as phase-3d4/CONTRACT.md has them, so it needs nothing from the rules to build and nothing changes here once they are in.
 */
interface RulesFighter {
  id: number; alive: boolean; weapon: WeaponId | null;
  ruko?: { id: number; until: number; held: number; shots: readonly { id: number; kind: HeldKind }[] } | null;
  stack?: { id: number; stage: 'armed' | 'offer' | 'kept'; copies: number; held: number } | null;
}
interface RulesWorld { tick: number; fighters: readonly RulesFighter[]; strikes?: readonly { owner: number }[] }
/** From `looseMarks(world)`: where each bomb that a Ruko let go of will land. */
export interface LooseMark extends Spot { id: number; ticks: number }

type RulesEvent =
  | { type: 'fire'; fighter: number; weapon: string; shot?: number }
  | ({ type: 'rukoCatch'; use: number; fighter: number; shot: number; count: number } & Spot)
  | ({ type: 'rukoRelease'; use: number; fighter: number; mode: 'one' | 'all' | 'auto'; shots: readonly number[] } & Spot)
  | { type: 'paisaPrize' | 'paisaBank'; investment: number; fighter: number; weapon: WeaponId }
  | { type: 'paisaResult'; investment: number; fighter: number; weapon: WeaponId; outcome: Outcome }
  | { type: 'copyNext'; investment: number; fighter: number; weapon: WeaponId; copies: number };

/** The numbers of the rules that the pictures need. A test holds them against the real ones. */
export const RULES = { duration: 5, capacity: 8, radius: 6, volley: .25, gamble: 5, blast: 4 } as const;
/** A press that found nothing to fire. It counts for no volley. */
const USED_UP = 255;
const seconds = (n: number) => Math.max(0, n) / SIM.tickRate;

/** Nothing is made while nobody has either weapon on, which is most of the time. */
export function readHustle(world: RulesWorld, marks: readonly LooseMark[] = []): HustleView {
  let busy = marks.length > 0;
  for (const f of world.fighters) if (f.ruko || f.stack) busy = true;
  if (!busy) return STILL;
  const queues: HustleView['queues'][number][] = [], stakes: StakeView[] = [], copies: HustleView['copies'][number][] = [];
  for (const { id: fighter, alive, weapon, ruko, stack } of world.fighters) {
    if (!alive) continue;
    if (ruko) queues.push({ id: ruko.id, fighter, left: seconds(ruko.until - world.tick), total: RULES.duration, radius: RULES.radius, shots: ruko.shots, most: RULES.capacity, held: ruko.held && ruko.held !== USED_UP ? seconds(ruko.held) : null, needs: RULES.volley });
    if (!stack) continue;
    if (stack.stage === 'kept') { if (weapon && stack.copies > 0) copies.push({ fighter, weapon, left: stack.copies, waits: weapon === 'airstrike' && !!world.strikes?.some((s) => s.owner === fighter) }); continue; }
    const held = seconds(stack.held);
    stakes.push({ id: stack.id, fighter, stage: stack.stage === 'armed' ? 'armed' : held > TEMPTED ? 'risk' : 'offer', weapon: stack.stage === 'armed' ? null : weapon, held, needs: RULES.gamble });
  }
  return { queues, stakes, copies, landings: marks.map(({ id, x, y, z, ticks }) => ({ id, x, y, z, yaw: 0, radius: RULES.blast, left: seconds(ticks) })) };
}

/** The weapon in the slot is a prize that has not been kept or risked yet, so the fire key does not fire it. */
export const onOffer = (f: { id: number }): boolean => (f as Partial<RulesFighter>).stack?.stage === 'offer';

export function readHustleNews(event: { type: string }): HustleNews | null {
  const e = event as RulesEvent;
  switch (e.type) {
    case 'fire':
      if (e.shot === undefined) return null;
      return e.weapon === 'ruko' ? { kind: 'freeze', use: e.shot, fighter: e.fighter, radius: RULES.radius } : e.weapon === 'paisa' ? { kind: 'invest', id: e.shot, fighter: e.fighter } : null;
    case 'rukoCatch': return { kind: 'catch', use: e.use, fighter: e.fighter, shot: e.shot, count: e.count, x: e.x, y: e.y, z: e.z };
    case 'rukoRelease': {
      const { use, fighter, shots, x, y, z } = e;
      if (!shots.length) return { kind: 'thaw', use, fighter };
      return e.mode === 'one' ? { kind: 'loose', use, fighter, shot: shots[0], x, y, z } : { kind: 'volley', use, fighter, shots, auto: e.mode === 'auto', x, y, z };
    }
    case 'paisaPrize': return { kind: 'double', id: e.investment, fighter: e.fighter, weapon: e.weapon };
    case 'paisaBank': return { kind: 'bank', id: e.investment, fighter: e.fighter };
    case 'paisaResult': return { kind: 'result', id: e.investment, fighter: e.fighter, outcome: e.outcome, weapon: e.weapon };
    case 'copyNext': return { kind: 'next', id: e.investment, fighter: e.fighter, weapon: e.weapon, left: e.copies };
    default: return null;
  }
}
