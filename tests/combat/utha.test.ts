import { describe, expect, it } from 'vitest';
import { AIRSTRIKE, TOW, UTHA as U, ticks } from '../../src/shared/combat/config';
import { gravityAt, liftLeft, liftOf, ownLift } from '../../src/shared/combat/lift';
import { slamSpot } from '../../src/shared/combat/slam';
import { flingPath } from '../../src/shared/combat/tow';
import { throwsNow } from '../../src/shared/combat/hands';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { WEAPON_IDS } from '../../src/shared/combat/weapons';
import { flightCeiling } from '../../src/shared/flight';
import { MAPS } from '../../src/shared/maps';
import { RELIEF } from '../../src/shared/relief';
import { random } from '../random';
import { box, field, FIRE, join, of, run, tap } from './helpers';

const [DEPOT, BAY] = MAPS;
const D = BAY.relief!.deck;
const LOW = RELIEF.gravity * U.gravity;
const FULL = ticks(U.duration);
const WARN = ticks(U.slam.warning);
const press = (i: Partial<CombatInput>): CombatInput => ({ ...NO_COMBAT_INPUT, ...i });
const on = (map: typeof DEPOT, x: number, z: number, y = 0, yaw = 0) => {
  const w = createWorld(map, 1);
  return { w, f: addFighter(w, { name: 'f', at: { x, y, z, yaw }, collects: false }) };
};
const add = (w: World, x: number, z: number, y = 0) => addFighter(w, { name: `${x},${z}`, at: { x, y, z, yaw: 0 }, collects: false });
/** Everyone's keys for one tick. */
const all = (w: World, keys: [Fighter, CombatInput][]) => { stepWorld(w, new Map(keys.map(([f, i]) => [f.id, i]))); return w.events.map((e) => ({ ...e, tick: w.tick })); };
const cast = (w: World, f: Fighter) => { equip(f, 'utha'); f.fireHeld = false; return run(w, 1, f, FIRE); };
const at = (f: Fighter, x: number, y: number, z: number, more: Partial<Fighter['kart']> = {}) => Object.assign(f.kart, { x, y, z, vx: 0, vy: 0, vz: 0, air: Number(y > 0), ...more });
/** In a lift of its own, standing still at this height with the key up. Nobody else is in it. */
function up(w: World, f: Fighter, y: number) {
  const { x, z } = f.kart;
  const others = w.fighters.filter((o) => o !== f).map((o) => [o, o.protection, { ...o.kart }] as const);
  // Out of the way meanwhile, or the two would be pushed apart.
  for (const [i, [o]] of others.entries()) { o.protection = 99; o.kart.x = 300 + i * 10; }
  const log = cast(w, f);
  run(w, 1);
  for (const [o, p, k] of others) { o.protection = p; Object.assign(o.kart, k); }
  at(f, x, y, z);
  return log;
}

