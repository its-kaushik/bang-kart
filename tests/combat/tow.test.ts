import { describe, expect, it } from 'vitest';
import { BELLSHOT_BAY } from '../../src/shared/arenas/bellshot/layout';
import { DEPOT_07 } from '../../src/shared/map';
import { SHIELD, TOW, ticks } from '../../src/shared/combat/config';
import { addDummies, orderDummy, steerDummy } from '../../src/shared/combat/practice';
import { cableLength, flingPath, launchOf, tension, towLeft, towOf } from '../../src/shared/combat/tow';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT as NO, stepWorld } from '../../src/shared/combat/world';
import { box, field, FIRE, join, of, run, tap } from './helpers';

type Log = ReturnType<typeof run>;
/** Runs ticks with inputs by fighter. */
function play(w: World, n: number, inputs: (i: number) => [Fighter, Partial<CombatInput>][] = () => []): Log {
  const log: Log = [];
  for (let i = 0; i < n; i++) {
    stepWorld(w, new Map(inputs(i).map(([f, c]) => [f.id, { ...NO, ...c }])));
    for (const e of w.events) log.push({ ...e, tick: w.tick });
  }
  return log;
}
/** `a` has just hooked `b`. */
function caught(w: World, a: Fighter, b: Fighter) {
  equip(a, 'tow');
  const log = run(w, 1, a);
  for (let i = 0; i < 40 && !w.tows.length; i++) log.push(...run(w, 1));
  expect(w.tows).toMatchObject([{ owner: a.id, target: b.id }]);
  return log;
}
const types = (log: Log) => log.map((e) => e.type).filter((t) => t.startsWith('tow'));

describe('the hook', () => {
  it('takes hold of the first rival, for no damage, with one voice line', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 15)];
    join(w, 0, 18);
    const log = caught(w, a, b);
    const [latch] = of(log, 'towLatch');
    expect(latch).toMatchObject({ fighter: a.id, target: b.id, until: latch.tick + ticks(TOW.duration) });
    expect(latch.tick).toBeLessThan(ticks(15 / TOW.speed) + 2);
    expect(of(log, 'activate')).toHaveLength(1);
    expect([b.hp, a.weapon, a.ammo]).toEqual([100, 'tow', 0]);
    expect(towOf(w, b)?.role).toBe('target');
    expect(towLeft(w, w.tows[0])).toBeCloseTo(4, 1);
  });

  it('reaches 20 m and no further, and a miss uses it up', () => {
    for (const [z, hits] of [[20.5, true], [22.5, false]] as const) {
      const w = field();
      const [a] = [join(w, 0, 0), join(w, 0, z)];
      equip(a, 'tow');
      const log = run(w, 60, a, tap);
      expect(of(log, 'towLatch')).toHaveLength(Number(hits));
      if (hits) continue;
      expect(of(log, 'towMiss')).toMatchObject([{ reason: 'expired', target: 0 }]);
      expect(a.weapon).toBeNull();
    }
  });

  it('is stopped by cover, a shield, spawn protection and a kart that has just been let go', () => {
    const cases: [string, (w: World, b: Fighter) => void][] = [
      ['solid', (w) => void w],
      ['blocked', (_, b) => { equip(b, 'shield'); b.shield = b.ammo; }],
      ['blocked', (_, b) => { b.protection = 200; }],
      ['immune', (_, b) => { b.towRest = 60; }],
    ];
    for (const [reason, set] of cases) {
      const w = field(reason === 'solid' ? [box(0, 7, 3, 0.5, 3)] : []);
      const [a, b] = [join(w, 0, 0), join(w, 0, 14)];
      set(w, b);
      equip(a, 'tow');
      const log = run(w, 40, a, tap);
      expect(of(log, 'towMiss')).toMatchObject([{ reason }]);
      expect([w.tows.length, a.weapon]).toEqual([0, null]);
    }
  });

  it('two that reach for each other: one cable, the lower id, whichever is listed first', () => {
    for (const flip of [false, true]) {
      const w = field();
      const [a, b] = [join(w, 0, 0, 0), join(w, 0, 15, Math.PI)];
      if (flip) w.fighters.reverse();
      equip(a, 'tow');
      equip(b, 'tow');
      const log = play(w, 40, (i) => [[a, { fire: i === 0 }], [b, { fire: i === 0 }]]);
      const [first] = of(log, 'fire').sort((x, y) => (x.shot ?? 0) - (y.shot ?? 0));
      expect(of(log, 'towLatch')).toMatchObject([{ tow: first.shot, fighter: first.fighter }]);
      expect(of(log, 'towMiss')).toMatchObject([{ reason: 'busy' }]);
    }
  });

  it('nobody is on two cables, and nobody on one can fire a hook', () => {
    const w = field();
    const [a, b, c] = [join(w, 0, 0), join(w, 0, 12), join(w, 12, 12, -Math.PI / 2)];
    caught(w, a, b);
    equip(b, 'tow');
    equip(c, 'tow');
    const log = play(w, 40, (i) => [[b, { fire: i === 0 }], [c, { fire: i === 0 }]]);
    expect(of(log, 'towMiss')).toMatchObject([{ fighter: c.id, reason: 'busy' }]);
    expect([w.tows.length, b.weapon, b.ammo]).toEqual([1, 'tow', 1]);
  });

  it('a key held since before the crate fires nothing', () => {
    const w = field();
    const a = join(w, 0, 0);
    run(w, 5, a);
    equip(a, 'tow');
    expect(of(run(w, 30, a), 'fire')).toHaveLength(0);
    run(w, 1);
    expect(of(run(w, 1, a), 'fire')).toHaveLength(1);
  });

  it('is knocked away by a bat and a horn, and throws nobody', () => {
    for (const id of ['bat', 'horn'] as const) {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 0, 14, Math.PI)];
      equip(a, 'tow');
      equip(b, id);
      const log = play(w, 60, (i) => [[a, { fire: i === 0 }], [b, { fire: i === (id === 'bat' ? 11 : 8) }]]);
      expect(of(log, 'towMiss')).toMatchObject([{ reason: 'swatted' }]);
      expect(of(log, 'towLatch')).toHaveLength(0);
      expect(w.projectiles).toHaveLength(0);
    }
  });
});

