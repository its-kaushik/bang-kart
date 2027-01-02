import { describe, expect, it } from 'vitest';
import { BAY } from '../../src/shared/arenas/bellshot/layout';
import type { WeaponId } from '../../src/shared/combat/config';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { ITEM_IDS } from '../../src/shared/combat/weapons';
import { liftOf } from '../../src/shared/combat/lift';
import { AIR_THRUST, flightCeiling } from '../../src/shared/flight';
import { MAPS } from '../../src/shared/maps';
import { bay, put } from '../bellshotHelp';
import { box, field, FIRE, join, of, run, tap } from './helpers';

const Q: CombatInput = { ...NO_COMBAT_INPUT, jump: true };
const D = BAY.deck;
/** Highest that jumps alone get anyone: on Depot 07 two of them, 3 m, off a container of 2.6 m. The rocket and Utha go higher, up to `flightCeiling`. */
const JUMPED = (map: (typeof MAPS)[number]) => (map.relief ? D.top + 4.5 : 5.7);
/** Holds a kart at a height, as if caught at that moment of a jump. */
const hang = (f: Fighter, y: number) => Object.assign(f.kart, { y, vy: 22 / 120, air: 1 });
const mine = (w: World, owner: Fighter, x: number, z: number, y = 0) =>
  w.mines.push({ id: w.nextId++, owner: owner.id, x, y, z, vx: 0, vz: 0, age: 100, ownerLeft: true });

describe('events', () => {
  it('reports each jump, flip and landing once, with its place', () => {
    const w = field();
    const f = join(w, 0, 0);
    const log = run(w, 90, f, (t) => (t < 10 ? Q : t >= 20 && t < 40 ? { ...Q, steer: -1 } : NO_COMBAT_INPUT));
    expect(of(log, 'jump')).toMatchObject([{ tick: 1, fighter: f.id, second: false, y: 0 }]);
    expect(of(log, 'flip')).toMatchObject([{ tick: 21, fighter: f.id, flip: 'left' }]);
    expect(of(log, 'land')).toHaveLength(1);
    expect(of(log, 'land')[0].speed).toBeGreaterThan(5);
  });

  it('clears a flip on a knockout and on coming back, and a held Q does not jump at once', () => {
    const w = field();
    const f = join(w, 0, 0);
    run(w, 20, f, (t) => (t === 0 ? Q : NO_COMBAT_INPUT));
    run(w, 5, f, { ...Q, steer: 1 });
    expect(f.kart.flip).toBe(4);
    w.pending.push({ target: f.id, attacker: f.id, weapon: 'rocket', amount: 500, x: 0, z: 0, burn: false });
    run(w, 1, f, Q);
    expect([f.alive, f.kart.flip]).toEqual([false, 0]);
    const log = run(w, 200, f, Q);
    expect(f.alive).toBe(true);
    expect(of(log, 'jump')).toHaveLength(0);
    expect(f.kart).toMatchObject({ air: 0, y: 0, airActions: 1 });
    run(w, 1, f, NO_COMBAT_INPUT);
    expect(of(run(w, 1, f, Q), 'jump')).toHaveLength(1);
    spawnFighter(w, f, { x: 0, z: 0, yaw: 0 });
    expect(f.kart).toMatchObject({ air: 0, vy: 0, jumpWait: 0, flip: 0 });
  });
});

