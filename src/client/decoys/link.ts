import type { KartInput, KartState } from '../../shared/kart';
import { SIM } from '../../shared/tuning';
import type { BrawlNews, BrawlView, TowView } from '../brawl/view';
import type { StealthNews } from '../stealth/view';
import type { MemeView, ParcelView } from '../meme/view';
import { ALONE, keyOf, type DecoyNews, type DecoyView, type FakeKind, type FakeView, type PickView, type Refusal, type Spot } from './view';
import { OWN } from './rules';

/**
 * The only link from Teen Guna Lagaan to the rules. It names the parts of their state and events that it reads, as
 * given in phase-3d6/CONTRACT.md of the rules, so it builds with or without them.
 */
export interface RulesDouble { id: number; slot: number; kart: KartState; hp: number; weapon: FakeKind | null; input: KartInput; tow: { by: number; until: number } | null }
export interface RulesSplit { id: number; owner: number; until: number; slot: number; swapped: boolean; doubles: readonly RulesDouble[] }
export interface RulesWorld { tick: number; splits?: readonly RulesSplit[]; fakes?: readonly FakeView[]; parcels?: readonly { id: number; carrier: number }[] }
type RulesEvent =
  | ({ type: 'split'; use: number; fighter: number } & Spot)
  | ({ type: 'doubleIn'; use: number; double: number; fighter: number } & Spot)
  | { type: 'doubleHit'; use: number; double: number; fighter: number; attacker: number; amount: number; hp: number; x: number; z: number }
  | ({ type: 'doublePop'; use: number; double: number; fighter: number; attacker: number; reason: 'hit' | 'dash' | 'tow' } & Spot)
  | ({ type: 'mockKo'; attacker: number; fighter: number; double: number; weapon: string } & Spot)
  | ({ type: 'splitEnd'; use: number; fighter: number; reason: 'timeout' | 'spent' | 'ko' | 'lost' } & Spot)
  | ({ type: 'swap'; use: number; fighter: number; double: number } & Spot)
  | { type: 'swapDenied'; use: number; fighter: number; double: number; reason: Refusal }
  | ({ type: 'mockTow'; tow: number; fighter: number; double: number } & Spot)
  | ({ type: 'fakePickup'; double: number; fighter: number; weapon: FakeKind } & Spot)
  | ({ type: 'fakeFire'; shot: number; double: number; fighter: number; weapon: FakeKind } & Spot)
  | ({ type: 'fakeEnd'; shot: number; fighter: number; weapon: FakeKind; reason: 'burst' | 'ruko' } & Spot);

/** The rules' own answers. Without them there is no pick, since only they know whether a place is free. */
export interface DecoyRules { swapTarget(world: never, me: never): { double: { id: number } | number; reason: Refusal | null } | null }

export const RULES = { duration: 8, count: 3, mock: .5, tow: 1.5 } as const;

export function readDecoys(world: RulesWorld, me: { id: number } | null, rules: DecoyRules | null = OWN): DecoyView {
  if (!world.splits?.length && !world.fakes?.length) return ALONE;
  const troupes = (world.splits ?? []).map((s) => ({
    id: s.id, fighter: s.owner, left: Math.max(0, s.until - world.tick) / SIM.tickRate, total: RULES.duration, slot: s.slot, swapped: s.swapped,
    doubles: s.doubles.map((d) => ({ key: keyOf(d.id), slot: d.slot, kart: d.kart, hp: d.hp, weapon: d.weapon, input: d.input, towed: d.tow?.by ?? null })),
  }));
  let pick: PickView | null = null;
  if (me && rules && troupes.some((t) => t.fighter === me.id && !t.swapped)) {
    const found = rules.swapTarget(world as never, me as never);
    if (found) pick = { key: keyOf(typeof found.double === 'number' ? found.double : found.double.id), why: found.reason };
  }
  return { troupes, pick, fakes: world.fakes ?? [] };
}

/**
 * The parcels to draw: the real ones, and the same bomb with the same clock on each double of whoever carries one.
 * Only for the picture. The sounds and the HUD go by the real ones.
 */
