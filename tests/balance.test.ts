import { afterEach, describe, expect, it } from 'vitest';
import { BALANCE, BUILD_05, BUILD_055, parseBalance, setBalance } from '../src/shared/balance';
import { stuntRoom } from '../src/shared/combat/stunts';
import type { Fighter, World } from '../src/shared/combat/types';
import { NO_COMBAT_INPUT as N, spawnFighter, stepWorld } from '../src/shared/combat/world';
import { AIR_THRUST, thrustWait, type Trick } from '../src/shared/flight';
import { createEvents, createKart, NO_INPUT, type KartInput, type KartState } from '../src/shared/kart';
import type { Solid } from '../src/shared/map';
import { driveKart } from '../src/shared/relief';
import { JUMP, SIM } from '../src/shared/tuning';
import { field, join } from './combat/helpers';

afterEach(() => setBalance(BUILD_055));

const ev = createEvents();
const tick = (k: KartState, i: Partial<KartInput> = {}, solids: Solid[] = []) => driveKart(k, { ...NO_INPUT, ...i }, { solids }, SIM.dt, ev);
const ground = (over: Partial<KartState> = {}) => Object.assign(createKart(0, 0, 0), { airThrust: 0 }, over);

describe('presets', () => {
  it('Build 05.5 is what everyone plays, and each change can be tried alone', () => {
    expect(BALANCE).toEqual(BUILD_055);
    expect(parseBalance('build05')).toEqual(BUILD_05);
    expect(parseBalance('air, dodge')).toEqual({ ...BUILD_05, air: BUILD_055.air, dodge: BUILD_055.dodge });
    expect(() => parseBalance('ari')).toThrow(/ari/);
  });

  it('Build 05 still gives all of the thrust back on landing, and lasts two seconds', () => {
    setBalance(BUILD_05);
    const k = Object.assign(createKart(0, 0, 0, 5000), { air: 1 });
    let fired = 0;
    for (let t = 0; t < 200; t++) { tick(k, { boost: true }); fired += Number(k.boosting === AIR_THRUST); }
    expect(fired).toBe(120);
    expect(k.fuel).toBeCloseTo(25, 6);
    k.y = 0.01;
    tick(k);
    expect(k).toMatchObject({ air: 0, airThrust: 1 });
  });
});

describe('thrust coming back', () => {
  it('takes 1.5 seconds on the ground, a third for each half second, and says how long is left', () => {
    const k = ground();
    expect(thrustWait(k)).toBeCloseTo(1.5, 6);
    const seen: number[] = [];
    for (let t = 1; t <= 100; t++) { tick(k); if (t % 30 === 0) seen.push(k.airThrust); }
    [1 / 3, 2 / 3, 1].forEach((v, i) => expect(seen[i]).toBeCloseTo(v, 6));
    expect(k.airThrust).toBe(1);
    expect(thrustWait(k)).toBe(0);
  });

  it('carries over into the next jump, which comes as soon as ever and just as high', () => {
    const k = ground({ air: 1, y: 0.05, vy: -1, vz: 20 });
    while (k.air) tick(k);
    expect(k.airThrust).toBe(0);
    let wait = 0, top = 0;
    while (!k.air) tick(k, { jump: ++wait > 12 });
    expect(wait).toBe(Math.round(JUMP.cooldown * 60) + 1);
    const { airThrust } = k;
    expect(airThrust).toBeCloseTo(12 / 90, 6);
    // Still jumps and flips without any thrust.
    k.airThrust = 0;
    let flipped = false;
    for (let t = 0; k.air; t++) { tick(k, { boost: true, jump: t === 25, steer: t === 25 ? 1 : 0 }); flipped ||= k.flip > 0; if (t < 25) top = Math.max(top, k.y); if (k.air) expect(k.boosting).toBe(0); }
    expect(flipped).toBe(true);
    expect(top).toBeCloseTo(1.5, 1);
  });

  it('nothing comes back in the air: on a wall, a rock, a barrier or a rival', () => {
    const wall: Solid = { kind: 'wall', x: 0, z: 2, yaw: 0, hx: 20, hz: 0.5, height: 9 };
    const k = ground({ air: 1, y: 5, vz: 20 });
    for (let t = 0; k.air; t++) { tick(k, {}, [wall]); expect(k.airThrust).toBe(0); }
    const w = field();
    const [f, under] = [join(w, 0, 0), join(w, 0.2, 0)];
    Object.assign(f.kart, { air: 1, y: 2.5, airThrust: 0.2 });
    let above = 0;
    for (let t = 0; t < 120 && f.kart.air; t++) { stepWorld(w, new Map()); if (f.kart.air) { above += Number(Math.hypot(f.kart.x - under.kart.x, f.kart.z - under.kart.z) < 2); expect(f.kart.airThrust).toBe(0.2); } }
    expect(above).toBeGreaterThan(5);
  });

  it('a touch of one tick gives one tick of it', () => {
    const k = ground({ y: 0 });
    tick(k);
    Object.assign(k, { air: 1, y: 3 });
    for (let t = 0; t < 10; t++) tick(k);
    expect(k.airThrust).toBeCloseTo(1 / 90, 6);
  });
});