describe('the lift', () => {
  it('takes karts up three metres, keeps speed across, and gives nothing back', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 5, 0);
    Object.assign(b.kart, { vz: 20, fuel: 40, airThrust: 0.3 });
    const log = cast(w, a);
    const l = ownLift(w, a)!;
    expect(log.map((e) => e.type)).toEqual(['activate', 'fire', 'lift']);
    expect(l).toMatchObject({ owner: a.id, members: [a.id, b.id], until: w.tick + FULL, slam: null });
    expect(of(log, 'fire')[0].shot).toBe(l.id);
    const { vz: speed, fuel } = b.kart;
    let top = 0;
    for (let t = 0; t < 110; t++) {
      run(w, 1);
      top = Math.max(top, a.kart.y);
      if (b.kart.air) expect([b.kart.vz, b.kart.fuel]).toEqual([speed, fuel]);
    }
    expect(top).toBeCloseTo(3, 1);
    expect(a.kart.air).toBe(0);
    expect(b.kart).toMatchObject({ airActions: 1 });
    expect(b.kart.airThrust).toBeLessThan(0.5);
    expect(of(run(w, 1), 'stunt')).toHaveLength(0);
  });

  it('adds nothing to a kart already on its way up, and catches a falling one', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 5, 0), c = join(w, -5, 0);
    at(b, 5, 2, 0, { vy: 9 });
    at(c, -5, 4, 0, { vy: -8 });
    cast(w, a);
    expect(b.kart.vy).toBeLessThan(9);
    expect(b.kart.vy).toBeGreaterThan(8);
    expect(c.kart.vy).toBeCloseTo(Math.sqrt(2 * LOW * 3), 6);
  });

  it('reaches twelve metres in every direction, and no further, and nobody later', () => {
    const w = field(), a = join(w, 0, 0);
    const near = join(w, 11.99, 0), far = join(w, -12.01, 0), high = join(w, 0, 10), over = join(w, 0, -10);
    at(high, 0, 6.6, 10);
    at(over, 0, 6.7, -10);
    for (const f of [high, over]) f.kart.vy = RELIEF.gravity / 60 / 2;
    cast(w, a);
    expect(ownLift(w, a)!.members).toEqual([a.id, near.id, high.id]);
    at(far, 3, 0, 3);
    run(w, 30);
    expect(liftOf(w, far)).toBeUndefined();
    expect(gravityAt(w, far)).toBe(RELIEF.gravity);
    expect(far.kart.y).toBe(0);
  });

  it('is stopped by walls, the deck and spawn protection, and not by a shield. It ends its own protection', () => {
    const w = field([box(0, 3, 5, 0.3, 3)]), a = join(w, 0, 0);
    a.protection = 100;
    const [hidden, fresh, shielded] = [join(w, 0, 6), join(w, 4, 0), join(w, -4, 0)];
    fresh.protection = 100;
    Object.assign(shielded, { weapon: 'shield', shield: 200, ammo: 200 });
    cast(w, a);
    expect(ownLift(w, a)!.members).toEqual([a.id, shielded.id]);
    expect([a.protection, hidden.kart.air, fresh.kart.air]).toEqual([0, 0, 0]);
    for (const [mine, theirs] of [[0, D.top], [D.top, 0]]) {
      const { w: bay, f } = on(BAY, 0, 0, mine);
      const other = add(bay, 2, 1, theirs);
      cast(bay, f);
      expect(liftOf(bay, other)).toBeUndefined();
    }
  });

  it('goes on after a landing: later jumps are higher, until exactly four seconds are over', () => {
    const w = field(), a = join(w, 0, 0);
    cast(w, a);
    const end = w.tick + FULL;
    let top = 0, landed = 0, lifted = 0;
    while (w.tick < end) {
      expect(gravityAt(w, a, w.tick + 1)).toBe(w.tick + 1 < end ? LOW : RELIEF.gravity);
      const log = run(w, 1, a, press({ jump: !a.kart.air && !a.kart.jumpHeld && landed === 1 && !lifted }));
      lifted += of(log, 'jump').length;
      landed += of(log, 'land').length;
      if (lifted) top = Math.max(top, a.kart.y);
      if (w.tick === end) expect(of(log, 'liftEnd')).toMatchObject([{ reason: 'timeout' }]);
    }
    expect(landed).toBeGreaterThan(0);
    expect(top).toBeGreaterThan(3.3);
    expect([a.weapon, w.lifts.length, liftOf(w, a)]).toEqual([null, 0, undefined]);
    run(w, 90);
    top = 0;
    for (let t = 0; t < 60; t++) { run(w, 1, a, press({ jump: t === 0 })); top = Math.max(top, a.kart.y); }
    expect(top).toBeCloseTo(1.5, 1);
  });

  it('never lifts by itself again', () => {
    const w = field(), a = join(w, 0, 0);
    cast(w, a);
    const log = run(w, FULL + 60);
    expect(of(log, 'land')).toHaveLength(1);
    expect(of(log, 'lift')).toHaveLength(0);
  });

  it('changes nothing for a kart that is not in it', () => {
    const fly = (lift: boolean) => {
      const w = field(), a = join(w, 0, 0), b = join(w, 60, 0);
      if (lift) equip(a, 'utha');
      const path: object[] = [];
      for (let t = 0; t < 200; t++) {
        all(w, [[a, tap(t)], [b, press({ throttle: true, boost: t > 40, jump: t === 30 || t === 60, steer: Number(t > 70) })]]);
        path.push({ ...b.kart });
      }
      return path;
    };
    expect(fly(true)).toEqual(fly(false));
  });

  it('nobody flies over the top of either map', () => {
    for (const [map, top] of [[DEPOT, 7.1], [BAY, 10.38]] as const) {
      const { w, f } = on(map, map === DEPOT ? 0 : 40, map === DEPOT ? 0 : -40);
      expect(flightCeiling(w.arena)).toBeCloseTo(top, 2);
      cast(w, f);
      let high = 0;
      for (let t = 0; t < 300; t++) {
        // Nose up, and everything it has.
        Object.assign(f.kart, { pitch: 1.3, fuel: 100, airThrust: 1, airActions: 1, vx: 0, vz: 0 });
        run(w, 1, f, press({ boost: true, brake: true, jump: t % 20 === 0 }));
        high = Math.max(high, f.kart.y);
      }
      expect(high).toBeLessThan(top + 0.01);
      expect(high).toBeGreaterThan(top - 0.5);
    }
  });

  it('under the deck and its ribs it stops at what is above, with low gravity all the same', () => {
    for (const [x, most] of [[0, D.soffit - RELIEF.clearance], [D.flat - 3, 3.3 - RELIEF.clearance], [D.flat - 0.9, 0]]) {
      const { w, f } = on(BAY, x, 0);
      cast(w, f);
      let high = 0;
      for (let t = 0; t < 120; t++) { run(w, 1); high = Math.max(high, f.kart.y); Object.assign(f.kart, { x, z: 0, vx: 0, vz: 0 }); }
      expect(high).toBeCloseTo(most, 1);
      expect(gravityAt(w, f)).toBe(LOW);
    }
  });
});

