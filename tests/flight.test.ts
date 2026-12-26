import { describe, expect, it } from 'vitest';
import { BAY } from '../src/shared/arenas/bellshot/layout';
import { boostSource } from '../src/shared/boost';
import { AIR_THRUST, flightCeiling, noseOf } from '../src/shared/flight';
import { flipOf } from '../src/shared/jump';
import { createEvents, createKart, NO_INPUT, type KartInput, type KartState } from '../src/shared/kart';
import { DEPOT_07, roofOf, type Solid } from '../src/shared/map';
import { findMap, MAPS } from '../src/shared/maps';
import { driveKart, RELIEF } from '../src/shared/relief';
import { FLIGHT, FLIP, SIM, STUNT } from '../src/shared/tuning';

const BAY_MAP = findMap('bellshot-bay');
const D = BAY.deck;
const ev = createEvents();
type Map = Parameters<typeof driveKart>[2];
/** High above nothing, so there is time to look. */
const SKY: Map = { solids: [{ kind: 'container', x: 500, z: 500, yaw: 0, hx: 1, hz: 1, height: 9000 }] };
const FLAT: Map = { solids: [] };
const E: KartInput = { ...NO_INPUT, boost: true };
const Q: KartInput = { ...NO_INPUT, jump: true };
const tick = (k: KartState, i: KartInput = NO_INPUT, map: Map = SKY) => driveKart(k, i, map, SIM.dt, ev);
const up = (over: Partial<KartState> = {}, y = 5000) => Object.assign(createKart(0, 0, 0, y), { air: 1 }, over);
const run = (k: KartState, i: KartInput, n: number, map: Map = SKY) => { for (let t = 0; t < n; t++) tick(k, i, map); return k; };

