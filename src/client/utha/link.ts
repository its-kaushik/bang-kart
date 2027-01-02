import { SIM } from '../../shared/tuning';
import { GROUNDED, type LiftView, type MarkView, type Spot, type UthaNews, type UthaView } from './view';

/**
 * The only link from Utha Le Re Baba to the rules. It names the parts of their state and events that it reads, as
 * phase-3d5/CONTRACT.md has them, so it needs nothing from the rules to build and nothing changes here once they are in.
 */
interface RulesLift {
  id: number; owner: number; until: number;
  /** Everyone with reduced gravity, the owner among them. */
  members: readonly number[];
  slam: (Spot & { at: number; go: number }) | null;
}
interface RulesWorld { tick: number; lifts?: readonly RulesLift[] }
type RulesEvent =
  | ({ type: 'lift'; use: number; fighter: number; members: readonly number[] } & Spot)
  | { type: 'slamDenied'; use: number; fighter: number }
  | ({ type: 'slamLock'; use: number; fighter: number; go: number } & Spot)
  | ({ type: 'slamImpact'; use: number; fighter: number; target: number } & Spot)
  | ({ type: 'slamCancel'; use: number; fighter: number; reason: 'ko' | 'lost' | 'landed' | 'thrown' | 'spent' } & Spot)
  | ({ type: 'liftEnd'; use: number; fighter: number; reason: 'timeout' | 'slam' | 'ko' | 'lost'; members: readonly number[] } & Spot);

/** `slamSpot` of the rules for the player: exactly where the server would lock a slam now. Null on the ground, or over nothing. */
export type Predict = () => (Spot & { ready: boolean }) | null;

/** The numbers of the rules that the pictures need. A test holds them against the real ones. */
export const RULES = { duration: 4, warning: .35, radius: 12, near: 4, far: 8, fall: 30 } as const;
/** `slamLanding` of the rules: where a locked slam really comes down, also after a push. Null when that cannot be told. */
export type Landing = (lift: number) => Spot | null;
const seconds = (n: number) => Math.max(0, n) / SIM.tickRate;

/** The picture and the sound ask in the same tick, and following a whole dive is not free. */
const asked = new WeakMap<object, { tick: number; me: number; mark: MarkView | null }>();
function markOf(world: RulesWorld, me: number, predict: Predict): MarkView | null {
  const was = asked.get(world);
  if (was?.tick === world.tick && was.me === me) return was.mark;
  const s = predict(), mark: MarkView | null = s && { x: s.x, y: s.y, z: s.z, aim: s.ready ? 'ready' : 'low' };
  asked.set(world, { tick: world.tick, me, mark });
  return mark;
}

/** `predict` is asked only for the player's own lift, so nobody else's mark ever reaches the picture. */
export function readUtha(world: RulesWorld, me: number, predict: Predict, landing: Landing = () => null): UthaView {
  if (!world.lifts?.length) return GROUNDED;
  return {
    lifts: world.lifts.map((l): LiftView => {
      const left = seconds(l.until - world.tick);
      // Everything that warns of it goes by the landing: both rings, the card and its arrow.
      const at = l.slam && (landing(l.id) ?? l.slam);
      return {
        id: l.id, fighter: l.owner, left, total: RULES.duration,
        // After time is up only the dive is left of it, and nobody is light.
        riders: left > 0 ? l.members.filter((id) => id !== l.owner) : [],
        mark: l.owner === me && !l.slam ? markOf(world, me, predict) : null,
        slam: l.slam && at && { x: at.x, y: at.y, z: at.z, left: seconds(l.slam.go - world.tick), warn: RULES.warning },
      };
    }),
  };
}

export function readUthaNews(event: { type: string }): UthaNews | null {
  const e = event as RulesEvent;
  switch (e.type) {
    case 'lift': return { kind: 'lift', use: e.use, fighter: e.fighter, riders: e.members.filter((id) => id !== e.fighter), x: e.x, y: e.y, z: e.z };
    case 'slamDenied': return { kind: 'refuse', use: e.use, fighter: e.fighter };
    case 'slamLock': return { kind: 'lock', use: e.use, fighter: e.fighter, go: e.go, x: e.x, y: e.y, z: e.z };
    case 'slamImpact': return { kind: 'slam', use: e.use, fighter: e.fighter, direct: e.target > 0, x: e.x, y: e.y, z: e.z };
    // With its caster gone the whole lift ends, and `liftEnd` says so.
    case 'slamCancel': return e.reason === 'ko' || e.reason === 'lost' ? null : { kind: 'abort', use: e.use, fighter: e.fighter };
    case 'liftEnd':
      // A landing has news of its own.
      if (e.reason === 'slam') return null;
      return e.reason === 'timeout' ? { kind: 'fade', use: e.use, fighter: e.fighter } : { kind: 'cancel', use: e.use, fighter: e.fighter, why: e.reason, riders: e.members.filter((id) => id !== e.fighter), x: e.x, y: e.y, z: e.z };
    default: return null;
  }
}