describe('mines', () => {
  const over = (jumpAt: number) => {
    const w = field();
    const [me, foe] = [join(w, 0, -14), join(w, 80, 80)];
    mine(w, foe, 0, 0);
    me.kart.vz = 18;
    const log = run(w, 90, me, (t) => ({ ...NO_COMBAT_INPUT, throttle: true, jump: t === jumpAt }));
    return { hp: me.hp, blasts: of(log, 'explosion').length };
  };
  it('are cleared by a jump at the right moment, and not by none or an early one', () => {
    expect(over(28)).toEqual({ hp: 100, blasts: 0 });
    expect(over(-1).blasts).toBe(1);
    expect(over(2).blasts).toBe(1);
  });

  it('fall to the floor when dropped in the air, and rest on a roof', () => {
    const w = field([box(0, 0, 4, 4, 2.6, 'container')]);
    const [a, b] = [join(w, 20, 0), join(w, 0, 2)];
    hang(a, 2);
    b.kart.y = 2.6;
    for (const f of [a, b]) equip(f, 'landmine');
    stepWorld(w, new Map([[a.id, FIRE], [b.id, FIRE]]));
    run(w, 40);
    expect(w.mines.map((m) => m.y)).toEqual([0, 2.6]);
  });
});

describe('shots', () => {
  it('a rocket from the ground passes under a kart at the top of a jump, and hits one still low', () => {
    for (const [y, hp] of [[1.4, 100], [0.6, 0]]) {
      const w = field();
      const [me, foe] = [join(w, 0, 0), join(w, 0, 9)];
      equip(me, 'rocket');
      let dead = false;
      run(w, 25, me, (t) => { hang(foe, y); dead ||= !foe.alive; return tap(t); });
      expect(foe.hp).toBe(hp);
      if (hp) expect(w.projectiles).toHaveLength(1);
    }
  });

  it('a rocket fired in the air flies level at that height, and hits a kart in the air there', () => {
    const w = field();
    const [me, low, high] = [join(w, 0, 0), join(w, 0, 10), join(w, 0, 20)];
    equip(me, 'rocket');
    hang(me, 1.45);
    run(w, 40, me, (t) => { hang(high, 1.6); return tap(t); });
    expect([low.hp, high.hp]).toEqual([100, 0]);
  });

  it('bullets go by height too', () => {
    for (const [mine, theirs, hits] of [[0, 1.4, 0], [0, 0.5, 1], [1.4, 0, 0], [1.4, 1.4, 1]]) {
      const w = field();
      const [me, foe] = [join(w, 0, 0), join(w, 0, 12)];
      equip(me, 'machineGun');
      if (mine) hang(me, mine);
      if (theirs) hang(foe, theirs);
      expect(of(run(w, 1, me), 'damage')).toHaveLength(hits);
    }
  });

  it('a flip does not turn the aim', () => {
    const w = field();
    const me = join(w, 0, 0);
    equip(me, 'rocket');
    run(w, 12, me, (t) => (t === 0 ? Q : NO_COMBAT_INPUT));
    run(w, 6, me, { ...Q, steer: 1 });
    expect(me.kart.flip).toBe(4);
    run(w, 1, me);
    expect(w.projectiles[0]).toMatchObject({ vy: 0 });
    expect(w.projectiles[0].vx).toBeCloseTo(0, 6);
  });
});

