import { describe, expect, it } from 'vitest';
import type { WeaponId } from '../../src/shared/combat/config';
import { WEAPON_IDS } from '../../src/shared/combat/weapons/index';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { BALANCE } from '../../src/shared/balance';
import { AIR_THRUST } from '../../src/shared/flight';
import { BOOST } from '../../src/shared/tuning';
import { field, join, of, run } from './helpers';

const HELD = { ...NO_COMBAT_INPUT, throttle: true, boost: true };

/** Two seconds with the fire key held from 0.5 s on, with or without the rocket. */
function shoot(weapon: WeaponId, boost: boolean) {
  const w = field();
  const a = join(w, 0, 0);
  // Off to one side: near enough to be there, never in the way.
  join(w, 60, 30);
  equip(a, weapon);
  let burnt = 0;
  const count = () => { burnt += (a.kart.boosting === AIR_THRUST ? BALANCE.air.burn : a.kart.boosting === 1 ? BOOST.burn : 0) / 60; };
  const log = run(w, 120, a, (i) => { count(); return { ...HELD, boost, fire: i >= 30 }; });
  count();
  return { a, log, burnt, uses: ['fire', 'shot', 'activate', 'flameStart', 'swing'].flatMap((t) => log.filter((e) => e.type === t).map((e) => [e.type, e.tick])) };
}

describe('weapons while boosting', () => {
  // Holding fire only aims an airstrike. See airstrike.test.ts.
  it.each(WEAPON_IDS.filter((id) => id !== 'airstrike').map((id) => [id]))('%s works on the same ticks, costs no fuel and hurts its owner no more than it always does', (id) => {
    const [plain, boosted] = [shoot(id, false), shoot(id, true)];
    expect(boosted.uses.length).toBeGreaterThan(0);
    expect(boosted.uses).toEqual(plain.uses);
    // With fire held down nobody catches the chappal, so it strikes its thrower.
    expect(boosted.a).toMatchObject({ hp: id === 'chappal' ? 80 : 100, ammo: plain.a.ammo, weapon: plain.a.weapon });
    // Nothing but the rocket itself takes fuel. Utha lifts its own kart, where the same rocket burns at the rate for the air.
    expect(boosted.a.kart.fuel).toBeCloseTo(BOOST.tank - boosted.burnt, 4);
    if (id !== 'utha') expect(boosted.a.kart.fuel).toBeCloseTo(50, 6);
    expect(boosted.a.kart.z).toBeGreaterThan(plain.a.kart.z + 5);
  });
  it('covers all seventeen', () => expect(WEAPON_IDS).toHaveLength(17));

  it('a rocket fired at full boost still outruns the kart and hits once', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 45)];
    a.kart.vz = 30;
    run(w, 30, a, HELD);
    expect(Math.hypot(a.kart.vx, a.kart.vz)).toBeGreaterThan(30);
    equip(a, 'rocket');
    const log = run(w, 60, a, (i) => ({ ...HELD, fire: i === 0 }));
    expect(of(log, 'explosion')).toHaveLength(1);
    expect(of(log, 'damage').filter((e) => e.target === b.id)).toHaveLength(1);
    expect(a.hp).toBe(100);
  });
});

it('two karts meeting head-on at full boost bounce apart, never pass through, and take no damage', () => {
  for (const off of [0, 0.4, 1]) {
    const w = field();
    const [a, b] = [join(w, 0, -50), join(w, off, 50, Math.PI)];
    let fastest = 0;
    const both = new Map([[a.id, HELD], [b.id, HELD]]);
    let least = Infinity;
    for (let t = 0; t < 200; t++) {
      stepWorld(w, both);
      least = Math.min(least, Math.hypot(a.kart.x - b.kart.x, a.kart.z - b.kart.z));
      fastest = Math.max(fastest, Math.hypot(a.kart.vx, a.kart.vz), Math.hypot(b.kart.vx, b.kart.vz));
      if (off === 0) expect(a.kart.z).toBeLessThan(b.kart.z);
    }
    expect(least).toBeGreaterThan(0.9);
    expect(fastest).toBeLessThan(BOOST.topSpeed + 1);
    expect([a.hp, b.hp]).toEqual([100, 100]);
  }
});
