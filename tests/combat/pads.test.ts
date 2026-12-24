import { describe, expect, it } from 'vitest';
import { BAY, BELLSHOT_BAY, overDeck, pastShore } from '../../src/shared/arenas/bellshot/layout';
import { circleVsBox } from '../../src/shared/collision';
import { PADS, PICKUPS } from '../../src/shared/combat/config';
import { entry, stepPads as stepPadsAt } from '../../src/shared/combat/pads';
import type { Pad, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import type { PadKind } from '../../src/shared/map';
import { MAPS } from '../../src/shared/maps';
import { HANDLING } from '../../src/shared/tuning';
import { bay, put, step } from '../bellshotHelp';
import { field, join, of, run } from './helpers';

const GO = { ...NO_COMBAT_INPUT, throttle: true };
const withPad = (kind: PadKind = 'small') => field([], [], [{ x: 0, z: 0, kind }]);
const thirsty = (w: World, x: number, z: number, yaw = 0, fuel = 10) => {
  const f = join(w, x, z, yaw);
  f.kart.fuel = fuel;
  return f;
};

describe('a pad', () => {
  it.each([['small', 30, 240], ['large', 100, 600]] as const)('%s fills 10 to %i, then is spent for exactly %i ticks', (kind, fuel, wait) => {
    const w = withPad(kind);
    const a = thirsty(w, 0, 0);
    expect(of(run(w, 1, a, NO_COMBAT_INPUT), 'padTaken')).toMatchObject([{ pad: 0, fighter: a.id, fuel: fuel - 10 }]);
    expect(a).toMatchObject({ weapon: null, kart: { fuel } });
    a.kart.x = 50;
    const back = of(run(w, wait + 60, a, NO_COMBAT_INPUT), 'padReady');
    expect(back.map((e) => e.tick)).toEqual([1 + wait]);
  });

  it('never fills past 100, and a full tank leaves it alone', () => {
    const w = withPad();
    const a = thirsty(w, 0, 0, 0, 95);
    expect(of(run(w, 1, a, NO_COMBAT_INPUT), 'padTaken')).toMatchObject([{ fuel: 5 }]);
    expect(a.kart.fuel).toBe(100);
    expect(of(run(w, 400, a, NO_COMBAT_INPUT), 'padTaken')).toEqual([]);
    expect(w.pads[0].wait).toBe(0);
  });

  it('works with a weapon in hand, and gives none', () => {
    const w = field([], [{ x: 0, z: 0 }], [{ x: 0, z: 0, kind: 'small' }]);
    const a = thirsty(w, 0, 0);
    const log = run(w, 1, a, NO_COMBAT_INPUT);
    expect([of(log, 'pickup').length, of(log, 'padTaken').length]).toEqual([1, 1]);
    const held = a.weapon;
    w.pads[0].wait = 0;
    a.kart.fuel = 10;
    expect(of(run(w, 1, a, NO_COMBAT_INPUT), 'padTaken')).toHaveLength(1);
    expect(a.weapon).toBe(held);
  });

  it.each([22, 33, 60, 400])('is never skipped at %i m/s, wherever the ticks fall', (v) => {
    for (const kind of ['small', 'large'] as const) for (let off = 0; off < 1; off += 0.1) for (const side of [0, PADS[kind].radius * 0.9]) {
      const w = withPad(kind);
      const a = thirsty(w, side, -20 - (off * v) / 60);
      const log = [];
      for (let t = 0; t < 120 && a.kart.z < 20; t++) {
        a.kart.vz = v;
        // Moved by hand, so that no speed limit applies.
        const from = new Map([[a.id, { x: a.kart.x, z: a.kart.z }]]);
        a.kart.z += v / 60;
        w.events.length = 0;
        stepPadsAt(w, from);
        log.push(...w.events);
      }
      expect(log).toHaveLength(1);
    }
  });

  it('is not for the dead, the flying or practice dummies', () => {
    for (const no of [{ alive: false, respawn: 99 }, { collects: false }]) {
      const w = withPad();
      Object.assign(thirsty(w, 0, 0), no);
      run(w, 5);
      expect(w.pads[0].wait).toBe(0);
    }
    const w = bay();
    const pad = w.pads.find((p) => !p.y)!;
    const a = put(w, pad.x, pad.z, 0, 1.5);
    Object.assign(a.kart, { air: 1, fuel: 10 });
    step(w);
    expect(pad.wait).toBe(0);
  });
});

describe('a contested pad', () => {
  const both = (w: World, ticks: number) => {
    const log: number[] = [];
    for (let t = 0; t < ticks; t++) {
      stepWorld(w, new Map(w.fighters.map((f) => [f.id, GO])));
      for (const e of w.events) if (e.type === 'padTaken') log.push(e.fighter);
    }
    return log;
  };

  it('goes to one kart, whichever way round they are listed', () => {
    for (const flip of [false, true]) {
      const w = withPad();
      const [a, b] = [thirsty(w, 0, -12), thirsty(w, 0, 12, Math.PI)];
      // Long enough that nothing trickles back by itself.
      for (const f of [a, b]) Object.assign(f.kart, { vz: f === a ? 20 : -20, boostWait: 200 });
      if (flip) w.fighters.reverse();
      expect(both(w, 60)).toEqual([a.id]);
      expect([a.kart.fuel, b.kart.fuel].map(Math.round)).toEqual([30, 10]);
    }
  });

  it('goes to whoever crossed its edge first within the tick, not to whoever ends up closer', () => {
    for (const flip of [false, true]) {
      const w = withPad();
      const r = PADS.small.radius;
      const [slow, fast] = [thirsty(w, 0, -(r + 0.02)), thirsty(w, 0, r + 0.4, Math.PI)];
      if (flip) w.fighters.reverse();
      const from = new Map([slow, fast].map((f) => [f.id, { x: f.kart.x, z: f.kart.z }]));
      slow.kart.z += 0.1;
      fast.kart.z -= 1.5;
      stepPadsAt(w, from);
      expect(w.events).toMatchObject([{ type: 'padTaken', fighter: slow.id }]);
    }
  });

  it('skips a full tank for the rival behind it', () => {
    const w = withPad();
    const full = join(w, 0, -5);
    const a = thirsty(w, 0, -9);
    for (const f of [full, a]) f.kart.vz = 20;
    expect(both(w, 60)).toEqual([a.id]);
  });
});

it('entry finds the crossing', () => {
  expect(entry(0, -3, 0, 3, 0, 0, 1)).toBeCloseTo(1 / 3, 9);
  expect(entry(0, 0.5, 0, 3, 0, 0, 1)).toBe(0);
  for (const [ax, az, bx, bz] of [[0, -3, 0, -2], [2, -3, 2, 3], [0, 2, 0, 3], [5, 5, 5, 5]]) expect(entry(ax, az, bx, bz, 0, 0, 1)).toBe(Infinity);
});

describe.each(MAPS.map((m) => [m.name, m] as const))('pads on %s', (name, map) => {
  const count = (kind: PadKind) => map.pads.filter((p) => p.kind === kind).length;
  const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const level = (a: { y?: number }, b: { y?: number }) => Math.abs((a.y ?? 0) - (b.y ?? 0)) < 1.7;

  it('has the agreed number, the same for both ends', () => {
    expect([count('small'), count('large')]).toEqual(name === 'Depot 07' ? [8, 2] : [12, 4]);
    for (const p of map.pads) expect(map.pads.some((o) => o.kind === p.kind && Math.hypot(o.x + p.x, o.z + p.z) < 1e-9 && (o.y ?? 0) === (p.y ?? 0))).toBe(true);
  });

  it('keeps them clear of starts, crates, solids and each other', () => {
    const out = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
    for (const p of map.pads) {
      const { radius } = PADS[p.kind];
      const at = JSON.stringify(p);
      for (const s of map.spawns) if (level(s, p)) expect(apart(s, p), at).toBeGreaterThan(p.kind === 'large' ? 15 : 10);
      for (const c of map.pickups) if (level(c, p)) expect(apart(c, p), at).toBeGreaterThan(radius + PICKUPS.radius + 1);
      for (const o of map.pads) if (o !== p && level(o, p)) expect(apart(o, p), at).toBeGreaterThan(8);
      const high = (p.y ?? 0) > 0;
      const solid = map.solids.filter((s) => s.kind !== 'slab' && (high ? s.height > p.y! + 0.1 : (s.base ?? 0) < 2.4));
      // The whole pad can be driven over, not just its middle.
      expect(solid.some((s) => circleVsBox(p.x, p.z, radius + HANDLING.radius * 0.5, s, out)), at).toBe(false);
      if (map === BELLSHOT_BAY) expect(pastShore(p.x, p.z), at).toBeLessThan(-radius);
      if (high) expect(overDeck(p.x, p.z) && p.y === BAY.deck.top).toBe(true);
    }
  });

  it('each works for a kart driving over it flat out, from both sides', () => {
    for (const point of map.pads) for (const way of [0, Math.PI]) {
      const w = createWorld(map);
      for (const c of w.pickups) c.wait = 1e9;
      const pad = w.pads.find((p) => p.x === point.x && p.z === point.z)!;
      const a = addFighter(w, { name: 'a', at: { x: pad.x - Math.sin(way) * 3, z: pad.z - Math.cos(way) * 3.4, yaw: way, y: pad.y } });
      Object.assign(a.kart, { fuel: 0, vz: Math.cos(way) * 33 });
      for (let t = 0; t < 20 && !pad.wait; t++) stepWorld(w, new Map([[a.id, GO]]));
      expect(pad.wait, JSON.stringify(point)).toBeGreaterThan(0);
    }
  });
});

describe('two levels of the ship', () => {
  const at = (w: World, high: boolean): Pad => w.pads.find((p) => (p.y > 0) === high && Math.abs(p.z) < 9 && Math.abs(p.x) < 19)!;
  it('a pad on the deck ignores a kart beneath it, and the other way round', () => {
    for (const high of [true, false]) {
      const w = bay();
      const pad = at(w, high);
      const wrong = put(w, pad.x, pad.z, 0, high ? 0 : BAY.deck.top);
      wrong.kart.fuel = 10;
      step(w, [], 30);
      expect(pad.wait).toBe(0);
      expect(wrong.kart.fuel).toBe(10);
      const right = put(w, pad.x, pad.z, 0, high ? BAY.deck.top : 0);
      right.kart.fuel = 10;
      step(w);
      expect(right.kart.fuel).toBe(high ? 100 : 30);
      expect(wrong.kart.fuel).toBe(10);
    }
  });
});