describe('blasts, fire, bat and horn', () => {
  it('a blast is weaker higher up, and stops at a solid', () => {
    const hurt = (y: number, solids = [] as Parameters<typeof field>[0]) => {
      const w = field(solids);
      const [me, foe] = [join(w, 0, 0), join(w, 40, 40)];
      if (y) hang(me, y);
      mine(w, foe, 30, 30);
      w.projectiles.push({ id: 99, kind: 'grenade', owner: foe.id, x: 3, y: 0.2, z: 0, vx: 0, vy: 0, vz: 0, age: 95, launch: 1 });
      run(w, 1);
      return 100 - me.hp;
    };
    expect(hurt(0)).toBeGreaterThan(hurt(2));
    expect(hurt(2)).toBeGreaterThan(0);
    expect(hurt(0, [box(1.6, 0, 0.2, 3, 3)])).toBe(0);
  });

  it('burning floor and flames miss a kart well above them', () => {
    for (const [y, lit] of [[0, true], [0.5, true], [1.2, false]] as const) {
      const w = field();
      const [me, foe] = [join(w, 0, 0), join(w, 40, 40)];
      w.fires.push({ id: 50, owner: foe.id, victim: foe.id, x: 0, y: 0, z: 0, age: 0 });
      if (y) hang(me, y);
      run(w, 1);
      expect(me.burn > 0).toBe(lit);
    }
    for (const [y, lit] of [[0, true], [1, true], [2.4, false]] as const) {
      const w = field();
      const [me, foe] = [join(w, 0, 0), join(w, 0, 4)];
      equip(me, 'flamethrower');
      if (y) hang(foe, y);
      run(w, 1, me);
      expect(foe.hp < 100).toBe(lit);
    }
  });

  it('a bat reaches a low jump but not a high one. A horn reaches both, but not far above it', () => {
    for (const [weapon, y, moved] of [['bat', 1, true], ['bat', 2.4, false], ['horn', 1.4, true], ['horn', 4.5, false]] as const) {
      const w = field();
      const [me, foe] = [join(w, 0, 0), join(w, 0, 2.6)];
      equip(me, weapon);
      run(w, 14, me, (t) => { hang(foe, y); return tap(t); });
      expect(Math.hypot(foe.kart.vx, foe.kart.vz) > 1, `${weapon} ${y}`).toBe(moved);
    }
  });

  it('a shield still works in the air', () => {
    const w = field();
    const [me, foe] = [join(w, 0, 0), join(w, 0, 12)];
    equip(me, 'shield');
    hang(me, 1);
    run(w, 1, me);
    equip(foe, 'machineGun');
    foe.kart.yaw = Math.PI;
    hang(foe, 1);
    hang(me, 1);
    expect(of(run(w, 1, foe), 'blocked')).toHaveLength(1);
    expect(me.hp).toBe(100);
  });
});

describe('the ship keeps its two levels apart', () => {
  it.each(ITEM_IDS)('%s does not reach through the deck, from a jump below or from above', (weapon: WeaponId) => {
    for (const up of [false, true]) {
      const w = bay();
      const me = put(w, 0, -1.5, 0, up ? D.top : 0);
      const foe = put(w, 0, 1.5, 0, up ? 0 : D.top);
      const low = up ? foe : me;
      equip(me, weapon);
      const log = run(w, 130, me, (t) => { if (t < 60) hang(low, 2.5); return tap(t); });
      expect(foe.hp).toBe(100);
      expect(of(log, 'damage').filter((e) => e.target === foe.id)).toHaveLength(0);
      expect(Math.hypot(foe.kart.vx, foe.kart.vz)).toBe(0);
    }
  });
});

describe('karts and pads', () => {
  it('coming down on another kart slips apart, with no jump back and no jolt', () => {
    const w = field();
    const [me, foe] = [join(w, 0.3, 0), join(w, 0, 0)];
    Object.assign(me.kart, { y: 3, air: 1, airActions: 0 });
    let [x, most] = [me.kart.x, 0];
    for (let t = 0; t < 120 && me.kart.air; t++) {
      run(w, 1);
      most = Math.max(most, Math.abs(me.kart.x - x));
      x = me.kart.x;
      if (me.kart.air) expect(me.kart.airActions).toBe(0);
    }
    expect(me.kart.y).toBe(0);
    run(w, 5);
    expect(Math.hypot(me.kart.x - foe.kart.x, me.kart.z - foe.kart.z)).toBeGreaterThan(2);
    expect(most).toBeLessThan(0.5);
  });

  it('a boosting kart that jumps no longer rams', () => {
    const w = field();
    const [me] = [join(w, 0, -6), join(w, 0, 0)];
    Object.assign(me.kart, { vz: 30, boosting: 1 });
    const log = run(w, 30, me, (t) => ({ ...NO_COMBAT_INPUT, throttle: true, boost: true, jump: t === 0 }));
    expect(of(log, 'bump').length).toBeGreaterThan(0);
    expect(of(log, 'ram')).toHaveLength(0);
  });

  it('a pad waits for wheels on the ground', () => {
    const w = field([], [], [{ x: 0, z: 0, kind: 'large' }]);
    const me = join(w, 0, -6);
    Object.assign(me.kart, { vz: 20, fuel: 10 });
    const log = run(w, 30, me, (t) => (t === 0 ? Q : NO_COMBAT_INPUT));
    expect(me.kart.z).toBeGreaterThan(2.4);
    expect(of(log, 'padTaken')).toHaveLength(0);
    expect(me.kart.fuel).toBe(10);
  });
});

