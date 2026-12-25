import { describe, expect, it } from 'vitest';
import { BAY } from '../src/shared/arenas/bellshot/layout';
import { circleVsBox } from '../src/shared/collision';
import { canJump, flipOf } from '../src/shared/jump';
import { createEvents, createKart, forwardSpeed, NO_INPUT, type KartInput, type KartState } from '../src/shared/kart';
import { DEPOT_07, roofOf, type ArenaMap, type Solid } from '../src/shared/map';
import { findMap } from '../src/shared/maps';
import { driveKart, groundBelow, RELIEF } from '../src/shared/relief';
import { BOOST, FLIP, HANDLING, JUMP, SIM } from '../src/shared/tuning';

const ev = createEvents();
const OPEN: Pick<ArenaMap, 'solids'> = { solids: [] };
const BAY_MAP = findMap('bellshot-bay');
const D = BAY.deck;
const GO: KartInput = { ...NO_INPUT, throttle: true };
const Q: KartInput = { ...NO_INPUT, jump: true };
type Map = Parameters<typeof driveKart>[2];
const tick = (k: KartState, i: KartInput = NO_INPUT, map: Map = OPEN) => driveKart(k, i, map, SIM.dt, ev);
/** Runs until the wheels are down, and returns the highest point and the ticks it took. */
function fall(k: KartState, map: Map = OPEN, input: KartInput = NO_INPUT, look?: () => void) {
  let [top, ticks] = [k.y, 0];
  while (k.air && ticks++ < 600) {
    tick(k, input, map);
    top = Math.max(top, k.y);
    look?.();
  }
  return { top, ticks, speed: ev.landed };
}
const block = (over: Partial<Solid>): Solid => ({ kind: 'container', x: 0, z: 0, yaw: 0, hx: 1.22, hz: 6.1, height: 2.6, ...over });

describe('the first jump', () => {
  it('rises 1.5 m from rest and comes back to the floor, without fuel', () => {
    const k = createKart(0, 0, 0);
    tick(k, Q);
    expect([k.air, ev.leap]).toEqual([1, 1]);
    const { top, ticks, speed } = fall(k);
    expect(top).toBeGreaterThan(1.45);
    expect(top).toBeLessThan(1.55);
    expect(ticks / SIM.tickRate).toBeCloseTo(0.73, 1);
    expect(speed).toBeCloseTo(JUMP.speed, 0);
    expect(k).toMatchObject({ x: 0, z: 0, y: 0, vy: 0, air: 0, airActions: 1, fuel: BOOST.tank });
  });

  it.each([['driving', 22, GO], ['boosted', 33, { ...GO, boost: true }], ['reversing', -8, { ...NO_INPUT, brake: true }], ['coasting', 5, NO_INPUT]] as const)('keeps its speed when %s', (_, speed, input) => {
    const k = createKart(0, 0, 0.7);
    Object.assign(k, { vx: Math.sin(0.7) * speed, vz: Math.cos(0.7) * speed, boosting: Number(speed > 22), boostWait: speed > 22 ? 120 : 0 });
    // E pushes in the air too, so it is let go here. See flight.test.ts.
    tick(k, { ...input, throttle: false, brake: false, boost: false, jump: true });
    const { fuel } = k;
    fall(k, OPEN, { ...input, boost: false, brake: false }, () => { if (k.air) expect(forwardSpeed(k)).toBeCloseTo(speed, 6); });
    expect(k.fuel).toBeCloseTo(fuel, 6);
  });

  it('happens once however long Q is held, and again only on a fresh press after the cooldown', () => {
    const k = createKart(0, 0, 0);
    let leaps = 0;
    for (let t = 0; t < 300; t++) { tick(k, Q); leaps += Number(ev.leap > 0); }
    expect(leaps).toBe(1);
    tick(k);
    tick(k, Q);
    fall(k);
    let waited = 0;
    for (; !canJump(k); waited++) { tick(k, waited % 2 ? NO_INPUT : Q); expect(k.air).toBe(0); }
    expect(waited).toBe(JUMP.cooldown * SIM.tickRate);
    tick(k);
    tick(k, Q);
    expect(k.air).toBe(1);
  });

  it('throws away a drift, and stops the rocket until the wheels are down when E is let go', () => {
    const k = createKart(0, 0, 0);
    Object.assign(k, { vz: 20, drift: 130, heat: 40 });
    tick(k, { ...GO, jump: true });
    expect(k).toMatchObject({ drift: 0, burst: 0, boosting: 0, air: 1 });
    const { heat } = k;
    fall(k, OPEN, { ...GO, jump: true }, () => { if (k.air) expect(k).toMatchObject({ boosting: 0, fuel: 100 }); });
    expect(k.heat).toBeLessThan(heat);
    tick(k, { ...GO, boost: true });
    expect(k.boosting).toBe(1);
  });

  it('ends emergency thrust for good, and does not touch a lockout', () => {
    const k = createKart(0, 0, 0);
    Object.assign(k, { vz: 25, fuel: 0, boosting: 3, reserve: 0, heat: 50 });
    tick(k, { ...GO, boost: true, jump: true });
    fall(k, OPEN, { ...GO, boost: true });
    for (let t = 0; t < 30; t++) { tick(k, { ...GO, boost: true }); expect(k.boosting).toBe(0); }
    k.overheat = 200;
    tick(k, { ...GO, jump: true });
    fall(k, OPEN, GO);
    expect(k.overheat).toBeGreaterThan(140);
    expect(k.overheat).toBeLessThan(160);
  });
});

