import { describe, expect, it } from 'vitest';
import { circleVsBox, type Contact } from '../../src/shared/collision';
import { CONTROL as C, PICKUPS, ticks } from '../../src/shared/combat/config';
import { decoysLeft, decoysOf, isReversed, reversedLeft } from '../../src/shared/combat/control';
import type { CombatInput, ControlEffect, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { MAPS } from '../../src/shared/maps';
import { meetsKart } from '../../src/shared/relief';
import type { KartState } from '../../src/shared/kart';
import { box, field, FIRE, join, of, run, tap } from './helpers';

const FULL = ticks(C.duration);
const confuse = (w: World, f: Fighter, left = FULL, id = 500): ControlEffect =>
  f.control = { id, attacker: 99, until: w.tick + left, x: f.kart.x, y: f.kart.y, z: f.kart.z, yaw: f.kart.yaw, popped: 0 };
const press = (i: Partial<CombatInput>): CombatInput => ({ ...NO_COMBAT_INPUT, ...i });

describe('Control Uday: the shot', () => {
  it('takes hold of the first rival only, for four seconds, without damage or a shove', () => {
    const w = field();
    const [a, b, c] = [join(w, 0, 0), join(w, 0, 15), join(w, 0, 25)];
    equip(a, 'controlUday');
    const log = run(w, 60, a, tap);
    const [hit] = of(log, 'controlHit');
    expect(of(log, 'controlHit')).toHaveLength(1);
    expect(hit).toMatchObject({ attacker: a.id, target: b.id, until: hit.tick + 240 });
    expect(of(log, 'activate')).toMatchObject([{ fighter: a.id, weapon: 'controlUday' }]);
    expect(of(log, 'fire')[0].shot).toBe(hit.shot);
    expect([a.weapon, b.hp, b.kart.vx, b.kart.vz, c.control]).toEqual([null, 100, 0, 0, null]);
    expect(b.control).toMatchObject({ id: hit.shot, until: hit.until });
  });

  it('is stopped by walls, range, shields, protection and someone affected already', () => {
    const shoot = (set: (w: World, b: Fighter) => void, solids = [] as ReturnType<typeof box>[]) => {
      const w = field(solids);
      const [a, b] = [join(w, 0, 0), join(w, 0, 15)];
      equip(a, 'controlUday');
      set(w, b);
      const before = structuredClone(b.control);
      const log = run(w, 100, a, tap);
      expect(of(log, 'controlHit')).toHaveLength(0);
      expect(b.control).toEqual(before);
      return of(log, 'controlMiss').map((e) => [e.reason, e.target === b.id]);
    };
    expect(shoot(() => undefined, [box(0, 8, 5, 0.3, 3)])).toEqual([['solid', false]]);
    expect(shoot(() => undefined, [box(0, 1.5, 5, 0.3, 3)])).toEqual([['solid', false]]);
    expect(shoot((_, b) => { b.kart.x = 50; })).toEqual([['expired', false]]);
    expect(shoot((_, b) => Object.assign(b, { weapon: 'shield', shield: 250, ammo: 250 }))).toEqual([['blocked', true]]);
    expect(shoot((_, b) => { b.protection = 200; })).toEqual([['blocked', true]]);
    // Neither longer, nor over.
    expect(shoot((w, b) => confuse(w, b, 200))).toEqual([['immune', true]]);
    // In the immunity afterwards.
    expect(shoot((w, b) => confuse(w, b, -2))).toEqual([['immune', true]]);
  });

  it('can be repeated once the immunity is over, and never touches karts on another floor', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 15)];
    confuse(w, b, -ticks(C.immunity) + 5);
    run(w, 6);
    expect(b.control).toBeNull();
    equip(a, 'controlUday');
    expect(of(run(w, 60, a, tap), 'controlHit')).toHaveLength(1);

    const bay = createWorld(MAPS[1], 1);
    const up = addFighter(bay, { name: 'up', at: { x: 0, z: 0, y: MAPS[1].relief!.deck.top, yaw: 0 } });
    const down = addFighter(bay, { name: 'down', at: { x: -8, z: 0, yaw: Math.PI / 2 } });
    equip(down, 'controlUday');
    expect(of(run(bay, 60, down, tap), 'controlHit')).toHaveLength(0);
    expect(up.control).toBeNull();
  });
});

