import { describe, expect, it } from 'vitest';
import { COMBAT, ticks } from '../src/shared/combat/config';
import { boostPower, fuelShare } from '../src/shared/boost';
import { BAY, BELLSHOT_BAY, deckHeight, overDeck, pastShore } from '../src/shared/arenas/bellshot/layout';
import { hurt } from '../src/shared/combat/damage';
import { NO_COMBAT_INPUT, spawnFighter } from '../src/shared/combat/world';
import { FixedLoop } from '../src/shared/fixedLoop';
import { createEvents, createKart, forwardSpeed, NO_INPUT, type KartInput, type KartState } from '../src/shared/kart';
import { DEPOT_07, type ArenaMap } from '../src/shared/map';
import { driveKart } from '../src/shared/relief';
import { BOOST, HANDLING, SIM } from '../src/shared/tuning';
import { box, field, join, run as play } from './combat/helpers';

const ev = createEvents();
const OPEN = { solids: [] };
const GO: KartInput = { ...NO_INPUT, throttle: true };
const FIRE: KartInput = { ...GO, boost: true };
const run = (k: KartState, i: KartInput, ticks: number, map: Pick<ArenaMap, 'solids' | 'relief'> = OPEN) => {
  for (let t = 0; t < ticks; t++) driveKart(k, i, map, SIM.dt, ev);
  return k;
};
const speed = (k: KartState) => Math.hypot(k.vx, k.vz);

describe('fuel', () => {
  it.each([30, 60, 120])('at %i fps, 2 s leaves half a tank and 4 s leaves none', (fps) => {
    const k = createKart(0, 0, 0);
    const loop = new FixedLoop();
    let ticks = 0;
    const until = (n: number) => { while (ticks < n) loop.advance(1 / fps, () => { if (ticks < n) { run(k, FIRE, 1); ticks++; } }); };
    until(120);
    expect(k.fuel).toBeCloseTo(50, 6);
    expect(fuelShare(k)).toBeCloseTo(0.5, 6);
    until(239);
    expect(k).toMatchObject({ boosting: 1 });
    expect(k.fuel).toBeGreaterThan(0);
    until(240);
    expect(k.fuel).toBe(0);
    // Held on, it runs into two seconds of emergency thrust. See overboost.test.ts.
    until(360);
    expect(boostPower(k)).toBe(1);
    until(361);
    expect(boostPower(k)).toBe(0);
  });

  it('is spent only on ticks that fire, however the key is tapped', () => {
    const k = createKart(0, 0, 0);
    let fired = 0;
    for (let t = 0; t < 150; t++) {
      run(k, t % 3 ? GO : FIRE, 1);
      fired += k.boosting;
    }
    expect(fired).toBe(50);
    expect(k.fuel).toBeCloseTo(100 - fired * BOOST.burn / SIM.tickRate, 6);
  });

  it('comes back after 2 s without firing, at 5 a second, up to a full tank', () => {
    const k = run(createKart(0, 0, 0), FIRE, 120);
    run(k, GO, 120);
    expect(k.fuel).toBeCloseTo(50, 6);
    run(k, GO, 60);
    expect(k.fuel).toBeCloseTo(55, 6);
    run(k, GO, 60 * 20);
    expect(k.fuel).toBe(100);
  });

  it('does not come back while parked or in the air', () => {
    const parked = { ...createKart(0, 0, 0), fuel: 40 };
    expect(run(parked, NO_INPUT, 600).fuel).toBe(40);
    const flying = { ...createKart(0, 0, 0, 900), air: 1, vx: 10, fuel: 40, boostWait: 30 };
    expect(run(flying, GO, 300, BELLSHOT_BAY)).toMatchObject({ fuel: 40, boosting: 0, boostWait: 30 });
  });

  it('an empty tank needs a fresh press, so it never stutters', () => {
    const k = { ...createKart(0, 0, 0), fuel: 0 };
    for (let t = 0; t < 600; t++) expect(run(k, FIRE, 1).boosting).toBe(0);
    expect(k.fuel).toBeGreaterThan(10);
    run(k, GO, 1);
    expect(run(k, FIRE, 1).boosting).toBe(1);
  });
});

