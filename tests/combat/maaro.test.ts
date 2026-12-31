import { describe, expect, it } from 'vitest';
import { AIRSTRIKE, MAARO as M, ticks } from '../../src/shared/combat/config';
import { hurt } from '../../src/shared/combat/damage';
import { absorbLeft, aimsBlast, blastPath, chargeShare, holdShare } from '../../src/shared/combat/maaro';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT as NO, stepWorld } from '../../src/shared/combat/world';
import { BELLSHOT_BAY } from '../../src/shared/arenas/bellshot/layout';
import { box, field, FIRE, join, of, run, tap } from './helpers';

const HOLD = ticks(M.hold);
const DROP: CombatInput = { ...NO, dropped: true };
/** Switched on, the first press let go, and with this much in it. */
function on(w: World, f: Fighter, charge = 0) {
  equip(f, 'maaro');
  const log = run(w, 2, f, tap);
  expect(f.absorb).not.toBeNull();
  f.absorb!.charge = charge;
  return log;
}
/** Fire held for `n` ticks and let go. */
const press = (w: World, f: Fighter, n: number) => run(w, n + 1, f, (i) => (i < n ? FIRE : NO));

describe('taking it in', () => {
  it('starts on one press, says its line once and does nothing on letting go', () => {
    const w = field();
    const a = join(w, 0, 0);
    equip(a, 'maaro');
    const log = run(w, 60, a, (i) => (i < 50 ? FIRE : NO));
    expect(of(log, 'activate')).toHaveLength(1);
    expect(of(log, 'maaroRelease')).toHaveLength(0);
    expect(a).toMatchObject({ weapon: 'maaro', ammo: 0, absorb: { charge: 0, held: 0 } });
    expect(absorbLeft(w, a)).toBeCloseTo(4 - 59 / 60, 5);
  });

  it('turns enemy damage into charge, and what does not fit goes through', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 50)];
    on(w, a);
    const take = (n: number) => { hurt(w, a, b.id, 'rocket', n, 0, 0); return run(w, 1); };
    expect(of(take(80), 'absorb')).toMatchObject([{ amount: 80, charge: 80, attacker: b.id, weapon: 'rocket' }]);
    expect([a.hp, a.absorb!.charge]).toEqual([100, 80]);
    const log = take(60);
    expect(of(log, 'absorb')).toMatchObject([{ amount: 20, charge: 100 }]);
    expect(of(log, 'damage')).toMatchObject([{ amount: 40 }]);
    expect([a.hp, chargeShare(a)]).toEqual([60, 1]);
    expect(of(take(10), 'absorb')).toHaveLength(0);
    expect(a.hp).toBe(50);
  });

  it('gives an attacker no hit or knockout for what it took in, and one for what killed', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 50)];
    on(w, a, 60);
    a.hp = 10;
    b.kart.fuel = 10;
    hurt(w, a, b.id, 'rocket', 40, 0, 0);
    let log = run(w, 1);
    expect([...of(log, 'damage'), ...of(log, 'boostReward'), ...of(log, 'ko')]).toEqual([]);
    expect(b.kart.fuel).toBeLessThan(11);
    hurt(w, a, b.id, 'rocket', 40, 0, 0);
    log = run(w, 1);
    expect(of(log, 'ko')).toMatchObject([{ attacker: b.id }]);
    expect([b.kos, a.absorb]).toEqual([1, null]);
    expect(of([...log, ...run(w, 300)], 'maaroRelease')).toHaveLength(0);
  });

  it('takes in nothing of its own, of friends, or that a shield or protection stopped', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 50)];
    on(w, a);
    hurt(w, a, a.id, 'grenade', 20, 0, 0);
    run(w, 1);
    expect([a.hp, a.absorb!.charge]).toEqual([80, 0]);
    a.protection = 5;
    hurt(w, a, b.id, 'rocket', 20, 0, 0);
    expect(of(run(w, 1), 'blocked')).toHaveLength(1);
    a.protection = 0;
    a.team = b.team = 1;
    hurt(w, a, b.id, 'rocket', 20, 0, 0);
    run(w, 1);
    expect([a.hp, a.absorb!.charge]).toEqual([80, 0]);
  });

  it('still shoves and confuses, and does not get longer', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, -12)];
    on(w, a);
    const { until } = a.absorb!;
    equip(b, 'rocket');
    const log = run(w, 40, b, tap);
    expect(of(log, 'absorb').length).toBeGreaterThan(0);
    expect(Math.hypot(a.kart.x, a.kart.z)).toBeGreaterThan(0.5);
    expect([a.hp, a.absorb!.until]).toEqual([100, until]);
  });

  it('takes in a parcel that blows up on it, for the one who sent it', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 60)];
    on(w, a);
    w.parcels = [{ id: 999, attacker: b.id, passer: b.id, carrier: a.id, x: 0, y: 0, z: 0, due: w.tick + 30, lock: 0, barred: 0, passes: 0 }];
    const log = run(w, 40);
    expect(of(log, 'absorb')).toMatchObject([{ weapon: 'parcel', attacker: b.id }]);
    expect([a.hp, w.parcels.length]).toEqual([100, 0]);
  });

  it('takes in all eight bombs of a strike, up to 100, and the rest hurts', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 80)];
    w.strikes.push({ id: 500, owner: b.id, at: w.tick, x: 0, z: 0, yaw: 0 });
    w.nextId = 600;
    run(w, ticks(AIRSTRIKE.warning) - 10);
    on(w, a);
    a.hp = 1000;
    // Where each bomb comes down.
    const log: ReturnType<typeof run> = [];
    for (let t = 0; t < 200; t++) {
      const low = w.projectiles.filter((p) => p.bomb).sort((p, q) => p.y - q.y)[0];
      if (low) Object.assign(a.kart, { x: low.x, z: low.z, vx: 0, vz: 0 });
      log.push(...run(w, 1));
    }
    expect(of(log, 'explosion')).toHaveLength(8);
    const sum = (list: { amount: number }[]) => list.reduce((n, e) => n + e.amount, 0);
    const [took, hit] = [sum(of(log, 'absorb')), sum(of(log, 'damage').filter((e) => e.target === a.id))];
    expect(took).toBeCloseTo(100);
    expect(1000 - a.hp).toBeCloseTo(hit);
    expect(hit).toBeGreaterThan(0);
  });
});