describe('the second press', () => {
  it('needs the key up in between, height below, and a key that was not taken away', () => {
    const w = field(), a = join(w, 0, 0);
    equip(a, 'utha');
    expect(of(run(w, 60, a), 'slamLock')).toHaveLength(0);
    run(w, 1);
    // Down through a menu.
    run(w, 1, a, press({ dropped: true, fire: false }));
    expect(of(run(w, 5, a), 'slamLock')).toHaveLength(0);
    run(w, 1);
    at(a, 0, U.slam.clearance - 0.02, 0);
    a.kart.vy = LOW / 60;
    let log = run(w, 1, a);
    expect(log.map((e) => e.type)).toEqual(['slamDenied']);
    expect(ownLift(w, a)!.slam).toBeNull();
    at(a, 0, 0, 0);
    run(w, 1);
    log = run(w, 1, a);
    expect(log.map((e) => e.type)).toEqual(['slamDenied']);
    // Still there for later.
    run(w, 1);
    at(a, 0, 2, 0);
    log = run(w, 1, a);
    expect(of(log, 'slamLock')).toMatchObject([{ go: w.tick + WARN, y: 0 }]);
  });

  it('beneath a rib there is no room for it. Driven out and jumped again, there is', () => {
    const { w, f } = on(BAY, D.flat - 0.9, 0, 0, -Math.PI / 2);
    cast(w, f);
    run(w, 5);
    expect(of(run(w, 1, f), 'slamDenied')).toHaveLength(1);
    let locked = 0;
    for (let t = 0; t < 200 && !locked; t++) {
      const out = Math.abs(f.kart.x) < 4;
      const log = run(w, 1, f, press({ throttle: true, jump: out && !f.kart.air, fire: f.kart.y > 1.5 }));
      locked += of(log, 'slamLock').length;
    }
    expect(locked).toBe(1);
    expect(of(run(w, 60), 'slamImpact')).toMatchObject([{ y: 0 }]);
  });

  it('hangs for the warning, falls, and lands on the mark. No key matters', () => {
    const w = field(), a = join(w, 0, 0);
    up(w, a, 6);
    Object.assign(a.kart, { vx: 12, vz: 16, fuel: 50 });
    const spot = slamSpot(w.arena, { ...a.kart, y: a.kart.y, vy: 0 })!;
    expect(spot.ready).toBe(true);
    const log = run(w, 1, a);
    const lock = of(log, 'slamLock')[0];
    const height = a.kart.y;
    const mash = press({ throttle: true, boost: true, jump: true, steer: 1, brake: true, fire: true });
    for (let t = 0; t < WARN; t++) { run(w, 1, a, t % 2 ? mash : NO_COMBAT_INPUT); expect([a.kart.y, a.kart.fuel]).toEqual([height, 50]); }
    const fall = run(w, 20, a, mash);
    const [hit] = of(fall, 'slamImpact');
    expect(Math.hypot(hit.x - lock.x, hit.z - lock.z)).toBeLessThan(0.05);
    expect(hit.tick - lock.tick).toBe(WARN + Math.ceil(height / U.slam.speed * 60 - 1e-6));
    expect(of(fall, 'liftEnd')).toMatchObject([{ reason: 'slam' }]);
    expect(of(fall, 'jump')).toHaveLength(0);
    expect([a.weapon, a.kart.airActions, gravityAt(w, a)]).toEqual([null, 1, RELIEF.gravity]);
  });

  it('pushed off its way in the warning, it heads for the mark again as far as it can', () => {
    for (const [shove, near] of [[8, 0.3], [30, 6]]) {
      const w = field(), a = join(w, 0, 0);
      up(w, a, 6);
      const [lock] = of(run(w, 1, a), 'slamLock');
      run(w, 4);
      a.kart.vx += shove;
      const [hit] = of(run(w, 60), 'slamImpact');
      expect(Math.hypot(hit.x - lock.x, hit.z - lock.z)).toBeLessThan(near);
      if (shove > 20) expect(Math.abs(hit.x - lock.x)).toBeGreaterThan(0.5);
    }
  });

  it('locked before the end it lands after it, in ordinary gravity for everyone else', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 11, 0);
    cast(w, a);
    run(w, FULL - 3);
    at(a, 0, 5, 0);
    at(b, 11, 6, 0);
    expect(of(run(w, 1, a), 'slamLock')).toHaveLength(1);
    const log = run(w, 40);
    expect(gravityAt(w, b)).toBe(RELIEF.gravity);
    expect(of(log, 'slamImpact')).toHaveLength(1);
    expect(of(log, 'liftEnd')).toMatchObject([{ reason: 'slam' }]);
  });

  it.each(MAPS.map((m) => [m.name, m] as const))('the mark is where it lands, and nothing is passed through, all over %s', (_, map) => {
    const rand = random(11);
    const { w, f } = on(map, 0, 0);
    const top = flightCeiling(w.arena);
    let [slams, raised, off] = [0, 0, 0];
    const inside = (x: number, y: number, z: number, slack = -0.15) => map.solids.some((s) => {
      const [dx, dz, c, n] = [x - s.x, z - s.z, Math.cos(s.yaw), Math.sin(s.yaw)];
      return Math.abs(dx * c - dz * n) < s.hx && Math.abs(dx * n + dz * c) < s.hz && y < s.height + slack && (s.base === undefined || y + RELIEF.clearance > Math.max(s.base, RELIEF.clearance) + 0.05);
    });
    for (let i = 0; i < 1500; i++) {
      const [x, z, y] = [(rand() * 2 - 1) * map.halfX * 0.92, (rand() * 2 - 1) * map.halfZ * 0.92, 0.7 + rand() * (top - 0.7)];
      if (Math.hypot(x / map.halfX, z / map.halfZ) > 0.95 || inside(x, y, z, 0.6)) continue;
      if (map.relief?.over(x, z) && y < map.relief.height(x) && Math.abs(x) > D.flat - 4) continue;
      const above = !!map.relief?.over(x, z) && y > map.relief.height(x);
      const below = !!map.relief?.over(x, z) && !above;
      spawnFighter(w, f, { x: map.spawns[0].x, z: map.spawns[0].z, yaw: 0 });
      cast(w, f);
      run(w, 1);
      const a = rand() * 7, v = rand() * 33;
      at(f, x, y, z, { vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: rand() * 16 - 8 });
      run(w, 2);
      const lock = of(run(w, 1, f), 'slamLock')[0];
      if (!lock) continue;
      let hit: { x: number; y: number; z: number } | undefined;
      for (let t = 0; t < 90 && !hit; t++) {
        const before = { ...f.kart };
        hit = of(run(w, 1), 'slamImpact')[0];
        const k = f.kart;
        expect(Math.hypot(k.x - before.x, k.z - before.z)).toBeLessThan(0.7);
        if (above && map.relief!.over(k.x, k.z)) expect(k.y).toBeGreaterThan(map.relief!.height(k.x) - 0.11);
        if (below && map.relief!.over(k.x, k.z)) expect(k.y).toBeLessThan(D.soffit);
      }
      expect(hit, `${x} ${y} ${z}`).toBeDefined();
      off = Math.max(off, Math.hypot(hit!.x - lock.x, hit!.z - lock.z));
      expect(hit!.y).toBeCloseTo(lock.y, 1);
      expect(inside(hit!.x, hit!.y, hit!.z), JSON.stringify({ from: [x, y, z], hit, lock })).toBe(false);
      slams++;
      raised += Number(hit!.y > 0.5);
    }
    console.log(`${map.name}: ${slams} slams, ${raised} onto something, furthest from its mark ${off.toFixed(3)} m`);
    expect(slams).toBeGreaterThan(500);
    expect(raised).toBeGreaterThan(40);
    expect(off).toBeLessThan(0.6);
  });
});