describe('thrust', () => {
  it('needs only E, burns 45 units a second and lasts a second and a half in all', () => {
    const k = up();
    run(k, E, 45);
    expect(k.fuel).toBeCloseTo(66.25, 6);
    expect(k.airThrust).toBeCloseTo(0.5, 6);
    expect(boostSource(k)).toBe('air');
    let fired = 45;
    for (let t = 0; t < 200; t++) { tick(k, E); fired += Number(k.boosting === AIR_THRUST); }
    expect(fired).toBe(90);
    expect(k.fuel).toBeCloseTo(32.5, 6);
    expect(k).toMatchObject({ airThrust: 0, boosting: 0 });
  });

  it('can be feathered: the same total, whatever the bursts, and nothing comes back between them', () => {
    const k = up();
    let fired = 0;
    for (let t = 0; t < 400; t++) {
      const { fuel, airThrust } = k;
      tick(k, t % 7 < 3 ? E : NO_INPUT);
      fired += Number(k.boosting > 0);
      if (t % 7 >= 3) expect(k).toMatchObject({ boosting: 0, fuel, airThrust });
    }
    expect(fired).toBe(90);
  });

  it('stops on the tick E is let go, and leaves the speed alone', () => {
    const k = up({ vz: 10 });
    run(k, E, 20);
    const { vx, vz, vy } = k;
    tick(k);
    expect([k.vx, k.vz]).toEqual([vx, vz]);
    expect(k.vy).toBeCloseTo(vy - RELIEF.gravity * SIM.dt, 9);
  });

  it('pushes along the nose: ahead, up, down and round to the side', () => {
    const push = (over: Partial<KartState>) => {
      const k = up({ autoLevel: 0, ...over });
      tick(k, E);
      return [k.vx, k.vy + RELIEF.gravity * SIM.dt, k.vz].map((v) => v / (FLIGHT.accel * SIM.dt));
    };
    for (const over of [{}, { pitch: 0.7 }, { pitch: -1 }, { yaw: Math.PI / 2 }, { yaw: -2, pitch: 0.4, roll: 2.5 }]) {
      const nose = noseOf(up(over));
      push(over).forEach((v, i) => expect(v).toBeCloseTo(nose[i], 6));
    }
    expect(push({ pitch: 0.7 })[1]).toBeGreaterThan(0.6);
    expect(push({ yaw: Math.PI / 2 })[0]).toBeCloseTo(1, 6);
  });

  it('keeps to its speed limits, and never slows a faster kart', () => {
    const across = run(up({ vz: 30 }), E, 100);
    expect(across.vz).toBeCloseTo(FLIGHT.topSpeed, 6);
    const climb = up({ pitch: 1.5, autoLevel: 0 });
    let best = 0;
    for (let t = 0; t < 110; t++) { tick(climb, E); best = Math.max(best, climb.vy); }
    expect(best).toBeLessThanOrEqual(FLIGHT.climb);
    expect(best).toBeGreaterThan(FLIGHT.climb - 1);
    const dive = up({ pitch: -1.5, autoLevel: 0, vy: -30 });
    tick(dive, E);
    expect(dive.vy).toBeCloseTo(-30 - RELIEF.gravity * SIM.dt, 6);
  });

  it('has no emergency thrust, stops with the tank, and is locked out by overheating', () => {
    const k = up({ fuel: 3 });
    run(k, E, 30);
    expect(k).toMatchObject({ fuel: 0, boosting: 0, heat: 0 });
    // Straight off the ground in emergency thrust.
    const hot = up({ fuel: 0, boosting: 3, reserve: 0, heat: 50 });
    run(hot, { ...E, throttle: true }, 5);
    expect(hot.boosting).toBe(0);
    expect(run(up({ overheat: 100 }), E, 50)).toMatchObject({ boosting: 0, fuel: 100 });
  });

  it('extends a level jump, and nose up gains height', () => {
    const jump = (keys: (t: number) => Partial<KartInput>) => {
      const k = createKart(0, 0, 0);
      k.vz = 15;
      let top = 0;
      for (let t = 0; t === 0 || k.air; t++) { tick(k, { ...NO_INPUT, jump: t === 0, ...keys(t) }, FLAT); top = Math.max(top, k.y); }
      return { far: k.z, top };
    };
    const [plain, level, high] = [jump(() => ({})), jump(() => ({ boost: true })), jump((t) => ({ boost: true, brake: t % 24 < 12 }))];
    expect(level.far).toBeGreaterThan(plain.far * 1.3);
    expect(level.top).toBeCloseTo(plain.top, 2);
    expect(high.top).toBeGreaterThan(plain.top + 2);
  });

  it('starts to come back only with a real landing, not from walls, barriers or a second jump', () => {
    const wall: Solid = { kind: 'wall', x: 0, z: 6, yaw: 0, hx: 20, hz: 0.5, height: 1 };
    const barrier: Solid = { kind: 'barrier', x: 0, z: 0, yaw: 0, hx: 1.6, hz: 1, height: 0.9 };
    const k = up({ vz: 25, airThrust: 0.4 }, 3);
    let hit = 0;
    while (k.air) { tick(k, { ...NO_INPUT, jump: k.y < 2 }, { solids: [wall] }); hit = Math.max(hit, ev.impact); if (k.air) expect(k.airThrust).toBe(0.4); }
    expect(hit).toBeGreaterThan(5);
    expect(k.airThrust).toBe(0.4);
    tick(k, NO_INPUT, FLAT);
    expect(k.airThrust).toBeGreaterThan(0.4);
    const b = up({ airThrust: 0.4 }, 1.5);
    let held = 0;
    while (b.air) { tick(b, NO_INPUT, { solids: [barrier] }); if (b.air) { held += Number(b.y === 0.9); expect(b.airThrust).toBe(0.4); } }
    expect(held).toBeGreaterThan(0);
    expect(b).toMatchObject({ y: 0, airThrust: 0.4 });
  });

  it('carries on along the ground after landing with W and E held', () => {
    const k = up({ vz: 20 }, 0.5);
    while (k.air) tick(k, { ...E, throttle: true }, FLAT);
    tick(k, { ...E, throttle: true }, FLAT);
    expect(k.boosting).toBe(1);
  });
});