describe('letting it out', () => {
  it('a tap shorter than 0.25 s is a burst, and from there on a blast', () => {
    for (const [n, mode] of [[1, 'burst'], [HOLD - 1, 'burst'], [HOLD, 'blast'], [HOLD + 20, 'blast']] as const) {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 0, 5)];
      on(w, a, 80);
      const log = press(w, a, n);
      expect(of(log, 'maaroRelease'), `${n}`).toMatchObject([{ mode, charge: 80, auto: false }]);
      expect(of(log, 'activate')).toHaveLength(0);
      expect([a.weapon, a.absorb]).toEqual([null, null]);
      expect(of(log, 'damage')).toMatchObject([{ target: b.id, attacker: a.id, weapon: 'maaro' }]);
    }
  });

  it('shows how far the hold is', () => {
    const w = field();
    const a = join(w, 0, 0);
    on(w, a, 50);
    run(w, HOLD - 1, a);
    expect([holdShare(a) < 1, aimsBlast(a)]).toEqual([true, false]);
    run(w, 1, a);
    expect(aimsBlast(a)).toBe(true);
  });

  it('time ends it as a burst, also while aiming, and also on the tick of letting go', () => {
    for (const release of [false, true]) {
      const w = field();
      const [a] = [join(w, 0, 0), join(w, 0, 5)];
      on(w, a, 80);
      const { until } = a.absorb!;
      while (w.tick < until - 30) run(w, 1);
      const log = run(w, 29, a);
      expect(log.filter((e) => e.type === 'maaroRelease')).toHaveLength(0);
      log.push(...run(w, 1, a, release ? NO : FIRE), ...run(w, 60));
      expect(of(log, 'maaroRelease')).toMatchObject([{ mode: 'burst', auto: true, tick: until }]);
    }
  });

  it('one tick before time is up, letting go still fires the blast', () => {
    const w = field();
    const a = join(w, 0, 0);
    on(w, a, 80);
    const { until } = a.absorb!;
    while (w.tick < until - 30) run(w, 1);
    run(w, 28, a);
    expect(of(run(w, 1), 'maaroRelease')).toMatchObject([{ mode: 'blast', auto: false, tick: until - 1 }]);
  });

  it('with nothing in it, only puffs', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 4)];
    on(w, a);
    const log = press(w, a, 3);
    expect(of(log, 'maaroRelease')).toMatchObject([{ mode: 'fizzle' }]);
    expect([b.hp, b.kart.vz, a.weapon]).toEqual([100, 0, null]);
    on(w, a);
    expect(of(run(w, 260), 'maaroRelease')).toMatchObject([{ mode: 'fizzle', auto: true }]);
  });

  it('a menu drops the press and fires nothing, and the key counts again only once it was up', () => {
    const w = field();
    const a = join(w, 0, 0);
    on(w, a, 80);
    run(w, 20, a);
    const log = run(w, 1, a, DROP);
    // Back with the key still down.
    log.push(...run(w, 20, a), ...run(w, 1));
    expect(of(log, 'maaroRelease')).toHaveLength(0);
    expect(a.absorb).toMatchObject({ charge: 80, held: 0 });
    expect(of(press(w, a, 2), 'maaroRelease')).toMatchObject([{ mode: 'burst' }]);
  });

  it('the burst fades with distance to nothing at 8 m, and is stopped by a wall for each on its own', () => {
    const w = field([box(-3, 0, 0.5, 3, 3)]);
    const a = join(w, 0, 0);
    const [near, half, out, hid] = [join(w, 0, 2.5), join(w, 4, 0), join(w, 0, -8.1), join(w, -6, 0)];
    on(w, a, 100);
    const log = press(w, a, 1);
    const lost = (f: Fighter) => 100 - f.hp;
    expect(lost(half)).toBeCloseTo(75 / 2, 0);
    expect(lost(near)).toBeCloseTo(75 * (1 - 2.5 / 8), 0);
    expect([lost(out), lost(hid), lost(a)]).toEqual([0, 0, 0]);
    expect(of(log, 'damage')).toHaveLength(2);
    expect(half.kart.vx).toBeGreaterThan(3);
    expect(near.kart.vz).toBeGreaterThan(half.kart.vx);
    expect(near.kart.vz).toBeLessThanOrEqual(10);
  });

  it('the blast is 22 m long and 3 m wide, hits only the first, and at most 100', () => {
    const shot = (x: number, z: number, charge = 80, second?: number) => {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, x, z)];
      const c = second ? join(w, 0, second) : null;
      on(w, a, charge);
      const log = press(w, a, HOLD);
      return { b, c, log, a };
    };
    const hit = shot(0, 18, 80, 21);
    expect([hit.b.hp, hit.c!.hp]).toEqual([12, 100]);
    expect(hit.b.kart.vz).toBeGreaterThan(8);
    expect(of(hit.log, 'maaroRelease')[0]).toMatchObject({ target: hit.b.id, solid: false });
    expect(shot(0, 24.5).b.hp).toBe(100);
    expect(shot(2.5, 10).b.hp).toBeLessThan(100);
    expect(shot(3, 10).b.hp).toBe(100);
    expect(shot(0, -6).b.hp).toBe(100);
    const full = shot(0, 10, 100);
    expect(of(full.log, 'damage')).toMatchObject([{ amount: 100 }]);
    expect(of(full.log, 'ko')).toMatchObject([{ attacker: full.a.id, weapon: 'maaro' }]);
    expect(full.a.kos).toBe(1);
  });

  it('the blast stops at a wall and at a shield', () => {
    const w = field([box(0, 8, 3, 0.5, 3)]);
    const [a, b] = [join(w, 0, 0), join(w, 0, 14)];
    on(w, a, 80);
    const beam = blastPath(w, a);
    expect(beam).toMatchObject({ target: 0, solid: true });
    expect(beam.tz).toBeLessThan(8);
    press(w, a, HOLD);
    expect(b.hp).toBe(100);

    const v = field();
    const [c, d, e] = [join(v, 0, 0), join(v, 0, 8), join(v, 0, 13)];
    on(v, c, 80);
    equip(d, 'shield'); d.shield = d.ammo;
    const log = press(v, c, HOLD);
    expect(of(log, 'blocked')).toMatchObject([{ target: d.id, weapon: 'maaro' }]);
    expect(e.hp).toBe(100);
  });

  it('two that let go at each other both get hurt, and neither fills the other', () => {
    for (const flip of [false, true]) {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 0, 4)];
      for (const f of [a, b]) equip(f, 'maaro');
      const both = (fire: boolean) => { stepWorld(w, new Map([a, b].map((f) => [f.id, { ...NO, fire }]))); return w.events.slice(); };
      both(true);
      both(false);
      a.absorb!.charge = 80;
      b.absorb!.charge = 40;
      if (flip) w.fighters.reverse();
      both(true);
      const log = both(false);
      expect(log.filter((e) => e.type === 'absorb')).toHaveLength(0);
      expect([Math.round(a.hp), Math.round(b.hp)]).toEqual([85, 70]);
    }
    // One of them still taking in.
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 4)];
    on(w, a, 80);
    on(w, b, 0);
    press(w, a, 1);
    expect([Math.round(b.hp), b.absorb!.charge]).toEqual([70, 0]);
  });

  it('keeps the levels of the ship apart, and points where a flying nose does', () => {
    const { top } = BELLSHOT_BAY.relief!.deck;
    const w = createWorld(BELLSHOT_BAY, 1);
    const a = addFighter(w, { name: 'a', at: { x: 0, z: 0, yaw: 0 } });
    const b = addFighter(w, { name: 'b', at: { x: 0, z: 2, yaw: 0, y: top } });
    on(w, a, 100);
    press(w, a, 1);
    expect(b.hp).toBe(100);

    const v = field();
    const [c, d] = [join(v, 0, 0), join(v, 0, 10)];
    on(v, c, 80);
    Object.assign(c.kart, { y: 5, air: 1, pitch: 0 });
    expect(blastPath(v, c).target).toBe(0);
    void d;
  });
});

it('a new life or a new item clears it', () => {
  const w = field();
  const a = join(w, 0, 0);
  on(w, a, 80);
  equip(a, 'rocket');
  expect(a.absorb).toBeNull();
  expect(of(run(w, 300), 'maaroRelease')).toHaveLength(0);
});