/** A slam from three metres above (0, 0), with rivals put there first. */
function slam(w: World, a: Fighter, n = WARN + 12) {
  up(w, a, 3);
  const log = run(w, 1, a);
  expect(of(log, 'slamLock')).toHaveLength(1);
  log.push(...run(w, n));
  return log;
}

describe('the landing', () => {
  it('costs 60 out to four metres, 30 out to eight, and nothing beyond, with a shove that fades', () => {
    const w = field(), a = join(w, 0, 0);
    const [b, c, d, e] = [join(w, 3.99, 0), join(w, -4.01, 0), join(w, 0, 7.99), join(w, 0, -8.01)];
    const log = slam(w, a);
    expect(of(log, 'slamImpact')).toMatchObject([{ target: 0, y: 0 }]);
    expect([a, b, c, d, e].map((f) => f.hp)).toEqual([100, 40, 70, 70, 100]);
    expect(of(log, 'damage')).toHaveLength(3);
    const speeds = [b, c, d].map((f) => Math.hypot(f.kart.vx, f.kart.vz));
    expect(speeds[0]).toBeGreaterThan(speeds[2]);
    expect([Math.sign(b.kart.vx), Math.sign(c.kart.vx), e.kart.vz]).toEqual([1, -1, 0]);
    run(w, 60);
    expect(b.hp).toBe(40);
  });

  it('measures height too, so staying above it helps', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 3, 0);
    up(w, a, 3);
    run(w, 1, a);
    for (let t = 0; t < WARN + 8; t++) { at(b, 3, 7.6, 0); run(w, 1); }
    expect(b.hp).toBe(100);
  });

  it('coming down on a kart costs all it has, once, and the next nearest pays only its own share', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 0.8, 0), c = join(w, -3, 0);
    a.kart.fuel = 10;
    const log = slam(w, a);
    expect(of(log, 'slamImpact')).toMatchObject([{ target: b.id }]);
    expect([b.alive, c.hp]).toEqual([false, 40]);
    expect(of(log, 'damage').filter((e) => e.target === b.id)).toMatchObject([{ amount: 100, weapon: 'utha' }]);
    expect(of(log, 'ko')).toMatchObject([{ target: b.id, attacker: a.id, weapon: 'utha' }]);
    expect(of(log, 'boostReward')).toMatchObject([{ reason: 'ko', fuel: 30 }]);
    for (const type of ['ram', 'stunt', 'explosion', 'bump'] as const) expect(of(log, type)).toHaveLength(0);
    expect(a.kos).toBe(1);
  });

  it('hits one it meets in the air, at the landing, and one beside it only for the blast', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 0.5, 0);
    up(w, a, 7);
    run(w, 1, a);
    let log: ReturnType<typeof run> = [];
    for (let t = 0; t < 45; t++) { at(b, 0.5, 3, 0); log = log.concat(run(w, 1)); }
    expect(of(log, 'slamImpact')).toMatchObject([{ target: b.id, y: 0 }]);
    expect(of(log, 'damage')).toMatchObject([{ target: b.id, amount: 100 }]);
    const v = field(), c = join(v, 0, 0), d = join(v, 2.3, 0);
    expect(of(slam(v, c), 'slamImpact')).toMatchObject([{ target: 0 }]);
    expect(d.hp).toBe(40);
  });

  it('is stopped by cover for each kart on its own, and by the deck, from above and below', () => {
    const w = field([box(3, 0, 0.3, 2, 3)]), a = join(w, 0, 0), b = join(w, 6, 0), c = join(w, -6, 0);
    slam(w, a);
    expect([b.hp, c.hp]).toEqual([100, 70]);
    for (const [mine, theirs] of [[D.top, 0], [0, D.top]]) {
      const { w: bay, f } = on(BAY, 0, 0, mine);
      const other = add(bay, 0.5, 0, theirs);
      up(bay, f, mine + 2);
      expect(of(run(bay, 1, f), 'slamLock')).toMatchObject([{ y: Math.fround(mine) }]);
      const [hit] = of(run(bay, 60), 'slamImpact');
      expect(hit).toMatchObject({ target: 0 });
      expect(hit.y).toBeCloseTo(mine, 5);
      expect(other.hp).toBe(100);
    }
  });

  it('lands on a ramp, on a stack, and on a barrier it cannot stand on', () => {
    const ramp = on(BAY, 30, 0, BAY.relief!.height(30));
    up(ramp.w, ramp.f, 8);
    run(ramp.w, 1, ramp.f);
    const [hit] = of(run(ramp.w, 60), 'slamImpact');
    expect(hit.y).toBeCloseTo(BAY.relief!.height(hit.x), 2);
    for (const [height, kind] of [[5.2, 'container'], [0.9, 'barrier']] as const) {
      const w = field([box(0, 0, 4, height > 1 ? 4 : 0.3, height, kind)]), a = join(w, 0, 9);
      up(w, a, 6.5);
      a.kart.z = 0;
      run(w, 1, a);
      const log = run(w, 60);
      expect(of(log, 'slamImpact')).toMatchObject([{ y: height }]);
      expect(w.lifts).toHaveLength(0);
    }
  });
});

