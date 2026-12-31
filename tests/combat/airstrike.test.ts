import { describe, expect, it } from 'vitest';
import { aimLeft, aimStart, dropHeight, isAiming, isLegal, releaseTick, strikeMarks, strikeOrder, strikeView, threatTo, toLegal } from '../../src/shared/combat/airstrike';
import { AIRSTRIKE as A, COMBAT, ticks } from '../../src/shared/combat/config';
import { addDummies, orderDummy, steerDummy } from '../../src/shared/combat/practice';
import type { CombatEvent, CombatInput, Fighter, StrikeOrder, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { flightCeiling } from '../../src/shared/flight';
import { DEPOT_07 } from '../../src/shared/map';
import { MAPS } from '../../src/shared/maps';
import { box, field, FIRE, join, of, run } from './helpers';

const HOLD = ticks(A.hold);
const FIRST = ticks(A.warning);
/** Aims for `held` ticks and calls it at (x, z). The order can be spoilt on the way. */
function call(w: World, f: Fighter, x: number, z: number, held = 20, spoil: (o: StrikeOrder) => StrikeOrder | null = (o) => o) {
  equip(f, 'airstrike');
  const log = run(w, held, f, FIRE);
  const o = strikeOrder(w, f, x, z);
  log.push(...run(w, 1, f, { ...NO_COMBAT_INPUT, strike: (o && spoil(o)) ?? undefined }));
  return log;
}
const open = (w: World, x = -150) => join(w, x, -150);
const bombs = (log: (CombatEvent & { tick: number })[]) => of(log, 'explosion').filter((e) => e.weapon === 'airstrike');

describe('Airstrike: aiming', () => {
  it('opens after a fifth of a second with the heading of that moment, and ends by itself after five', () => {
    const w = field();
    const f = open(w);
    equip(f, 'airstrike');
    run(w, HOLD - 1, f, FIRE);
    expect(isAiming(f)).toBe(false);
    f.kart.yaw = 0.7;
    run(w, 1, f, FIRE);
    expect([isAiming(f), f.aim!.yaw, f.aims, aimLeft(f)]).toEqual([true, 0.7, 1, 5]);
    f.kart.yaw = 2;
    run(w, ticks(A.aimTime), f, FIRE);
    expect([isAiming(f), f.aim?.yaw]).toEqual([true, 0.7]);
    // Held on, it closes and does not open again.
    run(w, 200, f, FIRE);
    expect([f.aim, f.weapon, w.strikes.length]).toEqual([null, 'airstrike', 0]);
    run(w, 1);
    run(w, HOLD, f, FIRE);
    expect([isAiming(f), f.aims]).toEqual([true, 2]);
  });

  it('never fires on a tap, a plain release, lost keys or a knockout', () => {
    const w = field();
    const f = open(w);
    equip(f, 'airstrike');
    for (const held of [1, HOLD - 1, 60]) {
      run(w, held, f, FIRE);
      expect(run(w, 5, f, held === 60 ? { ...NO_COMBAT_INPUT, dropped: true } : NO_COMBAT_INPUT).filter((e) => e.type !== 'land')).toHaveLength(0);
      expect([f.aim, f.weapon, f.ammo]).toEqual([null, 'airstrike', 1]);
    }
    const foe = join(w, -150, -156);
    equip(foe, 'machineGun');
    f.hp = 5;
    f.manualRespawn = true;
    for (let i = 0; i < 300; i++) stepWorld(w, new Map([[f.id, FIRE], [foe.id, { ...FIRE, fire: i > 30 }]]));
    // Space was down all along, so it neither called anything nor brings the kart back.
    expect([f.alive, f.aim, f.weapon, w.strikes.length]).toEqual([false, null, null, 0]);
    run(w, 1);
    run(w, 40, f, FIRE);
    expect([f.alive, f.aim]).toEqual([true, null]);
  });

  it('refuses what does not fit the aim, and an accepted one counts once', () => {
    const wrong: ((o: StrikeOrder) => StrikeOrder | null)[] = [
      (o) => ({ ...o, token: o.token - 1 }), (o) => ({ ...o, token: o.token + 1 }), (o) => ({ ...o, x: NaN }), (o) => ({ ...o, z: Infinity }),
      (o) => ({ ...o, x: 5000 }), (o) => ({ ...o, yaw: o.yaw + 1 }), (o) => ({ ...o, yaw: NaN }),
    ];
    for (const spoil of wrong) {
      const w = field();
      const f = open(w);
      expect(of(call(w, f, 0, 0, 20, spoil), 'strikeCall')).toHaveLength(0);
      expect([f.weapon, f.aim, w.strikes.length]).toEqual(['airstrike', null, 0]);
    }
    const w = createWorld(DEPOT_07, 1);
    const f = addFighter(w, { name: 'a', at: DEPOT_07.spawns[0] });
    expect(of(call(w, f, 0, 60, 20, () => ({ token: 1, x: 0, z: 60, yaw: f.aim!.yaw })), 'strikeCall')).toHaveLength(0);
    let used: StrikeOrder | null = null;
    f.protection = 100;
    const log = call(w, f, 0, 0, 20, (o) => used = o);
    expect(of(log, 'strikeCall')).toMatchObject([{ fighter: f.id, x: 0, z: 0 }]);
    expect(of(log, 'activate')).toMatchObject([{ weapon: 'airstrike' }]);
    expect(of(log, 'fire')).toHaveLength(1);
    expect([f.weapon, f.protection]).toEqual([null, 0]);
    // The same order again, with an empty slot and then with a new item.
    expect(of(run(w, 2, f, { ...NO_COMBAT_INPUT, strike: used! }), 'strikeCall')).toHaveLength(0);
    equip(f, 'airstrike');
    run(w, 20, f, FIRE);
    expect(of(run(w, 1, f, { ...NO_COMBAT_INPUT, strike: used! }), 'strikeCall')).toHaveLength(0);
  });

  it('keeps targets inside both maps', () => {
    for (const map of MAPS) {
      const { arena } = createWorld(map, 1);
      expect(isLegal(arena, 0, 0)).toBe(true);
      for (const s of [...map.spawns, ...map.pickups]) expect(isLegal(arena, s.x, s.z)).toBe(true);
      for (let a = 0; a < 6.28; a += 0.2) {
        const [x, z] = [Math.sin(a) * 200, Math.cos(a) * 200];
        expect(isLegal(arena, x, z)).toBe(false);
        const p = toLegal(arena, x, z);
        expect(isLegal(arena, p.x, p.z)).toBe(true);
        expect(Math.hypot(p.x, p.z)).toBeGreaterThan(30);
        const near = aimStart(arena, { x: p.x, z: p.z } as Fighter['kart'], a);
        expect(isLegal(arena, near.x, near.z)).toBe(true);
      }
      expect(toLegal(arena, NaN, 3)).toEqual({ x: 0, z: 0 });
    }
  });
});

describe('Airstrike: the run', () => {
  it('drops eight in order along the lane, where they were shown, and no sooner than two seconds', () => {
    for (const map of MAPS) for (const [x, z] of [[0, 0], [-29, -24], [12, 20]]) {
      const w = createWorld(map, 1);
      const f = addFighter(w, { name: 'a', at: map.spawns[1] });
      const log = call(w, f, x, z);
      const [s] = w.strikes;
      const marks = strikeMarks(w.arena, s);
      const shown = strikeView(w, s);
      expect(shown.map(({ index, x, y, z }) => ({ index, x, y, z }))).toEqual(marks);
      f.protection = 9999;
      log.push(...run(w, 400));
      const bangs = bombs(log);
      expect(bangs.map((e) => e.source)).toEqual(marks.map((m) => s.id + 1 + m.index));
      bangs.forEach((e, i) => {
        expect(Math.hypot(e.x - marks[i].x, e.z - marks[i].z, e.y - A.radius - marks[i].y)).toBeLessThan(1e-6);
        expect(e.tick).toBe(shown[i].ticks + s.at);
        expect(e.tick - s.at).toBeGreaterThanOrEqual(FIRST);
      });
      expect(releaseTick(s, 7) - releaseTick(s, 0)).toBe(90);
      expect([w.strikes.length, w.projectiles.length]).toEqual([0, 0]);
    }
  });

  it('counts every bomb down to the tick it goes off, on both maps', () => {
    for (const map of MAPS) for (const [x, z] of [[0, 0], [14, 9], [0, map.halfZ - 6]]) {
      const w = createWorld(map, 1), f = addFighter(w, { name: 'a', at: map.spawns[0] });
      f.protection = 1e6;
      call(w, f, x, z);
      const [s] = w.strikes, due = new Map<number, Set<number>>(), went = new Map<number, number>();
      for (let i = 0; i < 330; i++) {
        for (const m of w.strikes.length ? strikeView(w, s) : []) due.set(m.id, (due.get(m.id) ?? new Set()).add(w.tick + m.ticks));
        for (const e of bombs(run(w, 1))) went.set(e.source!, w.tick);
      }
      expect(due.size).toBeGreaterThan(3);
      for (const [id, ticks] of due) expect([...ticks], `${map.name} bomb ${id - s.id - 1}`).toEqual([went.get(id)]);
    }
  });

  it('lands on roofs and on the deck, and leaves out what is past the edge', () => {
    const depot = createWorld(DEPOT_07, 1).arena;
    // Along the double stack, which is 5.2 m high.
    expect(Math.max(...strikeMarks(depot, { x: -29, z: -25.25, yaw: Math.PI / 2 }).map((m) => m.y))).toBeCloseTo(5.2, 5);
    const edge = strikeMarks(depot, { x: 0, z: 36, yaw: 0 });
    expect(edge.length).toBeLessThan(8);
    for (const m of edge) expect(isLegal(depot, m.x, m.z)).toBe(true);
    const bay = createWorld(MAPS[1], 1).arena;
    const { top } = MAPS[1].relief!.deck;
    expect(strikeMarks(bay, { x: 0, z: 0, yaw: Math.PI / 2 }).filter((m) => Math.abs(m.y - top) < 0.01).length).toBeGreaterThan(3);
  });

  it('hits the deck without hurting anyone in the underpass', () => {
    const map = MAPS[1];
    const w = createWorld(map, 1);
    const far = addFighter(w, { name: 'far', at: map.spawns[0] });
    const up = addFighter(w, { name: 'up', at: { x: 2.5, z: 0, y: map.relief!.deck.top, yaw: 0 } });
    const down = addFighter(w, { name: 'down', at: { x: 2.5, z: 0, yaw: 0 } });
    call(w, far, 0, 0, 20, (o) => o);
    w.strikes[0].yaw = Math.PI / 2;
    expect(threatTo(w, up)).not.toBeNull();
    expect(threatTo(w, down)).toBeNull();
    run(w, 260);
    expect([up.alive, down.hp]).toEqual([false, 100]);
    expect(far.kos).toBe(1);
  });

  it('direct hits cost 100 once, splash fades to nothing at 4 m, and cover and shields stop it', () => {
    const w = field([box(6, 0, 0.3, 3, 3)]);
    const far = open(w);
    const put = (x: number, z = -2.5) => { const f = join(w, x, z); f.hp = 1000; return f; };
    // The nearest bombs of a run along z fall at z -2.5 and 2.5.
    const [near, edge, behind] = [put(2.5), put(-5), put(6.9, 0)];
    call(w, far, 0, 0);
    const log = run(w, 260);
    const taken = (f: Fighter) => of(log, 'damage').filter((e) => e.target === f.id).reduce((n, e) => n + e.amount, 0);
    expect(taken(near)).toBeGreaterThan(15);
    expect(taken(near)).toBeLessThan(70);
    expect(taken(edge)).toBe(0);
    expect(taken(behind)).toBe(0);

    const w2 = field();
    const [by, hit, safe] = [open(w2), join(w2, 0, -2.5), join(w2, 0, 7.5)];
    hit.hp = 1000;
    Object.assign(safe, { weapon: 'shield', shield: 290, ammo: 290 });
    call(w2, by, 0, 0);
    const log2 = run(w2, 200);
    const direct = of(log2, 'damage').filter((e) => e.target === hit.id && e.amount === 100);
    expect(direct).toHaveLength(1);
    // Never both from the same bomb.
    expect(of(log2, 'damage').filter((e) => e.target === hit.id && e.tick === direct[0].tick)).toHaveLength(1);
    expect(safe.hp).toBe(100);
    expect(of(log2, 'blocked').some((e) => e.target === safe.id)).toBe(true);
  });

  it('can knock out whoever called it, who scores nothing, and goes on without them', () => {
    const w = field();
    const [a, b] = [join(w, 0, -17.5), join(w, 0, 12.5)];
    const log = [...call(w, a, 0, 0), ...run(w, 260)];
    expect(of(log, 'ko').map((e) => [e.target, e.attacker])).toEqual([[a.id, a.id], [b.id, a.id]]);
    expect(bombs(log)).toHaveLength(8);
    expect([a.kos, b.deaths]).toEqual([1, 1]);
  });

  it('meets a pilot in the air, but not before the two seconds are up', () => {
    for (const map of MAPS) {
      const w = createWorld(map, 1);
      const caller = addFighter(w, { name: 'a', at: map.spawns[0] });
      const pilot = addFighter(w, { name: 'b', at: { x: 0, z: 0, yaw: 0 } });
      const top = flightCeiling(w.arena);
      expect(dropHeight(w.arena)).toBeGreaterThan(top + COMBAT.kartHeight + A.radius);
      const log = call(w, caller, 0, 0);
      const [s] = w.strikes;
      const [mark] = strikeMarks(w.arena, s);
      for (let i = 0; i < 200; i++) {
        if (pilot.alive) Object.assign(pilot.kart, { x: mark.x, z: mark.z, y: top, vx: 0, vy: 0, vz: 0, air: 1 });
        log.push(...run(w, 1));
      }
      const [first] = bombs(log);
      expect(first.y).toBeGreaterThan(top);
      expect(first.source).toBe(s.id + 1 + mark.index);
      expect(first.tick - s.at).toBeGreaterThanOrEqual(FIRST);
      expect(first.tick - s.at).toBeLessThan(FIRST + Math.ceil(((dropHeight(w.arena) - top) / A.fall) * 60) + 1);
      console.log(`${map.name}: pilots reach ${top.toFixed(1)} m, bombs enter at ${dropHeight(w.arena).toFixed(1)} m, first contact ${((first.tick - s.at) / 60).toFixed(2)} s, ground ${(strikeView(w, { ...s, at: w.tick })[0].ticks / 60).toFixed(2)} s`);
      expect(of(log, 'ko')).toMatchObject([{ target: pilot.id, attacker: caller.id }]);
      expect(of(log, 'boostReward').filter((e) => e.reason === 'ko')).toHaveLength(1);
      expect(new Set(bombs(log).map((e) => e.source)).size).toBe(bombs(log).length);
    }
  });
});

describe('Airstrike: turned round', () => {
  /** Calls a strike whose first bomb falls just in front of `f`, and has them use their item at the right moment. */
  const meet = (weapon: 'bat' | 'horn', own = false) => {
    const w = field();
    const far = open(w);
    const f = own ? far : join(w, 0, -19.5);
    if (own) Object.assign(far.kart, { x: 0, z: -19.5 });
    const victim = join(w, 0, weapon === 'bat' ? 5 : 40);
    call(w, far, 0, 0);
    const [s] = w.strikes;
    equip(f, weapon);
    f.hp = victim.hp = 1000;
    const log: ReturnType<typeof run> = [];
    let before = 0;
    for (let i = 0; i < 400; i++) {
      const p = w.projectiles.find((o) => o.id === s.id + 1);
      const near = !!p && !p.bomb!.turned && p.y < (weapon === 'bat' ? 7 : 2.8);
      if (near && !before) before = strikeView(w, s).length;
      log.push(...run(w, 1, f, { ...NO_COMBAT_INPUT, fire: near }));
      const turned = w.projectiles.find((o) => o.bomb?.turned);
      if (turned && log.at(-1)) {
        const mark = strikeView(w, s).find((m) => m.id === turned.id)!;
        expect(Math.hypot(mark.x, mark.z + 17.5)).toBeGreaterThan(3);
      }
    }
    return { w, f, far, victim, s, log };
  };

  it('by a bat: one bomb, one bang, for the batter', () => {
    const { f, s, log } = meet('bat');
    expect(of(log, 'batHit')).toMatchObject([{ target: 'bomb', shot: s.id + 1, fighter: f.id }]);
    const bangs = bombs(log);
    expect(bangs).toHaveLength(8);
    expect(bangs.filter((e) => e.source === s.id + 1)).toHaveLength(1);
    expect(bangs.find((e) => e.source === s.id + 1)!.z).toBeGreaterThan(-10);
  });

  it('by a bat, also the one who called it', () => {
    expect(of(meet('bat', true).log, 'batHit')).toHaveLength(1);
  });

  it('by a horn: one of them, never the whole run', () => {
    const { f, s, log } = meet('horn');
    const pushed = of(log, 'hornPush').filter((e) => e.target === 'bomb');
    expect(pushed).toMatchObject([{ fighter: f.id, shot: s.id + 1 }]);
    expect(bombs(log)).toHaveLength(8);
  });

  it('gives the knockout to whoever turned it', () => {
    const w = field();
    const [far, f, victim] = [open(w), join(w, 0, 0), join(w, 0, 14)];
    w.projectiles.push({ id: 900, kind: 'bomb', owner: far.id, x: 0, y: 3.4, z: 2, vx: 0, vy: -A.fall, vz: 0, age: 0, launch: A.fall, bomb: { strike: 890, index: 0, turned: false } });
    victim.hp = 1;
    equip(f, 'bat');
    const log = run(w, 60, f, (i) => (i === 0 ? FIRE : NO_COMBAT_INPUT));
    expect(of(log, 'batHit')).toHaveLength(1);
    expect(of(log, 'ko')).toMatchObject([{ target: victim.id, attacker: f.id }]);
    expect([f.kos, far.kos, bombs(log).length]).toEqual([1, 0, 1]);
  });
});

it('carrying a parcel changes nothing about aiming, nor aiming about the parcel', () => {
  const w = field();
  const f = open(w);
  f.manualRespawn = true;
  equip(f, 'airstrike');
  const due = w.tick + 100;
  w.parcels = [{ id: 999, attacker: 77, passer: 77, carrier: f.id, x: 0, y: 0, z: 0, due, lock: 0, barred: 0, passes: 0 }];
  run(w, 90, f, FIRE);
  expect([isAiming(f), w.parcels[0].due]).toEqual([true, due]);
  const log = run(w, 20, f, FIRE);
  expect(of(log, 'ko')).toMatchObject([{ target: f.id, weapon: 'parcel', tick: due }]);
  expect([isAiming(f), f.weapon, w.strikes.length]).toEqual([false, null, 0]);
});

it('swapped steering leaves the aim alone', () => {
  const w = field();
  const f = open(w);
  f.control = { id: 5, attacker: 99, until: 240, x: 0, y: 0, z: 0, yaw: 0, popped: 0 };
  call(w, f, 7, 9);
  expect(w.strikes).toMatchObject([{ x: 7, z: 9 }]);
});

it('a dummy can be told to call one, on wherever its target is', () => {
  const w = createWorld(DEPOT_07, 1);
  const me = addFighter(w, { name: 'me', at: { x: -20, z: 33, yaw: 0 } });
  const [d] = addDummies(w);
  orderDummy(d, 'airstrike', me);
  const log: CombatEvent[] = [];
  for (let i = 0; i < 100; i++) {
    stepWorld(w, new Map<number, CombatInput>([[d.fighter.id, steerDummy(d)]]));
    log.push(...w.events);
  }
  expect(log.filter((e) => e.type === 'strikeCall')).toMatchObject([{ fighter: d.fighter.id, x: -20, z: 33 }]);
});
