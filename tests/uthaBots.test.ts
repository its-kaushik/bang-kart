import { describe, expect, it } from 'vitest';
import { Squad } from '../src/shared/bots/squad';
import { BOT_LEVELS } from '../src/shared/bots/skills';
import { UTHA as U, ticks } from '../src/shared/combat/config';
import { liftOf, ownLift } from '../src/shared/combat/lift';
import type { CombatEvent, CombatInput, World } from '../src/shared/combat/types';
import { addDummies, orderDummy, steerDummy } from '../src/shared/combat/practice';
import { Sparring } from '../src/shared/combat/sparring';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { MAPS } from '../src/shared/maps';
import { unpackInput } from '../src/shared/net/rules';
import { random } from './random';

const drive = (w: World, squad: Squad, others: [number, CombatInput][] = []) => {
  const inputs = new Map(others);
  for (const f of w.fighters) if (!inputs.has(f.id)) inputs.set(f.id, { ...unpackInput(squad.bits(f.id, w)), strike: squad.strike(f.id) });
  stepWorld(w, inputs);
  return w.events;
};

describe('computer drivers with Utha', () => {
  it.each(MAPS.map((m) => [m.name, m] as const))('call it near somebody, slam, and hit, in eight-kart matches on %s', { timeout: 60_000 }, (_, map) => {
    const n = { lift: 0, others: 0, slamLock: 0, slamDenied: 0, slamImpact: 0, damage: 0 };
    let longest = 0;
    for (const seed of [1, 2]) {
      const w = createWorld(map, seed), squad = new Squad(map, random(seed));
      for (let i = 0; i < 8; i++) squad.add(addFighter(w, { name: `${i}`, at: map.spawns[i] }).id, BOT_LEVELS[i % 3]);
      const still = new Map<number, number>();
      for (let t = 0; t < 90 * 60; t++) {
        for (const f of w.fighters) if (f.alive && !f.weapon && (t + f.id * 60) % 480 === 0) equip(f, 'utha');
        for (const e of drive(w, squad) as CombatEvent[]) {
          if (e.type === 'damage') n.damage += Number(e.weapon === 'utha');
          else if (e.type in n) n[e.type as 'lift']++;
          if (e.type === 'lift') n.others += e.members.length - 1;
        }
        for (const f of w.fighters) {
          const s = f.alive && Math.hypot(f.kart.vx, f.kart.vy, f.kart.vz) < 1.5 ? (still.get(f.id) ?? 0) + 1 : 0;
          still.set(f.id, s);
          longest = Math.max(longest, s);
        }
      }
    }
    console.log(map.name, n, `longest still ${(longest / 60).toFixed(1)} s`);
    expect(n.lift).toBeGreaterThan(10);
    expect(n.others / n.lift).toBeGreaterThan(0.8);
    expect(n.slamImpact).toBeGreaterThan(n.lift * 0.2);
    expect(n.damage).toBeGreaterThan(n.slamImpact * 0.4);
    // They look before they press.
    expect(n.slamDenied).toBeLessThan(n.lift * 0.5);
    expect(longest / 60).toBeLessThan(4);
  });

  it('do not call it with nobody near, and keep theirs while lifted by someone else', () => {
    const [map] = MAPS;
    const w = createWorld(map, 3), squad = new Squad(map, random(3));
    const bot = addFighter(w, { name: 'b', at: { x: -20, z: 33, yaw: 0 }, collects: false });
    squad.add(bot.id, 'hard');
    const far = addFighter(w, { name: 'f', at: { x: -8, z: 33, yaw: 0 }, collects: false });
    equip(bot, 'utha');
    far.protection = 9999;
    for (let t = 0; t < 200; t++) { drive(w, squad, [[far.id, NO_COMBAT_INPUT]]); expect(w.lifts).toHaveLength(0); far.kart.x = bot.kart.x > 0 ? bot.kart.x - 40 : bot.kart.x + 40; }
    w.lifts.push({ id: 9000, owner: far.id, at: w.tick, until: w.tick + 100, members: [far.id, bot.id], slam: null });
    Object.assign(far, { weapon: 'utha', ammo: 0 });
    for (let t = 0; t < 98; t++) { drive(w, squad, [[far.id, NO_COMBAT_INPUT]]); expect(liftOf(w, bot)?.id).toBe(9000); }
    expect(bot).toMatchObject({ weapon: 'utha', ammo: 1 });
    expect(ownLift(w, bot)).toBeUndefined();
  });

  it('know no more of a slam than what is locked for everyone to see', () => {
    const [map] = MAPS;
    const play = (hint: boolean) => {
      const w = createWorld(map, 3), squad = new Squad(map, random(3));
      const bot = addFighter(w, { name: 'b', at: { x: -20, z: 33, yaw: 0 }, collects: false });
      squad.add(bot.id, 'hard');
      const foe = addFighter(w, { name: 'f', at: { x: -14, z: 33, yaw: 0 }, collects: false });
      equip(foe, 'utha');
      const path: number[] = [];
      // The key goes down again only later. Before that nothing may differ.
      for (let t = 0; t < 60; t++) {
        drive(w, squad, [[foe.id, { ...NO_COMBAT_INPUT, fire: t === 1 || (hint && t >= 50) }]]);
        path.push(bot.kart.x, bot.kart.z);
      }
      return path.slice(0, 100);
    };
    expect(play(true)).toEqual(play(false));
    expect(ticks(U.slam.warning)).toBe(21);
  });
});

