import { describe, expect, it } from 'vitest';
import { STEALTH as S, ticks, type WeaponId } from '../../src/shared/combat/config';
import { isArmed } from '../../src/shared/combat/paisa';
import { dashPath, dashStage, heartbeat, isHidden } from '../../src/shared/combat/stealth';
import { heardBy } from '../../src/shared/combat/privacy';
import type { CombatEvent, CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { BELLSHOT_BAY, BAY } from '../../src/shared/arenas/bellshot/layout';
import { createWorld, addFighter } from '../../src/shared/combat/world';
import { fitsAt } from '../../src/shared/relief';
import { box, field, FIRE, join, of, run } from './helpers';

const FULL = ticks(S.duration);
const TELL = ticks(S.dash.tell);
const GO = 18;
const IDLE = NO_COMBAT_INPUT;
/** Presses on the first tick and on each of the others given. */
const press = (...at: number[]) => (i: number): CombatInput => (i === 0 || at.includes(i) ? FIRE : IDLE);
const hide = (w: World, f: Fighter) => { equip(f, 'stealth'); f.protection = 0; return run(w, 2, f, press()); };
/** Hides, commits, and runs until the dash is over. */
function dash(w: World, f: Fighter, during: (t: number) => void = () => undefined) {
  const log = hide(w, f);
  for (let i = 0; i < TELL + GO + 3; i++) {
    during(i);
    log.push(...run(w, 1, f, i === 0 ? FIRE : IDLE));
  }
  return log;
}
const kinds = (log: { type: string }[], ...types: string[]) => log.map((e) => e.type).filter((t) => types.includes(t));

describe('hiding', () => {
  it('takes one press, says so once and only to its driver, and wears off after eight seconds with no penalty', () => {
    const w = field(), f = join(w, 0, 0), o = join(w, 0, 60);
    equip(f, 'stealth');
    const log = run(w, FULL + 5, f, press());
    const fire = of(log, 'fire')[0];
    expect(of(log, 'activate')).toHaveLength(1);
    expect(of(log, 'stealthEnd')).toMatchObject([{ reason: 'timeout', use: fire.shot, tick: fire.tick + FULL }]);
    expect([f.weapon, f.cloak, f.stall]).toEqual([null, null, 0]);
    for (const e of [...of(log, 'fire'), ...of(log, 'activate')] as CombatEvent[]) expect([heardBy(e, f.id), heardBy(e, o.id)]).toEqual([true, false]);
    for (const e of of(log, 'stealthEnd')) expect(heardBy(e, o.id)).toBe(true);
  });

  it('protects from nothing', () => {
    const w = field(), f = join(w, 0, 0), o = join(w, 0, -20);
    hide(w, f);
    equip(o, 'machineGun');
    const log = run(w, 1, o);
    expect(of(log, 'damage')).toMatchObject([{ target: f.id, weapon: 'machineGun' }]);
    expect(isHidden(w, f)).toBe(true);
    f.hp = 1;
    run(w, 1);
    equip(o, 'rocket');
    expect(of(run(w, 60, o, press()), 'stealthEnd')).toMatchObject([{ reason: 'ko' }]);
    expect(f.cloak).toBeNull();
  });

  it('a lift shows it while it lasts, the clock goes on, and nothing is said when it hides again', () => {
    const w = field(), f = join(w, 0, 0), o = join(w, 6, 0);
    hide(w, f);
    const { until } = f.cloak!;
    equip(o, 'utha');
    const log = run(w, 30, o, press());
    expect([isHidden(w, f), f.cloak!.until]).toEqual([false, until]);
    log.push(...run(w, 230, o, IDLE));
    expect(isHidden(w, f)).toBe(true);
    expect(of(log, 'activate').filter((e) => e.fighter === f.id)).toHaveLength(0);
    log.push(...run(w, FULL, o, IDLE));
    expect(of(log, 'stealthEnd')).toMatchObject([{ tick: until }]);
  });
});

describe('the dash', () => {
  it('goes twelve metres after its tell, along the way it was pressed, whatever the keys do', () => {
    const w = field(), f = join(w, 0, 0, 0.5);
    hide(w, f);
    const mark = dashPath(w, f);
    const at = { ...f.kart };
    run(w, 1, f, FIRE);
    expect(dashStage(w, f)).toBe('tell');
    const log = run(w, TELL, f, { ...IDLE, steer: 1, throttle: true });
    expect(Math.hypot(f.kart.x - at.x, f.kart.z - at.z)).toBeLessThan(0.01);
    expect(dashStage(w, f)).toBe('go');
    log.push(...run(w, GO, f, { ...IDLE, steer: 1 }));
    expect(of(log, 'dashEnd')).toMatchObject([{ outcome: 'miss', target: 0, double: 0 }]);
    const end = of(log, 'dashEnd')[0];
    expect(end.x).toBeCloseTo(Math.sin(0.5) * S.dash.length, 3);
    expect(end.z).toBeCloseTo(Math.cos(0.5) * S.dash.length, 3);
    expect([end.x, end.z].map((v) => v.toFixed(2))).toEqual([mark.tx, mark.tz].map((v) => v.toFixed(2)));
  });

  it('hits the first of two in a line for a hundred, once, with no ram on top', () => {
    const w = field(), f = join(w, 0, 0), a = join(w, 0, 7), b = join(w, 0, 10);
    const log = dash(w, f);
    expect(of(log, 'damage')).toMatchObject([{ target: a.id, attacker: f.id, weapon: 'stealth', amount: 100 }]);
    expect(of(log, 'ko')).toHaveLength(1);
    expect(of(log, 'dashEnd')).toMatchObject([{ outcome: 'hit', target: a.id }]);
    expect([b.hp, f.kos, f.stall, of(log, 'ram').length]).toEqual([100, 1, 0, 0]);
    expect(f.weapon).toBeNull();
  });

  it('a shield throws it back, also one raised on the very tick of contact', () => {
    for (const late of [false, true]) {
      const w = field(), f = join(w, 0, 0), a = join(w, 0, 7);
      if (!late) a.shield = 300;
      equip(a, 'shield');
      if (!late) a.shield = 300;
      hide(w, f);
      const log = run(w, 1, f, FIRE);
      let contact = 0;
      for (let i = 0; i < 40; i++) {
        // It meets a kart 7 m away after covering what is left between the two.
        const meets = w.tick + 1 === of(log, 'dash')[0].tick + TELL + Math.ceil(((7 - 2 * 1.05) / S.dash.speed) * 60) ;
        if (meets) contact = w.tick + 1;
        stepWorld(w, new Map([[a.id, late && w.tick + 1 >= contact && contact ? FIRE : IDLE]]));
        for (const e of w.events) log.push({ ...e, tick: w.tick });
        if (of(log, 'dashEnd').length) break;
      }
      const end = of(log, 'dashEnd')[0];
      if (late && end.outcome === 'hit') throw new Error(`shield missed the tick: contact ${end.tick}, raised ${contact}`);
      expect(end).toMatchObject({ outcome: 'shield', target: a.id });
      expect([a.hp, f.stall]).toEqual([100, 0]);
      expect(f.kart.vz).toBeLessThan(-5);
      expect(of(log, 'blocked')).toHaveLength(1);
      run(w, 5);
      expect(f.kart.vz).toBeLessThan(-3);
    }
  });

  it('spawn protection stops it, and Maaro takes in what it can', () => {
    const w = field(), f = join(w, 0, 0), a = join(w, 0, 7);
    a.protection = 200;
    expect(of(dash(w, f), 'dashEnd')).toMatchObject([{ outcome: 'protected' }]);
    expect([a.hp, f.stall]).toEqual([100, 0]);

    const v = field(), g = join(v, 0, 0), b = join(v, 0, 7);
    equip(b, 'maaro');
    run(v, 2, b, press());
    const log = dash(v, g);
    const taken = of(log, 'absorb').reduce((sum, e) => sum + e.amount, 0);
    expect(taken).toBeGreaterThan(0);
    expect(b.absorb!.charge).toBe(taken);
    expect(b.hp).toBe(taken);
  });

  it('two that go for each other on the same tick both go', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 0, 14, Math.PI);
    for (const f of [a, b]) equip(f, 'stealth');
    const both = (input: CombatInput) => new Map([[a.id, input], [b.id, input]]);
    const log: CombatEvent[] = [];
    for (let i = 0; i < 40; i++) { stepWorld(w, both(i === 0 || i === 3 ? FIRE : IDLE)); log.push(...structuredClone(w.events)); }
    expect(log.filter((e) => e.type === 'ko')).toHaveLength(2);
    expect(log.filter((e) => e.type === 'dashEnd').map((e) => e.type === 'dashEnd' && e.outcome)).toEqual(['hit', 'hit']);
    expect([a.kos, b.kos]).toEqual([1, 1]);
  });

  it('stops at solid cover, reaches nobody behind it, and is without engine for a moment', () => {
    const w = field([box(0, 6, 4, 0.2, 3)]), f = join(w, 0, 0), a = join(w, 0, 8);
    hide(w, f);
    expect(dashPath(w, f).blocked).toBe(true);
    const log = run(w, TELL + 20, f, (i) => (i === 0 ? FIRE : IDLE));
    expect(of(log, 'dashEnd')).toMatchObject([{ outcome: 'solid', target: 0 }]);
    expect(a.hp).toBe(100);
    expect(f.kart.z).toBeLessThan(5.8);
    f.stall = ticks(S.dash.stall);
    Object.assign(f.kart, { z: -20, vx: 0, vz: 0 });
    const go: CombatInput = { ...IDLE, throttle: true, boost: true, steer: 1 };
    run(w, ticks(S.dash.stall), f, go);
    expect(Math.hypot(f.kart.vx, f.kart.vz)).toBe(0);
    run(w, 10, f, go);
    expect(Math.hypot(f.kart.vx, f.kart.vz)).toBeGreaterThan(1);
  });

  it('never gets through a deck, a ramp or a wall, from any side or height', () => {
    let hits = 0;
    let tried = 0;
    for (const map of [DEPOT_07, BELLSHOT_BAY]) for (let n = 0; n < 240; n++) {
      const w = createWorld(map, 1);
      const s = map.spawns[n % map.spawns.length];
      const at = n % 2 ? { x: Math.sin(n) * 14, z: Math.cos(n * 3) * 8, y: n % 4 === 1 ? 0 : 1 + (n % 5) } : { ...s, y: s.y ?? 0 };
      const f = addFighter(w, { name: 'f', at: { ...at, yaw: n * 0.7 } });
      if (at.y) Object.assign(f.kart, { air: 1, pitch: Math.sin(n * 1.7) });
      run(w, 1);
      const from = { ...f.kart };
      f.cloak = { id: 1, until: w.tick + 500, dash: null };
      f.weapon = 'stealth';
      f.ammo = 0;
      if (!fitsAt(f.kart, w.arena)) continue;
      tried++;
      const log = run(w, 1, f, FIRE);
      const mark = dashPath(w, f);
      log.push(...run(w, TELL + GO + 1, f, IDLE));
      const end = of(log, 'dashEnd')[0];
      hits += Number(end.outcome === 'solid');
      expect(Math.hypot(end.x - mark.tx, end.y - mark.ty, end.z - mark.tz), `${map.id} ${n}`).toBeLessThan(0.05);
      if (map.relief) {
        expect(Math.hypot(end.x / map.halfX, end.z / map.halfZ)).toBeLessThanOrEqual(1);
        // Never from below the planks to above them, or back.
        const over = Math.abs(from.x) < BAY.deck.flat && Math.abs(end.x) < BAY.deck.flat && Math.abs(from.z) < BAY.deck.halfZ - 1 && Math.abs(end.z) < BAY.deck.halfZ - 1;
        if (over) expect(end.y > BAY.deck.top - 0.5, `${n} ${from.y} ${end.y}`).toBe(from.y > BAY.deck.top - 0.5);
      } else expect(Math.abs(end.x) <= map.halfX && Math.abs(end.z) <= map.halfZ).toBe(true);
    }
    expect(hits).toBeGreaterThan(20);
    expect(tried).toBeGreaterThan(200);
  });

  it('pressed on the last tick it is still finished, and pressed on the next it is too late', () => {
    const w = field(), f = join(w, 0, 0), a = join(w, 0, 8);
    equip(f, 'stealth');
    const log = run(w, FULL + 40, f, press(FULL - 1));
    expect(of(log, 'dashEnd')).toMatchObject([{ outcome: 'hit', target: a.id }]);
    expect(of(log, 'stealthEnd')).toMatchObject([{ reason: 'dash' }]);
    const v = field(), g = join(v, 0, 0);
    equip(g, 'stealth');
    expect(kinds(run(v, FULL + 40, g, press(FULL)), 'dash', 'stealthEnd')).toEqual(['stealthEnd']);
  });

  it('in the air it goes where the nose points, and a menu never sets it off', () => {
    const w = field(), f = join(w, 0, 0);
    hide(w, f);
    run(w, 10, f, { ...IDLE, dropped: true });
    run(w, 5, f, { ...FIRE, dropped: true });
    expect(f.cloak!.dash).toBeNull();
    run(w, 2, f, IDLE);
    Object.assign(f.kart, { y: 2, air: 1, pitch: 0.3 });
    const log = run(w, TELL + 5, f, (i) => (i === 0 ? FIRE : IDLE));
    expect(of(log, 'dash')[0].ny).toBeCloseTo(Math.sin(0.3), 2);
    expect(f.kart.vy).toBeCloseTo(of(log, 'dash')[0].ny * S.dash.speed, 3);
  });
});