describe('turning in the air', () => {
  it('W held from the ground does nothing, a fresh press takes the nose down, and letting go levels it', () => {
    const W = { ...NO_INPUT, throttle: true };
    const k = createKart(0, 0, 0);
    run(k, W, 10, FLAT);
    tick(k, { ...W, jump: true }, FLAT);
    run(k, W, 15, FLAT);
    expect(k).toMatchObject({ air: 1, pitch: 0, dive: 0 });
    tick(k, NO_INPUT, FLAT);
    run(k, W, 15, FLAT);
    expect(k.pitch).toBeLessThan(-0.3);
    const free = up();
    run(free, W, 15);
    // `up` starts with no key seen, so this W is fresh.
    expect(free.pitch).toBeLessThan(-0.3);
    run(free, NO_INPUT, 150);
    expect(Math.abs(free.pitch)).toBeLessThan(0.02);
  });

  it('S takes the nose up, A and D turn it, and Shift makes them roll', () => {
    expect(run(up(), { ...NO_INPUT, brake: true }, 20).pitch).toBeGreaterThan(0.5);
    // Turning right lowers yaw.
    expect(run(up(), { ...NO_INPUT, steer: 1 }, 30)).toMatchObject({ roll: 0 });
    expect(run(up(), { ...NO_INPUT, steer: 1 }, 30).yaw).toBeLessThan(-0.6);
    expect(run(up(), { ...NO_INPUT, steer: -1 }, 30).yaw).toBeGreaterThan(0.6);
    const roll = run(up(), { ...NO_INPUT, steer: 1, handbrake: true }, 20);
    expect(roll.roll).toBeGreaterThan(0.8);
    expect(roll.yaw).toBe(0);
    expect(run(up(), { ...NO_INPUT, steer: -1, handbrake: true }, 20).roll).toBeLessThan(-0.8);
  });

  it('never turns in one go, and changes nothing about the speed', () => {
    const k = up({ vz: 20 });
    let last = [0, 0, 0];
    for (let t = 0; t < 300; t++) {
      tick(k, { ...NO_INPUT, brake: t % 50 < 25, steer: t % 80 < 40 ? 1 : -1, handbrake: t % 90 < 30 });
      const rates = [k.pitchRate, k.rollRate, k.yawRate];
      rates.forEach((r, i) => expect(Math.abs(r - last[i])).toBeLessThan(2));
      last = rates;
    }
    expect([k.vx, k.vz]).toEqual([0, 20]);
  });

  it('levels by the short way round, gently, without swinging far past', () => {
    for (const [pitch, roll] of [[1, -1], [2.8, -3], [-2, 0.5]]) {
      const k = up({ pitch, roll });
      for (let t = 0; t < 200; t++) {
        tick(k);
        expect(Math.max(Math.abs(k.pitchRate), Math.abs(k.rollRate))).toBeLessThanOrEqual(FLIGHT.levelRate + 1e-9);
        expect(Math.sign(k.pitch) === Math.sign(pitch) || Math.abs(k.pitch) < 0.15).toBe(true);
      }
      expect(Math.max(Math.abs(k.pitch), Math.abs(k.roll))).toBeLessThan(0.05);
    }
  });

  it('manual control stops turning but stays tilted, with the same thrust and fuel', () => {
    const [auto, manual] = [up(), up({ autoLevel: 0 })];
    for (const k of [auto, manual]) { run(k, { ...NO_INPUT, brake: true }, 15); run(k, NO_INPUT, 120); }
    expect(Math.abs(auto.pitch)).toBeLessThan(0.05);
    expect(manual.pitch).toBeGreaterThan(0.6);
    expect(Math.abs(manual.pitchRate)).toBeLessThan(0.01);
    for (const k of [auto, manual]) run(k, E, 200);
    expect(manual.fuel).toBe(auto.fuel);
    expect(manual.airThrust).toBe(auto.airThrust);
  });

  it('ignores keys that were taken away', () => {
    const k = run(up(), { ...NO_INPUT, brake: true, steer: 1, boost: false, dropped: true }, 30);
    expect(k).toMatchObject({ pitch: 0, yaw: 0, boosting: 0 });
  });
});

