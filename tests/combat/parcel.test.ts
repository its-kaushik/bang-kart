import { describe, expect, it } from 'vitest';
import { PARCEL as P, ticks } from '../../src/shared/combat/config';
import { carriedBy } from '../../src/shared/combat/parcels';
import { addDummies, startDrill, DRILLS } from '../../src/shared/combat/practice';
import { Sparring } from '../../src/shared/combat/sparring';
import type { Fighter, Parcel, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { MAPS } from '../../src/shared/maps';
import { box, field, join, of, run, tap } from './helpers';

const FUSE = ticks(P.fuse);
/** Puts a parcel straight onto someone, `left` ticks from going off. */
const load = (w: World, by: Fighter, to: Fighter, left = FUSE): Parcel => {
  const p: Parcel = { id: w.nextId++, attacker: by.id, passer: by.id, carrier: to.id, x: to.kart.x, y: 0.7, z: to.kart.z, due: w.tick + left, lock: 0, barred: 0, passes: 0 };
  w.parcels.push(p);
  return p;
};

describe('Pass the Parcel: sticking', () => {
  it('sticks to the first rival, for eight seconds from that tick, and goes off once', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 20)];
    equip(a, 'parcel');
    const log = run(w, 60, a, tap);
    const [stick] = of(log, 'parcelStick');
    expect(stick).toMatchObject({ attacker: a.id, target: b.id, due: stick.tick + 480 });
    expect(of(log, 'activate')).toHaveLength(1);
    expect(of(log, 'fire')[0].shot).toBe(stick.parcel);
    expect(a.weapon).toBeNull();
    // The carrier still fights.
    equip(b, 'machineGun');
    expect(of(run(w, 10, b), 'shot').length).toBeGreaterThan(0);
    const rest = run(w, 500);
    expect(of(rest, 'explosion')).toMatchObject([{ weapon: 'parcel', source: stick.parcel, tick: stick.due }]);
    expect(of(rest, 'damage').filter((e) => e.target === b.id)).toMatchObject([{ amount: 100, attacker: a.id }]);
    expect(of(rest, 'boostReward')).toMatchObject([{ fighter: a.id, reason: 'ko' }]);
    expect([a.kos, b.deaths, w.parcels.length]).toEqual([1, 1, 0]);
  });

  it('is refused by a shield, spawn protection and a kart that has one, and stopped by walls', () => {
    const shoot = (set: (w: World, a: Fighter, b: Fighter) => void, solids = [] as ReturnType<typeof box>[]) => {
      const w = field(solids);
      const [a, b] = [join(w, 0, 0), join(w, 0, 20)];
      equip(a, 'parcel');
      set(w, a, b);
      const n = w.parcels.length;
      const log = run(w, 200, a, tap);
      expect(of(log, 'parcelStick')).toHaveLength(0);
      expect(w.parcels).toHaveLength(n);
      return of(log, 'parcelMiss').map((e) => e.reason);
    };
    expect(shoot((_, __, b) => Object.assign(b, { weapon: 'shield', shield: 250, ammo: 250 }))).toEqual(['refused']);
    expect(shoot((_, __, b) => { b.protection = 200; })).toEqual(['refused']);
    expect(shoot((w, a, b) => load(w, a, b))).toEqual(['refused']);
    expect(shoot(() => undefined, [box(0, 10, 5, 0.3, 3)])).toEqual(['solid']);
    expect(shoot(() => undefined, [box(0, 1.5, 5, 0.3, 3)])).toEqual(['solid']);
    expect(shoot((_, __, b) => { b.kart.x = 50; })).toEqual(['expired']);
  });

  it('a bat sends it back to stick to whoever fired it', () => {
    const w = field();
    const a = join(w, 0, 0);
    const b = addFighter(w, { name: 'b', at: { x: 0, z: 20, yaw: Math.PI } });
    equip(a, 'parcel');
    equip(b, 'bat');
    run(w, 1, a);
    for (let i = 0; i < 60; i++) {
      const p = w.projectiles[0];
      run(w, 1, b, { ...NO_COMBAT_INPUT, fire: !!p && p.owner === a.id && b.kart.z - p.z < 6 });
    }
    expect(w.parcels).toMatchObject([{ attacker: b.id, passer: b.id, carrier: a.id }]);
  });
});

