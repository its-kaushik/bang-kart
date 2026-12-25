import { describe, expect, it } from 'vitest';
import { circleVsBox, segmentHitsBox, type Box, type Contact } from '../src/shared/collision';
import { FixedLoop } from '../src/shared/fixedLoop';
import {
  createEvents, createKart, forwardSpeed, NO_INPUT, sideSpeed, stepKart, type KartInput, type KartState,
} from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { HANDLING, SIM } from '../src/shared/tuning';

const ev = createEvents();
const input = (o: Partial<KartInput>): KartInput => ({ ...NO_INPUT, ...o });
const run = (k: KartState, i: KartInput, seconds: number, solids: readonly Box[] = []) => {
  for (let t = 0; t < Math.round(seconds * SIM.tickRate); t++) stepKart(k, i, solids, SIM.dt, ev);
  return k;
};
const secondsUntil = (k: KartState, i: KartInput, done: () => boolean) => {
  let t = 0;
  while (!done() && t < 600) { stepKart(k, i, [], SIM.dt, ev); t++; }
  return t * SIM.dt;
};
const speed = (k: KartState) => Math.hypot(k.vx, k.vz);
const GO = input({ throttle: true });

describe('straight-line handling', () => {
  it('reaches top speed in about 1.8 s and holds it', () => {
    const k = createKart(0, 0, 0);
    const t = secondsUntil(k, GO, () => forwardSpeed(k) >= HANDLING.topSpeed - 0.01);
    expect(t).toBeGreaterThan(1.65);
    expect(t).toBeLessThan(1.95);
    expect(speed(run(k, GO, 3))).toBeCloseTo(HANDLING.topSpeed, 3);
  });
  it('brakes from top speed in about 0.7 s, then reverses', () => {
    const k = run(createKart(0, 0, 0), GO, 3);
    const brake = input({ brake: true });
    const t = secondsUntil(k, brake, () => forwardSpeed(k) <= 0);
    expect(t).toBeGreaterThan(0.6);
    expect(t).toBeLessThan(0.8);
    expect(forwardSpeed(run(k, brake, 3))).toBeCloseTo(-HANDLING.reverseSpeed, 3);
  });
  it('reverses as fast as it drives, but takes longer to get there', () => {
    expect(HANDLING.reverseSpeed).toBe(HANDLING.topSpeed);
    const k = createKart(0, 0, 0);
    const back = input({ brake: true });
    // Backing out of a corner stays quick. Only the higher speeds are slow to reach.
    expect(secondsUntil(k, back, () => forwardSpeed(k) <= -8)).toBeLessThan(0.75);
    const t = 0.65 + secondsUntil(k, back, () => forwardSpeed(k) <= 0.01 - HANDLING.reverseSpeed);
    expect(t).toBeGreaterThan(2.1);
    expect(t).toBeLessThan(2.5);
  });
  it('coasts to a stop without input', () => {
    expect(speed(run(run(createKart(0, 0, 0), GO, 3), NO_INPUT, 5))).toBeLessThan(0.01);
  });
});

