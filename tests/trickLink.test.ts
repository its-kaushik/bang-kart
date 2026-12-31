import { describe, expect, it } from 'vitest';
import { aimRules, readAim, readTrickNews, readTricks, type TrickNews } from '../src/client/tricks/view';
import { BELLSHOT_BAY } from '../src/shared/arenas/bellshot/layout';
import type { CombatInput } from '../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../src/shared/combat/world';
import { strikeOrder } from '../src/shared/combat/airstrike';
import { DEPOT_07, type ArenaMap } from '../src/shared/map';

/** The pictures, HUD and sounds on the real rules: nothing here is made up. */
function duel(map: ArenaMap, a: { x: number; z: number; yaw: number; y?: number }, b: { x: number; z: number; yaw: number; y?: number }) {
  const world = createWorld(map, 5), [me, you] = [a, b].map((at, i) => { const f = addFighter(world, { name: 'AB'[i], at }); spawnFighter(world, f, at); f.protection = 0; return f; });
  const news: TrickNews[] = [];
  const step = (n: number, input: Partial<CombatInput> = {}) => {
    for (let i = 0; i < n; i++) {
      stepWorld(world, new Map([[me.id, { ...NO_COMBAT_INPUT, ...input }], [you.id, NO_COMBAT_INPUT]]));
      news.push(...world.events.flatMap((e) => readTrickNews(e, world) ?? []));
    }
  };
  return { world, me, you, news, step };
}
const EAST = Math.PI / 2;

describe('Control Uday', () => {
  it('shows the flight, one hit, four seconds, and fakes to the victim alone, each popped once', () => {
    const { world, me, you, news, step } = duel(DEPOT_07, { x: -34, z: 30, yaw: EAST }, { x: -24, z: 30, yaw: EAST });
    equip(me, 'controlUday');
    step(1);
    step(1, { fire: true });
    expect(readTricks(world, me).shots).toHaveLength(1);
    while (!you.control) step(1);
    expect(news.map((e) => e.kind)).toEqual(['shoot', 'daze']);
    const seen = readTricks(world, you);
    expect(seen.dazes[0]).toMatchObject({ fighter: you.id, total: 4 });
    expect(seen.dazes[0].left).toBeCloseTo(4, 1);
    expect(seen.decoys).toHaveLength(2);
    expect(readTricks(world, me).decoys).toHaveLength(0);
    const [first, second] = seen.decoys;
    Object.assign(you.kart, { x: first.x, z: first.z, vx: 0, vz: 0 });
    step(5);
    expect(readTricks(world, you).decoys).toMatchObject([{ n: second.n }]);
    expect(news.filter((e) => e.kind === 'pop')).toMatchObject([{ fighter: you.id, n: first.n }]);
    step(60 * 4);
    // Immune now, but neither dizzy nor seeing things.
    expect(you.control).not.toBeNull();
    expect(readTricks(world, you)).toMatchObject({ dazes: [], decoys: [] });
  });
});

describe('Airstrike', () => {
  for (const [name, map, at, level] of [['the depot floor', DEPOT_07, { x: 0, z: 30, yaw: EAST }, 0], ['the deck of the ship', BELLSHOT_BAY, { x: 0, z: 0, yaw: EAST }, BELLSHOT_BAY.relief!.deck.top], ['the sand beside the ship', BELLSHOT_BAY, { x: 0, z: 38, yaw: EAST }, 0]] as const) it(`goes off where the marks were, on ${name}`, () => {
    const { world, me, news, step } = duel(map, { ...map.spawns[0] }, { ...map.spawns[1] }), rules = aimRules(world, () => me);
    equip(me, 'airstrike');
    step(1);
    step(20, { fire: true });
    expect(readAim(me)!.left).toBeGreaterThan(4.8);
    const plan = rules.plan(at.x, at.z, me.aim!.yaw);
    expect(rules.legal(at.x, at.z)).toBe(true);
    expect(plan.spots.some((s) => Math.abs(s.y - level) < .1)).toBe(true);
    step(1, { strike: strikeOrder(world, me, at.x, at.z)! });
    expect(readAim(me)).toBeNull();
    const [s] = readTricks(world, me).strikes;
    expect(s.first).toBeCloseTo(2, 1);
    expect(s.marks).toHaveLength(plan.spots.length);
    const due = s.marks.map((m) => m.left);
    let t = 0;
    const landed: number[] = [];
    while (world.strikes.length && t < 400) {
      const before = news.length;
      step(1);
      t++;
      if (news.slice(before).some((e) => e.kind === 'boom')) landed.push(t / 60);
    }
    const booms = news.filter((e) => e.kind === 'boom');
    expect(news.filter((e) => e.kind === 'call')).toHaveLength(1);
    expect(booms).toHaveLength(plan.spots.length);
    booms.forEach((b, i) => {
      expect(Math.hypot(b.x - plan.spots[i].x, b.z - plan.spots[i].z)).toBeLessThan(.05);
      expect(Math.abs(b.y - plan.spots[i].y)).toBeLessThan(1);
      expect(Math.abs(landed[i] - due[i]), 'the clock on the mark was right').toBeLessThan(.04);
    });
    expect(readTricks(world, me)).toMatchObject({ strikes: [], bombs: [], threat: null });
  });
});
