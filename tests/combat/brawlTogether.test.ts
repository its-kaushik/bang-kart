import { describe, expect, it } from 'vitest';
import { MAARO, ticks, TOW } from '../../src/shared/combat/config';
import { launchOf } from '../../src/shared/combat/tow';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { equip, NO_COMBAT_INPUT as NO, stepWorld } from '../../src/shared/combat/world';
import { field, join, of, run } from './helpers';

type Log = ReturnType<typeof run>;
function play(w: World, n: number, inputs: (i: number) => [Fighter, Partial<CombatInput>][] = () => []): Log {
  const log: Log = [];
  for (let i = 0; i < n; i++) {
    stepWorld(w, new Map(inputs(i).map(([f, c]) => [f.id, { ...NO, ...c }])));
    for (const e of w.events) log.push({ ...e, tick: w.tick });
  }
  return log;
}
const press = (f: Fighter) => (i: number): [Fighter, Partial<CombatInput>][] => [[f, { fire: i === 0 }]];
function hook(w: World, a: Fighter, b: Fighter) {
  equip(a, 'tow');
  const log = play(w, 1, press(a));
  for (let i = 0; i < 40 && !w.tows.length; i++) log.push(...play(w, 1));
  expect(w.tows).toMatchObject([{ owner: a.id, target: b.id }]);
  return log;
}
/** b flies past a's side along +z, as after a full swing. */
const swing = (a: Fighter, b: Fighter) => {
  Object.assign(a.kart, { x: 0, z: 0, vx: 0, vz: 0 });
  Object.assign(b.kart, { x: 7, z: 0, vx: 0, vz: TOW.fling.fullSwing });
};
const absorbing = (w: World, f: Fighter, charge = 0) => {
  equip(f, 'maaro');
  const log = play(w, 2, press(f));
  f.absorb!.charge = charge;
  return log;
};
const sum = (list: { amount: number }[]) => list.reduce((n, e) => n + e.amount, 0);

