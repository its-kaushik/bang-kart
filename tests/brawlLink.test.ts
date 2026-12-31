import { expect, describe, it } from 'vitest';
import { aims, readBrawl, readBrawlNews, type BrawlNews } from '../src/client/brawl/view';
import { voiceForPower } from '../src/client/audio/catalog';
import { MAARO, TOW } from '../src/shared/combat/config';
import { hurt } from '../src/shared/combat/damage';
import type { BrawlWeapon } from '../src/client/brawl/view';
import type { CombatInput } from '../src/shared/combat/types';
import { WEAPONS } from '../src/shared/combat/weapons';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../src/shared/combat/world';
import { DEPOT_07 } from '../src/shared/map';

/** The pictures, HUD and sounds on the real rules: nothing here is made up. */
function duel(gap = 10) {
  const world = createWorld(DEPOT_07, 5), [me, you] = [-34, -34 + gap].map((x, i) => { const at = { x, z: 30, yaw: Math.PI / 2 }, f = addFighter(world, { name: 'AB'[i], at }); spawnFighter(world, f, at); f.protection = 0; return f; });
  const news: BrawlNews[] = [], voices: string[] = [];
  const step = (n: number, input: Partial<CombatInput> = {}) => {
    for (let i = 0; i < n; i++) {
      stepWorld(world, new Map([[me.id, { ...NO_COMBAT_INPUT, ...input }], [you.id, NO_COMBAT_INPUT]]));
      for (const e of world.events) { const b = readBrawlNews(e, world); if (b) news.push(b); if (e.type === 'activate') voices.push(voiceForPower(WEAPONS[e.weapon].power)!.key); }
    }
  };
  const take = (id: BrawlWeapon) => { equip(me, id); step(1); step(1, { fire: true }); };
  return { world, me, you, news, voices, step, take, kinds: () => news.map((e) => e.kind) };
}

describe('Delhi Traffic Police', () => {
  it('shows the hook, one cable and the arrow to its owner alone, then the throw that the arrow promised', () => {
    const { world, me, you, news, voices, step, take, kinds } = duel();
    take('tow');
    expect(readBrawl(world, me).hooks).toMatchObject([{ owner: me.id }]);
    while (!world.tows.length) step(1);
    expect(kinds()).toEqual(['shoot', 'latch']);
    const now = readBrawl(world, me);
    expect(now.tows).toMatchObject([{ owner: me.id, target: you.id, total: TOW.duration }]);
    expect(now.launch!.path.length).toBeGreaterThan(5);
    expect(readBrawl(world, you).launch).toBeNull();
    step(30, { throttle: true });
    const { path } = readBrawl(world, me).launch!, [a, b] = [{ ...path[0] }, { ...path[path.length - 1] }];
    step(1, { fire: true });
    const fling = news.find((e) => e.kind === 'fling')!;
    expect(readBrawl(world, me)).toMatchObject({ tows: [], launch: null, flung: [{ fighter: you.id, by: me.id }] });
    const [far, fast] = [Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(fling.vx, fling.vz)];
    expect(((b.x - a.x) * fling.vx + (b.z - a.z) * fling.vz) / far / fast, 'same way').toBeGreaterThan(.97);
    step(60);
    expect(readBrawl(world, me).flung).toEqual([]);
    expect(voices).toEqual(['tow']);
  });
  it('lets go gently when time runs out', () => {
    const { world, step, take, kinds } = duel();
    take('tow');
    step(60 * 5);
    expect(world.tows).toEqual([]);
    expect(kinds()).toEqual(['shoot', 'latch', 'letgo']);
  });
  it('tells a miss from a refusal', () => {
    const far = duel(26);
    far.take('tow');
    far.step(60);
    expect(far.news.at(-1)).toMatchObject({ kind: 'miss', refused: false });
    const safe = duel();
    safe.you.protection = 200;
    safe.take('tow');
    safe.step(60);
    expect(safe.news.at(-1)).toMatchObject({ kind: 'miss', refused: true });
  });
});

describe('Maaro Mujhe Maaro', () => {
  const charged = (gap?: number) => { const d = duel(gap); d.take('maaro'); d.step(10); hurt(d.world, d.me, d.you.id, 'rocket', 40, 0, 0); d.step(1); return d; };
  it('fills with what it was given, aims after the threshold for its owner alone, and blasts', () => {
    const { world, me, you, news, voices, step } = charged();
    const [s] = readBrawl(world, you).sponges;
    expect(s).toMatchObject({ fighter: me.id, held: null, needs: MAARO.hold });
    expect(s.charge).toBeCloseTo(.4);
    step(8, { fire: true });
    expect(aims(readBrawl(world, me).sponges[0])).toBe(false);
    expect(readBrawl(world, me).beam).toBeNull();
    step(10, { fire: true });
    expect(aims(readBrawl(world, you).sponges[0]), 'rivals see the tell').toBe(true);
    expect(readBrawl(world, you).beam).toBeNull();
    const beam = readBrawl(world, me).beam!;
    step(1);
    const blast = news.at(-1)!;
    expect(blast).toMatchObject({ kind: 'blast', fighter: me.id, hit: true });
    if (blast.kind === 'blast') { expect(Math.hypot(blast.to.x - beam.to.x, blast.to.z - beam.to.z)).toBeLessThan(.6); expect(blast.charge).toBeCloseTo(.4); }
    expect(readBrawl(world, me).sponges).toEqual([]);
    expect(voices).toEqual(['absorb']);
  });
  it('bursts from the ground on a tap, and by itself when time is up', () => {
    for (const tap of [true, false]) {
      const { me, news, step } = charged();
      if (tap) { step(5, { fire: true }); step(1); } else step(60 * 4);
      const burst = news.filter((e) => e.kind === 'burst');
      expect(burst).toMatchObject([{ radius: MAARO.burst.radius, y: me.kart.y }]);
    }
  });
  it('fizzles with nothing in it, and reports each hit under the use it went into', () => {
    const empty = duel();
    empty.take('maaro');
    const id = empty.me.absorb!.id;
    empty.step(60 * 4 + 2);
    expect(empty.news).toMatchObject([{ kind: 'brace', id }, { kind: 'fizzle', id }]);
    const full = charged(), use = full.me.absorb!.id;
    expect(full.news.find((e) => e.kind === 'soak')).toMatchObject({ id: use, amount: 40 });
  });
});