describe('Control Uday: the steering', () => {
  /** The same drive with and without the effect, and with the opposite keys. */
  const compare = (keys: (i: number) => Partial<CombatInput>, n: number, setup: (f: Fighter) => void = () => undefined) => {
    const drive = (confused: boolean, mirror: boolean) => {
      const w = field();
      const f = join(w, 0, 0);
      setup(f);
      if (confused) confuse(w, f);
      run(w, n, f, (i) => {
        const k = keys(i);
        return press(mirror && k.steer ? { ...k, steer: -k.steer } : k);
      });
      return { ...f.kart };
    };
    return { swapped: drive(true, false), mirrored: drive(false, true), plain: drive(false, false) };
  };

  it('swaps left and right once, on the ground and in a drift', () => {
    for (const handbrake of [false, true]) {
      const { swapped, mirrored, plain } = compare((i) => ({ throttle: true, steer: 1, handbrake: handbrake && i > 60 }), 120);
      // `aim` remembers the keys as they are, for flips.
      expect({ ...swapped, aim: 0 }).toEqual({ ...mirrored, aim: 0 });
      expect(Math.sign(swapped.yaw)).toBe(-Math.sign(plain.yaw));
      if (handbrake) expect(swapped.drift).toBeGreaterThan(0);
    }
  });

  it('swaps turning and rolling in the air, but not pitch, and not which way Q flips', () => {
    const air = (f: Fighter) => Object.assign(f.kart, { y: 6, vy: 6, air: 1, vz: 15, jumpHeld: 0 });
    const turn = compare(() => ({ steer: 1, brake: true }), 20, air);
    expect(turn.swapped).toMatchObject({ yaw: turn.mirrored.yaw, pitch: turn.plain.pitch });
    expect(turn.swapped.yaw).toBeCloseTo(-turn.plain.yaw, 9);
    const roll = compare(() => ({ steer: 1, handbrake: true }), 20, air);
    expect(roll.swapped.roll).toBeCloseTo(-roll.plain.roll, 9);
    const flip = compare((i) => ({ steer: 1, jump: i === 3 }), 5, air);
    expect(flip.plain.flip).toBe(4);
    expect(flip.swapped.flip).toBe(4);
    expect(flip.swapped.vx).toBeCloseTo(flip.plain.vx, 6);
  });

  it('gives the held key back on the tick after the last, exactly 240 later', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 15)];
    equip(a, 'controlUday');
    let swapped = 0;
    let last = 0;
    for (let i = 0; i < 400; i++) {
      stepWorld(w, new Map([[a.id, tap(i)], [b.id, press({ throttle: true, steer: 1 })]]));
      if (isReversed(w, b) && b.control!.until !== w.tick + FULL) { swapped++; last = w.tick; }
      // Steering is eased, so look at which way it is heading.
      if (last && w.tick === last + 1) expect(reversedLeft(w, b)).toBe(0);
    }
    expect(swapped).toBe(240);
    expect(b.kart.steer).toBeGreaterThan(0.9);
  });

  it('ends with the life, and with a new start', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 6)];
    confuse(w, b);
    b.hp = 5;
    equip(a, 'machineGun');
    run(w, 5, a);
    expect([b.alive, b.control]).toEqual([false, null]);
    confuse(w, a);
    spawnFighter(w, a, { x: 0, z: 0, yaw: 0 });
    expect(a.control).toBeNull();
  });
});