describe('ending it early', () => {
  it('a knockout during the warning or the dive cancels everything, for everyone at once', () => {
    for (const wait of [5, WARN + 3]) {
      const w = field(), a = join(w, 0, 0), b = join(w, 6, 0), c = join(w, 0, 6);
      cast(w, a);
      run(w, 1);
      at(a, 0, 6.5, 0);
      run(w, 1, a);
      at(b, 6, 5, 0, { vx: 3 });
      run(w, wait);
      expect(gravityAt(w, b)).toBe(LOW);
      a.hp = 1;
      w.pending.push({ target: a.id, attacker: b.id, weapon: 'chappal', amount: 50, x: 0, z: 0, burn: false });
      const { y } = b.kart;
      const log = run(w, 1);
      expect(of(log, 'slamCancel')).toMatchObject([{ reason: 'ko', fighter: a.id }]);
      expect(of(log, 'liftEnd')).toMatchObject([{ reason: 'ko', members: [a.id, b.id, c.id] }]);
      expect([w.lifts.length, gravityAt(w, b), b.kart.vx]).toEqual([0, RELIEF.gravity, 3]);
      expect(Math.abs(b.kart.y - y)).toBeLessThan(0.2);
      const later = run(w, 60);
      expect(of(later, 'slamImpact')).toHaveLength(0);
      expect([b.hp, c.hp]).toEqual([100, 100]);
    }
  });

  it('a landing and a fatal hit on the same tick both count', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 0.5, 0), c = join(w, 100, 0);
    up(w, a, 3);
    run(w, 1, a);
    while (!of(run(w, 0), 'slamImpact').length) {
      const s = ownLift(w, a)!.slam!;
      if (a.kart.y <= U.slam.speed / 60 + 1e-6 && w.tick > s.go) w.pending.push({ target: a.id, attacker: c.id, weapon: 'rocket', amount: 100, x: 0, z: 0, burn: false });
      const log = run(w, 1);
      if (!of(log, 'slamImpact').length) continue;
      expect(of(log, 'ko').map((e) => [e.target, e.attacker])).toEqual(expect.arrayContaining([[b.id, a.id], [a.id, c.id]]));
      expect(of(log, 'slamCancel')).toHaveLength(0);
      break;
    }
    expect([a.kos, c.kos, w.lifts.length]).toEqual([1, 1, 0]);
  });

  it('a rival who is knocked out leaves alone, and does not come back in', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 6, 0), c = join(w, 0, 6);
    cast(w, a);
    w.pending.push({ target: b.id, attacker: a.id, weapon: 'rocket', amount: 100, x: 0, z: 0, burn: false });
    run(w, 1);
    expect(ownLift(w, a)!.members).toEqual([a.id, c.id]);
    spawnFighter(w, b, { x: 2, z: 2, yaw: 0 });
    run(w, 10);
    expect([gravityAt(w, b), b.kart.air]).toEqual([RELIEF.gravity, 0]);
  });

  it('a reset or a removed caster ends it, and touching down in the warning gives another try', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 6, 0);
    cast(w, a);
    spawnFighter(w, a, { x: 0, z: 0, yaw: 0 });
    expect(gravityAt(w, b)).toBe(RELIEF.gravity);
    cast(w, a);
    w.fighters = w.fighters.filter((f) => f !== a);
    expect(of(run(w, 1), 'liftEnd')).toMatchObject([{ reason: 'lost' }]);
    const { w: bay, f } = on(BAY, 0, 0, D.top);
    up(bay, f, D.top + 1);
    run(bay, 1, f);
    f.kart.y = D.top - 0.05;
    expect(of(run(bay, 1), 'slamCancel')).toMatchObject([{ reason: 'landed' }]);
    f.kart.y = D.top + 2;
    f.kart.air = 1;
    expect(of(run(bay, 1, f), 'slamLock')).toHaveLength(1);
  });

  it('the key for coming back starts nothing', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 6, 0);
    a.manualRespawn = true;
    cast(w, a);
    w.pending.push({ target: a.id, attacker: b.id, weapon: 'rocket', amount: 100, x: 0, z: 0, burn: false });
    run(w, 1);
    run(w, 200);
    const log = run(w, 5, a);
    expect(log.map((e) => e.type)).toEqual(['respawn']);
  });
});

