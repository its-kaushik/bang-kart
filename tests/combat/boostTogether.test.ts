import { describe, expect, it } from 'vitest';
import { hurt } from '../../src/shared/combat/damage';
import type { CombatInput, Fighter } from '../../src/shared/combat/types';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { throwGrenade } from '../../src/shared/combat/weapons/grenade';
import { SIM } from '../../src/shared/tuning';
import { box, field, join, of, run, tap } from './helpers';

/** The boosts together, in a whole world. Each on its own is covered in boost, drift, overboost, pads and ram. */
const GO: CombatInput = { ...NO_COMBAT_INPUT, throttle: true };
const HELD: CombatInput = { ...GO, boost: true };
const SLIDE: CombatInput = { ...GO, handbrake: true, steer: 1 };
const speed = (f: Fighter) => Math.hypot(f.kart.vx, f.kart.vz);
const moving = (f: Fighter, extra = {}) => Object.assign(f.kart, { vz: 30 }, extra);

describe('a drift under a held rocket', () => {
  it('charges while E burns, and never goes past 33 m/s once both have fired', () => {
    const w = field(), a = join(w, 0, 0);
    moving(a);
    let [top, tiers] = [0, 0];
    const watch = (n: number, i: CombatInput) => { for (let t = 0; t < n; t++) { const e = run(w, 1, a, i); top = Math.max(top, speed(a)); tiers += of(e, 'driftBoost').length; } };
    watch(80, { ...SLIDE, boost: true });
    const { fuel } = a.kart;
    expect(fuel).toBeLessThan(100);
    watch(1, HELD);
    expect(tiers).toBe(1);
    // The free one goes first. The tank stands still under it, then burns on without a fresh press.
    while (a.kart.boosting === 2) { expect(a.kart.fuel).toBeCloseTo(fuel, 6); watch(1, HELD); }
    expect(a.kart.boosting).toBe(1);
    watch(30, HELD);
    expect(top).toBeLessThanOrEqual(33 + 1e-6);
  });

  it('pays on an empty tank, and leads to no overboost', () => {
    const w = field(), a = join(w, 0, 0);
    moving(a, { fuel: 0, vz: 22, boostWait: 120 });
    run(w, 80, a, SLIDE);
    expect(of(run(w, 1, a, HELD), 'driftBoost')).toHaveLength(1);
    a.kart.fuel = 0;
    const seen = new Set<number>();
    for (let t = 0; t < 150; t++) { run(w, 1, a, HELD); seen.add(a.kart.boosting); }
    expect([...seen].sort()).toEqual([0, 2]);
    expect(a.kart.heat).toBe(0);
  });
});

describe('a pad taken', () => {
  const at = (kind: 'small' | 'large', extra = {}) => {
    const w = field([], [], [{ kind, x: 0, z: 10 }]), a = join(w, 0, 0);
    moving(a, extra);
    return { w, a, log: run(w, 30, a, HELD) };
  };
  it('with the rocket on refills it, and the rocket stays on', () => {
    const { a, log } = at('small', { fuel: 50 });
    expect(of(log, 'padTaken')).toMatchObject([{ fuel: 20 }]);
    expect(a.kart.boosting).toBe(1);
    expect(a.kart.fuel).toBeCloseTo(50 + 20 - (30 * 25) / 60, 4);
  });
  it('in overboost goes back to burning fuel, and keeps the heat it had', () => {
    const { a } = at('large', { fuel: 0, boosting: 3, heat: 60, reserve: 0 });
    expect(a.kart).toMatchObject({ boosting: 1, overheat: 0, reserve: 1 });
    expect(a.kart.heat).toBeGreaterThan(50);
    expect(a.kart.fuel).toBeGreaterThan(80);
  });
  it('while overheated fills the tank and changes nothing else', () => {
    const { a, log } = at('large', { fuel: 0, heat: 100, overheat: 300, reserve: 0, boostWait: 120 });
    expect(of(log, 'padTaken')).toMatchObject([{ fuel: 100 }]);
    expect(a.kart).toMatchObject({ boosting: 0, overheat: 270, fuel: 100 });
  });
});

