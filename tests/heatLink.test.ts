import { describe, expect, it } from 'vitest';
import { readDrift } from '../src/client/drift/view';
import { DriftWatch } from '../src/client/drift/watch';
import { readHeat, readQuick } from '../src/client/heat/view';
import { HeatWatch } from '../src/client/heat/watch';
import { stepBoost } from '../src/shared/boost';
import { addFighter, createWorld } from '../src/shared/combat/world';
import { createKart, NO_INPUT } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { OVERBOOST, SIM } from '../src/shared/tuning';

describe('the link between the heat rules and what is shown', () => {
  it('reports every stage of a real overboost once, and holds to the end of the lockout', () => {
    const k = Object.assign(createKart(0, 0, 0), { fuel: 1, vz: 20 }), watch = new HeatWatch(), said: string[] = [];
    let locked = 0;
    watch.step(SIM.dt, readHeat(k));
    for (let i = 0; i < 9 * SIM.tickRate; i++) {
      stepBoost(k, { ...NO_INPUT, throttle: true, boost: true }, true);
      const v = readHeat(k)!, cue = watch.step(SIM.dt, v);
      expect(v.heat).toBeGreaterThanOrEqual(0);
      expect(v.heat).toBeLessThanOrEqual(1);
      if (v.lock > 0) locked++;
      if (cue) said.push(cue.kind + ('level' in cue ? cue.level : ''));
    }
    expect(said).toEqual(['over', 'warn1', 'warn2', 'warn3', 'overheat', 'ready']);
    expect(locked / SIM.tickRate).toBeCloseTo(OVERBOOST.lockout, 1);
  });
  it('shows no free boost for a drift let go while overheated, until it really pushes', () => {
    const k = Object.assign(createKart(0, 0, 0), { vz: 20, overheat: 60, burst: 90 }), watch = new DriftWatch(), at: number[] = [];
    watch.step(SIM.dt, readDrift({ ...k, burst: 0 }, 0));
    for (let i = 0; i < 100; i++) {
      stepBoost(k, { ...NO_INPUT, throttle: true }, true);
      const v = readDrift(k, 0)!;
      if (v.burst) expect(k.overheat).toBe(0);
      if (watch.step(SIM.dt, v)?.kind === 'release') at.push(i);
    }
    expect(at).toHaveLength(1);
    expect(at[0]).toBeGreaterThanOrEqual(59);
  });
  it('marks faster recovery at low health only, and never for a knocked out kart', () => {
    const f = addFighter(createWorld(DEPOT_07, 1), { name: 'a', at: DEPOT_07.spawns[0] });
    expect(readQuick(f)).toBe(false);
    f.hp = 20;
    expect(readQuick(f)).toBe(true);
    f.alive = false;
    expect(readQuick(f)).toBe(false);
  });
});