describe('several at once', () => {
  it('two on the same tick: the lower id lifts, whatever the order, and the other keeps theirs', () => {
    for (const turn of [false, true]) {
      const w = field(), a = join(w, 0, 0), b = join(w, 5, 0), c = join(w, 10, 0);
      if (turn) w.fighters.reverse();
      for (const f of [a, b]) equip(f, 'utha');
      all(w, [[a, FIRE], [b, FIRE]]);
      expect(w.lifts).toHaveLength(1);
      expect(w.lifts[0].owner).toBe(a.id);
      expect([...w.lifts[0].members].sort()).toEqual([a.id, b.id, c.id]);
      expect([a.ammo, b.ammo, b.weapon]).toEqual([0, 1, 'utha']);
      // Not while in it, and then it works.
      run(w, 2);
      run(w, 1, b);
      expect(b.ammo).toBe(1);
      run(w, FULL);
      run(w, 1, b);
      expect(w.lifts).toMatchObject([{ owner: b.id }]);
    }
  });

  it('two far apart share nobody, and only one of them ends', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 20, 0), mid = join(w, 10, 0);
    for (const f of [a, b]) equip(f, 'utha');
    all(w, [[a, FIRE], [b, FIRE]]);
    expect(w.lifts.map((l) => l.members)).toEqual([[a.id, mid.id], [b.id]]);
    w.pending.push({ target: a.id, attacker: b.id, weapon: 'rocket', amount: 100, x: 0, z: 0, burn: false });
    run(w, 1);
    expect([gravityAt(w, mid), gravityAt(w, b)]).toEqual([RELIEF.gravity, LOW]);
  });

  it('two slams that land on the same tick each count once for everybody', () => {
    const w = field(), a = join(w, -6, 0), b = join(w, 6, 0), c = join(w, 0, 0);
    for (const [f, x] of [[a, -6], [b, 6]] as const) { up(w, f, 3); at(f, x, 3, 0); }
    at(a, -6, 3, 0);
    all(w, [[a, FIRE], [b, FIRE]]);
    const log = run(w, WARN + 12);
    expect(of(log, 'slamImpact')).toHaveLength(2);
    expect(of(log, 'damage').filter((e) => e.target === c.id).map((e) => e.amount)).toEqual([30, 30]);
    expect([a.hp, b.hp, c.hp]).toEqual([100, 100, 40]);
  });
});

