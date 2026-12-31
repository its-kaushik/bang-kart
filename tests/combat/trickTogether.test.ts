import { describe, expect, it } from 'vitest';
import { strikeOrder } from '../../src/shared/combat/airstrike';
import { AIRSTRIKE as A, CONTROL, ticks } from '../../src/shared/combat/config';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { field, FIRE, join, of, run, tap } from './helpers';

/** Everyone given aims at the same time, and calls at the same tick. */
function callAll(w: World, orders: [Fighter, number, number][]) {
  for (const [f] of orders) equip(f, 'airstrike');
  const both = (input: (f: Fighter, x: number, z: number) => CombatInput) => new Map(orders.map(([f, x, z]) => [f.id, input(f, x, z)]));
  for (let i = 0; i < 20; i++) stepWorld(w, both(() => FIRE));
  stepWorld(w, both((f, x, z) => ({ ...NO_COMBAT_INPUT, strike: strikeOrder(w, f, x, z)! })));
}
const confuse = (w: World, f: Fighter) => { f.control = { id: 500, attacker: 99, until: w.tick + ticks(CONTROL.duration), x: f.kart.x, y: 0, z: f.kart.z, yaw: f.kart.yaw, popped: 0 }; };

describe('the new weapons with the others', () => {
  it('two airstrikes on one kart: sixteen blasts, one knockout, one reward', () => {
    const w = field(), a = join(w, -150, -150), b = join(w, 150, -150), victim = join(w, 0, 0);
    victim.manualRespawn = true;
    callAll(w, [[a, 0, 0], [b, 0, 0]]);
    expect(w.strikes.map((s) => s.owner)).toEqual([a.id, b.id]);
    const log = run(w, 330), bangs = of(log, 'explosion').map((e) => e.source);
    expect(bangs).toHaveLength(16);
    expect(new Set(bangs).size).toBe(16);
    expect(of(log, 'ko')).toHaveLength(1);
    expect(of(log, 'boostReward').filter((e) => e.reason === 'ko')).toHaveLength(1);
    expect([a.kos + b.kos, victim.deaths, w.strikes.length]).toEqual([1, 1, 0]);
  });

  it('an energy shield raised in time outlasts the whole run', () => {
    const w = field(), a = join(w, -150, -150), f = join(w, 0, 2.5);
    callAll(w, [[a, 0, 0]]);
    run(w, 60);
    equip(f, 'shield');
    const log = run(w, 260, f, tap);
    expect(of(log, 'explosion')).toHaveLength(8);
    expect(of(log, 'blocked').length).toBeGreaterThan(0);
    expect([f.hp, f.alive, of(log, 'ko').length]).toEqual([100, true, 0]);
  });

  it('swapped steering does not cost a thrown chappal its catch', () => {
    const w = field(), f = join(w, 0, 0);
    equip(f, 'chappal');
    run(w, 1, f, FIRE);
    confuse(w, f);
    // Presses once, as the prompt turns green.
    let was = false;
    const log = run(w, 240, f, () => {
      const p = w.projectiles[0];
      const near = !!p && p.age > 20 && Math.hypot(p.x - f.kart.x, p.z - f.kart.z) < 6 && p.vz < 0;
      const fire = near && !was;
      was ||= near;
      return fire ? FIRE : NO_COMBAT_INPUT;
    });
    expect(of(log, 'chappalCatch')).toHaveLength(1);
    expect([f.weapon, f.catches, f.hp]).toEqual(['chappal', 1, 100]);
  });

  it('a strike goes on when a parcel takes its caller, who scores for it', () => {
    const w = field(), f = join(w, -150, -150), victim = join(w, 0, 2.5);
    f.manualRespawn = true;
    w.parcels = [{ id: 999, attacker: victim.id, passer: victim.id, carrier: f.id, x: 0, y: 0, z: 0, due: w.tick + 40, lock: 0, barred: 0, passes: 0 }];
    callAll(w, [[f, 0, 0]]);
    const log = run(w, 330);
    expect(of(log, 'ko').map((e) => [e.target, e.attacker, e.weapon])).toEqual([[f.id, victim.id, 'parcel'], [victim.id, f.id, 'airstrike']]);
    expect(of(log, 'explosion').filter((e) => e.weapon === 'airstrike')).toHaveLength(A.bombs);
    expect([f.kos, victim.kos]).toEqual([1, 1]);
  });

  it('all nineteen come out of ordinary crates, two times in 37 each, and Mr. India once', () => {
    const w = field([], [{ x: 0, z: 0 }]), f = join(w, 0, 0), drawn = new Map<string, number>(), N = 6000;
    for (let i = 0; i < N; i++) {
      equip(f, null);
      w.pickups[0].wait = 0;
      for (let t = 0; t < 5 && !f.weapon; t++) stepWorld(w, new Map());
      drawn.set(f.weapon!, (drawn.get(f.weapon!) ?? 0) + 1);
    }
    expect(drawn.size).toBe(19);
    // Four standard deviations either side.
    for (const [id, n] of drawn) {
      const share = id === 'stealth' ? 1 / 37 : 2 / 37;
      expect(Math.abs(n / N - share), id).toBeLessThan(4 * Math.sqrt((share * (1 - share)) / N));
    }
  });
});