describe('passing it on', () => {
  /** `a` runs into `b` with a parcel fired by `c`. */
  const crash = (speed: number, left = FUSE, gap = 2.3) => {
    const w = field();
    const [a, b, c] = [join(w, 0, 0), join(w, 0, gap), join(w, 60, 60)];
    a.kart.vz = speed;
    const p = load(w, c, a, left);
    return { w, a, b, c, p };
  };

  it('moves on a bump, without a boost, and never restarts', () => {
    const { w, a, b, p } = crash(10);
    const { due } = p;
    const log = run(w, 20);
    expect(of(log, 'parcelPass')).toMatchObject([{ from: a.id, to: b.id, passes: 1 }]);
    expect(p).toMatchObject({ carrier: b.id, passer: a.id, due });
  });

  it('not on a gentle touch or while leaning on each other', () => {
    const { w, a, p } = crash(1);
    expect(of(run(w, 120, a, { ...NO_COMBAT_INPUT }), 'parcelPass')).toHaveLength(0);
    expect(p.carrier).toBe(a.id);
    // Pushed along at full throttle, from touching.
    const s = crash(0, FUSE, 2 * 1.0001);
    const log = run(s.w, 200, s.a, { ...NO_COMBAT_INPUT, throttle: true });
    expect(of(log, 'parcelPass')).toHaveLength(0);
  });

  it('can go back to whoever fired it, and with half a second left the pass still counts', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 3)];
    const p = load(w, b, a, 30);
    a.kart.vz = 15;
    const log = run(w, 60);
    expect(of(log, 'parcelPass')).toHaveLength(1);
    expect(of(log, 'explosion')).toMatchObject([{ tick: p.due }]);
    expect(of(log, 'ko').find((e) => e.target === b.id)).toMatchObject({ attacker: a.id });
    expect(a.kos).toBe(1);
  });

  it('a contact on the last tick comes too late, and one tick sooner does not', () => {
    const when = of(run(crash(10).w, 20), 'parcelPass')[0].tick;
    for (const [left, passes] of [[when, 0], [when + 1, 1]]) {
      const { w } = crash(10, left);
      const log = run(w, 30);
      expect(of(log, 'parcelPass')).toHaveLength(passes);
      expect(of(log, 'explosion')).toHaveLength(1);
    }
  });

  it('does not bounce straight back, but does after they have been apart', () => {
    const { w, a, b, p } = crash(14);
    run(w, 8);
    expect(p).toMatchObject({ carrier: b.id, barred: a.id });
    // Held together and hammered into each other.
    for (let i = 0; i < 60; i++) {
      Object.assign(b.kart, { x: a.kart.x, z: a.kart.z + (i % 2 ? 2.05 : 2.4), vz: i % 2 ? 0 : -20 });
      a.kart.vz = 0;
      run(w, 1);
      expect(p.carrier).toBe(b.id);
    }
    Object.assign(b.kart, { z: a.kart.z + 5, vz: 0 });
    run(w, 1);
    a.kart.vz = 0;
    b.kart.vz = -20;
    run(w, 60);
    expect(p).toMatchObject({ carrier: a.id, passer: b.id, passes: 2 });
  });

  it('three at once: the earliest gets it, then the lowest id, whatever the order', () => {
    for (const reverse of [false, true]) for (const lead of [0, 0.05]) {
      const w = field();
      const [a, b, c] = [join(w, 0, 0), join(w, -1.2, 2.2), join(w, 1.2, 2.2 - lead)];
      a.kart.vz = 20;
      const p = load(w, join(w, 80, 80), a);
      if (reverse) w.fighters.reverse();
      const log = run(w, 10);
      expect(of(log, 'parcelPass')).toHaveLength(1);
      expect(p.carrier).toBe(lead ? c.id : b.id);
    }
  });

  it('two parcels never end up on one kart', () => {
    const w = field();
    const [a, b, c] = [join(w, 0, 0), join(w, 0, 2.4), join(w, 0, 4.8)];
    const far = join(w, 90, 90);
    load(w, far, a);
    load(w, far, c);
    a.kart.vz = 15;
    c.kart.vz = -15;
    run(w, 30);
    expect(new Set(w.parcels.map((p) => p.carrier)).size).toBe(2);
    expect(carriedBy(w, b.id)).toBeDefined();
  });

  it('not to someone protected or shielded', () => {
    for (const state of [{ protection: 200 }, { weapon: 'shield' as const, shield: 200, ammo: 200 }]) {
      const { w, b } = crash(10);
      Object.assign(b, state);
      expect(of(run(w, 30), 'parcelPass')).toHaveLength(0);
    }
  });

  it('in the air when they really touch, and not over or under each other', () => {
    for (const [y, passes] of [[3, 1], [3 + 1.5, 1], [3 + 1.8, 0]]) {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 0, 2.6)];
      Object.assign(a.kart, { y: 3, air: 1, vz: 20 });
      Object.assign(b.kart, { y, air: 1 });
      load(w, join(w, 80, 80), a);
      expect(of(run(w, 8), 'parcelPass')).toHaveLength(passes);
    }
    // Coming down on a roof.
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0.4, 0)];
    Object.assign(a.kart, { y: 3, air: 1 });
    const p = load(w, join(w, 80, 80), a);
    run(w, 40);
    expect(p).toMatchObject({ carrier: b.id, passes: 1 });
  });

  it('not through a thin wall or the ship’s deck', () => {
    const w = field([box(0, 1.1, 6, 0.05, 3)]);
    const [a] = [join(w, 0, 0), join(w, 0, 2.2)];
    a.kart.vz = 20;
    load(w, join(w, 80, 80), a);
    expect(of(run(w, 10), 'parcelPass')).toHaveLength(0);

    const bay = MAPS.find((m) => m.relief)!;
    const d = createWorld(bay, 1);
    const low = addFighter(d, { name: 'low', at: { x: 0, z: 0, yaw: 0 } });
    const high = addFighter(d, { name: 'high', at: { x: 0, z: 0.5, yaw: 0, y: bay.relief!.deck.top } });
    const p = load(d, high, low);
    low.kart.vz = 5;
    run(d, 30);
    expect(p.carrier).toBe(low.id);
    p.due = d.tick + 1;
    run(d, 1);
    expect(high.hp).toBe(100);
  });
});