describe('with the other weapons', () => {
  it('a shield stops the harm, not the shove, and Maaro takes it in', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 3, 0), c = join(w, -3, 0);
    Object.assign(b, { weapon: 'shield', shield: 200, ammo: 200 });
    equip(c, 'maaro');
    run(w, 1, c);
    const under = join(w, 0.4, 0);
    Object.assign(under, { weapon: 'shield', shield: 200, ammo: 200 });
    const log = slam(w, a);
    expect([b.hp, c.hp, under.hp]).toEqual([100, 100, 100]);
    expect(of(log, 'blocked').map((e) => e.target).sort()).toEqual([b.id, under.id].sort());
    expect(c.absorb).toMatchObject({ charge: 60 });
    expect(b.kart.vx).toBeGreaterThan(0);
    // Left standing under it, it is not hit again as the two come apart.
    run(w, 60);
    expect(under.hp).toBe(100);
    expect(Math.hypot(a.kart.x - under.kart.x, a.kart.z - under.kart.z)).toBeGreaterThan(2);
  });

  it('a thrown kart in a lift flies as shown, also when time runs out on the way', () => {
    for (const left of [200, 15, 0]) {
      const w = field(), a = join(w, 0, 0), b = join(w, 0, 6);
      equip(a, 'tow');
      a.ammo = 0;
      w.tows.push({ id: 900, owner: a.id, target: b.id, at: w.tick - 60, until: w.tick + 200, from: 7 });
      if (left) w.lifts.push({ id: 901, owner: b.id, at: w.tick, until: w.tick + left, members: [b.id], slam: null });
      if (left) Object.assign(b, { weapon: 'utha', ammo: 0 });
      at(b, 0, 1, 6, { vx: 15 });
      a.fireHeld = false;
      run(w, 1, a);
      expect(b.flung).not.toBeNull();
      // The same throw again, from the state at the press.
      const v = field(), c = join(v, 0, 0), d = join(v, 0, 6);
      Object.assign(d.kart, { ...b.kart, vx: 0, vy: 0, vz: 0 });
      v.tick = w.tick;
      v.tows.push({ id: 900, owner: c.id, target: d.id, at: 0, until: 1e6, from: 7 });
      v.lifts = structuredClone(w.lifts).map((l) => ({ ...l, owner: d.id, members: [d.id] }));
      Object.assign(d.kart, { vx: 15 });
      const path = Array.from({ length: 5 }, () => ({ x: 0, y: 0, z: 0 }));
      const end = flingPath(v, v.tows[0], path)!;
      Object.assign(b.kart, { vx: end.launch.vx, vy: end.launch.vy, vz: end.launch.vz });
      run(w, Math.round(end.seconds * 60));
      expect(b.kart.x).toBeCloseTo(path[4].x, 5);
      expect(b.kart.y).toBeCloseTo(path[4].y, 5);
      expect(b.kart.z).toBeCloseTo(path[4].z, 5);
      if (left === 200) expect(end.end).toBe('spent');
      if (!left) expect(end.end).toBe('landed');
    }
  });

  it('a computer driver throws further in low gravity, but not at anyone out of the time a throw counts', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 0, 6);
    w.tows.push({ id: 900, owner: a.id, target: b.id, at: w.tick - 60, until: w.tick + 200, from: 7 });
    b.kart.vx = 18;
    const normal = TOW.fling.fast * ((2 * TOW.fling.up) / RELIEF.gravity) + 2.1, low = TOW.fling.fast * TOW.fling.window + 2.1;
    const rival = [{ x: (normal + low) / 2, z: 6 }];
    expect(throwsNow(w, w.tows[0], rival)).toBe(false);
    w.lifts.push({ id: 901, owner: b.id, at: w.tick, until: w.tick + 200, members: [b.id], slam: null });
    expect(throwsNow(w, w.tows[0], rival)).toBe(true);
    expect(throwsNow(w, w.tows[0], [{ x: low + 1, z: 6 }])).toBe(false);
  });

  it('thrown off a cable in the warning, the dive is off and the lift goes on', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 0, 6);
    up(w, b, 3);
    run(w, 1, b);
    equip(a, 'tow');
    a.ammo = 0;
    w.tows.push({ id: 900, owner: a.id, target: b.id, at: w.tick - 60, until: w.tick + 200, from: 7 });
    const log = run(w, 1, a);
    expect(of(log, 'towFling')).toHaveLength(1);
    expect(of(log, 'slamCancel')).toMatchObject([{ reason: 'thrown' }]);
    expect(ownLift(w, b)).toMatchObject({ slam: null });
    expect(of(run(w, 1, b), 'slamLock')).toHaveLength(1);
    expect(b.flung).toBeNull();
  });

  it('a parcel takes the caster, and with that the lift', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 9, 0);
    cast(w, a);
    w.parcels = [{ id: 999, attacker: b.id, passer: b.id, carrier: a.id, x: 0, y: 0, z: 0, due: w.tick + 40, lock: 0, barred: 0, passes: 0 }];
    run(w, 25);
    a.kart.y = 4;
    run(w, 1, a);
    const log = run(w, 60);
    expect(of(log, 'ko')).toMatchObject([{ target: a.id, weapon: 'parcel' }]);
    expect(of(log, 'slamCancel')).toHaveLength(1);
    expect(of(log, 'slamImpact')).toHaveLength(0);
  });

  it('Ruko catches shots and nothing of the slam. A bomb finds a lifted kart', () => {
    const w = field(), a = join(w, 0, 0), b = join(w, 3, 0);
    equip(b, 'ruko');
    run(w, 1, b);
    slam(w, a);
    expect([b.hp, b.ruko!.shots.length]).toEqual([40, 0]);
    const v = field(), c = join(v, 0, 0), d = join(v, 0, 5);
    cast(v, c);
    v.strikes.push({ id: 500, owner: c.id, at: v.tick - ticks(AIRSTRIKE.warning) + 30, x: 0, z: 5, yaw: Math.PI / 2 });
    v.nextId = 600;
    const log = run(v, 120);
    expect(of(log, 'damage').some((e) => e.target === d.id && e.weapon === 'airstrike')).toBe(true);
  });
});