describe('the one action in the air', () => {
  const airborne = (over: Partial<KartState> = {}) => {
    const k = Object.assign(createKart(0, 0, 0), over);
    tick(k, Q);
    for (let t = 0; t < 20; t++) tick(k);
    return k;
  };

  it('is a second jump without a direction, and there is no third', () => {
    const k = airborne({ vz: 12 });
    tick(k, Q);
    expect([ev.leap, k.airActions, k.flip]).toEqual([2, 0, 0]);
    let top = 0;
    for (let t = 0; k.air; t++) {
      tick(k, t % 2 ? Q : NO_INPUT);
      expect(ev.leap).toBe(0);
      top = Math.max(top, k.y);
      if (k.air) expect(k.vz).toBeCloseTo(12, 6);
    }
    expect(top).toBeGreaterThan(2.8);
    expect(top).toBeLessThan(3);
  });

  it.each([
    ['front', { throttle: true }, [0, 1]], ['back', { brake: true }, [0, -1]],
    ['left', { steer: -1 }, [1, 0]], ['right', { steer: 1 }, [-1, 0]],
  ] as const)('is a %s flip with its key, once round, in its own direction', (kind, keys, [dx, dz]) => {
    const k = airborne();
    tick(k, { ...Q, ...keys });
    expect(flipOf(k, 500)).toMatchObject({ kind, duration: FLIP.seconds });
    expect([k.vx, k.vz].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([dx * FLIP.push, dz * FLIP.push]);
    const seen: number[] = [];
    for (let t = 1; k.flip; t++) {
      const f = flipOf(k, 500 + t)!;
      seen.push(f.progress);
      tick(k);
    }
    expect(k.air).toBe(1);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen).toHaveLength(Math.round(FLIP.seconds * SIM.tickRate) - 1);
    // No change of aim.
    expect(k.yaw).toBe(0);
    tick(k, Q);
    expect(ev.leap).toBe(0);
  });

  it('gives a whole turn even when started just above the floor', () => {
    const k = createKart(0, 0, 0);
    tick(k, Q);
    while (k.vy > 0 || k.y > 0.4) tick(k);
    tick(k, { ...Q, steer: 1 });
    while (k.flip) { tick(k); if (k.flip) expect(k.air).toBe(1); }
  });

  it('never speeds a kart up past the limit, and never slows a boosted one', () => {
    for (const [from, to] of [[22, FLIP.topSpeed], [33, 33], [10, 16]]) {
      const k = airborne({ vz: from });
      tick(k, { ...Q, throttle: true });
      expect(Math.hypot(k.vx, k.vz)).toBeCloseTo(to, 6);
    }
    // Hopping and flipping for ever gains nothing more.
    const k = createKart(0, 0, 0);
    let fastest = 0;
    for (let t = 0; t < 1800; t++) { tick(k, { ...GO, jump: t % 9 === 0 }); fastest = Math.max(fastest, Math.hypot(k.vx, k.vz)); }
    expect(fastest).toBeLessThanOrEqual(FLIP.topSpeed + 1e-6);
  });

  it('eases back to normal speed after a fast landing', () => {
    const k = airborne({ vz: 22 });
    tick(k, { ...Q, throttle: true });
    fall(k, OPEN, GO);
    const speeds = Array.from({ length: 40 }, () => { tick(k, GO); return forwardSpeed(k); });
    expect(speeds[0]).toBeGreaterThan(25);
    speeds.forEach((s, i) => { if (i) expect(speeds[i - 1] - s).toBeLessThan(0.5); });
    expect(speeds.at(-1)).toBeLessThanOrEqual(22 + 1e-6);
  });

  it('settles diagonals by the newest key, then always the same way', () => {
    const way = (before: Partial<KartInput>, press: Partial<KartInput>) => {
      const k = airborne();
      tick(k, { ...NO_INPUT, ...before });
      tick(k, { ...NO_INPUT, ...before, ...press, jump: true });
      return flipOf(k, 0)?.kind;
    };
    expect(way({ throttle: true }, { steer: 1 })).toBe('right');
    expect(way({ steer: -1 }, { throttle: true })).toBe('front');
    expect(way({}, { throttle: true, steer: -1 })).toBe('left');
    expect(way({}, { throttle: true, brake: true })).toBe('back');
    expect(way({ throttle: true }, {})).toBe('front');
  });

  it('W held from driving is a plain double jump, and only a fresh press in the air is a front flip', () => {
    const WINDOW = FLIP.forwardWindow * SIM.tickRate;
    /** Q on tick 0 and again on 20. W is down on the ticks `w` says. */
    const second = (w: (t: number) => boolean, more: Partial<KartInput> = {}) => {
      const k = createKart(0, 0, 0);
      for (let t = -10; t <= 20; t++) tick(k, { ...NO_INPUT, ...more, throttle: w(t), jump: t === 0 || t === 20 });
      expect(k.airActions).toBe(0);
      return flipOf(k, 0)?.kind ?? 'none';
    };
    expect(second(() => true)).toBe('none');
    // Pressed with the first Q or just before is still driving.
    expect(second((t) => t >= 0)).toBe('none');
    expect(second((t) => t >= 20)).toBe('front');
    expect(second((t) => t > 20 - WINDOW)).toBe('front');
    expect(second((t) => t >= 20 - WINDOW)).toBe('none');
    // Let go and pressed again, or only tapped.
    expect(second((t) => t < 5 || t >= 15)).toBe('front');
    expect(second((t) => t >= 14 && t < 17)).toBe('front');
    for (const [keys, kind] of [[{ steer: -1 }, 'left'], [{ steer: 1 }, 'right'], [{ brake: true }, 'back']] as const) expect(second(() => true, keys)).toBe(kind);
  });

  it('W held off a ledge or through lost controls is not a fresh press', () => {
    for (const lost of [false, true]) {
      const k = createKart(0, 0, 0, 5);
      for (let t = 0; t < 8; t++) tick(k, GO);
      expect(k.air).toBe(1);
      if (lost) tick(k, { ...NO_INPUT, dropped: true });
      tick(k, GO);
      tick(k, { ...GO, jump: true });
      expect([ev.leap, k.flip]).toEqual([2, 0]);
    }
  });

  it('ignores keys that were taken away until they are pressed again', () => {
    const k = airborne();
    tick(k, { ...NO_INPUT, dropped: true });
    tick(k, Q);
    expect(ev.leap).toBe(0);
    tick(k);
    tick(k, Q);
    expect(ev.leap).toBe(2);
  });
});