export function withFakeParcels(real: MemeView, world: RulesWorld): MemeView {
  const extra: ParcelView[] = [];
  for (const s of world.splits ?? []) for (const p of real.parcels) if (p.carrier === s.owner) for (const d of s.doubles) {
    extra.push({ ...p, id: keyOf(d.id), carrier: keyOf(d.id), x: d.kart.x, y: d.kart.y, z: d.kart.z });
  }
  return extra.length ? { ...real, parcels: [...real.parcels, ...extra] } : real;
}

/** The cables to draw and hear: the real ones, and one for each double that a hook has caught. It pulls tight at once, as they do. */
export function withFakeTows(real: BrawlView, world: RulesWorld): BrawlView {
  const extra: TowView[] = [];
  for (const s of world.splits ?? []) for (const d of s.doubles) if (d.tow) {
    extra.push({ id: keyOf(d.id), owner: d.tow.by, target: keyOf(d.id), left: Math.max(0, d.tow.until - world.tick) / SIM.tickRate, total: RULES.tow, tension: .55, swing: 0 });
  }
  return extra.length ? { ...real, tows: [...real.tows, ...extra] } : real;
}
/** The hook bites a double just as it does a kart. */
export const asLatch = (e: DecoyNews): BrawlNews | null => (e.kind === 'reeled' ? { kind: 'latch', id: e.key, owner: e.fighter, target: e.key, x: e.x, y: e.y, z: e.z } : null);

/**
 * A dash into a double looks and sounds to its driver just like one into the real kart, for as long as they are to believe it.
 * It happens at the double: the place of the real one would be a tell.
 */
export const asStrike = (e: DecoyNews): StealthNews | null => (e.kind === 'mock' && e.weapon === 'stealth' ? { kind: 'strike', use: e.key, fighter: e.by, target: e.key, as: e.fighter, x: e.x, y: e.y, z: e.z } : null);

export function readDecoyNews(event: { type: string }): DecoyNews | null {
  const e = event as RulesEvent;
  switch (e.type) {
    case 'split': return { kind: 'split', use: e.use, fighter: e.fighter, x: e.x, y: e.y, z: e.z };
    case 'doubleIn': return { kind: 'late', use: e.use, key: keyOf(e.double), fighter: e.fighter, x: e.x, y: e.y, z: e.z };
    case 'doubleHit': return { kind: 'hurt', use: e.use, key: keyOf(e.double), fighter: e.fighter, by: e.attacker, amount: e.amount, hp: e.hp, x: e.x, z: e.z };
    case 'doublePop': return { kind: 'pop', use: e.use, key: keyOf(e.double), fighter: e.fighter, by: e.attacker, how: e.reason, x: e.x, y: e.y, z: e.z };
    case 'mockKo': return { kind: 'mock', key: keyOf(e.double), fighter: e.fighter, by: e.attacker, weapon: e.weapon, x: e.x, y: e.y, z: e.z };
    case 'splitEnd': return { kind: 'end', use: e.use, fighter: e.fighter, x: e.x, y: e.y, z: e.z };
    case 'swap': return { kind: 'swap', use: e.use, key: keyOf(e.double), fighter: e.fighter, x: e.x, y: e.y, z: e.z };
    case 'swapDenied': return { kind: 'refused', use: e.use, key: keyOf(e.double), fighter: e.fighter, why: e.reason };
    case 'fakePickup': return { kind: 'found', key: keyOf(e.double), fighter: e.fighter, weapon: e.weapon, x: e.x, y: e.y, z: e.z };
    case 'fakeFire': return { kind: 'shoot', shot: e.shot, key: keyOf(e.double), fighter: e.fighter, weapon: e.weapon, x: e.x, y: e.y, z: e.z };
    case 'fakeEnd': return { kind: 'dud', shot: e.shot, fighter: e.fighter, weapon: e.weapon, seen: e.reason === 'ruko', x: e.x, y: e.y, z: e.z };
    case 'mockTow': return { kind: 'reeled', tow: e.tow, key: keyOf(e.double), fighter: e.fighter, x: e.x, y: e.y, z: e.z };
    default: return null;
  }
}