describe('steering', () => {
  it('turns right on +1 and flips when reversing', () => {
    expect(run(createKart(0, 0, 0), input({ throttle: true, steer: 1 }), 1).yaw).toBeLessThan(-0.5);
    expect(run(createKart(0, 0, 0), input({ brake: true, steer: 1 }), 1).yaw).toBeGreaterThan(0.5);
  });
  it.each([['driving', { throttle: true }], ['reversing', { brake: true }]])('never spins out in a slide while %s', (_, go) => {
    const k = run(createKart(0, 0, 0), input(go), 4);
    let widest = 0;
    for (let i = 0; i < 90; i++) {
      run(k, input({ ...go, steer: 1, handbrake: true }), SIM.dt);
      if (speed(k) > 6) widest = Math.max(widest, Math.atan2(Math.abs(sideSpeed(k)), Math.abs(forwardSpeed(k))));
    }
    expect(widest).toBeGreaterThan(0.3);
    expect(widest).toBeLessThan(HANDLING.slipMax);
  });
  it('is mirror-symmetric', () => {
    const l = run(createKart(0, 0, 0), input({ throttle: true, steer: -1 }), 2);
    const r = run(createKart(0, 0, 0), input({ throttle: true, steer: 1 }), 2);
    expect(l.x).toBeCloseTo(-r.x, 6);
    expect(l.z).toBeCloseTo(r.z, 6);
  });
  it('responds within a tenth of a second', () => {
    const k = run(createKart(0, 0, 0), GO, 2);
    run(k, input({ throttle: true, steer: -1 }), 0.1);
    expect(k.yawRate).toBeGreaterThan(HANDLING.yawRateFast * 0.5);
  });
  it('keeps most of its speed and recovers grip after a corner', () => {
    const k = run(createKart(0, 0, 0), GO, 2);
    run(k, input({ throttle: true, steer: -1 }), 1);
    expect(speed(k)).toBeGreaterThan(16);
    run(k, GO, 0.4);
    expect(Math.abs(sideSpeed(k))).toBeLessThan(0.5);
  });
  it('handbrake turns tighter, slides, and never spins out', () => {
    const grip = run(createKart(0, 0, 0), GO, 2);
    const slide = run(createKart(0, 0, 0), GO, 2);
    run(grip, input({ throttle: true, steer: -1 }), 0.7);
    run(slide, input({ throttle: true, steer: -1, handbrake: true }), 0.7);
    expect(slide.yaw).toBeGreaterThan(grip.yaw * 1.2);
    expect(Math.abs(sideSpeed(slide))).toBeGreaterThan(Math.abs(sideSpeed(grip)) * 1.5);
    for (let i = 0; i < 180; i++) {
      stepKart(slide, input({ throttle: true, steer: -1, handbrake: true }), [], SIM.dt, ev);
      expect(Math.abs(Math.atan2(sideSpeed(slide), forwardSpeed(slide)))).toBeLessThan(1.2);
    }
    run(slide, GO, 0.8);
    expect(Math.abs(sideSpeed(slide))).toBeLessThan(1);
  });
});

describe('collision', () => {
  const wall: Box = { x: 0, z: 30, yaw: 0, hx: 200, hz: 0.5, height: 1 };
  it('slides along a wall after a glancing hit and keeps speed', () => {
    const k = createKart(0, 26, Math.PI / 2 - 0.3);
    k.vx = Math.sin(k.yaw) * 22;
    k.vz = Math.cos(k.yaw) * 22;
    run(k, GO, 1, [wall]);
    expect(k.z).toBeLessThanOrEqual(29.5 - HANDLING.radius + 1e-6);
    expect(speed(k)).toBeGreaterThan(19);
    expect(k.x).toBeGreaterThan(18);
  });
  it('loses speed head-on and can always back away', () => {
    const k = createKart(0, 20, 0);
    run(k, GO, 3, [wall]);
    expect(speed(k)).toBeLessThan(2);
    run(k, input({ brake: true, steer: 1 }), 1, [wall]);
    expect(k.z).toBeLessThan(26);
  });
  it('pushes out along the right normal for rotated boxes', () => {
    const out: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
    const box: Box = { x: 0, z: 0, yaw: Math.PI / 4, hx: 5, hz: 1, height: 2 };
    expect(circleVsBox(1.2, 1.2, 1, box, out)).toBe(true);
    expect(out.nx).toBeCloseTo(Math.SQRT1_2, 5);
    expect(out.nz).toBeCloseTo(Math.SQRT1_2, 5);
    // The long axis runs along (+x, -z), so this point beyond the short side is clear.
    expect(circleVsBox(2.5, 2.5, 1, box, out)).toBe(false);
    expect(circleVsBox(3, -3, 1, box, out)).toBe(true);
  });
  it('sight lines respect height', () => {
    const box: Box = { x: 0, z: 5, yaw: 0, hx: 2, hz: 1, height: 2 };
    expect(segmentHitsBox(0, 1, 0, 0, 1, 10, box, 0)).toBe(true);
    expect(segmentHitsBox(0, 3, 0, 0, 3, 10, box, 0)).toBe(false);
    expect(segmentHitsBox(5, 1, 0, 5, 1, 10, box, 0)).toBe(false);
  });
});