describe('the end of it', () => {
  it('hurts others by the grenade’s falloff, the one who passed it scores, and nobody for themselves', () => {
    const w = field();
    const [a, b, c] = [join(w, 0, 0), join(w, 4, 0), join(w, 0, 5)];
    const p = load(w, a, b, 5);
    p.passer = c.id;
    c.hp = 5;
    const log = run(w, 6);
    const lost = Object.fromEntries(of(log, 'damage').map((e) => [e.target, e.amount]));
    expect(lost[b.id]).toBe(100);
    expect(lost[a.id]).toBeCloseTo(50, 0);
    expect(of(log, 'damage')).toHaveLength(3 - Number(!lost[c.id]));
    expect(c.kos).toBe(1);
    expect(of(log, 'explosion')).toHaveLength(1);
  });

  it('caught in their own blast, nobody scores', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 2.2, 0)];
    a.hp = b.hp = 20;
    load(w, a, b, 3);
    run(w, 4);
    expect([a.kos, a.deaths, b.kos, b.deaths]).toEqual([1, 1, 0, 1]);
  });

  it('a shield raised afterwards saves the carrier, and the fuse runs on', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 30, 0)];
    const p = load(w, a, b, 60);
    equip(b, 'shield');
    const log = run(w, 61, b, tap);
    expect(of(log, 'explosion')).toMatchObject([{ tick: p.due }]);
    expect(of(log, 'blocked')).toHaveLength(1);
    expect(b.hp).toBe(100);
  });

  it('dropped by a knockout: same fuse, same credit, no way to pick it up, and never on the next life', () => {
    const w = field();
    const [a, b, c] = [join(w, 0, 0), join(w, 30, 0), join(w, 34, 0)];
    const p = load(w, a, b, 300);
    b.kart.y = 4;
    b.kart.air = 1;
    w.pending.push({ target: b.id, attacker: c.id, weapon: 'rocket', amount: 200, x: 0, z: 0, burn: false });
    const log = run(w, 40);
    expect(of(log, 'parcelDrop')).toHaveLength(1);
    expect(p).toMatchObject({ carrier: 0, passer: a.id });
    expect(p.y).toBeLessThan(0.4);
    Object.assign(c.kart, { vx: -15 });
    run(w, 30);
    expect(p.carrier).toBe(0);
    c.kart.vx = 0;
    c.kart.x = 32;
    c.hp = 20;
    const rest = run(w, 300);
    expect(b.alive).toBe(true);
    expect(carriedBy(w, b.id)).toBeUndefined();
    expect(of(rest, 'explosion')).toMatchObject([{ tick: p.due }]);
    expect([a.kos, c.kos]).toEqual([1, 1]);
  });

  it('drops when its carrier leaves or is moved to a new life', () => {
    for (const go of [(w: World, b: Fighter) => { w.fighters = w.fighters.filter((f) => f !== b); }, (w: World, b: Fighter) => spawnFighter(w, b, w.arena.spawns[1])]) {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 30, 0)];
      const p = load(w, a, b, 10);
      go(w, b);
      const log = run(w, 12);
      expect(p).toMatchObject({ carrier: 0, x: 30 });
      expect(of(log, 'damage')).toHaveLength(0);
      expect(of(log, 'explosion')).toHaveLength(1);
    }
  });

  it('drills and matches in practice start without any', () => {
    const w = createWorld(DEPOT_07, 1);
    const me = addFighter(w, { name: 'me', at: DEPOT_07.spawns[0] });
    const dummies = addDummies(w);
    load(w, me, dummies[0].fighter);
    startDrill(w, me, dummies, DRILLS.lane);
    expect(w.parcels).toHaveLength(0);
    load(w, me, dummies[0].fighter);
    new Sparring(w, me, dummies, 'hard');
    expect(w.parcels).toHaveLength(0);
  });
});