describe('what a kart lands on', () => {
  it('stands on a low container, drives off the end, and has one action on the way down', () => {
    const map = { solids: [block({})] };
    const k = createKart(0, -5, 0, 3.2);
    k.air = 1;
    k.airActions = 0;
    fall(k, map);
    expect(k).toMatchObject({ y: 2.6, airActions: 1 });
    for (let t = 0; t < 200 && !k.air; t++) tick(k, GO, map);
    expect(k.z).toBeGreaterThan(6.1);
    expect(k.airActions).toBe(1);
    tick(k, Q, map);
    expect(ev.leap).toBe(2);
    fall(k, map);
    expect(k.y).toBe(0);
  });

  it('can jump up onto one with both jumps at a run, but not with one', () => {
    for (const both of [false, true]) {
      const map = { solids: [block({ hx: 6 })] };
      const k = createKart(0, -22, 0);
      k.vz = 22;
      let high = 0;
      for (let t = 0; t < 90; t++) { tick(k, { ...NO_INPUT, jump: t === 0 || (both && t === 20) }, map); if (!k.air) high = Math.max(high, k.y); }
      expect(high).toBe(both ? 2.6 : 0);
    }
  });

  it('slides off barriers, crates and reefs without getting its jump back', () => {
    for (const s of [block({ kind: 'barrier', hx: 1.6, hz: 0.32, height: 0.9 }), block({ kind: 'crate', hx: 0.9, hz: 0.9, height: 1.5 })]) {
      const map = { solids: [s] };
      const k = createKart(0.05, 0.05, 0.4, s.height + 1);
      Object.assign(k, { air: 1, airActions: 0 });
      const { ticks } = fall(k, map, NO_INPUT, () => { if (k.air) expect(k.airActions).toBe(0); });
      expect(ticks).toBeLessThan(90);
      expect(k.y).toBe(0);
    }
    const reef = BAY_MAP.domes!.at(-1)!;
    const k = createKart(reef.x + 0.1, reef.z, 0, reef.height + 1);
    Object.assign(k, { air: 1, airActions: 0 });
    fall(k, BAY_MAP);
    expect(k.y).toBe(0);
    expect(BAY_MAP.solids.some((s) => meets(k, s))).toBe(false);
  });

  it('gets no jump back from a wall', () => {
    const map = { solids: [block({ kind: 'wall', hx: 10, hz: 0.5, height: 1 })] };
    const k = createKart(0, -4, 0);
    k.vz = 20;
    tick(k, Q, map);
    tick(k, NO_INPUT, map);
    tick(k, Q, map);
    let hit = 0;
    fall(k, map, NO_INPUT, () => { hit = Math.max(hit, ev.impact); if (k.air) expect(k.airActions).toBe(0); });
    expect(hit).toBeGreaterThan(10);
    expect(k.z).toBeLessThan(-1.5);
  });

  it('tells a shadow what is underneath', () => {
    const c = DEPOT_07.solids.find((s) => roofOf(s) === 'land')!;
    expect(groundBelow(DEPOT_07, c.x, 5, c.z)).toBe(2.6);
    expect(groundBelow(DEPOT_07, c.x, 1, c.z)).toBe(0);
    expect(groundBelow(BAY_MAP, 0, D.top + 1, 0)).toBeCloseTo(D.top, 9);
    expect(groundBelow(BAY_MAP, 0, 2, 0)).toBe(0);
  });
});