describe('Depot 07', () => {
  const { solids, spawns, halfX, halfZ } = DEPOT_07;
  const c: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
  const blocked = (x: number, z: number, r: number) => solids.some((s) => circleVsBox(x, z, r, s, c));

  it('has clear spawns and a clear centre and perimeter road', () => {
    for (const s of spawns) expect(blocked(s.x, s.z, 3)).toBe(false);
    expect(blocked(0, 0, 5)).toBe(false);
    for (let x = -40; x <= 40; x++) for (const z of [-34, 34]) expect(blocked(x, z, 4)).toBe(false);
    for (let z = -30; z <= 30; z++) for (const x of [-44, 44]) expect(blocked(x, z, 4)).toBe(false);
  });
  it('has no pocket a kart can be cut off in', () => {
    const r = HANDLING.radius + 0.4;
    const key = (x: number, z: number) => (x + halfX) * 1000 + z + halfZ;
    const open = new Set<number>();
    for (let x = -halfX; x <= halfX; x++) for (let z = -halfZ; z <= halfZ; z++) if (!blocked(x, z, r)) open.add(key(x, z));
    const total = open.size;
    const queue: [number, number][] = [[0, 0]];
    open.delete(key(0, 0));
    let seen = 1;
    while (queue.length) {
      const [x, z] = queue.pop()!;
      for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]] as const) {
        if (Math.abs(nz) <= halfZ && open.delete(key(nx, nz))) { seen++; queue.push([nx, nz]); }
      }
    }
    // Tiny slivers outside the cut corners do not count as playable floor.
    expect(total - seen).toBeLessThan(total * 0.01);
  });
  it('contains a kart driven at random for ten minutes', () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const k = createKart(spawns[0].x, spawns[0].z, spawns[0].yaw);
    for (let i = 0; i < 1200; i++) {
      const reverse = rand() < 0.2;
      run(k, { throttle: !reverse, brake: reverse, steer: Math.floor(rand() * 3) - 1, handbrake: rand() < 0.2 }, 0.5, solids);
      expect(Math.abs(k.x)).toBeLessThan(halfX);
      expect(Math.abs(k.z)).toBeLessThan(halfZ);
      expect(blocked(k.x, k.z, HANDLING.radius - 0.05)).toBe(false);
    }
  });
});

describe('frame-rate independence', () => {
  const script = (tick: number): KartInput => input({
    throttle: tick < 420, steer: tick % 180 < 60 ? -1 : tick % 180 < 110 ? 1 : 0,
    handbrake: tick % 240 > 200, brake: tick > 480,
  });
  const drive = (frame: (i: number) => number) => {
    const loop = new FixedLoop();
    const k = createKart(-26, 34, Math.PI / 2);
    let tick = 0;
    let time = 0;
    for (let i = 0; time < 10 - 1e-6; i++) {
      const dt = Math.min(frame(i), 10 - time);
      time += dt;
      loop.advance(dt, () => stepKart(k, script(tick++), DEPOT_07.solids, SIM.dt, ev));
    }
    return { k, tick };
  };
  it('gives identical results at 30, 60, 144 and uneven frame rates', () => {
    const base = drive(() => 1 / 60);
    expect(base.tick).toBe(600);
    for (const f of [() => 1 / 30, () => 1 / 144, (i: number) => [0.008, 0.03, 0.017][i % 3]]) {
      expect(drive(f)).toEqual(base);
    }
  });
  it('drops time after a long stall instead of jumping', () => {
    let ticks = 0;
    new FixedLoop().advance(30, () => ticks++);
    expect(ticks).toBeLessThanOrEqual(6);
  });
});