describe('further copies', () => {
  const doubled = (copies: number) => {
    const w = field(), a = join(w, 0, 0);
    equip(a, 'utha');
    a.stack = { id: 77, stage: 'kept', copies, full: U.ammo, held: 0, lock: false };
    return { w, a };
  };

  it('the slot stays taken until the dive is over, then the next one is whole', () => {
    const { w, a } = doubled(2);
    const first = run(w, 1, a);
    run(w, 40);
    run(w, 1, a);
    expect([a.weapon, a.ammo, a.stack!.copies]).toEqual(['utha', 0, 2]);
    const log = run(w, 40);
    expect(log.map((e) => e.type).filter((t) => t !== 'land')).toEqual(['slamImpact', 'liftEnd', 'copyNext']);
    expect([a.weapon, a.ammo, a.stack!.copies]).toEqual(['utha', 1, 1]);
    run(w, 30);
    const second = run(w, 1, a);
    expect(of(first, 'activate')).toHaveLength(1);
    expect(of(second, 'activate')).toHaveLength(0);
    expect(of(second, 'lift')).toHaveLength(1);
    expect(of(run(w, FULL + 5), 'weaponEmpty')).toHaveLength(1);
  });

  it('a press for the slam that comes just too late does not start the next', () => {
    for (const late of [0, 1, 10, ticks(U.rest) - 2]) {
      const { w, a } = doubled(2);
      run(w, 1, a);
      run(w, FULL - 1 + late);
      expect(of(run(w, 1, a), 'fire'), `${late}`).toHaveLength(0);
      expect(a.stack).toMatchObject({ copies: 1 });
      run(w, ticks(U.rest));
      expect(of(run(w, 1, a), 'fire')).toHaveLength(1);
    }
  });
});

it('an empty lift costs a browser and a server nothing they did not have', () => {
  const w = field(), a = join(w, 0, 0);
  equip(a, 'utha');
  stepWorld(w, new Map([[a.id, FIRE]]), false, a);
  expect(ownLift(w, a)).toMatchObject({ members: [a.id] });
  expect(liftLeft(w, w.lifts[0])).toBe(4);
});

it.each(MAPS.map((m) => [m.name, m] as const))('eight at once on %s, with everything there is: every lock has one end, and nobody is in two lifts', (_, map) => {
  const rand = random(5);
  const total = { lift: 0, slamLock: 0, slamImpact: 0, slamCancel: 0 };
  const w = createWorld(map, 9);
  const fs = map.spawns.slice(0, 8).map((at, i) => addFighter(w, { name: `${i}`, at }));
  const keys = new Map(fs.map((f) => [f.id, NO_COMBAT_INPUT]));
  const locked = new Set<number>(), open = new Set<number>(), hit = new Set<string>();
  for (let t = 0; t < 12000; t++) {
    for (const f of fs) {
      if (f.alive && !f.weapon && rand() < 0.02) equip(f, rand() < 0.7 ? 'utha' : WEAPON_IDS[Math.floor(rand() * WEAPON_IDS.length)]);
      if (rand() < 0.08) keys.set(f.id, press({ throttle: rand() < 0.8, brake: rand() < 0.2, steer: Math.floor(rand() * 3) - 1, fire: rand() < 0.4, jump: rand() < 0.2, boost: rand() < 0.3 }));
    }
    // Knocked out at any moment, also in the warning and the dive.
    for (const f of fs) if (f.alive && rand() < 0.004) w.pending.push({ target: f.id, attacker: 0, weapon: 'rocket', amount: 100, x: 0, z: 0, burn: false });
    stepWorld(w, keys);
    for (const e of w.events) {
      if (e.type in total) total[e.type as keyof typeof total]++;
      if (e.type === 'lift') { expect(open.has(e.use)).toBe(false); open.add(e.use); }
      if (e.type === 'liftEnd') { expect(open.delete(e.use)).toBe(true); expect(locked.has(e.use)).toBe(false); }
      if (e.type === 'slamLock') { expect(locked.has(e.use)).toBe(false); locked.add(e.use); }
      if (e.type === 'slamImpact' || e.type === 'slamCancel') expect(locked.delete(e.use)).toBe(true);
      if (e.type === 'damage' && e.weapon === 'utha') {
        const key = `${w.tick} ${e.attacker} ${e.target}`;
        expect(hit.has(key)).toBe(false);
        expect(e.attacker).not.toBe(e.target);
        hit.add(key);
      }
    }
    const members = w.lifts.flatMap((l) => l.members);
    expect(new Set(members).size).toBe(members.length);
    expect(new Set(w.lifts.map((l) => l.owner)).size).toBe(w.lifts.length);
    expect([...open].sort()).toEqual(w.lifts.map((l) => l.id).sort());
    for (const f of fs) {
      expect(Number.isFinite(f.kart.x + f.kart.y + f.kart.z + f.kart.vx + f.kart.vy + f.kart.vz)).toBe(true);
      expect(f.kart.y).toBeGreaterThan(-0.2);
      if (f.weapon === 'utha' && !f.ammo) expect(ownLift(w, f)).toBeDefined();
    }
  }
  console.log(map.name, total);
  expect(Math.min(total.lift, total.slamLock, total.slamImpact, total.slamCancel)).toBeGreaterThan(3);
});