describe('Delhi Traffic Police and Maaro with everything else', () => {
  it('a driven swing, with real keys only, throws a captive 12 m or more into a third kart', () => {
    const w = field(), [a, b] = [join(w, 0, 0), join(w, 0, 12)], c = join(w, -16, -16);
    const log = hook(w, a, b);
    let thrown = false;
    for (let i = 0; i < 230 && !of(log, 'towHit').length; i++) {
      const l = launchOf(w.arena, a.kart, b.kart), [dx, dz] = [c.kart.x - b.kart.x, c.kart.z - b.kart.z];
      const off = Math.atan2(dx, dz) - Math.atan2(l.vx, l.vz), far = Math.hypot(dx, dz);
      const fire: boolean = !thrown && i > 40 && l.swing > .5 && Math.cos(off) > .993 && far > 12 && far < l.speed * .5;
      thrown ||= fire;
      log.push(...play(w, 1, () => [[a, { throttle: true, steer: 1, fire }]]));
    }
    const [f] = of(log, 'towFling'), [h] = of(log, 'towHit');
    expect(h).toMatchObject({ fighter: a.id, thrown: b.id, target: c.id });
    expect(Math.hypot(h.x - f.x, h.z - f.z)).toBeGreaterThan(10);
    expect((h.tick - f.tick) / 60).toBeLessThan(TOW.fling.window);
    expect([a.hp, b.hp, c.hp]).toEqual([100, 100 - TOW.fling.selfDamage, 100 - TOW.fling.damage]);
    expect(of(log, 'ram')).toHaveLength(0);
  });

  it('a throw lands within its window on level ground, so only the first landing ends it', () => {
    const w = field(), [a, b] = [join(w, 0, 0), join(w, 0, 10)];
    hook(w, a, b);
    swing(a, b);
    const log = play(w, 60, press(a)), [f] = of(log, 'towFling'), [land] = of(log, 'land');
    const air = (land.tick - f.tick) / 60;
    expect(air).toBeGreaterThan(.5);
    expect(air).toBeLessThan(TOW.fling.window);
    expect(Math.hypot(land.x - f.x, land.z - f.z)).toBeGreaterThan(15);
    // No more than the throw itself: nothing for the flight, the landing or the thrower.
    expect(log.filter((e) => ['damage', 'stunt', 'boostReward', 'ram', 'ko'].includes(e.type))).toEqual([]);
  });

  it('a captive charged by a third kart turns the blast on whoever is towing', () => {
    const w = field(), [a, b, c] = [join(w, 0, 0), join(w, 0, 7, Math.PI), join(w, 14, 7, -Math.PI / 2)];
    absorbing(w, b);
    const log = hook(w, a, b);
    equip(c, 'rocket');
    log.push(...play(w, 40, press(c)));
    const { charge } = b.absorb!;
    expect(charge).toBeGreaterThan(20);
    expect([b.hp, w.tows.length]).toEqual([100, 1]);
    // Aims with the wheel, which the cable leaves alone.
    b.kart.yaw = Math.atan2(a.kart.x - b.kart.x, a.kart.z - b.kart.z);
    b.kart.yawRate = 0;
    // A direct rocket fills it up, and that is enough to knock out a kart at full health.
    a.hp = 200;
    const out = play(w, 20, (i) => [[b, { fire: i < 17 }]]);
    expect(of(out, 'maaroRelease')).toMatchObject([{ fighter: b.id, mode: 'blast', target: a.id }]);
    expect(of(out, 'damage')).toMatchObject([{ target: a.id, attacker: b.id, weapon: 'maaro' }]);
    expect(200 - a.hp).toBeCloseTo(Math.min(MAARO.blast.most, charge * MAARO.blast.share));
    // It is a counterattack, not a way off the cable. Knocking the driver out is.
    expect(w.tows).toHaveLength(1);
    a.hp = 1;
    absorbing(w, b, 100);
    const end = play(w, 4, (i) => [[b, { fire: i < 2 }]]);
    expect(of(end, 'ko')).toMatchObject([{ target: a.id, attacker: b.id, weapon: 'maaro' }]);
    expect(of(end, 'towEnd')).toMatchObject([{ reason: 'lost' }]);
    expect(of(end, 'towFling')).toHaveLength(0);
  });

  it('a parcel stays with its carrier on the cable, and moves on when they are thrown into someone', () => {
    const w = field(), [a, b, c] = [join(w, 0, 0), join(w, 0, 10), join(w, 7, 12)];
    hook(w, a, b);
    const due = w.tick + 400;
    w.parcels = [{ id: 999, attacker: 77, passer: 77, carrier: b.id, x: 0, y: 0, z: 0, due, lock: 0, barred: 0, passes: 0 }];
    const quiet = play(w, 100, () => [[a, { throttle: true, steer: 1 }]]);
    expect(of(quiet, 'parcelPass')).toHaveLength(0);
    expect(w.parcels).toMatchObject([{ carrier: b.id, due }]);
    swing(a, b);
    const log = play(w, 60, press(a));
    expect(of(log, 'towHit')).toMatchObject([{ thrown: b.id, target: c.id }]);
    expect(of(log, 'parcelPass')).toMatchObject([{ from: b.id, to: c.id, passes: 1 }]);
    expect(w.parcels).toMatchObject([{ carrier: c.id, due }]);
    const bang = play(w, due - w.tick + 1);
    expect(of(bang, 'ko')).toMatchObject([{ target: c.id, attacker: b.id, weapon: 'parcel' }]);
  });

  it('two that trade everything they have run dry: what one Maaro gives, the other never banks', () => {
    const w = field(), [a, b] = [join(w, 0, 0), join(w, 0, 6, Math.PI)];
    a.hp = b.hp = 1000;
    const log: Log = [];
    let given = 0;
    // Ten rounds, turn by turn and both at once, with bursts and blasts.
    for (let n = 0; n < 10; n++) {
      Object.assign(a.kart, { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, yawRate: 0 });
      Object.assign(b.kart, { x: 0, z: 6, vx: 0, vz: 0, yaw: Math.PI, yawRate: 0 });
      const first = n ? 0 : 60;
      absorbing(w, a, first);
      absorbing(w, b, first);
      given += first * 2;
      const hold = n % 2 ? 3 : 20;
      log.push(...play(w, 22, (i) => [[a, { fire: i < hold }], [b, { fire: n % 3 ? i < hold : i > 1 && i < hold + 1 }]]));
      if (n) expect(of(log, 'maaroRelease').slice(-2).map((e) => [e.mode, e.charge])).toEqual([['fizzle', 0], ['fizzle', 0]]);
    }
    expect(of(log, 'absorb')).toHaveLength(0);
    expect(of(log, 'damage')).toHaveLength(2);
    expect(sum(of(log, 'damage'))).toBeLessThanOrEqual(given * MAARO.blast.share + 1e-6);
  });

  it('being thrown keeps the captive out of nobody’s Maaro: only the 40 and the 15 are banked, once', () => {
    const w = field(), [a, b, c] = [join(w, 0, 0), join(w, 0, 10), join(w, 7, 12)];
    absorbing(w, b);
    absorbing(w, c);
    hook(w, a, b);
    swing(a, b);
    const log = play(w, ticks(1), press(a));
    expect(of(log, 'absorb').map((e) => [e.target, e.attacker, e.weapon, e.amount])).toEqual([[c.id, a.id, 'tow', TOW.fling.damage], [b.id, a.id, 'tow', TOW.fling.selfDamage]]);
    expect([a.hp, b.hp, c.hp]).toEqual([100, 100, 100]);
  });
});