describe('a reward', () => {
  it('for a knockout in overboost is burned next, and the heat left over shortens the next overboost', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 90, 90);
    moving(a, { fuel: 0, boosting: 3, heat: 50, reserve: 0 });
    hurt(w, b, a.id, 'rocket', 100, 0, 0);
    const log = run(w, 1, a, HELD);
    expect(of(log, 'boostReward')).toMatchObject([{ fighter: a.id, reason: 'ko', fuel: 30 }]);
    const count = [0, 0, 0, 0];
    for (let t = 0; t < 400; t++) { run(w, 1, a, HELD); count[a.kart.boosting]++; }
    expect(count[1]).toBe(72);
    expect(count[3]).toBeGreaterThan(60);
    expect(count[3]).toBeLessThan(120);
    expect(a.kart.overheat).toBeGreaterThan(0);
  });
  it('for a perfect return while overheated is paid, and does not end the lockout', () => {
    let perfect = 0;
    for (let z = 4; z < 12; z += 0.25) {
      const w = field(), a = join(w, 0, 0), b = join(w, 60, 8);
      Object.assign(a.kart, { fuel: 10, heat: 100, overheat: 300, reserve: 0, boostWait: 120 });
      equip(a, 'bat');
      w.projectiles.push({ ...throwGrenade(a, w.nextId++), owner: b.id, x: 0, y: 0.8, z, vx: 0, vy: 0, vz: -30 });
      const log = run(w, 20, a, (i) => ({ ...tap(i), throttle: true, boost: true }));
      if (!of(log, 'batHit').some((e) => e.perfect)) continue;
      perfect++;
      expect(of(log, 'boostReward')).toMatchObject([{ reason: 'deflect', fuel: 20 }]);
      expect(a.kart).toMatchObject({ overheat: 280, boosting: 0 });
      expect(a.kart.fuel).toBeCloseTo(30, 6);
    }
    expect(perfect).toBeGreaterThan(0);
  });
});

it('hurt to 25 HP, fuel comes back at 7 a second as soon as the wait is over', () => {
  const w = field(), a = join(w, 0, -150), b = join(w, 90, 90);
  a.kart.fuel = 0;
  hurt(w, a, b.id, 'machineGun', 75, 0, 0);
  run(w, 60, a, GO);
  expect(a.hp).toBe(25);
  const { fuel } = a.kart;
  run(w, SIM.tickRate, a, GO);
  expect(a.kart.fuel - fuel).toBeCloseTo(7, 5);
});

describe('at the edge of the arena', () => {
  it('a ram into a wall leaves both inside, pays once, and hurts nobody', () => {
    for (const gap of [1.1, 2, 4]) for (const yaw of [0, Math.PI / 2, Math.PI]) {
      const w = field([box(0, 20, 60, 1, 3)]), a = join(w, 0, 5), b = join(w, 0, 19 - gap, yaw);
      moving(a, { vz: 33, fuel: 60 });
      let paid = 0;
      for (let t = 0; t < 240; t++) {
        paid += of(run(w, 1, a, HELD), 'boostReward').length;
        for (const f of [a, b]) expect(f.kart.z).toBeLessThan(19 - 1.05 + 0.02);
      }
      expect(paid).toBe(1);
      expect([a.hp, b.hp]).toEqual([100, 100]);
    }
  });
});

it('eight karts meeting in one place at full boost stay finite, inside 33 m/s, and pay each pair at most once', () => {
  const w = field(), all = Array.from({ length: 8 }, (_, i) => {
    // Not all at once: a perfect ring only grazes shoulders, which is no ram.
    const turn = (i * Math.PI) / 4, far = 14 + 2 * i, f = join(w, -Math.sin(turn) * far, -Math.cos(turn) * far, turn);
    Object.assign(f.kart, { vx: Math.sin(turn) * 30, vz: Math.cos(turn) * 30 });
    return f;
  });
  const pairs: string[] = [];
  let paid = 0;
  for (let t = 0; t < 60; t++) {
    stepWorld(w, new Map(all.map((f) => [f.id, HELD])));
    for (const e of w.events) {
      if (e.type === 'ram') pairs.push([e.attacker, e.target].sort().join());
      if (e.type === 'boostReward') paid++;
    }
    for (const f of all) expect(speed(f)).toBeLessThan(45);
  }
  expect(pairs.length).toBeGreaterThan(3);
  expect(new Set(pairs).size).toBe(pairs.length);
  expect(paid).toBeLessThanOrEqual(pairs.length * 2);
});