const touch = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
/** Really inside a solid at its height, by more than an edge being eased out of. */
const meets = (k: KartState, s: Solid) =>
  s.kind !== 'slab' && (s.base === undefined || k.y + RELIEF.clearance > s.base + 0.02) && (k.y < s.height - 0.11)
  && circleVsBox(k.x, k.z, HANDLING.radius - 0.02, s, touch);

describe('Bellshot Bay', () => {
  it('stops at the planks under the ship, and never comes out on top', () => {
    for (const x of [0, 6, -11, 14]) for (const vz of [0, 9, 33]) for (let second = 3; second < 40; second += 4) {
      const k = createKart(x, vz ? -14 : 0, 0);
      k.vz = vz;
      const wait = vz ? Math.round(6 / vz * 60) : 0;
      for (let t = 0; t < 200; t++) {
        tick(k, { ...NO_INPUT, jump: t === wait || t === wait + second }, BAY_MAP);
        expect(k.y).toBeLessThan(3);
        if (Math.abs(k.z) < D.halfZ) expect(k.y + RELIEF.clearance).toBeLessThanOrEqual(D.soffit + 0.011);
      }
      expect(k.y).toBe(0);
    }
  });

  it('jumps on the deck and lands on it again', () => {
    const k = createKart(0, 0, 0, D.top);
    tick(k, Q, BAY_MAP);
    const { top } = fall(k, BAY_MAP);
    expect(top - D.top).toBeCloseTo(1.49, 1);
    expect(k.y).toBeCloseTo(D.top, 9);
  });

  it('jumps on the ramps both ways at any speed without falling through', () => {
    for (const s of [1, -1]) for (const v of [0, 8, 22, 33]) for (let x = 22; x < 54; x += 2.5) for (const both of [false, true]) {
      const at = s * x;
      const k = createKart(at, 0, v ? Math.PI / 2 : 0, BAY_MAP.relief!.height(at));
      k.vx = v;
      if (v > 22) k.boostWait = 120;
      tick(k, Q, BAY_MAP);
      for (let t = 0; t < 120; t++) {
        tick(k, { ...NO_INPUT, jump: both && t === 8 }, BAY_MAP);
        if (BAY_MAP.relief!.over(k.x, k.z)) expect(k.y).toBeGreaterThanOrEqual(BAY_MAP.relief!.height(k.x) - 1e-6);
      }
      expect(k.air).toBe(0);
    }
  });

  it('clears the ramp by a useful height while climbing it, and reports the landing', () => {
    for (const [v, least] of [[8, 1.1], [22, 0.75], [33, 0.5]]) {
      const k = createKart(-50, 0, Math.PI / 2, BAY_MAP.relief!.height(-50));
      Object.assign(k, { vx: v, boostWait: 120 });
      tick(k, NO_INPUT, BAY_MAP);
      tick(k, Q, BAY_MAP);
      let clear = 0;
      fall(k, BAY_MAP, NO_INPUT, () => { clear = Math.max(clear, k.y - BAY_MAP.relief!.height(k.x)); });
      expect(clear).toBeGreaterThan(least);
      expect(ev.landed).toBeGreaterThan(1);
    }
  });

  it('falls off the side of the deck to the sand', () => {
    const k = createKart(3, D.halfZ - 2, 0, D.top);
    k.vz = 10;
    tick(k, Q, BAY_MAP);
    const { speed } = fall(k, BAY_MAP);
    expect(k.y).toBe(0);
    expect(speed).toBeGreaterThan(14);
  });
});