describe('flips from Build 04', () => {
  it.each([['front', { throttle: true }], ['back', { brake: true }], ['left', { steer: -1 }], ['right', { steer: 1 }]] as const)('a %s flip does not turn the thrust', (kind, keys) => {
    const k = up({ pitch: 0.5, autoLevel: 0 });
    tick(k, { ...Q, ...keys, boost: true });
    expect(flipOf(k, 0)?.kind).toBe(kind);
    let turned = 0;
    while (k.flip) {
      const nose = noseOf(k), before = [k.vx, k.vy, k.vz];
      tick(k, { ...NO_INPUT, ...keys, boost: true });
      const push = [k.vx - before[0], k.vy - before[1] + RELIEF.gravity * SIM.dt, k.vz - before[2]];
      if (k.flip && Math.hypot(k.vx, k.vz) < FLIP.topSpeed && k.vy < FLIGHT.climb - 1) expect(push[1] * nose[1] + push[2] * nose[2] + push[0] * nose[0]).toBeGreaterThan(0.99 * FLIGHT.accel * SIM.dt);
      expect(k.pitch).toBeCloseTo(0.5, 1);
      turned++;
    }
    // The press itself was the first tick.
    expect(turned).toBe(Math.round(FLIP.seconds * SIM.tickRate) - 1);
  });

  it('W tapped for a front flip still works, and held on it does not dive afterwards', () => {
    const k = createKart(0, 0, 0);
    tick(k, Q, FLAT);
    run(k, NO_INPUT, 10, FLAT);
    run(k, { ...NO_INPUT, throttle: true }, 4, FLAT);
    tick(k, { ...Q, throttle: true }, FLAT);
    expect(flipOf(k, 0)?.kind).toBe('front');
    while (k.air) { tick(k, { ...NO_INPUT, throttle: true }, FLAT); expect(k.dive).toBe(0); expect(Math.abs(k.pitch)).toBeLessThan(0.36); }
  });

  it('a jump and any flip from normal driving pay in full, also with W tapped for it', () => {
    const out: number[][] = [];
    for (const keys of [{ throttle: true }, { brake: true }, { steer: -1 }, { steer: 1 }]) {
      const k = createKart(0, 0, 0);
      k.vz = 20;
      tick(k, Q, FLAT);
      for (let t = 1; k.air; t++) tick(k, { ...NO_INPUT, ...(t >= 14 && t < 24 ? keys : {}), jump: t === 20 }, FLAT);
      out.push([ev.trick, ev.clean]);
    }
    expect(out).toEqual([[1, 1], [2, 1], [3, 1], [3, 1]]);
  });
});

