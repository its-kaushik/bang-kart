import { describe, expect, it } from 'vitest';
import { COMBAT, ticks } from '../src/shared/combat/config';
import { boostSource } from '../src/shared/boost';
import { BAY, BELLSHOT_BAY } from '../src/shared/arenas/bellshot/layout';
import { hurt, push } from '../src/shared/combat/damage';
import type { CombatInput, Fighter, World } from '../src/shared/combat/types';
import { WEAPON_IDS } from '../src/shared/combat/weapons/index';
import { equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../src/shared/combat/world';
import { chargeDrift, driftProgress, driftTier, freeBoostLeft, isDrifting } from '../src/shared/drift';
import { FixedLoop } from '../src/shared/fixedLoop';
import { createEvents, createKart, forwardSpeed, type KartState } from '../src/shared/kart';
import { driveKart } from '../src/shared/relief';
import { BOOST, HANDLING, SIM } from '../src/shared/tuning';
import { box, field, join, of, run } from './combat/helpers';

const GO: CombatInput = { ...NO_COMBAT_INPUT, throttle: true };
const SLIDE: CombatInput = { ...GO, handbrake: true, steer: 1 };
const speed = (k: KartState) => Math.hypot(k.vx, k.vz);

/** A kart at speed on an open floor, sliding until it holds this many ticks of charge. */
function charged(ticks: number, at = 22) {
  const w = field();
  const a = join(w, 0, 0);
  a.kart.vz = at;
  for (let t = 0; t < 400 && a.kart.drift < ticks; t++) run(w, 1, a, SLIDE);
  expect(a.kart.drift).toBe(ticks);
  return { w, a };
}
/** Most charge ever held while driving like this. */
function best(w: World, a: Fighter, ticks: number, input: (t: number) => CombatInput) {
  let most = 0;
  let paid = 0;
  for (let t = 0; t < ticks; t++) {
    paid += of(run(w, 1, a, input(t)), 'driftBoost').length;
    most = Math.max(most, a.kart.drift);
  }
  return { most, paid };
}

describe('tiers', () => {
  it.each([
    [35, 0, 0], [36, 1, 30], [37, 1, 30],
    [71, 1, 30], [72, 2, 60], [73, 2, 60],
    [119, 2, 60], [120, 3, 108],
  ])('%i ticks of sliding earn tier %i, and exactly %i ticks of free boost', (ticks, tier, burst) => {
    const { w, a } = charged(ticks);
    expect(driftTier(a.kart)).toBe(tier);
    const log = run(w, 1, a, GO);
    expect(of(log, 'driftBoost').map((e) => [e.fighter, e.tier])).toEqual(tier ? [[a.id, tier]] : []);
    let fired = a.kart.boosting ? 1 : 0;
    for (let t = 0; t < 200; t++) {
      if (a.kart.boosting) expect(boostSource(a.kart)).toBe('drift');
      expect(of(run(w, 1, a, GO), 'driftBoost')).toEqual([]);
      if (a.kart.boosting) fired++;
    }
    expect(fired).toBe(burst);
    expect(a.kart).toMatchObject({ fuel: 100, drift: 0, burst: 0, boosting: 0 });
  });

  it('holding on past the last tier earns no more, and shows as full', () => {
    const { w, a } = charged(120);
    run(w, 5, a, SLIDE);
    expect(a.kart.drift).toBe(120);
    expect(driftProgress(a.kart)).toBe(1);
  });

  it('progress runs from 0 to 1 within each tier', () => {
    const k = createKart(0, 0, 0);
    const at = (drift: number) => driftProgress(Object.assign(k, { drift }));
    expect([0, 18, 36, 54, 72, 96, 120].map(at)).toEqual([0, 0.5, 0, 0.5, 0, 0.5, 1]);
    expect(freeBoostLeft(Object.assign(k, { burst: 90 }))).toBe(1.5);
  });

  it.each([30, 60, 144])('comes out the same at %i fps', (fps) => {
    const w = field();
    const a = join(w, 0, 0);
    a.kart.vz = 22;
    const loop = new FixedLoop();
    let t = 0;
    while (t < 300) loop.advance(1 / fps, () => { if (t < 300) { run(w, 1, a, t < 90 ? SLIDE : GO); t++; } });
    const same = field();
    const b = join(same, 0, 0);
    b.kart.vz = 22;
    run(same, 90, b, SLIDE);
    run(same, 210, b, GO);
    expect(a.kart).toEqual(b.kart);
  });

  it('starts within a quarter of a second of pressing Shift and a direction', () => {
    const w = field();
    const a = join(w, 0, 0);
    a.kart.vz = 22;
    run(w, 15, a, SLIDE);
    expect(isDrifting(a.kart)).toBe(true);
  });

  it('can be steered with taps, and through a change of direction', () => {
    for (const steer of [(t: number) => Number(t % 20 < 10), (t: number) => (t % 60 < 30 ? 1 : -1)]) {
      const w = field();
      const a = join(w, 0, 0);
      a.kart.vz = 22;
      let ticks = 0;
      while (a.kart.drift < 120 && ticks < 400) run(w, 1, a, { ...SLIDE, steer: steer(ticks++) });
      // Three seconds and a bit: crossing over from one side to the other does not count.
      expect(ticks).toBeLessThan(190);
      expect(speed(a.kart)).toBeGreaterThan(14);
    }
  });
});

describe('nothing is earned', () => {
  const cases: [string, number, (t: number) => CombatInput][] = [
    ['parked, steering', 0, (t) => ({ ...SLIDE, throttle: false, steer: t % 40 < 20 ? 1 : -1 })],
    ['spinning on the spot from a standstill', 0, () => SLIDE],
    ['turning on the spot in reverse', 0, () => ({ ...SLIDE, throttle: false, brake: true })],
    ['driving straight with Shift held', 22, () => ({ ...SLIDE, steer: 0 })],
    ['twitching the steering on a straight', 22, (t) => ({ ...SLIDE, steer: Number(t % 30 < 3) })],
    ['cornering hard without Shift', 22, () => ({ ...SLIDE, handbrake: false })],
    ['entering below 8 m/s', 7.5, () => SLIDE],
  ];
  it.each(cases)('%s', (_, at, input) => {
    const w = field();
    const a = join(w, 0, 0);
    a.kart.vz = at;
    const { most, paid } = best(w, a, 900, input);
    expect(most).toBeLessThan(36);
    expect(paid).toBe(0);
  });

  it('tapping Shift through one long bend', () => {
    const w = field();
    const a = join(w, 0, 0);
    a.kart.vz = 22;
    expect(best(w, a, 600, (t) => ({ ...SLIDE, handbrake: t % 20 < 18 })).paid).toBe(0);
  });

  it.each([0.3, 0.8, 1.4])('grinding along a wall, met at %f rad', (angle) => {
    const w = field([box(0, 300, 300, 1, 3)]);
    const a = join(w, -250, 297, Math.PI / 2 - angle);
    a.kart.vx = Math.sin(a.kart.yaw) * 22;
    a.kart.vz = Math.cos(a.kart.yaw) * 22;
    // Left is into the wall.
    expect(best(w, a, 600, () => ({ ...SLIDE, steer: -1, boost: true })).paid).toBe(0);
    expect(a.kart.drift).toBeLessThan(36);
  });

  it('every tick that counts covers ground', () => {
    const { a } = charged(36, 12);
    expect(Math.hypot(a.kart.x, a.kart.z)).toBeGreaterThan(4);
  });
});

describe('losing a drift', () => {
  /** The next release pays nothing, and the rocket stays off. */
  const unpaid = (w: World, a: Fighter) => {
    expect(of(run(w, 3, a, GO), 'driftBoost')).toEqual([]);
    expect(a.kart).toMatchObject({ burst: 0, boosting: 0 });
  };

  it('a hard hit on a wall', () => {
    const { w, a } = charged(80);
    const k = a.kart;
    const d = speed(k);
    w.arena.solids = [box(k.x + (k.vx / d) * 6, k.z + (k.vz / d) * 6, 3, 3, 3)];
    for (let t = 0; t < 60 && a.contact.impact < 4; t++) run(w, 1, a, SLIDE);
    expect(a.contact.impact).toBeGreaterThan(4);
    expect(k.drift).toBe(0);
    unpaid(w, a);
  });

  it('a single light touch only pauses it', () => {
    const { a } = charged(80);
    const before = a.kart.drift;
    chargeDrift(a.kart, SLIDE, { ...createEvents(), impact: 1.5 });
    expect(a.kart.drift).toBe(before);
    chargeDrift(a.kart, SLIDE, createEvents());
    expect(a.kart.drift).toBe(before + 1);
  });

  it('a hard bump from another kart, and a shove', () => {
    const { w, a } = charged(80);
    const b = join(w, a.kart.x + 1.9, a.kart.z);
    b.kart.vx = -25;
    run(w, 1, a, SLIDE);
    expect(a.kart.drift).toBe(0);
    const other = charged(80).a;
    push(other, 1, 0, 3);
    expect(other.kart.drift).toBe(80);
    push(other, 1, 0, 12);
    expect(other.kart.drift).toBe(0);
  });

  it('driving off the deck, but not one tick without contact', () => {
    const ev = createEvents();
    const k = { ...createKart(0, 0, 0, BAY.deck.top), vz: 14, vx: 9, drift: 80 };
    chargeDrift({ ...k, air: 1 }, SLIDE, ev);
    const hop = { ...k, air: 1, steer: 1 };
    chargeDrift(hop, SLIDE, ev);
    expect(hop.drift).toBe(80);
    chargeDrift(Object.assign(hop, { air: 0 }), SLIDE, ev);
    expect(hop.drift).toBe(81);
    while (!k.air) driveKart(k, SLIDE, BELLSHOT_BAY, SIM.dt, ev);
    let held = 0;
    for (; k.drift && held < 60; held++) driveKart(k, SLIDE, BELLSHOT_BAY, SIM.dt, ev);
    expect(held).toBeLessThanOrEqual(7);
    expect(k.air).toBe(1);
  });

  it('straightening up and holding Shift for later', () => {
    const { w, a } = charged(120);
    run(w, 120, a, { ...SLIDE, steer: 0 });
    expect(a.kart.drift).toBe(0);
    unpaid(w, a);
  });

  it('a knockout, a respawn and a reset', () => {
    const { w, a } = charged(120);
    hurt(w, a, 99, 'rocket', 100, 0, 0);
    run(w, 1, a, SLIDE);
    expect(a).toMatchObject({ alive: false, kart: { drift: 0, burst: 0 } });
    run(w, ticks(COMBAT.respawnDelay) + 1, a, SLIDE);
    expect(a.alive).toBe(true);
    unpaid(w, a);
    const again = charged(120);
    run(again.w, 5, again.a, GO);
    expect(again.a.kart.burst).toBeGreaterThan(0);
    spawnFighter(again.w, again.a, { x: 0, z: 0, yaw: 0 });
    unpaid(again.w, again.a);
  });

  it('keys taken away by a menu, a blur or a lost line', () => {
    const { w, a } = charged(120);
    expect(of(run(w, 1, a, { ...NO_COMBAT_INPUT, dropped: true }), 'driftBoost')).toEqual([]);
    unpaid(w, a);
  });
});

describe('with the tank', () => {
  const HELD = { ...GO, boost: true };
  it('works on an empty tank, and leaves it empty', () => {
    const { w, a } = charged(72);
    a.kart.fuel = 0;
    run(w, 60, a, HELD);
    expect(a.kart).toMatchObject({ boosting: 2, fuel: 0 });
    run(w, 1, a, HELD);
    expect(a.kart).toMatchObject({ boosting: 0, fuel: 0 });
  });

  it('holding E through it spends nothing until it ends, then carries on without a gap', () => {
    const { w, a } = charged(72);
    const sources: number[] = [];
    for (let t = 0; t < 90; t++) {
      run(w, 1, a, HELD);
      sources.push(a.kart.boosting);
      if (t < 60) expect(a.kart.fuel).toBe(100);
    }
    expect(sources).toEqual([...Array(60).fill(2), ...Array(30).fill(1)]);
    expect(a.kart.fuel).toBeCloseTo(100 - 30 * BOOST.burn / 60, 6);
  });

  it('both together are no faster than one', () => {
    const top = (boost: boolean) => {
      const { w, a } = charged(120);
      let most = 0;
      for (let t = 0; t < 300; t++) {
        run(w, 1, a, { ...GO, boost });
        most = Math.max(most, forwardSpeed(a.kart));
      }
      return most;
    };
    for (const most of [top(false), top(true)]) expect(most).toBeLessThanOrEqual(BOOST.topSpeed + 1e-9);
    expect(top(false)).toBeGreaterThan(BOOST.topSpeed - 2);
  });

  it('a boost cannot earn the next one while it runs, and cannot be saved by lifting off', () => {
    const { w, a } = charged(120);
    run(w, 1, a, GO);
    for (let t = 0; t < 60; t++) {
      run(w, 1, a, SLIDE);
      expect(a.kart.drift).toBe(0);
    }
    const saved = charged(36);
    run(saved.w, 1, saved.a, NO_COMBAT_INPUT);
    expect(saved.a.kart.boosting).toBe(0);
    run(saved.w, 40, saved.a, NO_COMBAT_INPUT);
    run(saved.w, 1, saved.a, GO);
    expect(saved.a.kart.boosting).toBe(0);
  });

  it('eases back to normal speed afterwards', () => {
    const { w, a } = charged(120);
    run(w, 108, a, GO);
    let last = speed(a.kart);
    for (let t = 0; t < 90; t++) {
      run(w, 1, a, GO);
      expect(last - speed(a.kart)).toBeLessThan(0.4);
      last = speed(a.kart);
    }
    expect(last).toBeCloseTo(HANDLING.topSpeed, 1);
  });
});

it('a fight carries on identically from a copy taken mid-drift and mid-boost', () => {
  for (const release of [false, true]) {
    const { w, a } = charged(100);
    if (release) run(w, 10, a, GO);
    const copy = structuredClone(w);
    for (let t = 0; t < 60; t++) for (const world of [w, copy]) stepWorld(world, new Map([[a.id, t < 30 && !release ? SLIDE : GO]]));
    expect(copy.fighters[0].kart).toEqual(w.fighters[0].kart);
  }
});

// Holding fire only aims an airstrike. See airstrike.test.ts. Utha takes its own kart off the ground, which ends a drift.
it.each(WEAPON_IDS.filter((id) => id !== 'airstrike' && id !== 'utha').map((id) => [id]))('%s fires on the same ticks in a drift and a free boost as in plain driving, and spoils neither', (id) => {
  const shoot = (slide: boolean) => {
    const w = field();
    const a = join(w, 0, 0);
    a.kart.vz = 22;
    equip(a, id);
    const log = run(w, 170, a, (t) => ({ ...(slide && t < 100 ? SLIDE : GO), fire: (t >= 40 && t < 60) || (t >= 110 && t < 130) }));
    return { a, log, uses: log.filter((e) => ['fire', 'shot', 'activate', 'flameStart', 'flameStop'].includes(e.type)).map((e) => [e.type, e.tick]) };
  };
  const [plain, slid] = [shoot(false), shoot(true)];
  expect(slid.uses.length).toBeGreaterThan(0);
  expect(slid.uses).toEqual(plain.uses);
  expect(of(slid.log, 'driftBoost')).toMatchObject([{ tier: 2 }]);
  expect(slid.a.kart.fuel).toBe(100);
});

describe('Utha, which the test above leaves out', () => {
  /** Called on tick 40 of the same drive, and again as a slam on tick 80. */
  const drive = (slide: boolean) => {
    const w = field(), a = join(w, 0, 0);
    a.kart.vz = 22;
    equip(a, 'utha');
    const log = run(w, 170, a, (t) => ({ ...(slide && t < 100 ? SLIDE : GO), fire: (t >= 40 && t < 50) || (t >= 80 && t < 90) }));
    return { a, log, uses: log.filter((e) => ['fire', 'activate', 'slamLock'].includes(e.type)).map((e) => [e.type, e.tick]) };
  };

  it('is called and slams on the same ticks out of a drift, which ends unpaid and costs nothing', () => {
    const [plain, slid] = [drive(false), drive(true)];
    expect(plain.uses.map(([type]) => type).sort()).toEqual(['activate', 'fire', 'slamLock']);
    expect(slid.uses).toEqual(plain.uses);
    expect(of(slid.log, 'slamImpact')).toHaveLength(1);
    expect(of(slid.log, 'driftBoost')).toHaveLength(0);
    expect(slid.a.kart.fuel).toBe(100);
  });

  it('leaves a free boost its own clock, pays no second one, and a slam ends it', () => {
    const { w, a } = charged(100);
    const log = run(w, 2, a, GO);
    expect(of(log, 'driftBoost')).toHaveLength(1);
    equip(a, 'utha');
    a.fireHeld = false;
    const left = a.kart.burst;
    log.push(...run(w, 1, a, { ...GO, fire: true }));
    expect([a.kart.air > 0, a.kart.burst]).toEqual([true, left - 1]);
    log.push(...run(w, 10, a, GO));
    // In the air it has nothing to push with, and its clock goes on.
    expect([a.kart.burst, a.kart.boosting]).toEqual([left - 11, 0]);
    log.push(...run(w, 1, a, { ...GO, fire: true }));
    expect(of(log, 'slamLock')).toHaveLength(1);
    expect(a.kart.burst).toBe(0);
    log.push(...run(w, 60, a, GO));
    expect(of(log, 'driftBoost')).toHaveLength(1);
    expect(a.kart.fuel).toBe(100);
  });
});
