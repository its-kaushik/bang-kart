import { COMBAT } from '../../shared/combat/config';
import { clearLine, createHit, sweepCircle, sweepCover } from '../../shared/combat/sweep';
import type { Arena } from '../../shared/combat/types';
import { noseOf } from '../../shared/flight';
import type { KartState } from '../../shared/kart';
import { floorAt, sameLevel } from '../../shared/relief';
import { SIM } from '../../shared/tuning';
import { EARSHOT, nearness, PLAIN_SIGHT, type AimView, type CloakView, type HeartView, type Spot, type StealthNews, type StealthView } from './view';
import { OWN } from './rules';

/**
 * The only link from Mr. India to the rules. It names the parts of their state and events that it reads, as given in
 * phase-3d6/CONTRACT.md of the rules, so it builds with or without them.
 */
export interface RulesCloak {
  id: number;
  /** The tick on which it wears off. */
  until: number;
  /** `at` is the tick of the press. It sets off `RULES.warning` later. */
  dash: { at: number; nx: number; ny: number; nz: number; struck: number } | null;
}
interface RulesFighter { id: number; alive: boolean; kart: KartState; cloak?: RulesCloak | null }
export interface RulesWorld { tick: number; arena: Arena; fighters: readonly RulesFighter[]; lifts?: readonly { until: number; members: readonly number[] }[] }
type RulesEvent =
  | ({ type: 'fire'; weapon: string; fighter: number; shot?: number })
  | ({ type: 'dash'; use: number; fighter: number; nx: number; ny: number; nz: number } & Spot)
  | ({ type: 'dashEnd'; use: number; fighter: number; outcome: 'hit' | 'shield' | 'protected' | 'clone' | 'solid' | 'miss'; target: number; double: number } & Spot)
  | ({ type: 'stealthEnd'; use: number; fighter: number; reason: 'timeout' | 'dash' | 'ko' | 'lost' } & Spot);

/** The rules' own answers, for whoever has them. Without them the fallbacks below stand in, for previews and tests. */
export interface StealthRules {
  isHidden(world: never, f: never): boolean;
  dashPath(world: never, f: never): { x: number; y: number; z: number; tx: number; ty: number; tz: number; blocked: boolean } | null;
  heartbeat(world: never, me: never): number;
}

/** The numbers of the rules that the pictures need. A test compares them with `STEALTH` once that is here. */
export const RULES = { duration: 8, warning: .18, reach: 12, speed: 40, stall: .45, damage: 100, heart: EARSHOT.from } as const;
const seconds = (n: number) => Math.max(0, n) / SIM.tickRate, WARNING = Math.round(RULES.warning * SIM.tickRate);

export function readStealth(world: RulesWorld, me: number, rules: StealthRules | null = OWN): StealthView {
  if (!world.fighters.some((f) => f.cloak)) return PLAIN_SIGHT;
  const hidden = (f: RulesFighter) => (rules ? rules.isHidden(world as never, f as never) : !world.lifts?.some((l) => l.until > world.tick && l.members.includes(f.id)));
  const cloaks: CloakView[] = [];
  for (const f of world.fighters) {
    const c = f.cloak;
    if (!c || !f.alive) continue;
    cloaks.push({
      id: c.id, fighter: f.id, left: seconds(c.until - world.tick), total: RULES.duration, exposed: !hidden(f),
      dash: c.dash ? { tell: seconds(c.dash.at + WARNING - world.tick), warn: RULES.warning, dx: c.dash.nx, dy: c.dash.ny, dz: c.dash.nz } : null,
    });
  }
  const own = world.fighters.find((f) => f.id === me);
  const heart = !own?.alive ? 0 : rules ? rules.heartbeat(world as never, own as never) : null;
  return { cloaks, aim: own?.alive && own.cloak && !own.cloak.dash ? aimOf(world, me, rules) : null, heart: heart === null ? heartOf(world, cloaks, me) : heart > 0 ? { near: heart } : null };
}