describe('in practice', () => {
  it('a dummy told to use it lifts and then slams, and is free for the next order', () => {
    const [map] = MAPS;
    const w = createWorld(map, 1);
    const me = addFighter(w, { name: 'me', at: { x: 14, z: 30, yaw: 0 }, collects: false });
    const dummies = addDummies(w);
    for (const f of w.fighters) f.protection = 0;
    expect(orderDummy(dummies[0], 'utha', me)).toBe(true);
    const seen: string[] = [];
    for (let t = 0; t < 240; t++) {
      stepWorld(w, new Map([[me.id, NO_COMBAT_INPUT], ...dummies.map((d): [number, CombatInput] => [d.fighter.id, steerDummy(d)])]));
      for (const e of w.events) if (['lift', 'slamLock', 'slamDenied', 'slamImpact', 'liftEnd'].includes(e.type)) seen.push(e.type);
    }
    expect(seen).toEqual(['lift', 'slamLock', 'slamImpact', 'liftEnd']);
    expect(me.hp).toBeLessThan(100);
    expect(dummies[0]).toMatchObject({ order: null, fighter: { weapon: null } });
  });

  it.each(['easy', 'hard'] as const)('%s rivals lift and slam', { timeout: 20_000 }, (level) => {
    const n = { lift: 0, slamLock: 0, slamImpact: 0, slamDenied: 0 };
    let hits = 0;
    for (const map of MAPS) for (let seed = 1; seed <= 2; seed++) {
      const w = createWorld(map, seed);
      const me = addFighter(w, { name: 'me', at: map.spawns[0], collects: false });
      const dummies = addDummies(w), squad = new Sparring(w, me, dummies, level);
      for (let t = 0; t < 3000; t++) {
        me.hp = 100;
        for (const { fighter: f } of dummies) if (f.alive && !f.weapon && t % 200 === 0) equip(f, 'utha');
        stepWorld(w, new Map([[me.id, { ...NO_COMBAT_INPUT, throttle: t % 300 < 150, steer: 1 }], ...dummies.map((d): [number, CombatInput] => [d.fighter.id, squad.steer(d)])]));
        for (const e of w.events) {
          if (e.type in n) n[e.type as keyof typeof n]++;
          if (e.type === 'damage' && e.weapon === 'utha') { hits++; expect(e.target).toBe(me.id); }
        }
      }
    }
    console.log(level, n, hits);
    expect(n.lift).toBeGreaterThan(5);
    expect(n.slamImpact).toBeGreaterThan(1);
    expect(hits).toBeGreaterThan(0);
  });
});