describe('both arenas hold', () => {
  it.each([DEPOT_07, BAY_MAP])('$name: 60 wild drivers, jumping and boosting, stay inside and unstuck', (map) => {
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const out = (k: KartState) => (map.relief ? Math.hypot(k.x / map.halfX, k.z / map.halfZ) > 1 : Math.abs(k.x) > map.halfX || Math.abs(k.z) > map.halfZ);
    const landings = new Set<number>();
    const roofs = map.solids.filter((o) => roofOf(o) === 'land');
    for (let n = 0; n < 60; n++) {
      const s = map.spawns[n % map.spawns.length];
      const k = createKart(s.x, s.z, rand() * 7);
      // Random driving seldom finds its way up, so every sixth driver starts above a roof or the deck.
      if (n % 6 === 0) Object.assign(k, map.relief ? { x: n / 3 - 10, z: 0, y: D.top + 1, air: 1 } : { x: roofs[n / 6 % roofs.length].x, z: roofs[n / 6 % roofs.length].z, y: 3.6, air: 1 });
      let input: KartInput = GO;
      let stuck = 0;
      for (let t = 0; t < 900; t++) {
        if (t % 15 === 0) input = { throttle: rand() < 0.85, brake: rand() < 0.1, steer: Math.floor(rand() * 3) - 1, handbrake: rand() < 0.1, boost: rand() < 0.7 };
        k.fuel = 100;
        const from = k.y;
        const roofed = map.relief?.over(k.x, k.z) && k.y < D.soffit;
        tick(k, { ...input, jump: rand() < 0.15 }, map);
        if (ev.landed) landings.add(Math.round(k.y * 10));
        expect(out(k), `${k.x},${k.y},${k.z}`).toBe(false);
        expect(Number.isFinite(k.x + k.y + k.z + k.vx + k.vz)).toBe(true);
        expect(k.y).toBeGreaterThanOrEqual(0);
        // Up only by jumping, or along a ramp.
        expect(k.y - from).toBeLessThan(0.25);
        if (roofed && Math.abs(k.x) < D.flat - 2) expect(k.y).toBeLessThan(D.soffit);
        stuck = !k.air && map.solids.some((o) => meets(k, o)) ? stuck + 1 : 0;
        expect(stuck).toBeLessThan(3);
      }
      // Comes down in the end.
      for (let t = 0; t < 240 && k.air; t++) tick(k, NO_INPUT, map);
      expect(k.air).toBe(0);
    }
    expect(landings.has(map.relief ? Math.round(D.top * 10) : 26)).toBe(true);
  });
});