describe('stunt fuel', () => {
  /** Comes down on the next tick from a flight with one trick in it. */
  const land = (w: World, f: Fighter, trick: Trick, { clean = true, authority = true } = {}) => {
    Object.assign(f.kart, { air: 1, y: 0.01, vy: -3, airTime: 60, fromX: f.kart.x - 10, fromZ: f.kart.z, autoLevel: 0, roll: clean ? 0 : 0.5 }, { front: { fronts: 1 }, back: { backs: 1 }, roll: { rolls: 1 }, double: { rolls: 2 } }[trick]);
    stepWorld(w, new Map([[f.id, N]]), authority, authority ? undefined : f);
    const e = w.events.find((o) => o.type === 'stunt');
    return e?.type === 'stunt' ? e : null;
  };
  /** `speed` 0 is parked. */
  const drive = (w: World, f: Fighter, seconds: number, speed = 10) => {
    for (let t = 0; t < seconds * 60; t++) { f.kart.vz = speed; f.kart.vx = 0; stepWorld(w, new Map([[f.id, { ...N, throttle: speed > 0 }]])); }
  };
  const setup = (over: Partial<KartState> = {}) => { const w = field(); const f = join(w, 0, 0); Object.assign(f.kart, { fuel: 0, boostWait: 120 }, over); return { w, f }; };
  const noLimit = () => setBalance({ ...BUILD_055, limit: BUILD_05.limit });

  it('the same trick again pays all, half, a quarter, then nothing, the landing bonus included', () => {
    noLimit();
    const { w, f } = setup();
    expect([0, 1, 2, 3, 4].map(() => { const e = land(w, f, 'roll')!; return [e.fuel, e.share, e.clean]; })).toEqual([[15, 1, true], [7.5, 0.5, true], [3.75, 0.25, true], [0, 0, true], [0, 0, true]]);
    expect(land(w, f, 'roll', { clean: false })).toMatchObject({ fuel: 0, trick: 'roll' });
  });

  it('a different trick pays in full again, and so does the first after it', () => {
    noLimit();
    const { w, f } = setup();
    expect((['roll', 'roll', 'back', 'roll', 'roll', 'double', 'double'] as const).map((t) => land(w, f, t)!.share)).toEqual([1, 0.5, 1, 1, 0.5, 1, 0.5]);
  });

  it('left and right rolls are one trick, also with real keys', () => {
    noLimit();
    const { w, f } = setup({ vz: 20 });
    const shares: number[] = [];
    let since = 0;
    for (let t = 0; shares.length < 4 && t < 900; t++) {
      since = f.kart.air ? since + 1 : 0;
      stepWorld(w, new Map([[f.id, { ...N, throttle: !f.kart.air, steer: since === 20 ? (shares.length % 2 ? 1 : -1) : 0, jump: since === 20 || (!f.kart.air && !f.kart.jumpWait) }]]));
      for (const e of w.events) if (e.type === 'stunt') shares.push(e.share);
    }
    expect(shares).toEqual([1, 0.5, 0.25, 0]);
  });

  it('five seconds of driving forget it. Less, a jump in between, or standing still do not', () => {
    noLimit();
    const { w, f } = setup();
    land(w, f, 'roll');
    drive(w, f, 4.9);
    expect(land(w, f, 'roll')!.share).toBe(0.5);
    drive(w, f, 3);
    Object.assign(f.kart, { air: 1, y: 0.5 });
    drive(w, f, 3);
    expect(land(w, f, 'roll')!.share).toBe(0.25);
    drive(w, f, 6, 0);
    expect(land(w, f, 'roll')!.share).toBe(0);
    drive(w, f, 5.1);
    expect(land(w, f, 'roll')!.share).toBe(1);
  });

  it('never adds more than 25 in any five seconds, whatever the tricks', () => {
    const { w, f } = setup();
    const paid: { tick: number; fuel: number }[] = [];
    const order = ['double', 'back', 'roll', 'front'] as const;
    for (let i = 0; i < 60; i++) {
      f.kart.fuel = 0;
      const e = land(w, f, order[i % 4])!;
      paid.push({ tick: w.tick, fuel: e.fuel });
      if (i === 1) expect(e).toMatchObject({ fuel: 0, share: 1, capped: true });
      for (let t = 0; t < 40; t++) stepWorld(w, new Map());
    }
    for (const p of paid) expect(paid.filter((q) => q.tick >= p.tick && q.tick < p.tick + 300).reduce((s, q) => s + q.fuel, 0)).toBeLessThanOrEqual(25);
    expect(paid.reduce((s, q) => s + q.fuel, 0)).toBeGreaterThan(150);
  });

  it('counts only what fitted in the tank', () => {
    const { w, f } = setup({ fuel: 95 });
    expect(land(w, f, 'back')).toMatchObject({ fuel: 5, share: 1, capped: false });
    expect(f.kart.fuel).toBe(100);
    expect(stuntRoom(w, f)).toBe(20);
    expect(land(w, f, 'roll')).toMatchObject({ fuel: 0, capped: false });
    expect(stuntRoom(w, f)).toBe(20);
  });

  it('blames the limit only when the limit is what held the fuel back', () => {
    const { w, f } = setup({ fuel: 85 });
    land(w, f, 'back');
    expect(stuntRoom(w, f)).toBe(10);
    // Full, with less room under the limit than the trick is worth: it was the tank.
    expect(land(w, f, 'roll')).toMatchObject({ fuel: 0, share: 1, capped: false });
    f.kart.fuel = 0;
    expect(land(w, f, 'double')).toMatchObject({ fuel: 10, capped: true });
    f.kart.fuel = 0;
    expect(land(w, f, 'back')).toMatchObject({ fuel: 0, share: 1, capped: true });
  });

  it('leaves every other reward alone', () => {
    const { w, f } = setup();
    land(w, f, 'double');
    expect(stuntRoom(w, f)).toBe(0);
    f.kart.fuel = 0;
    for (const reason of ['ko', 'deflect', 'ram'] as const) w.rewards.push({ fighter: f.id, reason });
    w.rewards.push({ fighter: f.id, reason: 'dodge', rocket: 1, x: 0, y: 0, z: 0 });
    stepWorld(w, new Map());
    expect(f.kart.fuel).toBe(80);
  });

  it('is kept through a respawn, and a guess neither pays nor counts', () => {
    const { w, f } = setup();
    expect(land(w, f, 'roll', { authority: false })).toBeNull();
    expect(f.stunts).toMatchObject({ run: 0, paid: [] });
    land(w, f, 'double');
    spawnFighter(w, f, { x: 0, z: 0, yaw: 0 });
    f.kart.fuel = 0;
    expect(f.kart.airThrust).toBe(1);
    expect(land(w, f, 'double')).toMatchObject({ share: 0.5, fuel: 0, capped: true });
  });
});