describe('copies and clues', () => {
  it('two copies are two full uses, each with a press of its own, and one voice', () => {
    const w = field(), f = join(w, 0, 0);
    equip(f, 'stealth');
    f.stack = { id: 99, stage: 'kept', copies: 2, full: 1, held: 0, lock: false };
    expect(isArmed(f)).toBe(false);
    // Hide, dash, and hold the key well past the end.
    const log = run(w, 100, f, (i) => (i === 0 || i >= 5 ? FIRE : IDLE));
    expect(of(log, 'copyNext')).toMatchObject([{ copies: 1, weapon: 'stealth' }]);
    expect([f.weapon, f.ammo, f.cloak]).toEqual(['stealth', 1, null]);
    log.push(...run(w, FULL + 3, f, (i) => (i === 1 ? FIRE : IDLE)));
    expect([of(log, 'fire').length, of(log, 'activate').length, of(log, 'stealthEnd').length, of(log, 'weaponEmpty').length]).toEqual([2, 1, 2, 1]);
    expect(f.weapon as WeaponId | null).toBeNull();
  });

  it('the heartbeat grows with nearness, says nothing through cover, and is silent for anyone in view', () => {
    const w = field([box(-6, 0, 0.3, 5, 3)]), me = join(w, 0, 0), f = join(w, 9, 0);
    expect(heartbeat(w, me)).toBe(0);
    hide(w, f);
    const far = heartbeat(w, me);
    f.kart.x = 4;
    expect(heartbeat(w, me)).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    f.kart.x = 11;
    expect(heartbeat(w, me)).toBe(0);
    f.kart.x = -8;
    expect(heartbeat(w, me)).toBe(0);
    expect(heartbeat(w, f)).toBe(0);
  });
});
