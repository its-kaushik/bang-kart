import { describe, expect, it } from 'vitest';
import { BODIES } from '../../src/client/bodies';
import { COLOURS, DEFAULTS, FACTORY, HEADGEAR, PAINTS, WHEELS } from '../../src/client/cosmetics';
import { DRIVERS } from '../../src/client/drivers';
import { ELIMINATIONS, FLAIR_DEFAULTS, TRAILS } from '../../src/client/flair';
import { NO_VICTORY, VICTORIES } from '../../src/client/victory';
import { ITEM_IDS } from '../../src/shared/combat/weapons';
import { addFighter, createWorld, equip, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { cleanLook, DEFAULT_LOOK, LOOK_IDS } from '../../src/shared/net/looks';
import { cleanCode, cleanName, uniqueName } from '../../src/shared/net/names';
import { INPUT_LIMIT, packInput, rank, unpackInput } from '../../src/shared/net/rules';
import type { CombatInput } from '../../src/shared/combat/types';

describe('shared network rules', () => {
  it('cosmetic IDs match the models the client can draw, defaults first', () => {
    const ids = (list: readonly { id: string }[]) => list.map((o) => o.id);
    expect(LOOK_IDS).toEqual({
      driver: ids(DRIVERS), body: ids(BODIES),
      headgear: [DEFAULTS.headgear.id, ...ids(HEADGEAR)], wheels: [DEFAULTS.wheels.id, ...ids(WHEELS)], paint: [DEFAULTS.paint.id, ...ids(PAINTS)],
      primary: [FACTORY, ...ids(COLOURS)], secondary: [FACTORY, ...ids(COLOURS)],
      trail: [FLAIR_DEFAULTS.trail.id, ...ids(TRAILS)], elimination: [FLAIR_DEFAULTS.elimination.id, ...ids(ELIMINATIONS)], victory: [NO_VICTORY.id, ...ids(VICTORIES)],
    });
    for (const [slot, id] of Object.entries(DEFAULT_LOOK)) expect(LOOK_IDS[slot as 'body'][0]).toBe(id);
  });

  it('replaces only what is wrong in a look', () => {
    expect(cleanLook({ driver: 'frog', body: 'tank', headgear: 5, wheels: 'donut-drift', extra: 'x' }))
      .toEqual({ ...DEFAULT_LOOK, driver: 'frog', wheels: 'donut-drift' });
    for (const bad of [null, undefined, 'x', 7, [], { driver: '__proto__', body: 'constructor' }]) expect(cleanLook(bad)).toEqual(DEFAULT_LOOK);
  });

  it('accepts 2 to 16 character names in any script and strips tricks', () => {
    expect(cleanName('  Asha   K  ')).toBe('Asha K');
    expect(cleanName('आशा')).toBe('आशा');
    expect(cleanName('<b>x</b>')).toBe('<b>x</b>');
    expect(cleanName('a\u202Eb\u0000c')).toBe('abc');
    expect(cleanName('🏎️🔥')).not.toBeNull();
    for (const bad of ['', 'a', ' a ', 'x'.repeat(17), 'x'.repeat(5000), 5, null, {}, `a${'\u0301'.repeat(12)}b`]) expect(cleanName(bad)).toBeNull();
  });

  it('numbers duplicate names without breaking the length limit', () => {
    expect(uniqueName('Asha', ['Ravi'])).toBe('Asha');
    expect(uniqueName('asha', ['Asha', 'Asha 2'])).toBe('asha 3');
    expect([...uniqueName('ABCDEFGHIJKLMNOP', ['ABCDEFGHIJKLMNOP'])].length).toBeLessThanOrEqual(16);
  });

  it('reads codes the way people type them', () => {
    expect(cleanCode(' k7x-4pm ')).toBe('K7X4PM');
    for (const bad of ['K7X4P', 'K7X4PMM', 'K0X4PM', 'KIX4PM', '', null, 12]) expect(cleanCode(bad)).toBeNull();
  });

  it('ranks by knockouts, then fewest deaths, and shares exact ties', () => {
    const rows = [{ n: 'a', kos: 3, deaths: 2 }, { n: 'b', kos: 5, deaths: 9 }, { n: 'c', kos: 3, deaths: 1 }, { n: 'd', kos: 3, deaths: 1 }, { n: 'e', kos: 0, deaths: 0 }];
    expect(rank(rows).map((r) => [r.n, r.rank])).toEqual([['b', 1], ['c', 2], ['d', 2], ['a', 4], ['e', 5]]);
    expect(rank([{ kos: 1, deaths: 1 }, { kos: 1, deaths: 1 }]).map((r) => r.rank)).toEqual([1, 1]);
  });

  it('packs every combination of controls into a byte and back', () => {
    for (let b = 0; b < INPUT_LIMIT; b++) if ((b & 12) !== 12) expect(packInput(unpackInput(b))).toBe(b);
  });

  it('a decoded world carries on exactly like the original, to within rounding', () => {
    const world = createWorld(DEPOT_07, 5);
    const input = (id: number, t: number): CombatInput => ({ throttle: true, brake: false, steer: Math.sin(t / 20 + id) > 0 ? 1 : -1, handbrake: t % 50 < 10, fire: t % 9 < 5, boost: t % 70 < 40 });
    // More weapons than starting places, so the rest wait in the open.
    ITEM_IDS.forEach((weapon, i) => equip(addFighter(world, { name: `f${i}`, at: DEPOT_07.spawns[i] ?? { x: -20 + (i - 8) * 15, z: 33, yaw: 0 } }), weapon));
    const inputs = new Map<number, CombatInput>();
    const bits = new Map<number, number>();
    const drive = (w: typeof world, t: number) => {
      for (const f of w.fighters) {
        inputs.set(f.id, input(f.id, t));
        bits.set(f.id, packInput(input(f.id, t)));
      }
    };
    for (let t = 1; t <= 90; t++) { drive(world, t); stepWorld(world, inputs, false); }
    const data = encodeWorld(world, bits);
    expect(data.byteLength).toBeLessThan(200 * ITEM_IDS.length);
    const copy = createWorld(DEPOT_07, 999);
    const got = new Map<number, number>();
    decodeWorld(data, copy, got);
    expect(got).toEqual(bits);
    expect(copy.projectiles.map((p) => p.kind)).toEqual(world.projectiles.map((p) => p.kind));
    expect(copy.fighters.map((f) => f.weapon)).toEqual(world.fighters.map((f) => f.weapon));
    for (let t = 91; t <= 120; t++) { drive(world, t); stepWorld(world, inputs, false); stepWorld(copy, inputs, false); }
    world.fighters.forEach((f, i) => {
      expect(copy.fighters[i].kart.x).toBeCloseTo(f.kart.x, 2);
      expect(copy.fighters[i].kart.z).toBeCloseTo(f.kart.z, 2);
      expect(f.kart.fuel).toBeLessThan(100);
      expect(copy.fighters[i].kart.fuel).toBeCloseTo(f.kart.fuel, 3);
      for (const key of ['boosting', 'boostWait', 'boostLock'] as const) expect(copy.fighters[i].kart[key]).toBe(f.kart[key]);
    });
  });
});