describe('on the cable', () => {
  it('draws a kart in smoothly, never moves it by hand, and lets go gently on time', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 18)];
    caught(w, a, b);
    const end = w.tows[0].until;
    let [z, vz, jolt] = [b.kart.z, b.kart.vz, 0];
    const log: Log = [];
    while (w.tick < end - 1) {
      log.push(...run(w, 1));
      expect(Math.abs(b.kart.z - z)).toBeLessThan(33 / 60);
      jolt = Math.max(jolt, Math.abs(b.kart.vz - vz) * 60);
      [z, vz] = [b.kart.z, b.kart.vz];
    }
    expect(jolt).toBeLessThan(TOW.pull + 20);
    expect(b.kart.z).toBeGreaterThan(6);
    expect(b.kart.z).toBeLessThan(8.5);
    expect(types(log)).toEqual([]);
    const last = run(w, 1);
    expect(of(last, 'towEnd')).toMatchObject([{ reason: 'timeout', tick: end }]);
    expect([b.flung, a.weapon, b.towRest]).toEqual([null, null, ticks(TOW.immunity)]);
  });

  it('is slack up close, and tight and swinging wide in a fast turn, without snapping', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 10)];
    a.kart.vz = b.kart.vz = 20;
    caught(w, a, b);
    const t = w.tows[0];
    let [swing, tight, far, slack] = [0, 0, 0, 0];
    const log: Log = [];
    while (w.tick < t.until - 1) {
      log.push(...play(w, 1, () => [[a, { throttle: true, steer: 1 }], [b, { throttle: true }]]));
      swing = Math.max(swing, launchOf(w.arena, a.kart, b.kart).swing);
      tight = Math.max(tight, tension(w, t));
      const d = Math.hypot(a.kart.x - b.kart.x, a.kart.z - b.kart.z);
      far = Math.max(far, d);
      if (d < cableLength(t, w.tick) && tension(w, t) === 0) slack++;
    }
    expect(of(log, 'towEnd')).toHaveLength(0);
    expect([swing, slack > 0]).toEqual([1, true]);
    expect(tight).toBeGreaterThan(0.4);
    expect(far).toBeLessThan(14);
  });

  it('leaves the driver steering, brakes, jump and weapon', () => {
    const drive = (c: Partial<CombatInput>, weapon?: 'rocket') => {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 0, 12)];
      caught(w, a, b);
      if (weapon) equip(b, weapon);
      const log = play(w, 80, (i) => [[b, { ...c, fire: !!weapon && i === 5 }]]);
      return { b, log };
    };
    const idle = drive({}).b.kart;
    expect(drive({ throttle: true }).b.kart.z).toBeGreaterThan(idle.z + 0.3);
    expect(Math.abs(drive({ throttle: true, steer: 1 }).b.kart.yaw)).toBeGreaterThan(0.3);
    expect(idle.yaw).toBe(0);
    expect(of(drive({ jump: true }).log, 'jump').length).toBeGreaterThan(0);
    const { b, log } = drive({}, 'rocket');
    expect(of(log, 'fire').filter((e) => e.fighter === b.id)).toHaveLength(1);
  });

  it('breaks for a wall, too much distance, a shield at either end and a horn, and throws nobody', () => {
    const cases: [string, (w: World, a: Fighter, b: Fighter) => [Fighter, Partial<CombatInput>][]][] = [
      ['cut', (_, a, b) => { Object.assign(a.kart, { x: 40, z: 0 }); Object.assign(b.kart, { x: 40, z: 12 }); return []; }],
      ['stretched', (_, _a, b) => { b.kart.z = 23; return []; }],
      ['shield', (_, a, b) => { equip(b, 'shield'); void a; return [[b, { fire: true }]]; }],
      ['horn', (w, a) => { const c = addFighter(w, { name: 'c', at: { x: -6, z: 0, yaw: Math.PI / 2 } }); equip(c, 'horn'); void a; return [[c, { fire: true }]]; }],
      ['lost', (_, a) => { a.alive = false; return []; }],
      ['lost', (_, _a, b) => { b.alive = false; return []; }],
    ];
    for (const [reason, set] of cases) {
      const w = field([box(40, 6, 3, 0.5, 3)]);
      const [a, b] = [join(w, 0, 0), join(w, 0, 12)];
      caught(w, a, b);
      const inputs = set(w, a, b);
      const log = play(w, 10, (i) => (i < 2 ? inputs : []));
      expect(of(log, 'towEnd'), reason).toMatchObject([{ reason }]);
      expect(of(log, 'towFling')).toHaveLength(0);
      expect([w.tows.length, b.flung]).toEqual([0, null]);
    }
  });

  it('ends at once when either is knocked out, and again on a respawn', () => {
    for (const who of [0, 1]) {
      const w = field();
      const [a, b, c] = [join(w, 0, 0), join(w, 0, 12), join(w, 80, 80)];
      caught(w, a, b);
      const f = [a, b][who];
      w.pending.push({ target: f.id, attacker: c.id, weapon: 'rocket', amount: 500, x: 0, z: 0, burn: false });
      const log = run(w, 1);
      expect(of(log, 'towEnd')).toMatchObject([{ reason: 'lost' }]);
      expect(of(log, 'ko')).toMatchObject([{ attacker: c.id }]);
      expect(w.tows).toHaveLength(0);
    }
  });
});