/** The nearest hidden rival within earshot that nothing solid and no deck stands between. Only how near it is gets out of here. */
export function heartOf(world: RulesWorld, cloaks: readonly CloakView[], me: number): HeartView | null {
  const own = world.fighters.find((f) => f.id === me);
  if (!own?.alive) return null;
  const { x, y, z } = own.kart, high = COMBAT.bodyHeight;
  let near = Infinity;
  for (const c of cloaks) {
    const k = c.fighter !== me && !c.exposed && world.fighters.find((f) => f.id === c.fighter)?.kart;
    if (!k) continue;
    const d = Math.hypot(k.x - x, k.y - y, k.z - z);
    if (d >= Math.min(near, EARSHOT.from) || apart(world.arena, own.kart, k) || !clearLine(world.arena, x, y + high, z, k.x, k.y + high, k.z)) continue;
    near = d;
  }
  return near < EARSHOT.from ? { near: nearness(near) } : null;
}
/** On either side of a deck. In the air what counts is the floor under each of them. */
const apart = ({ relief }: Arena, a: KartState, b: KartState) => !!relief && !sameLevel(floorAt({ relief }, a.x, a.y, a.z), floorAt({ relief }, b.x, b.y, b.z)) && !!(relief.over(a.x, a.z) || relief.over(b.x, b.z));

const hit = createHit();
/** Along the nose: level on the ground, and with the pitch of the kart in flight, as shots go. */
export const headingOf = (k: KartState) => { const [dx, dy, dz] = noseOf(k.air ? k : { ...k, pitch: 0 }); return { dx, dy, dz }; };
/** Where a dash pressed now would end, and whoever it would meet first as far as anyone can tell. For the picture alone: the server decides. */
export function aimOf(world: RulesWorld, me: number, rules: StealthRules | null = OWN): AimView | null {
  const own = world.fighters.find((f) => f.id === me && f.alive);
  if (!own) return null;
  const { x, y, z } = own.kart, all = RULES.reach, high = COMBAT.bodyHeight, path = rules?.dashPath(world as never, own as never);
  let { dx, dy, dz } = headingOf(own.kart), reach = 1, blocked: boolean, target: number | null = null;
  if (path) {
    const [px, py, pz] = [path.tx - path.x, path.ty - path.y, path.tz - path.z], far = Math.hypot(px, py, pz);
    if (far > .01) [dx, dy, dz] = [px / far, py / far, pz / far];
    [reach, blocked] = [Math.min(1, far / all), path.blocked];
  } else {
    sweepCover(world.arena, x, y + high, z, dx * all, dy * all, dz * all, .45, hit);
    reach = hit.t;
    if (dy < 0) reach = Math.min(reach, Math.max(0, (y - floorAt(world.arena, x, y, z)) / (-dy * all)));
    blocked = reach < 1;
  }
  for (const f of world.fighters) {
    // Another hidden kart stays a secret, even in the middle of the lane.
    if (f.id === me || !f.alive || f.cloak) continue;
    const t = sweepCircle(x - f.kart.x, z - f.kart.z, dx * all, dz * all, COMBAT.hitRadius);
    if (t < 0 || t > reach || Math.abs(y + dy * all * t - f.kart.y) > COMBAT.kartHeight) continue;
    [reach, target] = [t, f.id];
  }
  return { x, y, z, dx, dy, dz, reach: reach * all, blocked: blocked && target === null, target };
}

export function readStealthNews(event: { type: string }, at: (id: number) => Spot | null = () => null): StealthNews | null {
  const e = event as RulesEvent;
  switch (e.type) {
    case 'fire': {
      const k = e.weapon === 'stealth' && e.shot !== undefined ? at(e.fighter) : null;
      return k ? { kind: 'vanish', use: (e as { shot: number }).shot, fighter: e.fighter, x: k.x, y: k.y, z: k.z } : null;
    }
    case 'dash': return { kind: 'lock', use: e.use, fighter: e.fighter, dx: e.nx, dy: e.ny, dz: e.nz, x: e.x, y: e.y, z: e.z };
    case 'dashEnd': {
      const from = { use: e.use, fighter: e.fighter, x: e.x, y: e.y, z: e.z };
      if (e.outcome === 'hit') return { kind: 'strike', ...from, target: e.target };
      if (e.outcome === 'clone') return { kind: 'fooled', ...from };
      return e.outcome === 'solid' || e.outcome === 'miss' ? { kind: 'miss', ...from, wall: e.outcome === 'solid' } : { kind: 'stopped', ...from, target: e.target, by: e.outcome === 'shield' ? 'shield' : 'protection' };
    }
    // The other ways out have news of their own.
    case 'stealthEnd': return e.reason === 'timeout' ? { kind: 'fade', use: e.use, fighter: e.fighter, x: e.x, y: e.y, z: e.z } : null;
    default: return null;
  }
}
