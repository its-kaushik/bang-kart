import { describe, expect, it } from 'vitest';
import { readDrift, type DriftView, type Tier } from '../src/client/drift/view';
import { readPads } from '../src/client/pads/view';
import { PADS, ticks } from '../src/shared/combat/config';
import { createWorld } from '../src/shared/combat/world';
import { createKart } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { DRIFT, SIM } from '../src/shared/tuning';

describe('the link between the drift and pad rules and what is shown', () => {
  it('keeps the tier of a free boost to its end', () => {
    DRIFT.tiers.forEach(({ boost }, i) => {
      const k = createKart(0, 0, 0);
      let was: Tier = 0, last = 1.01;
      for (k.burst = Math.round(boost * SIM.tickRate); k.burst > 0; k.burst--) {
        k.boosting = 2;
        const v: DriftView = readDrift(k, was)!;
        expect(v).toMatchObject({ burst: i + 1, firing: true, sliding: false, tier: 0 });
        expect(v.left).toBeLessThan(last);
        [was, last] = [v.burst, v.left];
      }
      expect(readDrift(k, was)).toMatchObject({ burst: 0, left: 0 });
    });
  });
  it('shows a charge from the first tick to the last tier', () => {
    const k = createKart(0, 0, 0);
    const at = (s: number) => { k.drift = Math.round(s * SIM.tickRate); return readDrift(k, 0)!; };
    expect(at(0).sliding).toBe(false);
    expect(at(0.3)).toMatchObject({ sliding: true, tier: 0, toNext: 0.5 });
    DRIFT.tiers.forEach(({ charge }, i) => expect(at(charge).tier).toBe(i + 1));
    expect(at(DRIFT.tiers[2].charge).toNext).toBe(1);
  });
  it('shows every pad where it is, and ready only when the rules say so', () => {
    const w = createWorld(DEPOT_07, 1);
    expect(readPads(w)).toHaveLength(DEPOT_07.pads.length);
    expect(readPads(w).every((p) => p.charge === 1)).toBe(true);
    w.pads[0].wait = ticks(PADS[w.pads[0].kind].cooldown);
    expect(readPads(w)[0].charge).toBe(0);
    w.pads[0].wait = 1;
    expect(readPads(w)[0].charge).toBeLessThan(1);
  });
});
