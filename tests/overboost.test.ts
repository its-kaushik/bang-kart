import { describe, expect, it } from 'vitest';
import { COMBAT, ticks } from '../src/shared/combat/config';
import { boostSource, heatShare, lockoutLeft } from '../src/shared/boost';
import { BAY, BELLSHOT_BAY } from '../src/shared/arenas/bellshot/layout';
import { hurt } from '../src/shared/combat/damage';
import { NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { createEvents, createKart, NO_INPUT, type KartInput, type KartState } from '../src/shared/kart';
import type { ArenaMap } from '../src/shared/map';
import { driveKart } from '../src/shared/relief';
import { SIM } from '../src/shared/tuning';
import { field, join, run as play } from './combat/helpers';

const ev = createEvents();
const GO: KartInput = { ...NO_INPUT, throttle: true };
const FIRE: KartInput = { ...GO, boost: true };
const run = (k: KartState, i: KartInput, ticks: number, map: Pick<ArenaMap, 'solids' | 'relief'> = { solids: [] }) => {
  for (let t = 0; t < ticks; t++) driveKart(k, i, map, SIM.dt, ev);
  return k;
};
/** Burning the last tick of fuel, at speed. */
const dry = (extra: Partial<KartState> = {}) => run({ ...createKart(0, 0, 0), vz: 22, fuel: 25 / 60, ...extra }, FIRE, 1);
const overheated = () => run(dry(), FIRE, 120);

describe('emergency thrust', () => {
  it('from a full tank: 4 s of fuel, 2 s of heat, 5 s of nothing', () => {
    const k = createKart(0, 0, 0);
    const seen: Record<string, number> = {};
    let last = 0;
    for (let t = 0; t < 660; t++) {
      run(k, FIRE, 1);
      seen[boostSource(k)] = (seen[boostSource(k)] ?? 0) + 1;
      expect(Math.hypot(k.vx, k.vz)).toBeLessThanOrEqual(33 + 1e-9);
      if (k.boosting === 3) expect(k.heat).toBeGreaterThan(last);
      last = k.heat;
      if (t === 299) expect(heatShare(k)).toBeCloseTo(0.5, 6);
      if (t === 359) {
        expect(k).toMatchObject({ boosting: 3, heat: 100 });
        expect(lockoutLeft(k)).toBe(5);
      }
      if (t === 658) expect(k.overheat).toBe(1);
    }
    expect(seen).toEqual({ fuel: 240, overboost: 120, none: 300 });
    expect(k).toMatchObject({ overheat: 0, boostLock: 1 });
    expect(k.heat).toBeCloseTo(0, 6);
  });

  it.each([['E', GO], ['the throttle', { ...NO_INPUT, boost: true }], ['both', NO_INPUT]] as const)('letting go of %s stops it, and pressing again does not bring it back', (_, input) => {
    const k = run(dry(), FIRE, 60);
    expect(k.heat).toBeCloseTo(50, 6);
    run(k, input, 1);
    expect(k).toMatchObject({ boosting: 0, overheat: 0 });
    run(k, FIRE, 30);
    expect(k.boosting).toBe(0);
    // Half the heat takes half of the five seconds to go.
    run(k, NO_INPUT, 118);
    expect(k.heat).toBeGreaterThan(0);
    expect(run(k, NO_INPUT, 2).heat).toBeCloseTo(0, 6);
  });

  it('needs 20 fuel and another dry tank before the next one', () => {
    for (const [fuel, again] of [[19, 0], [20, 3]]) {
      const k = run(run(dry(), FIRE, 30), GO, 1);
      k.fuel = fuel;
      while (k.fuel > 0) run(k, FIRE, 1);
      expect(run(k, FIRE, 1).boosting).toBe(again);
    }
  });

  it('left-over heat shortens the next one', () => {
    expect(run(dry({ heat: 50 }), FIRE, 61).overheat).toBeGreaterThan(0);
  });

  it('fuel that arrives in the middle is burned next, without a fresh press', () => {
    const k = run(dry(), FIRE, 30);
    k.fuel += 15;
    const { heat } = k;
    expect(run(k, FIRE, 1).boosting).toBe(1);
    expect(k.heat).toBeLessThan(heat);
    run(k, FIRE, 40);
    // 15 is too little to earn another.
    expect(k).toMatchObject({ fuel: 0, boosting: 0 });
  });

  it('never carries on through the air', () => {
    const { deck } = BAY;
    const k = { ...createKart(0, deck.halfZ - 1, 0, deck.top), vz: 33, fuel: 0, boosting: 3 };
    while (!k.air) run(k, FIRE, 1, BELLSHOT_BAY);
    while (k.air) { run(k, FIRE, 1, BELLSHOT_BAY); if (k.air) expect(k.boosting).toBe(0); }
    expect(run(k, FIRE, 5, BELLSHOT_BAY).boosting).toBe(0);
  });
});

describe('a drift boost', () => {
  it('ending on an empty tank with E held does not start it', () => {
    const k = { ...createKart(0, 0, 0), vz: 22, fuel: 0, burst: 30 };
    for (let t = 0; t < 30; t++) expect(run(k, FIRE, 1).boosting).toBe(2);
    expect(run(k, FIRE, 60)).toMatchObject({ boosting: 0, heat: 0 });
  });
  it('takes over from it, and it does not come back afterwards', () => {
    const k = run(dry(), FIRE, 30);
    k.burst = 30;
    expect(run(k, FIRE, 30).boosting).toBe(2);
    expect(run(k, FIRE, 5).boosting).toBe(0);
  });
});

describe('lockout', () => {
  it('stops both kinds of boost, however full the tank is', () => {
    const k = overheated();
    expect(k.overheat).toBe(300);
    k.fuel = 100;
    k.burst = 108;
    for (let t = 0; t < 300; t++) expect(run(k, t % 3 ? FIRE : GO, 1).boosting).toBe(0);
    expect(k).toMatchObject({ overheat: 0, burst: 0, fuel: 100 });
  });
  it('does not end in a boost by itself, only on a fresh press', () => {
    const k = overheated();
    k.fuel = 100;
    expect(run(k, FIRE, 360).boosting).toBe(0);
    run(k, GO, 1);
    expect(run(k, FIRE, 1).boosting).toBe(1);
  });
  it('still lets fuel come back from pads, and by driving', () => {
    const w = field([], [], [{ kind: 'small', x: 0, z: 20 }]);
    const a = join(w, 0, 0);
    Object.assign(a.kart, { fuel: 0, overheat: 300, heat: 100, vz: 22 });
    play(w, 100, a, { ...NO_COMBAT_INPUT, throttle: true, boost: true });
    expect(a.kart).toMatchObject({ overheat: 200, boosting: 0 });
    expect(a.kart.fuel).toBeGreaterThanOrEqual(20);
  });
  it('lasts through a knockout, and the next life starts cold', () => {
    const w = field();
    const a = join(w, 0, 0);
    Object.assign(a.kart, { heat: 100, overheat: 300, reserve: 0 });
    hurt(w, a, 99, 'rocket', 100, 0, 0);
    stepWorld(w, new Map());
    expect(a.kart.overheat).toBeGreaterThan(0);
    play(w, ticks(COMBAT.respawnDelay) + 5);
    expect(a).toMatchObject({ alive: true, kart: { heat: 0, overheat: 0, reserve: 1, fuel: 100 } });
  });
});