describe('the throw', () => {
  /** b hangs to the right of a, on its way past, and is thrown along +z. */
  const swung = (w: World, speed = 18) => {
    const [a, b] = [join(w, 0, 0), join(w, 0, 10)];
    caught(w, a, b);
    Object.assign(b.kart, { x: 7, z: 0, vx: 0, vz: speed });
    return [a, b] as const;
  };

  it('goes with the swing, from 16 to 30 m/s, and where the nose points without one', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0, 0.7), join(w, 6, 6)];
    const still = launchOf(w.arena, a.kart, b.kart);
    expect(still).toMatchObject({ speed: 16, swing: 0, vy: TOW.fling.up });
    expect(Math.atan2(still.vx, still.vz)).toBeCloseTo(0.7);
    let last = 0;
    for (const v of [4, 8, 12, 16, 30]) {
      Object.assign(b.kart, { x: 7, z: 0, vx: 0, vz: v });
      const l = launchOf(w.arena, a.kart, b.kart);
      expect(l.speed).toBeGreaterThan(last);
      expect(l.speed).toBeLessThanOrEqual(30);
      last = l.speed;
    }
    expect(last).toBe(30);
    b.kart.vz = -16;
    expect(launchOf(w.arena, a.kart, b.kart).vz).toBeLessThan(-25);
  });

  it('turns smoothly as the swing builds up, with no sudden jump of the arrow', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0, Math.PI / 2), join(w, 7, 0)];
    let old: number | null = null;
    for (let v = 0; v <= 20; v += 0.1) {
      b.kart.vz = v;
      const l = launchOf(w.arena, a.kart, b.kart);
      const way = Math.atan2(l.vx, l.vz);
      if (old !== null) expect(Math.abs(way - old)).toBeLessThan(0.08);
      old = way;
    }
  });

  it('comes with the press, as fast as shown, and lands where the arrow said', () => {
    const w = field();
    const [a, b] = swung(w);
    const path = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0 }));
    // Nothing of the press itself: the arrow is drawn between ticks.
    const before = structuredClone({ ...w, arena: null });
    const shown = flingPath(w, w.tows[0], path)!;
    expect(structuredClone({ ...w, arena: null })).toEqual(before);
    const log = run(w, 1, a);
    const [f] = of(log, 'towFling');
    expect(f.vy).toBeCloseTo(TOW.fling.up);
    expect(Math.hypot(f.vx - shown.launch.vx, f.vz - shown.launch.vz)).toBeLessThan(2);
    expect(b.flung).toMatchObject({ by: a.id, tow: f.tow, until: w.tick + ticks(TOW.fling.window) });
    expect(a.weapon).toBeNull();
    const flew = run(w, Math.round(shown.seconds * 60));
    void flew;
    const end = path[path.length - 1];
    expect(Math.hypot(b.kart.x - end.x, b.kart.z - end.z)).toBeLessThan(2);
    expect(Math.hypot(end.x - 7, end.z)).toBeGreaterThan(5);
  });

  it('one press never fires and throws, and a held key throws nobody', () => {
    const w = field();
    const [a] = [join(w, 0, 0), join(w, 0, 12)];
    equip(a, 'tow');
    const log = run(w, 200, a, FIRE);
    expect(of(log, 'towLatch')).toHaveLength(1);
    expect(of(log, 'towFling')).toHaveLength(0);
  });

  it('time wins over a press on the last tick, and one tick before that the press wins', () => {
    for (const early of [0, 1]) {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 0, 10)];
      caught(w, a, b);
      const { until } = w.tows[0];
      while (w.tick < until - 1 - early) run(w, 1);
      const log = run(w, 1, a);
      expect(types(log)).toEqual([early ? 'towFling' : 'towEnd']);
    }
  });

  it('a shield raised on the same tick wins, whoever is first in the list', () => {
    for (const flip of [false, true]) {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 0, 10)];
      caught(w, a, b);
      if (flip) w.fighters.reverse();
      equip(b, 'shield');
      const log = play(w, 1, () => [[a, { fire: true }], [b, { fire: true }]]);
      expect(types(log)).toEqual(['towEnd']);
      expect(b.flung).toBeNull();
    }
  });

  it('hits a third kart once: 40 and 15, for the thrower, and no ram on top', () => {
    const w = field();
    const [a, b] = swung(w);
    const c = join(w, 7, 9);
    // It is boosting, so without the rule the crash would also count as a ram.
    b.kart.boosting = 1;
    const fuel = a.kart.fuel = b.kart.fuel = 40;
    const log = play(w, 90, (i) => [[a, { fire: i === 0 }], [b, { boost: true, throttle: true }]]);
    expect(of(log, 'towHit')).toMatchObject([{ fighter: a.id, thrown: b.id, target: c.id }]);
    expect(of(log, 'damage').map((e) => [e.target, e.attacker, e.weapon, e.amount])).toEqual([[c.id, a.id, 'tow', 40], [b.id, a.id, 'tow', 15]]);
    expect(of(log, 'ram')).toHaveLength(0);
    expect(b.kart.fuel).toBeLessThan(fuel);
    expect(of(log, 'boostReward').filter((e) => e.fighter === b.id)).toHaveLength(0);
  });

  it('is spent on a protected or shielded rival, and the thrown kart still pays', () => {
    for (const guard of ['shield', 'protection'] as const) {
      const w = field();
      const [a, b] = swung(w);
      const [c, d] = [join(w, 7, 9), join(w, 7, 13)];
      c[guard] = ticks(SHIELD.duration);
      if (guard === 'shield') { equip(c, 'shield'); c.shield = c.ammo; }
      const log = run(w, 90, a, tap);
      expect(of(log, 'towHit')).toMatchObject([{ target: c.id }]);
      expect(of(log, 'blocked')).toMatchObject([{ target: c.id, weapon: 'tow' }]);
      expect([c.hp, d.hp, b.hp]).toEqual([100, 100, 85]);
    }
  });

  it('gives the thrower a knockout, and never hurts the thrower', () => {
    const w = field();
    const [a, b] = swung(w);
    const c = join(w, 7, 9);
    c.hp = 40;
    const log = run(w, 90, a, tap);
    expect(of(log, 'ko')).toMatchObject([{ target: c.id, attacker: a.id, weapon: 'tow' }]);
    expect([a.kos, b.kos, a.hp]).toEqual([1, 0, 100]);

    const v = field();
    const [x, y] = [join(v, 0, 0), join(v, 0, 7)];
    caught(v, x, y);
    // Straight through the one who threw it.
    Object.assign(y.kart, { x: 0, z: 5, vx: 0, vz: 0 });
    Object.assign(x.kart, { yaw: Math.PI });
    expect(of(run(v, 60, x, tap), 'towHit')).toHaveLength(0);
    expect([x.hp, y.hp]).toEqual([100, 100]);
  });

  it('is over on landing, on a wall and after 0.7 s, without any damage', () => {
    const w = field([box(7, 6, 4, 0.5, 5)]);
    const [a, b] = swung(w);
    const c = join(w, 7, 12);
    let log = run(w, 40, a, tap);
    expect([of(log, 'towFling').length, b.flung, b.hp, c.hp]).toEqual([1, null, 100, 100]);

    const v = field();
    const [d, e] = swung(v);
    log = run(v, 1, d);
    // Still on the ground as it leaves, which does not count as landing.
    expect(e.flung).not.toBeNull();
    let ticksLeft = 0;
    while (e.flung && ticksLeft < 100) { run(v, 1); ticksLeft++; }
    expect(ticksLeft).toBeGreaterThan(10);
    expect(ticksLeft).toBeLessThanOrEqual(ticks(TOW.fling.window));
    expect(of(run(v, 60), 'damage')).toHaveLength(0);
  });

  it('meets a kart it would jump clean over in one tick, and the nearer of two', () => {
    const w = field();
    const [a, b] = swung(w);
    run(w, 1, a);
    const [far, near] = [join(w, 7, b.kart.z + 6), join(w, 7, b.kart.z + 3)];
    b.kart.vz = 400;
    b.kart.vx = 0;
    const log = run(w, 1);
    // The speed limit in the air still leaves several metres in a tick.
    const hits = of([...log, ...run(w, 20)], 'towHit');
    expect(hits).toMatchObject([{ target: near.id }]);
    expect(far.hp).toBe(100);
  });
});