describe('what a landing earns', () => {
  /** Flies on with `keys` and comes down after `n` ticks at the latest. */
  const land = (keys: (t: number, k: KartState) => Partial<KartInput>, over: Partial<KartState> = {}, y = 12) => {
    const k = up({ vz: 15, ...over }, y);
    for (let t = 0; k.air && t < 600; t++) tick(k, { ...NO_INPUT, ...keys(t, k) }, SKY);
    expect(k.air).toBe(0);
    return { trick: ev.trick, clean: ev.clean, k };
  };
  const press = (o: Partial<KartInput>) => (t: number): Partial<KartInput> => (t === 5 ? { ...o, jump: true } : {});

  it('pays for each flip by its kind', () => {
    expect(land(press({ throttle: true }))).toMatchObject({ trick: 1, clean: 1 });
    expect(land(press({ brake: true }))).toMatchObject({ trick: 2, clean: 1 });
    expect(land(press({ steer: 1 }))).toMatchObject({ trick: 3, clean: 1 });
    expect(land(() => ({}))).toMatchObject({ trick: 0, clean: 0 });
    expect(land(press({}))).toMatchObject({ trick: 0 });
  });

  it('pays for turns made by hand, and two of any kind are a double', () => {
    // Until it has gone round `n` times.
    const loop = (n: number) => (_: number, k: KartState) => ({ brake: k.backs < n });
    expect(land(loop(1), {}, 25)).toMatchObject({ trick: 2 });
    expect(land(loop(2), {}, 140)).toMatchObject({ trick: 4 });
    expect(land((_, k) => ({ handbrake: true, steer: k.rolls ? 0 : 1 }), {}, 20)).toMatchObject({ trick: 3 });
    expect(land((t, k) => (t === 0 ? { steer: 1, jump: true } : { brake: !k.flip && k.backs < 1 }), {}, 80)).toMatchObject({ trick: 4 });
  });

  it('pays nothing for swinging to and fro, or for part of a turn', () => {
    const swing = land((t) => ({ handbrake: true, steer: t % 80 < 40 ? 1 : -1 }), {}, 60);
    expect(swing.trick).toBe(0);
    expect(land((_, k) => ({ brake: k.spunPitch < 2.4 }), {}, 20).trick).toBe(0);
  });

  it('needs time, distance, an upright kart and no ceiling', () => {
    // Jumping and flipping on the spot.
    const spot = createKart(0, 0, 0);
    for (let t = 0; t === 0 || spot.air; t++) tick(spot, { ...NO_INPUT, jump: t === 0 || t === 20, steer: t === 20 ? 1 : 0 }, FLAT);
    expect([ev.trick, ev.landed > 0]).toEqual([0, true]);
    // Out and back again: it lands where it took off.
    const done: Partial<KartState> = { rolls: 1, autoLevel: 0 };
    expect(land(() => ({}), { ...done, fromZ: 16 }).trick).toBe(0);
    expect(land(() => ({}), { ...done, vz: 30 }, 1.2).trick).toBe(0);
    expect(land(() => ({}), done)).toMatchObject({ trick: 3, clean: 1 });
    expect(land(() => ({}), { ...done, roll: 0.5 })).toMatchObject({ trick: 3, clean: 0 });
    expect(land(() => ({}), { ...done, roll: 1 }).trick).toBe(0);
    expect(land(() => ({}), { ...done, pitch: Math.PI - 0.1 }).trick).toBe(0);
    expect(land(() => ({}), { ...done, spoilt: 1 }).trick).toBe(0);
    // Still going round.
    expect(land(() => ({}), { ...done, flip: 4, flipTime: -200 }).trick).toBe(0);
  });

  it('is spoilt by bumping the underside of the ship', () => {
    const k = createKart(0, 0, 0);
    tick(k, Q, BAY_MAP);
    run(k, NO_INPUT, 18, BAY_MAP);
    tick(k, Q, BAY_MAP);
    run(k, NO_INPUT, 20, BAY_MAP);
    expect(k.spoilt).toBe(1);
  });

  it('pays once, then everything is at rest', () => {
    const { k } = land(press({ steer: 1 }));
    expect(k).toMatchObject({ rolls: 0, pitch: 0, roll: 0, airThrust: 1, spoilt: 0, spunRoll: 0 });
    for (let t = 0; t < 60; t++) { tick(k); expect(ev.trick).toBe(0); }
    expect(STUNT.travel).toBe(6);
  });
});