it.each(MAPS)('$name: eight karts jumping, flipping and firing everything stay in the arena', (map) => {
  const w = createWorld(map, 3);
  let seed = 5;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const all = map.spawns.slice(0, 8).map((at, i) => addFighter(w, { name: `p${i}`, at }));
  const inputs = new Map<number, CombatInput>();
  /** Lifted by an Utha, or under rocket power in the air, since their wheels last touched the ground. */
  const helped = new Set<number>();
  for (let t = 0; t < 3600; t++) {
    for (const f of all) {
      if (liftOf(w, f)) helped.add(f.id);
      if ((t + f.id * 3) % 12 === 0) inputs.set(f.id, { throttle: rand() < 0.9, brake: false, steer: Math.floor(rand() * 3) - 1, handbrake: rand() < 0.1, boost: rand() < 0.6, fire: rand() < 0.4, jump: rand() < 0.4 });
      if (f.alive && !f.weapon) equip(f, ITEM_IDS[Math.floor(rand() * ITEM_IDS.length)]);
    }
    stepWorld(w, inputs);
    for (const f of all) {
      const k = f.kart;
      if (liftOf(w, f) || (k.air && k.boosting === AIR_THRUST)) helped.add(f.id);
      else if (!k.air) helped.delete(f.id);
      expect(Number.isFinite(k.x + k.y + k.z)).toBe(true);
      expect(map.relief ? Math.hypot(k.x / map.halfX, k.z / map.halfZ) <= 1 : Math.abs(k.x) <= map.halfX && Math.abs(k.z) <= map.halfZ, `${k.x},${k.y},${k.z}`).toBe(true);
      expect(k.y).toBeGreaterThanOrEqual(0);
      expect(k.y).toBeLessThan(flightCeiling(map) + 1e-6);
      if (!helped.has(f.id)) expect(k.y).toBeLessThan(JUMPED(map));
    }
  }
});

describe('how high jumps go without a rocket or an Utha', () => {
  const highest = (w: World, f: Fighter) => {
    let top = 0;
    // The second at the top of the first, where it adds most.
    run(w, 1, f, Q);
    for (let t = 0, twice = false; t < 120; t++) {
      const now: boolean = !twice && f.kart.vy <= 0.2;
      twice ||= now;
      run(w, 1, f, now ? Q : NO_COMBAT_INPUT);
      top = Math.max(top, f.kart.y);
    }
    return top;
  };
  it('two off the ground reach 3 m, and two off a container on Depot 07 stay under 5.7 m', () => {
    const depot = MAPS.find((m) => m.id === 'depot-07')!, w = createWorld(depot, 1);
    const f = addFighter(w, { name: 'a', at: depot.spawns[0] });
    const flat = highest(w, f);
    expect(flat).toBeGreaterThan(2.9);
    expect(flat).toBeLessThan(3.05);
    const low = depot.solids.find((s) => s.kind === 'container' && s.height < 3)!;
    spawnFighter(w, f, { x: low.x, y: low.height, z: low.z, yaw: low.yaw } as never, 0);
    run(w, 30, f, NO_COMBAT_INPUT);
    expect(f.kart.y).toBeCloseTo(low.height, 2);
    const roof = highest(w, f);
    expect(roof).toBeGreaterThan(low.height + 2.9);
    expect(roof).toBeLessThan(JUMPED(depot));
  });
});
