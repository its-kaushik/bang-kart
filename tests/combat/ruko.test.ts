import { describe, expect, it } from 'vitest';
import { looseMarks, releaseTick, strikeView } from '../../src/shared/combat/airstrike';
import { AIRSTRIKE, COMBAT, CONTROL, GRENADE, ROCKET, RUKO, ticks } from '../../src/shared/combat/config';
import { catchable, HOLD, isHeld, rukoLeft, shotLeft, SPENT } from '../../src/shared/combat/ruko';
import type { CombatInput, Fighter, HeldShot, Projectile, World } from '../../src/shared/combat/types';
import { equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { box, field, FIRE, join, of, run, tap } from './helpers';

const DURATION = ticks(RUKO.duration);
/** Someone with the field up, and the key let go again. */
function holder(w: World, x = 0, z = 0, yaw = 0) {
  const f = join(w, x, z, yaw);
  equip(f, 'ruko');
  run(w, 2, f, tap);
  expect(f.ruko).toMatchObject({ held: 0, shots: [] });
  return f;
}
function shot(w: World, owner: Fighter, kind: Projectile['kind'], at: Partial<Projectile>): Projectile {
  const speed = kind === 'controlUday' ? CONTROL.speed : kind === 'grenade' ? 14 : ROCKET.speed;
  const p: Projectile = { id: w.nextId++, kind, owner: owner.id, x: 0, y: 0.75, z: 0, vx: 0, vy: 0, vz: -speed, age: 5, launch: speed, ...at };
  w.projectiles.push(p);
  return p;
}
const held = (w: World, n: number, over: Partial<HeldShot> = {}): HeldShot[] =>
  Array.from({ length: n }, () => ({ id: w.nextId++, kind: 'rocket' as const, from: 99, age: 10, speed: ROCKET.speed, launch: ROCKET.speed, ...over }));
const strike = (w: World, owner: Fighter, x = 0, z = 0) => {
  const s = { id: w.nextId, owner: owner.id, at: w.tick, x, z, yaw: 0 };
  w.nextId += 1 + AIRSTRIKE.bombs;
  w.strikes.push(s);
  return s;
};
const press = (n: number) => (i: number): CombatInput => (i < n ? FIRE : NO_COMBAT_INPUT);

describe('catching', () => {
  it('takes a rocket out of the air before it hits, keeps its id, first owner and age, and stops its time', () => {
    const w = field();
    const [f, foe] = [holder(w), join(w, 40, 40)];
    const p = shot(w, foe, 'rocket', { z: 12 });
    const log = run(w, 40);
    expect(f.hp).toBe(100);
    expect(w.projectiles).toHaveLength(0);
    const [got] = of(log, 'rukoCatch');
    expect(got).toMatchObject({ fighter: f.id, shot: p.id, kind: 'rocket', owner: foe.id, count: 1 });
    // At the edge of the field, however far it goes in one tick.
    expect(Math.hypot(got.x, got.y - COMBAT.bodyHeight, got.z)).toBeCloseTo(RUKO.radius, 1);
    expect(of(log, 'rukoCatch')).toHaveLength(1);
    expect(of(log, 'explosion')).toHaveLength(0);
    const [h] = f.ruko!.shots;
    expect(h).toMatchObject({ id: p.id, from: foe.id, kind: 'rocket' });
    const { age } = h;
    run(w, 60);
    expect([h.age, isHeld(w, p.id)]).toEqual([age, true]);
  });

  it('takes Control Uday, airborne grenades and bombs, and nothing else', () => {
    for (const kind of ['controlUday', 'grenade', 'parcel', 'hook', 'chappal'] as const) {
      const w = field();
      const [f, foe] = [holder(w), join(w, 40, 40)];
      const p = shot(w, foe, kind, { z: 7, y: kind === 'grenade' ? 1.5 : 0.75, ...(kind === 'chappal' && { chappal: { thrower: foe.id, leg: 0 as const, catches: 0, turned: 0, fumbled: false, struck: [] } }) });
      const yes = kind === 'controlUday' || kind === 'grenade';
      expect(catchable(w, f, p), kind).toBe(yes);
      run(w, 10);
      expect(f.ruko!.shots.length, kind).toBe(Number(yes));
    }
    const w = field();
    const [f, foe] = [holder(w), join(w, 40, 40)];
    shot(w, foe, 'grenade', { z: 5, y: GRENADE.radius, vz: -4 });
    run(w, 5);
    expect(f.ruko!.shots).toHaveLength(0);
  });

  it('leaves its own shots, those going away, and those behind cover', () => {
    const w = field([box(0, 3, 4, 0.3, 3)]);
    const [f, foe] = [holder(w), join(w, 40, 40)];
    shot(w, f, 'rocket', { x: 20, z: -5, vx: -ROCKET.speed, vz: 0 });
    shot(w, foe, 'rocket', { z: -3, vz: -ROCKET.speed });
    shot(w, foe, 'rocket', { z: 9 });
    const log = run(w, 30);
    expect(of(log, 'rukoCatch')).toHaveLength(0);
    // Only the one that met the barrier.
    expect(of(log, 'explosion').filter((e) => e.z > 0)).toHaveLength(1);
  });

  it('is no use to a kart that is hit before the shot reaches the field', () => {
    const w = field();
    const f = holder(w);
    const [near, foe] = [join(w, 0, 7.4), join(w, 40, 40)];
    shot(w, foe, 'rocket', { z: 9 });
    const log = run(w, 10);
    expect(of(log, 'rukoCatch')).toHaveLength(0);
    expect(of(log, 'ko')).toMatchObject([{ target: near.id }]);
    expect(f.ruko!.shots).toHaveLength(0);
  });

  it('holds eight. The ninth of the same tick stays live, and goes to a neighbour with room', () => {
    for (const neighbour of [false, true]) {
      const w = field();
      const [f, foe] = [holder(w), join(w, 40, 40)];
      const other = neighbour ? holder(w, -2.5, 0) : null;
      const all = Array.from({ length: 10 }, (_, i) => shot(w, foe, 'rocket', { x: i * 0.2, z: 6.2 }));
      run(w, 1);
      expect(f.ruko!.shots).toHaveLength(RUKO.capacity);
      if (!other) expect(w.projectiles).toHaveLength(2);
      else {
        run(w, 4);
        expect(w.projectiles).toHaveLength(0);
        expect(other.ruko!.shots).toHaveLength(2);
        expect([...f.ruko!.shots, ...other.ruko!.shots].map((h) => h.id).sort((a, b) => a - b)).toEqual(all.map((p) => p.id));
      }
    }
  });

  it('two fields on one shot: the earliest contact has it, and the lower kart when they are equal, whatever the order of the lists', () => {
    for (const swap of [false, true]) for (const [z, winner] of [[0, 0], [1.5, 1]] as const) {
      const w = field();
      const foe = join(w, 60, 60);
      const pair = [holder(w, -3, 0), holder(w, 3, z)];
      if (swap) w.fighters.reverse();
      const p = shot(w, foe, 'rocket', { z: 12 });
      run(w, 12);
      expect(pair.map((f) => f.ruko!.shots.length), `${swap} ${z}`).toEqual(winner ? [0, 1] : [1, 0]);
      expect(pair[winner].ruko!.shots[0].id).toBe(p.id);
    }
  });

  it('a shot is held once in its life, also after a bat or a horn has had it', () => {
    for (const weapon of [null, 'bat', 'horn'] as const) {
      const w = field();
      const [a, b] = [holder(w, 0, 0), join(w, 0, 20, Math.PI)];
      a.ruko!.shots = held(w, 1);
      if (weapon) equip(b, weapon);
      run(w, 1, a);
      run(w, 1, a, NO_COMBAT_INPUT);
      const [p] = w.projectiles;
      expect(p).toMatchObject({ owner: a.id, from: 99 });
      const c = weapon ? a : holder(w, 0, 12);
      if (!weapon) { b.kart.x = 50; } else {
        p.z = 17.5;
        run(w, 1, b);
        expect(p, weapon).toMatchObject({ owner: b.id, from: 99, age: 1 });
        expect(p.vz).toBeLessThan(0);
      }
      const log = run(w, 40);
      expect(of(log, 'rukoCatch'), `${weapon}`).toHaveLength(0);
      expect(of(log, 'ko').map((e) => e.target), `${weapon}`).toEqual([c.id]);
    }
  });
});

describe('letting go', () => {
  it('a tap sends the oldest on key-up and the field stays, the 15th tick of a hold sends all and ends it', () => {
    const w = field();
    const f = holder(w);
    f.ruko!.shots = held(w, 4);
    const ids = f.ruko!.shots.map((h) => h.id);
    const { until } = f.ruko!;
    const one = run(w, HOLD + 5, f, press(HOLD - 1));
    expect(of(one, 'rukoRelease')).toMatchObject([{ mode: 'one', shots: [ids[0]] }]);
    expect(f.ruko).toMatchObject({ until, held: 0 });
    const start = w.tick;
    const all = run(w, HOLD + 5, f);
    expect(of(all, 'rukoRelease')).toMatchObject([{ mode: 'all', shots: ids.slice(1), tick: start + HOLD }]);
    expect([f.ruko, f.weapon]).toEqual([null, null]);
    expect(of(all, 'fire')).toHaveLength(0);
    expect(of([...one, ...all], 'activate')).toHaveLength(0);
  });

  it('the press that starts it never fires, and an empty press or hold does nothing', () => {
    const w = field();
    const f = join(w, 0, 0);
    equip(f, 'ruko');
    const log = run(w, 40, f);
    expect(of(log, 'activate')).toHaveLength(1);
    expect(f.ruko).toMatchObject({ held: 0 });
    run(w, 1);
    run(w, 6, f, press(3));
    run(w, HOLD + 3, f);
    expect(f.ruko!.held).toBe(SPENT);
    // Something arrives while the key is still down from that.
    f.ruko!.shots = held(w, 2);
    const more = run(w, 30, f, press(20));
    expect(of(more, 'rukoRelease')).toHaveLength(0);
    expect(of(run(w, 3, f, tap), 'rukoRelease')).toMatchObject([{ mode: 'one' }]);
  });

  it('keys taken away drop the press, and a key still down afterwards is no new one', () => {
    const w = field();
    const f = holder(w);
    f.ruko!.shots = held(w, 2);
    run(w, 8, f);
    run(w, 1, f, { ...NO_COMBAT_INPUT, dropped: true });
    const log = [...run(w, 30, f), ...run(w, 2)];
    expect(of(log, 'rukoRelease')).toHaveLength(0);
    expect(f.ruko!.shots).toHaveLength(2);
  });

  it('time sends the rest on exactly one tick, also when a hold or a key-up falls on it', () => {
    for (const input of [NO_COMBAT_INPUT, null, 'up'] as const) {
      const w = field();
      const f = holder(w);
      f.ruko!.shots = held(w, 3);
      const { until } = f.ruko!;
      run(w, until - w.tick - HOLD);
      // Held so that it is up, or reaches the volley, on the very tick.
      const log = run(w, HOLD + 5, f, (i) => (input === null ? (i > 0 ? FIRE : NO_COMBAT_INPUT) : input === 'up' ? (i > 5 && i < HOLD - 1 ? FIRE : NO_COMBAT_INPUT) : input));
      expect(of(log, 'rukoRelease')).toMatchObject([{ mode: 'auto', tick: until }]);
      expect(of(log, 'rukoRelease')[0].shots).toHaveLength(3);
      expect(of(log, 'weaponEmpty')).toHaveLength(1);
    }
    const w = field();
    const f = holder(w);
    expect(rukoLeft(w, f)).toBeCloseTo(RUKO.duration - 1 / 60, 5);
    const log = run(w, DURATION + 5);
    expect(of(log, 'rukoRelease')).toMatchObject([{ mode: 'auto', shots: [] }]);
    expect(f.hp).toBe(100);
  });

  it('fans out to 12 degrees either side at most, evenly', () => {
    for (const n of [1, 2, 8]) {
      const w = field();
      const f = holder(w);
      f.ruko!.shots = held(w, n);
      run(w, HOLD, f);
      const angles = w.projectiles.map((p) => (Math.atan2(p.vx, p.vz) * 180) / Math.PI);
      expect(angles).toHaveLength(n);
      expect(angles.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 6);
      expect(Math.max(...angles)).toBeCloseTo(n === 1 ? 0 : n === 2 ? 2.5 : 12, 4);
    }
  });

  it('a volley hits, but knocks out and pays once', () => {
    const w = field();
    const f = holder(w);
    const foe = join(w, 0, 9);
    f.kart.fuel = 0;
    f.ruko!.shots = held(w, 5);
    const log = run(w, HOLD + 30, f);
    expect(of(log, 'ko')).toMatchObject([{ target: foe.id, attacker: f.id, weapon: 'rocket' }]);
    expect([f.kos, foe.deaths]).toEqual([1, 1]);
    expect(of(log, 'boostReward')).toHaveLength(1);
    // Each says which one it was.
    const ids = of(log, 'explosion').map((e) => e.source);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('against a wall it goes off there, with no harm to whoever let it go', () => {
    const w = field([box(0, 1.6, 5, 0.3, 3)]);
    const [f, behind] = [holder(w), join(w, 0, 3.2)];
    f.ruko!.shots = [...held(w, 1), ...held(w, 1, { kind: 'controlUday' }), ...held(w, 1, { kind: 'bomb', speed: 40, bomb: { strike: 5, index: 0 } })];
    const log = run(w, HOLD + 5, f);
    expect(of(log, 'explosion').map((e) => e.weapon)).toEqual(['rocket', 'airstrike']);
    expect(of(log, 'controlMiss')).toMatchObject([{ reason: 'solid', fighter: f.id }]);
    expect([f.hp, behind.hp, w.projectiles.length]).toEqual([100, 100, 0]);
  });

  it('in the air it goes where the nose points, and stops at the ground', () => {
    const w = field();
    const [f, foe] = [holder(w), join(w, 0, 14)];
    f.ruko!.shots = held(w, 1);
    Object.assign(f.kart, { y: 6, air: 1, pitch: -0.38 });
    const log = run(w, 1, f);
    Object.assign(f.kart, { y: 6, vy: 0, pitch: -0.38, pitchRate: 0 });
    log.push(...run(w, 1, f, NO_COMBAT_INPUT));
    expect(w.projectiles[0].vy).toBeLessThan(-10);
    log.push(...run(w, 40));
    expect(of(log, 'explosion')).toHaveLength(1);
    expect(of(log, 'ko')).toMatchObject([{ target: foe.id, attacker: f.id }]);
    const v = field();
    const g = holder(v);
    shot(v, g, 'rocket', { y: 5, vy: -30, vz: 30, freed: 0 });
    const [bang] = of(run(v, 60), 'explosion');
    expect(bang.y).toBeGreaterThan(0);
    expect(bang.y).toBeLessThan(0.3);
  });
});

describe('the time left to a shot', () => {
  it('a rocket and Control Uday fly on for exactly what they had, and a bat still gives a fresh flight as before', () => {
    for (const [kind, life] of [['rocket', ROCKET.life], ['controlUday', CONTROL.life]] as const) {
      const w = field();
      const f = holder(w);
      f.ruko!.shots = held(w, 1, { kind, age: ticks(life) - 20 });
      expect(shotLeft(f.ruko!.shots[0])).toBeCloseTo(20 / 60, 6);
      run(w, 1, f);
      const at = w.tick + 1;
      const log = run(w, 40, f, NO_COMBAT_INPUT);
      expect([...of(log, 'explosion'), ...of(log, 'controlMiss')].map((e) => e.tick)).toEqual([at + 19]);
    }
  });

  it('a grenade keeps its fuse, held and let go, and one that is out goes off in the hand without hurting it', () => {
    const w = field();
    const f = holder(w);
    const FUSE = ticks(GRENADE.fuse);
    f.ruko!.shots = held(w, 1, { kind: 'grenade', age: FUSE - 30 });
    run(w, 60);
    run(w, 1, f);
    const at = w.tick + 1;
    const log = run(w, 40, f, NO_COMBAT_INPUT);
    expect(of(log, 'explosion')).toMatchObject([{ tick: at + 29, weapon: 'grenade' }]);
    const v = field();
    const g = holder(v);
    g.ruko!.shots = held(v, 1, { kind: 'grenade', age: FUSE - 1 });
    expect(of(run(v, 4, g, tap), 'explosion')).toHaveLength(1);
    expect(g.hp).toBe(100);
  });

  it('being held is no dodge, and one rocket never pays the same kart twice', () => {
    const w = field();
    const [f, foe] = [holder(w), join(w, 40, 40)];
    const p = shot(w, foe, 'rocket', { z: 7 });
    w.dodges.push({ rocket: p.id, fighter: f.id, owner: foe.id, vx: 0, vz: -ROCKET.speed, near: 0, passed: true, over: false });
    const log = run(w, 5);
    expect(f.ruko!.shots).toHaveLength(1);
    expect(of(log, 'dodge')).toHaveLength(0);
    expect(w.dodges).toMatchObject([{ over: true }]);
  });
});

describe('bombs', () => {
  /** A strike right over somebody with the field up, run until they have some. */
  const under = () => {
    const w = field();
    const [caller, f] = [join(w, 60, 60), holder(w)];
    const s = strike(w, caller);
    const log = run(w, 1);
    while (w.tick < releaseTick(s, 0) - 2) log.push(...run(w, 1));
    f.ruko!.until = w.tick + 400;
    return { w, caller, f, s, log };
  };

  it('exactly the caught ones leave the strike, which ends without them, and their markers are gone', () => {
    const { w, f, s, log } = under();
    const before = strikeView(w, s).map((m) => m.id);
    while (w.strikes.length) {
      log.push(...run(w, 1));
      const [on, got] = [w.strikes.length ? strikeView(w, s).map((m) => m.id) : [], f.ruko!.shots.map((h) => h.id)];
      expect(on.some((id) => got.includes(id))).toBe(false);
    }
    const got = f.ruko!.shots.map((h) => h.id);
    expect(got.length).toBeGreaterThan(0);
    expect(got.length).toBeLessThan(AIRSTRIKE.bombs);
    const burst = of(log, 'explosion').map((e) => e.source!);
    expect([...got, ...burst].sort((a, b) => a - b)).toEqual(before);
    expect(f.hp).toBe(100);
    // Long after the strike, each is a bomb of its own with a marker of its own.
    run(w, 60);
    f.kart.yaw = Math.PI / 2;
    run(w, 1, f);
    run(w, 1, f, NO_COMBAT_INPUT);
    expect(w.strikes).toHaveLength(0);
    const [mark] = looseMarks(w);
    expect(mark).toMatchObject({ id: got[0], strike: s.id, index: got[0] - s.id - 1, owner: f.id });
    expect(mark.x).toBeGreaterThan(15);
    const at = w.tick;
    const [bang] = of(run(w, 90), 'explosion');
    expect(bang).toMatchObject({ source: mark.id, weapon: 'airstrike', tick: at + mark.ticks });
    expect(Math.hypot(bang.x - mark.x, bang.z - mark.z)).toBeLessThan(0.01);
    expect(looseMarks(w)).toHaveLength(0);
  });

  it('let go while the strike is still on, it is in one list only', () => {
    const { w, f, s } = under();
    while (!f.ruko!.shots.length) run(w, 1);
    const { id } = f.ruko!.shots[0];
    run(w, 1, f);
    run(w, 1, f, NO_COMBAT_INPUT);
    expect(w.strikes).toHaveLength(1);
    expect(looseMarks(w).map((m) => m.id)).toEqual([id]);
    expect(strikeView(w, s).map((m) => m.id)).not.toContain(id);
  });

  it('goes back at the caller for the credit of whoever let it go, and spares them', () => {
    const w = field();
    const f = holder(w);
    const caller = join(w, 0, 16);
    f.ruko!.shots = held(w, 1, { kind: 'bomb', from: caller.id, speed: 40, launch: 40, age: 12, bomb: { strike: 3, index: 1 } });
    const log = run(w, 40, f, tap);
    expect(of(log, 'ko')).toMatchObject([{ target: caller.id, attacker: f.id, weapon: 'airstrike' }]);
    expect(f.hp).toBe(100);
  });

  it('their own caller cannot hold them', () => {
    const w = field();
    const f = holder(w);
    f.ruko!.until = 1e6;
    strike(w, f);
    run(w, 300);
    expect(f.ruko?.shots ?? []).toHaveLength(0);
  });
});

describe('the end of it', () => {
  it('a knockout, a reset or another item takes the queue with it, and nothing goes off later', () => {
    for (const how of ['ko', 'reset', 'swap'] as const) {
      const w = field();
      const f = holder(w);
      f.ruko!.shots = held(w, 3);
      if (how === 'ko') f.hp = 0.5;
      if (how === 'ko') w.pending.push({ target: f.id, attacker: f.id, weapon: 'rocket', amount: 5, x: 0, z: 0, burn: false });
      if (how === 'reset') spawnFighter(w, f, w.arena.spawns[0]);
      if (how === 'swap') equip(f, 'rocket');
      const log = run(w, DURATION + 10);
      expect(f.ruko, how).toBeNull();
      expect(of(log, 'rukoRelease'), how).toHaveLength(0);
      expect(of(log, 'explosion'), how).toHaveLength(0);
      expect(w.projectiles, how).toHaveLength(0);
    }
  });

  it('plays on the same from a copy', () => {
    const w = field();
    const [f, foe] = [holder(w), join(w, 0, 30, Math.PI)];
    equip(foe, 'rocket');
    run(w, 20, foe, tap);
    const copy = structuredClone(w);
    for (let t = 0; t < 80; t++) for (const o of [w, copy]) stepWorld(o, new Map([[f.id, t > 20 && t < 60 ? FIRE : NO_COMBAT_INPUT]]));
    expect(copy).toEqual(w);
  });
});