describe('Control Uday: fake crates', () => {
  it('stand on open ground that can be driven to, clear of everything, on both maps and both storeys', () => {
    const contact: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
    for (const map of MAPS) {
      const w = createWorld(map, 1);
      let [poses, two, none] = [0, 0, 0];
      const spots = [...map.spawns, ...map.pickups, ...map.pads].flatMap((s) => [0, 1.6, 3.1, 4.7].map((yaw) => ({ x: s.x, y: s.y ?? 0, z: s.z, yaw })));
      spots.forEach((s, i) => {
        const e: ControlEffect = { id: i + 1, attacker: 0, until: 999, popped: 0, ...s };
        const list = decoysOf(w.arena, e);
        poses++;
        two += Number(list.length === 2);
        none += Number(!list.length);
        for (const d of list) {
          const far = Math.hypot(d.x - s.x, d.z - s.z);
          expect(far).toBeGreaterThan(C.decoys.near - 0.01);
          expect(far).toBeLessThan(C.decoys.far + 0.01);
          expect(Math.abs(d.y - s.y)).toBeLessThan(1.7);
          expect(map.solids.some((b) => meetsKart(b, { y: d.y, air: 0 } as KartState) && circleVsBox(d.x, d.z, 2, b, contact))).toBe(false);
          for (const p of [...map.pickups, ...map.pads]) if (Math.abs((p.y ?? 0) - d.y) < 1.7) expect(Math.hypot(p.x - d.x, p.z - d.z)).toBeGreaterThan(PICKUPS.radius * 2);
        }
        if (list.length === 2) expect(Math.hypot(list[0].x - list[1].x, list[0].z - list[1].z)).toBeGreaterThan(C.decoys.apart - 0.01);
        // The same for everyone who works them out.
        expect(decoysOf(createWorld(map, 9).arena, { ...e })).toEqual(list);
      });
      console.log(`${map.name}: ${poses} poses, ${two} with two fake crates, ${none} with none`);
      expect(two / poses).toBeGreaterThan(0.6);
      expect(none / poses).toBeLessThan(0.15);
    }
  });

  it('a fake pops once and gives nothing, and a real one still works, with the slot empty or full', () => {
    for (const weapon of [null, 'bat'] as const) {
      const w = field([], [{ x: 0, z: 60 }]);
      const f = join(w, 0, 0);
      const rival = join(w, 100, 0);
      equip(f, weapon);
      f.kart.fuel = 40;
      confuse(w, f);
      const [d, other] = decoysOf(w.arena, f.control!);
      // A rival drives through it without noticing.
      Object.assign(rival.kart, { x: d.x, z: d.z });
      expect(of(run(w, 3), 'decoyPop')).toHaveLength(0);
      Object.assign(rival.kart, { x: 100, z: 0 });
      Object.assign(f.kart, { x: d.x, z: d.z });
      const log = run(w, 30);
      expect(of(log, 'decoyPop')).toMatchObject([{ fighter: f.id, control: 500, index: d.index }]);
      expect(of(log, 'pickup')).toHaveLength(0);
      expect([f.weapon, f.kart.fuel, w.pickups[0].wait]).toEqual([weapon, 40, 0]);
      expect(decoysLeft(w, f).map((o) => o.index)).toEqual([other.index]);
      Object.assign(f.kart, { x: 0, z: 60 });
      expect(of(run(w, 2), 'pickup')).toHaveLength(weapon ? 0 : 1);
      run(w, FULL);
      expect(decoysLeft(w, f)).toHaveLength(0);
      Object.assign(f.kart, { x: other.x, z: other.z });
      expect(of(run(w, 3), 'decoyPop')).toHaveLength(0);
    }
  });

  it('a pilot over the deck gets them on the deck, and one under it on the sand', () => {
    const map = MAPS[1];
    const w = createWorld(map, 1);
    const { top } = map.relief!.deck;
    for (const [y, on] of [[top + 3, top], [0, 0]]) {
      const list = decoysOf(w.arena, { id: 7 + y, attacker: 0, until: 9, popped: 0, x: 0, y, z: 0, yaw: on ? Math.PI / 2 : 0 });
      expect(list.length).toBeGreaterThan(0);
      for (const d of list) expect(d.y).toBeCloseTo(on, 3);
    }
  });
});

it('every item is as likely as any other, except that Mr. India is half as likely', () => {
  const { stealth, ...rest } = PICKUPS.odds;
  expect(new Set(Object.values(rest))).toEqual(new Set([2 * stealth]));
  expect(Object.keys(rest)).toHaveLength(18);
  expect(DEPOT_07.pickups).toHaveLength(8);
  expect(FIRE.fire).toBe(true);
});
