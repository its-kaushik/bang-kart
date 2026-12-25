import { describe, expect, it } from 'vitest';
import { explode, hurt } from '../../src/shared/combat/damage';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { createWorld, addFighter } from '../../src/shared/combat/world';
import { AIR_THRUST } from '../../src/shared/flight';
import { DEPOT_07 } from '../../src/shared/map';
import { box, field, join, of, run } from './helpers';

const N = NO_COMBAT_INPUT;
const flipAt = (keys: Partial<CombatInput>) => (t: number): CombatInput => ({ ...N, ...(t === 20 ? keys : {}), jump: t === 0 || t === 20 });
const kill = (w: World, target: Fighter, by: Fighter) => hurt(w, target, by.id, 'rocket', 500, 0, 0);

describe('stunt fuel', () => {
  const trick = (keys: Partial<CombatInput>, fuel = 40) => {
    const w = field();
    const f = join(w, 0, 0);
    f.kart.vz = 20;
    f.kart.fuel = fuel;
    const log = run(w, 90, f, flipAt(keys));
    return { stunts: of(log, 'stunt'), rewards: of(log, 'boostReward'), fuel: f.kart.fuel, w, f, log };
  };

  it.each([['front', { throttle: true }, 10], ['back', { brake: true }, 15], ['roll', { steer: 1 }, 15]] as const)('a clean %s flip is one payment on landing', (kind, keys, fuel) => {
    const { stunts, rewards, f, log } = trick(keys);
    expect(stunts).toMatchObject([{ fighter: f.id, trick: kind, clean: true, fuel }]);
    expect(stunts[0].tick).toBe(of(log, 'land')[0].tick);
    expect(rewards).toHaveLength(0);
  });

  it('two turns pay 20 instead of the others, and a tilted landing no bonus', () => {
    for (const [done, roll, fuel] of [[{ rolls: 1, backs: 1 }, 0, 25], [{ rolls: 2 }, 0.5, 20], [{ fronts: 3 }, 0, 25], [{ fronts: 1 }, 0.5, 5], [{ backs: 1 }, 2, 0]] as const) {
      const w = field();
      const f = join(w, 0, 10);
      Object.assign(f.kart, { y: 0.3, air: 1, airTime: 60, vz: 5, fuel: 10, boostWait: 120, autoLevel: 0, roll, ...done });
      const log = run(w, 30, f, N);
      expect(f.kart.fuel).toBe(10 + fuel);
      expect(of(log, 'stunt')).toHaveLength(Number(fuel > 0));
    }
  });

  it('never overfills the tank, and still says what was done', () => {
    expect(trick({ brake: true }, 95)).toMatchObject({ stunts: [{ fuel: 5 }], fuel: 100 });
    expect(trick({ brake: true }, 100)).toMatchObject({ stunts: [{ fuel: 0 }], fuel: 100 });
  });

  it('pays nothing after a knockout or a reset in the air, or for a guess', () => {
    for (const end of ['ko', 'reset', 'guess'] as const) {
      const w = field();
      const [f, foe] = [join(w, 0, 0), join(w, 80, 80)];
      f.kart.vz = 20;
      f.kart.fuel = 40;
      let stunts = 0;
      for (let t = 0; t < 300; t++) {
        if (t === 50 && end === 'ko') kill(w, f, foe);
        if (t === 50 && end === 'reset') { spawnFighter(w, f, { x: 0, z: 0, yaw: 0 }); expect(f.kart).toMatchObject({ rolls: 0, pitch: 0, airThrust: 1 }); }
        stepWorld(w, new Map([[f.id, flipAt({ steer: 1 })(t)]]), end !== 'guess', f);
        stunts += w.events.filter((e) => e.type === 'stunt').length;
        if (t === 50 && end === 'ko') expect(f.kart).toMatchObject({ rolls: 0, flip: 0, airThrust: 1, pitch: 0 });
      }
      expect(stunts, end).toBe(0);
    }
  });

  it('a knockout from the air pays 30 once, and says so', () => {
    for (const air of [1, 0]) {
      const w = field();
      const [f, foe] = [join(w, 0, 0), join(w, 80, 80)];
      Object.assign(f.kart, { y: air * 5, air, fuel: 20 });
      kill(w, foe, f);
      const log = run(w, 1, f, N);
      expect(of(log, 'boostReward')).toHaveLength(1);
      expect(of(log, 'boostReward')[0]).toMatchObject({ reason: 'ko', fuel: 30 });
      expect(of(log, 'boostReward')[0].air).toBe(air ? true : undefined);
      expect(f.kart.fuel).toBe(50);
    }
  });

  it('keeps manual control through a respawn', () => {
    const w = field();
    const f = join(w, 0, 0);
    f.kart.autoLevel = 0;
    spawnFighter(w, f, { x: 5, z: 5, yaw: 0 });
    expect(f.kart.autoLevel).toBe(0);
  });

  it('flying into a rival is an ordinary bump, not a ram', () => {
    const w = field();
    const [f, foe] = [join(w, 0, -4), join(w, 0, 0)];
    for (const k of [f.kart, foe.kart]) Object.assign(k, { y: 5, air: 1 });
    f.kart.vz = 30;
    const log = run(w, 12, f, { ...N, boost: true });
    expect(f.kart.boosting).toBe(AIR_THRUST);
    expect(of(log, 'bump').length).toBeGreaterThan(0);
    expect(of(log, 'ram')).toHaveLength(0);
    expect(foe.hp).toBe(100);
  });
});