describe('both arenas', () => {
  const hangs = (m: Map) => [...(m.overhead ?? []), ...(m.airspace ?? [])];

  it('the ceiling is above the highest ground, and below the top of whatever hangs over the Depot', () => {
    expect(flightCeiling(DEPOT_07)).toBeCloseTo(7.1, 6);
    expect(flightCeiling(BAY_MAP)).toBeCloseTo(D.top + 4.5, 6);
    // Nobody can stand on the thin brace of the gantry, so its height does not matter.
    for (const s of hangs(DEPOT_07).filter((o) => o.kind !== 'gantryLeg')) expect(flightCeiling(DEPOT_07)).toBeLessThan(s.height);
  });

  it.each(MAPS)('$name: nobody holding E gets past the ceiling, whatever they press', (map) => {
    const cap = flightCeiling(map);
    for (const s of map.spawns) {
      const k = createKart(s.x, s.z, s.yaw, s.y);
      for (let t = 0; t < 600; t++) {
        k.fuel = 100;
        k.airThrust = 1;
        tick(k, { ...E, throttle: true, brake: k.pitch < 1, jump: t % 20 === 0 }, map);
        expect(k.y).toBeLessThanOrEqual(cap + 1e-6);
      }
    }
  });

  it('flies over the ship and under it, and lands on the deck', () => {
    // Low through the Tide Cut.
    const under = createKart(0, -20, 0);
    under.vz = 20;
    tick(under, Q, BAY_MAP);
    let over = 0;
    while (under.z < 20 && under.vz > 5) {
      tick(under, { ...E, boost: under.y < 1 }, BAY_MAP);
      if (Math.abs(under.z) < D.halfZ) { over = Math.max(over, under.y); }
    }
    expect(under.z).toBeGreaterThan(D.halfZ);
    expect(over + RELIEF.clearance).toBeLessThanOrEqual(D.soffit + 0.011);
    // High across it, from the sand on one side.
    const k = createKart(0, -34, 0);
    k.vz = 12;
    let top = 0, deck = false;
    for (let t = 0; t < 400 && !deck; t++) {
      tick(k, { ...NO_INPUT, jump: t === 0 || t === 40, boost: k.air > 0 && k.y < D.top + 2, brake: k.pitch < 0.95 && k.y < D.top + 1 }, BAY_MAP);
      top = Math.max(top, k.y);
      deck = !k.air && Math.abs(k.y - D.top) < 0.01;
    }
    expect(top).toBeGreaterThan(D.top + 1);
  });

  it.each(MAPS)('$name: 80 pilots with a full tank stay inside, below the ceiling, and come down', (map) => {
    let seed = 23;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cap = flightCeiling(map);
    const roofs = map.solids.filter((s) => roofOf(s) === 'land');
    const inside = (s: Solid, k: KartState) => {
      const [dx, dz, c, n] = [k.x - s.x, k.z - s.z, Math.cos(s.yaw), Math.sin(s.yaw)];
      return Math.abs(dx * c - dz * n) < s.hx && Math.abs(dx * n + dz * c) < s.hz;
    };
    let flown = 0;
    for (let n = 0; n < 80; n++) {
      const s = map.spawns[n % map.spawns.length];
      const k = createKart(s.x, s.z, rand() * 7);
      if (n % 4 === 0) Object.assign(k, map.relief ? { x: n / 3 - 13, z: 0, y: D.top + 1, air: 1 } : { x: roofs[n / 4 % roofs.length].x, z: roofs[n / 4 % roofs.length].z, y: 3.6, air: 1 });
      k.autoLevel = n % 2;
      let input: KartInput = E, stuck = 0, thrust = 0;
      for (let t = 0; t < 900; t++) {
        if (t % 12 === 0) input = { throttle: rand() < 0.7, brake: rand() < 0.4, steer: Math.floor(rand() * 3) - 1, handbrake: rand() < 0.2, boost: rand() < 0.8 };
        k.fuel = 100;
        const roofed = map.relief?.over(k.x, k.z) && k.y < D.soffit;
        tick(k, { ...input, jump: rand() < 0.2 }, map);
        thrust = k.air ? thrust + Number(k.boosting === AIR_THRUST) : 0;
        flown += Number(k.boosting === AIR_THRUST);
        expect(thrust).toBeLessThanOrEqual(90);
        const out = map.relief ? Math.hypot(k.x / map.halfX, k.z / map.halfZ) > 1 : Math.abs(k.x) > map.halfX || Math.abs(k.z) > map.halfZ;
        expect(out, `${k.x},${k.y},${k.z}`).toBe(false);
        expect(k.y).toBeGreaterThanOrEqual(0);
        expect(k.y).toBeLessThanOrEqual(cap + 1e-6);
        if (roofed && Math.abs(k.x) < D.flat - 2) expect(k.y).toBeLessThan(D.soffit);
        // The middle of a kart is never left inside anything that has no roof to stand on.
        stuck = [...map.solids, ...hangs(map)].some((o) => o.kind !== 'slab' && inside(o, k) && k.y < o.height - 0.2 && k.y + RELIEF.clearance > Math.max(o.base ?? 0, RELIEF.clearance) + 0.05) ? stuck + 1 : 0;
        expect(stuck, `${k.x},${k.y},${k.z}`).toBeLessThan(12);
      }
      for (let t = 0; t < 300 && k.air; t++) tick(k, NO_INPUT, map);
      expect(k.air).toBe(0);
    }
    expect(flown).toBeGreaterThan(5000);
  });
});