it('practice rivals throw, catch and pass with the same controls', () => {
  const count = { chappalCatch: 0, parcelStick: 0, parcelPass: 0 };
  for (let seed = 1; seed <= 3; seed++) {
    const w = createWorld(DEPOT_07, seed);
    const me = addFighter(w, { name: 'me', at: DEPOT_07.spawns[0], collects: false });
    const dummies = addDummies(w);
    const squad = new Sparring(w, me, dummies, 'hard');
    for (let t = 0; t < 3600; t++) {
      me.hp = 100;
      dummies.forEach(({ fighter: f }, i) => { if (f.alive && !f.weapon) equip(f, i % 2 ? 'chappal' : 'parcel'); });
      stepWorld(w, new Map(dummies.map((d) => [d.fighter.id, squad.steer(d)])));
      for (const e of w.events) if (e.type in count) count[e.type as keyof typeof count]++;
      // Hand it straight to a rival now and then, as if the player had passed it.
      if (t % 600 === 0) { w.parcels.length = 0; dummies[0].fighter.protection = 0; if (dummies[0].fighter.alive) load(w, me, dummies[0].fighter); }
    }
  }
  expect(count.chappalCatch).toBeGreaterThan(5);
  expect(count.parcelStick).toBeGreaterThan(5);
  expect(count.parcelPass).toBeGreaterThan(2);
});