describe('perfect dodge', () => {
  interface Setup { at?: number; keys?: Partial<CombatInput>; x?: number; prepare?: (w: World, me: Fighter, foe: Fighter) => void; each?: (w: World, t: number, me: Fighter, foe: Fighter) => void; solids?: Parameters<typeof field>[0] }
  /** A rival 30 m behind fires at a standing kart, which presses Q on tick `at`. The rocket would arrive on about tick 40. */
  const shot = ({ at = -1, keys = {}, x = 0, prepare, each, solids }: Setup) => {
    const w = field(solids);
    const [me, foe] = [join(w, x, 0), join(w, 0, -30)];
    me.kart.fuel = 20;
    equip(foe, 'rocket');
    prepare?.(w, me, foe);
    const events: World['events'] = [];
    // The lowest it got, because a respawn fills it up again.
    let hp = 100;
    for (let t = 0; t < 260; t++) {
      each?.(w, t, me, foe);
      stepWorld(w, new Map([[me.id, { ...N, ...(t === at ? keys : {}), jump: t === at }], [foe.id, { ...N, fire: t === 0 }]]));
      events.push(...structuredClone(w.events));
      hp = Math.min(hp, me.hp);
    }
    return { dodges: events.flatMap((e) => (e.type === 'dodge' ? [e] : [])), hp, me, w, events };
  };
  const times = Array.from({ length: 45 }, (_, t) => t);
  const paid = (o: Setup = {}) => times.filter((at) => shot({ ...o, at }).dodges.length);
  const good = paid();

  it('pays 15 for a jump at the last moment, once', () => {
    expect(good.length).toBeGreaterThanOrEqual(3);
    // From 0.15 to 0.18 seconds in which Q pays, all within a third of a second of the hit.
    expect(good).toEqual(Array.from({ length: 10 }, (_, i) => good[0] + i));
    for (const at of good) {
      const { dodges, hp, me } = shot({ at });
      expect(dodges).toMatchObject([{ fighter: me.id, fuel: 15 }]);
      expect(hp).toBe(100);
    }
  });

  it('pays nothing for a jump that is too early, too late or not made', () => {
    expect(shot({}).hp).toBe(0);
    for (const at of times.filter((t) => !good.includes(t))) expect(shot({ at }).dodges).toHaveLength(0);
    expect(good.some((t) => t < 20)).toBe(false);
    expect(shot({ at: good[good.length - 1] + 5 }).hp).toBe(0);
  });

  it('pays for a flip to the side, whose own jump was not the dodge', () => {
    let found = 0;
    for (const at of times) for (const x of [0.6, 1]) {
      // Already off the ground and falling, right in the rocket's way.
      const r = shot({ at, x, keys: { steer: -1 }, each: (_, t, me) => { if (t === at) Object.assign(me.kart, { air: 1, y: 0.2, vy: -1 }); } });
      if (r.dodges.length) { found++; expect(r.hp).toBe(100); expect(r.dodges).toHaveLength(1); }
    }
    expect(found).toBeGreaterThan(0);
  });

  it('pays nothing for a rocket that was never going to hit', () => {
    for (const x of [1.4, 2, 4]) expect(paid({ x })).toEqual([]);
    // Nor for one that something solid stops.
    expect(paid({ solids: [box(0, -4, 3, 0.4, 2)] })).toEqual([]);
  });

  it('pays nothing for your own rocket, or behind a shield or spawn protection', () => {
    const at = good[1];
    expect(shot({ at, each: (w, _, me) => { for (const p of w.projectiles) p.owner = me.id; } }).dodges).toHaveLength(0);
    expect(shot({ at, prepare: (_, me) => { me.protection = 200; } }).dodges).toHaveLength(0);
    expect(shot({ at, prepare: (_, me) => { me.shield = 200; } }).dodges).toHaveLength(0);
    // Raised after the jump.
    expect(shot({ at, each: (_, t, me) => { if (t === at + 3) me.shield = 200; } }).dodges).toHaveLength(0);
  });

  it('pays nothing once the rocket has been turned round', () => {
    const at = good[1];
    expect(shot({ at, each: (w, t, me) => { if (t === at + 2) for (const p of w.projectiles) { p.owner = me.id; p.vz *= -1; } } }).dodges).toHaveLength(0);
  });

  it('pays nothing when the same rocket still hurts, and still pays when it bursts out of reach', () => {
    const at = good[1];
    const near = shot({ at, solids: [box(0, 3.5, 5, 0.4, 3)] });
    expect(near.hp).toBeLessThan(100);
    expect(near.dodges).toHaveLength(0);
    const far = shot({ at, solids: [box(0, 7, 5, 0.4, 3)] });
    expect(far.hp).toBe(100);
    expect(far.dodges).toHaveLength(1);
  });

  it('pays once for a jump and a flip at the same rocket, and once each for two karts', () => {
    const at = good[0];
    const w = field();
    const [a, b, foe] = [join(w, -0.9, 0), join(w, 0.9, 0.9), join(w, 0, -30)];
    b.kart.x = 1.1;
    equip(foe, 'rocket');
    const seen: number[] = [];
    for (let t = 0; t < 200; t++) {
      const q = { ...N, jump: t === at || t === at + 6, brake: t === at + 6 };
      stepWorld(w, new Map([[a.id, q], [b.id, q], [foe.id, { ...N, fire: t === 0 }]]));
      for (const e of w.events) if (e.type === 'dodge') seen.push(e.fighter);
    }
    expect([...seen].sort()).toEqual([...new Set(seen)].sort());
    expect(seen.length).toBeGreaterThan(0);
    expect(w.dodges).toHaveLength(0);
  });

  it('is never worked out from a guess, and nobody is immune while dodging', () => {
    const w = field();
    const [me, foe] = [join(w, 0, 0), join(w, 0, -30)];
    equip(foe, 'rocket');
    for (let t = 0; t < 100; t++) {
      stepWorld(w, new Map([[me.id, { ...N, jump: t === good[1] }], [foe.id, { ...N, fire: t === 0 }]]), false, me);
      expect(w.dodges).toHaveLength(0);
    }
    const real = shot({ at: good[1], each: (v, t, k, f) => { if (t === good[1] + 5) explode(v, k.kart.x, k.kart.y + 0.7, k.kart.z, { owner: f.id, weapon: 'grenade', blast: { damage: 50, inner: 2, radius: 4, knockback: 0 } }); } });
    expect(real.hp).toBe(50);
  });

  it('costs little: eight karts jumping under a sky full of rockets', () => {
    const w = createWorld(DEPOT_07, 3);
    const all = DEPOT_07.spawns.map((at, i) => addFighter(w, { name: `${i}`, at }));
    const began = performance.now();
    for (let t = 0; t < 1200; t++) {
      for (const f of all) if (t % 60 === 0) equip(f, 'rocket');
      stepWorld(w, new Map(all.map((f, i) => [f.id, { ...N, throttle: true, steer: (t + i * 40) % 160 < 40 ? 1 : 0, boost: true, brake: t % 50 < 15, fire: t % 60 === 5, jump: (t + i) % 12 === 0 }])));
    }
    expect((performance.now() - began) / 1200).toBeLessThan(2);
  });
});