describe('thrust', () => {
  it('ramps to 33 m/s and holds it, then eases back to 22', () => {
    const k = run(createKart(0, 0, 0), GO, 180);
    expect(speed(k)).toBeCloseTo(22, 3);
    let last = speed(k);
    for (let t = 0; t < 90; t++) {
      run(k, FIRE, 1);
      expect(speed(k) - last).toBeLessThan(BOOST.accelAtRest * SIM.dt);
      expect(speed(k)).toBeGreaterThanOrEqual(last - 1e-9);
      last = speed(k);
    }
    expect(speed(k)).toBeCloseTo(33, 3);
    const { fuel } = k;
    for (let t = 0; t < 60; t++) {
      run(k, GO, 1);
      expect(k.boosting).toBe(0);
      expect(last - speed(k)).toBeLessThan(0.4);
      last = speed(k);
    }
    expect(k.fuel).toBe(fuel);
    expect(speed(k)).toBeCloseTo(22, 3);
    expect(speed(run(k, GO, 300))).toBeCloseTo(22, 3);
  });

  it.each([
    ['without the throttle', { ...NO_INPUT, boost: true }, 10],
    ['while braking', { ...FIRE, brake: true }, 10],
    ['while rolling backwards', FIRE, -5],
  ] as const)('never fires %s', (_, input, vz) => {
    const k = { ...createKart(0, 0, 0), vz };
    expect(run(k, input, 1)).toMatchObject({ boosting: 0, fuel: 100 });
  });

  it('leaves 90% of the steering', () => {
    const turn = (i: KartInput) => {
      const k = { ...createKart(0, 0, 0), vz: 22 };
      return Math.abs(run(k, { ...i, steer: 1 }, 30).yawRate);
    };
    expect(turn(FIRE) / turn(GO)).toBeCloseTo(0.9, 1);
  });

  it('keeps its speed off the deck with E let go, without firing or slowing down in the air', () => {
    const { deck } = BAY;
    const k = { ...createKart(0, deck.halfZ - 1, 0, deck.top), vz: 33, boostWait: 120 };
    run(k, FIRE, 1, BELLSHOT_BAY);
    while (!k.air) run(k, FIRE, 1, BELLSHOT_BAY);
    run(k, GO, 1, BELLSHOT_BAY);
    const [fuel, before] = [k.fuel, speed(k)];
    expect(before).toBeGreaterThan(30);
    let flown = 0;
    while (k.air) { run(k, GO, 1, BELLSHOT_BAY); if (k.air) { flown++; expect(k).toMatchObject({ boosting: 0, fuel }); } }
    expect(flown).toBeGreaterThan(20);
    expect(speed(k)).toBeCloseTo(before, 3);
    expect(run(k, FIRE, 1, BELLSHOT_BAY).boosting).toBe(1);
  });

  it('climbs both ramps of the ship at full speed without falling through', () => {
    for (const side of [-1, 1]) {
      const k = { ...createKart(side * (BAY.deck.toe + 3), 0, -side * Math.PI / 2), vx: -side * 33 };
      for (let t = 0; t < 240; t++) {
        k.fuel = 100;
        run(k, FIRE, 1, BELLSHOT_BAY);
        if (overDeck(k.x, k.z)) expect(k.y).toBeCloseTo(deckHeight(k.x), 6);
      }
      expect(k.x * side).toBeLessThan(-BAY.deck.toe);
    }
  });
});

describe('walls and other karts', () => {
  it.each([DEPOT_07, BELLSHOT_BAY])('stays inside $name with an endless boost, driven at random', (map) => {
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const at = map.spawns[0];
    const k = createKart(at.x, at.z, at.yaw, at.y);
    let fastest = 0;
    for (let i = 0; i < 1500; i++) {
      const reverse = rand() < 0.15;
      const input = { throttle: !reverse, brake: reverse, steer: Math.floor(rand() * 3) - 1, handbrake: rand() < 0.15, boost: true };
      for (let t = 0; t < 24; t++) {
        k.fuel = 100;
        run(k, input, 1, map);
        fastest = Math.max(fastest, forwardSpeed(k));
        if (map === DEPOT_07) expect(Math.abs(k.x) < map.halfX && Math.abs(k.z) < map.halfZ).toBe(true);
        else expect(pastShore(k.x, k.z)).toBeLessThan(0);
      }
    }
    expect(fastest).toBeGreaterThan(28);
    expect(fastest).toBeLessThan(33.7);
  });

  it('hitting a wall and pushing on is one burst, not a flicker', () => {
    const k = createKart(0, 0, 0);
    const wall = { solids: [box(0, 40, 50, 1, 3)] };
    let starts = 0;
    let was = 0;
    for (let t = 0; t < 230; t++) {
      run(k, FIRE, 1, wall);
      if (k.boosting && !was) starts++;
      was = k.boosting;
    }
    expect(k.z).toBeLessThan(38);
    expect(starts).toBe(1);
    expect(was).toBe(1);
  });

  it('bumping a kart costs no fuel beyond the ticks fired, pays for the ram, and hurts nobody', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 12)];
    play(w, 120, a, { ...NO_COMBAT_INPUT, throttle: true, boost: true });
    expect(b.kart.z).toBeGreaterThan(13);
    expect([a.hp, b.hp]).toEqual([100, 100]);
    expect(a.kart.fuel).toBeCloseTo(50 + 15, 6);
    expect(b.kart.fuel).toBe(100);
  });
});

describe('a new life', () => {
  const HELD = { ...NO_COMBAT_INPUT, throttle: true, boost: true };
  it('a knockout stops the rocket at once, and the respawn has a full tank that waits for a fresh press', () => {
    const w = field();
    const a = join(w, 0, 0);
    play(w, 60, a, HELD);
    expect(a.kart.boosting).toBe(1);
    hurt(w, a, 99, 'rocket', 100, 0, 0);
    play(w, 1, a, HELD);
    expect(a).toMatchObject({ alive: false, kart: { boosting: 0 } });
    play(w, ticks(COMBAT.respawnDelay) + 1, a, HELD);
    expect(a.alive).toBe(true);
    play(w, 30, a, HELD);
    expect(a.kart).toMatchObject({ fuel: 100, boosting: 0 });
    play(w, 1, a, NO_COMBAT_INPUT);
    play(w, 1, a, HELD);
    expect(a.kart.boosting).toBe(1);
  });
  it('a reset in practice does the same', () => {
    const w = field();
    const a = join(w, 0, 0);
    play(w, 90, a, HELD);
    spawnFighter(w, a, { x: 0, z: 0, yaw: 0 });
    play(w, 10, a, HELD);
    expect(a.kart).toMatchObject({ fuel: 100, boosting: 0 });
  });
  it('never touching boost leaves the tank and the top speed alone', () => {
    const k = run(createKart(0, 0, 0), GO, 600);
    expect(k).toMatchObject({ fuel: 100, boosting: 0, boostWait: 0, boostLock: 0 });
    expect(speed(k)).toBeLessThanOrEqual(HANDLING.topSpeed + 1e-9);
    expect(forwardSpeed(k)).toBeCloseTo(22, 3);
  });
});