describe('on the ship', () => {
  const D = BELLSHOT_BAY.relief!.deck;
  it('stays under the roof when thrown up at the deck, and inside the arena everywhere', () => {
    const w = createWorld(BELLSHOT_BAY, 1);
    const a = addFighter(w, { name: 'a', at: { x: 0, z: -4, yaw: 0 } });
    const b = addFighter(w, { name: 'b', at: { x: 0, z: 4, yaw: 0 } });
    caught(w, a, b);
    run(w, 20);
    run(w, 1, a);
    expect(b.flung).not.toBeNull();
    for (let t = 0; t < 90; t++) {
      run(w, 1);
      if (Math.abs(b.kart.z) < D.halfZ - 1 && Math.abs(b.kart.x) < D.flat - 1) expect(b.kart.y).toBeLessThan(D.top);
      expect(Math.hypot(b.kart.x / BELLSHOT_BAY.halfX, b.kart.z / BELLSHOT_BAY.halfZ)).toBeLessThanOrEqual(1);
    }
  });

  it('a cable between the levels is cut', () => {
    const w = createWorld(BELLSHOT_BAY, 1);
    const a = addFighter(w, { name: 'a', at: { x: 0, z: 0, yaw: 0 } });
    const b = addFighter(w, { name: 'b', at: { x: 0, z: 7, yaw: 0 } });
    caught(w, a, b);
    Object.assign(b.kart, { x: 0, y: D.top, z: 2 });
    expect(of(run(w, 1), 'towEnd')).toMatchObject([{ reason: 'cut' }]);
  });
});

it('a practice dummy hooks the player and throws them', () => {
  const w = createWorld(DEPOT_07, 1);
  const me = addFighter(w, { name: 'me', at: { x: -2, z: 33, yaw: 0 } });
  const [d] = addDummies(w);
  expect(orderDummy(d, 'tow', me, 0.5)).toBe(true);
  const log = play(w, 300, () => [[d.fighter, steerDummy(d)]]);
  expect(types(log)).toEqual(['towLatch', 'towFling']);
  expect(d.order).toBeNull();
});
