import { beforeAll, describe, expect, it } from 'vitest';
import { navOf } from '../../src/shared/bots/nav';
import { DECOYS as D, PICKUPS, ticks, type WeaponId } from '../../src/shared/combat/config';
import { fakeParcels, splitOf, swapOrder, swapTarget } from '../../src/shared/combat/doubles';
import { stickParcel } from '../../src/shared/combat/parcels';
import { heardBy } from '../../src/shared/combat/privacy';
import type { CombatEvent, CombatInput, Double, Fighter, Projectile, World } from '../../src/shared/combat/types';
import { WEAPON_IDS } from '../../src/shared/combat/weapons';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { BAY, BELLSHOT_BAY } from '../../src/shared/arenas/bellshot/layout';
import { segmentHitsBox } from '../../src/shared/collision';
import { DEPOT_07, type ArenaMap, type Solid } from '../../src/shared/map';
import { fitsAt } from '../../src/shared/relief';
import { FIRE, of, run } from './helpers';

const FULL = ticks(D.duration);
const IDLE = NO_COMBAT_INPUT;
type Log = (CombatEvent & { tick: number })[];
beforeAll(() => { navOf(DEPOT_07); navOf(BELLSHOT_BAY); });

const arena = (map: ArenaMap = DEPOT_07) => createWorld(map, 7);
const join = (w: World, x: number, z: number, yaw = 0, y = 0) => addFighter(w, { name: `${x}`, at: { x, z, yaw, y }, collects: false });
/** Out on the open north straight of the depot. */
function cast(w = arena(), x = -20, z = 32) {
  const f = join(w, x, z, Math.PI / 2);
  equip(f, 'decoys');
  const log: Log = run(w, 1, f, FIRE);
  return { w, f, log, s: splitOf(w, f)! };
}
/** Stands still wherever it is put, so that a shot can be aimed at it. */
const freeze = (d: Double, x: number, z: number, y = 0) => { delete d.mind; d.input = { ...IDLE }; Object.assign(d.kart, { x, y, z, yaw: 0, vx: 0, vy: 0, vz: 0, yawRate: 0, air: 0 }); };
/** Puts a kart and a double on either side of the first solid of that kind with clear ground all round it. */
function across(w: World, f: Fighter, d: Double, kind: Solid['kind']) {
  for (const s of w.arena.solids.filter((o) => o.kind === kind)) {
    const [x, z] = [-Math.sin(s.yaw) * -(s.hz + 1.6), Math.cos(s.yaw) * (s.hz + 1.6)];
    Object.assign(f.kart, { x: s.x + x, z: s.z + z, y: 0, vx: 0, vz: 0 });
    freeze(d, s.x - x, s.z - z);
    if (fitsAt(f.kart, w.arena) && fitsAt(d.kart, w.arena) && w.arena.solids.every((o) => o === s || !segmentHitsBox(f.kart.x, 0.7, f.kart.z, d.kart.x, 0.7, d.kart.z, o, 0))) return;
  }
  throw new Error(`no ${kind} stands free`);
}
const REWARDS: CombatEvent['type'][] = ['ko', 'boostReward', 'damage', 'ram', 'dodge', 'rukoCatch', 'absorb', 'parcelStick', 'parcelPass', 'towLatch', 'pickup', 'padTaken'] as CombatEvent['type'][];

describe('splitting', () => {
  it('puts three beside the real kart, in four different slots, for eight seconds, and says so once', () => {
    const { w, f, s, log } = cast();
    expect(s.doubles).toHaveLength(3);
    expect([s.slot, ...s.doubles.map((d) => d.slot)].sort()).toEqual([0, 1, 2, 3]);
    for (const d of s.doubles) {
      expect(Math.hypot(d.kart.x - f.kart.x, d.kart.z - f.kart.z)).toBeLessThan(5);
      expect(d.hp).toBe(f.hp);
    }
    expect(w.fighters).toHaveLength(1);
    log.push(...run(w, FULL + 2, f, IDLE));
    expect([of(log, 'activate').length, of(log, 'split').length]).toEqual([1, 1]);
    expect(of(log, 'splitEnd')).toMatchObject([{ reason: 'timeout', tick: of(log, 'split')[0].tick + FULL }]);
    expect([f.weapon, w.splits.length]).toEqual([null, 0]);
  });

  it('they go their own ways, on both maps, and never into anything solid', () => {
    for (const map of [DEPOT_07, BELLSHOT_BAY]) for (let i = 0; i < 6; i++) {
      const w = createWorld(map, i + 1);
      const at = map.spawns[i];
      const f = addFighter(w, { name: 'f', at, collects: false });
      addFighter(w, { name: 'o', at: map.spawns[(i + 4) % map.spawns.length], collects: false });
      equip(f, 'decoys');
      run(w, 1, f, FIRE);
      const s = splitOf(w, f)!;
      const travelled = new Map<number, number>();
      let turns = 0;
      for (let t = 0; t < FULL - 5; t++) {
        const was = s.doubles.map((d) => ({ d, x: d.kart.x, z: d.kart.z }));
        stepWorld(w, new Map());
        for (const { d, x, z } of was) {
          const step = Math.hypot(d.kart.x - x, d.kart.z - z);
          expect(step).toBeLessThan(1);
          travelled.set(d.id, (travelled.get(d.id) ?? 0) + step);
          expect(fitsAt(d.kart, w.arena, 0.4), `${map.id} ${i} ${t} ${JSON.stringify([d.kart.x, d.kart.y, d.kart.z])}`).toBe(true);
        }
        turns += Number(new Set(s.doubles.map((d) => d.input.steer)).size > 1);
      }
      expect([...travelled.values()].filter((far) => far > 35).length, `${map.id} ${i} ${[...travelled.values()]}`).toBeGreaterThanOrEqual(2);
      expect(turns).toBeGreaterThan(60);
    }
  });

  it('with no room they come out later, in the same time, and none is put inside or behind anything', () => {
    const w = arena();
    const f = join(w, -20, 32, Math.PI / 2);
    // Walled in on every side.
    const near = [0, 1, 2, 3].map((i) => ({ kind: 'barrier' as const, x: -20 + [2, -2, 0, 0][i], z: 32 + [0, 0, 2, -2][i], yaw: 0, hx: i < 2 ? 0.3 : 2.3, hz: i < 2 ? 2.3 : 0.3, height: 3 }));
    const open = w.arena;
    w.arena = { ...open, solids: [...open.solids, ...near], cover: [...open.cover, ...near] };
    equip(f, 'decoys');
    const log = run(w, 30, f, (i) => (i ? IDLE : FIRE));
    const s = splitOf(w, f)!;
    expect(s.doubles).toHaveLength(0);
    w.arena = open;
    log.push(...run(w, 20, f, IDLE));
    expect(of(log, 'doubleIn')).toHaveLength(3);
    log.push(...run(w, FULL, f, IDLE));
    expect(of(log, 'splitEnd')).toMatchObject([{ tick: of(log, 'split')[0].tick + FULL }]);
  });
});

describe('the swap', () => {
  it('trades places and motion, and nothing else', () => {
    const { w, f, s } = cast();
    run(w, 60, f, { ...IDLE, throttle: true });
    Object.assign(f, { hp: 37, burn: 40, burnFrom: 0 });
    Object.assign(f.kart, { fuel: 12, heat: 3, airThrust: 0.4, boostWait: 20 });
    w.pickups[0].wait = 500;
    const at = swapTarget(w, f)!;
    expect(at.reason).toBeNull();
    const [mine, theirs] = [{ ...f.kart }, { ...at.double.kart }];
    const [slot, other] = [s.slot, at.double.slot];
    stepWorld(w, new Map([[f.id, { ...IDLE, swap: swapOrder(w, f)! }]]));
    expect(w.events.filter((e) => e.type === 'swap')).toMatchObject([{ fighter: f.id, double: at.double.id }]);
    expect(Math.hypot(f.kart.x - theirs.x, f.kart.z - theirs.z)).toBeLessThan(0.7);
    expect(Math.hypot(at.double.kart.x - mine.x, at.double.kart.z - mine.z)).toBeLessThan(0.7);
    expect([s.slot, at.double.slot]).toEqual([other, slot]);
    expect(f.hp).toBeGreaterThan(35);
    expect(f.hp).toBeLessThanOrEqual(37);
    expect([f.kart.fuel, f.kart.boostWait]).toEqual([12, 19]);
    expect(f.burn).toBe(39);
    expect(at.double.hp).toBe(100);
    for (const e of w.events) if (e.type === 'swap') expect([heardBy(e, f.id), heardBy(e, f.id + 99)]).toEqual([true, false]);
  });

  it('happens once, however often it is asked for, and an old cast or a stranger gets nothing', () => {
    const { w, f, s } = cast();
    const o = join(w, 30, 32);
    run(w, 40, f, IDLE);
    const swap = swapOrder(w, f)!;
    const log: Log = [];
    const ask = (who: Fighter, order: CombatInput['swap']) => { stepWorld(w, new Map([[who.id, { ...IDLE, swap: order }]])); log.push(...w.events.map((e) => ({ ...e, tick: w.tick }))); };
    ask(o, swap);
    ask(f, { ...swap, token: swap.token - 5 });
    ask(f, { ...swap, target: 9999 });
    expect(of(log, 'swap')).toHaveLength(0);
    for (let i = 0; i < 5; i++) ask(f, swap);
    expect([of(log, 'swap').length, of(log, 'swapDenied').length, s.swapped]).toEqual([1, 0, true]);
    expect([swapTarget(w, f), swapOrder(w, f)]).toEqual([null, null]);
  });

  it('refuses a place that cannot be taken, says why, and keeps the swap', () => {
    const why = (set: (w: World, f: Fighter, d: Double) => void, map = DEPOT_07, x = -20, z = 32) => {
      const { w, f, s } = cast(arena(map), x, z);
      run(w, 1, f, IDLE);
      const d = s.doubles[0];
      const order = { token: s.id, target: d.id };
      freeze(d, f.kart.x + 12, f.kart.z);
      set(w, f, d);
      const at = f.kart.x;
      stepWorld(w, new Map([[f.id, { ...IDLE, swap: order }]]));
      expect([s.swapped, Math.abs(f.kart.x - at) < 1]).toEqual([false, true]);
      return w.events.flatMap((e) => (e.type === 'swapDenied' ? [e.reason] : []));
    };
    expect(why((w, f, d) => { splitOf(w, f)!.doubles = splitOf(w, f)!.doubles.filter((o) => o !== d); })).toEqual(['gone']);
    expect(why((w, _, d) => { d.tow = { by: 77, until: w.tick + 50 }; })).toEqual(['gone']);
    expect(why((w, f) => { const o = join(w, f.kart.x - 6, f.kart.z); equip(o, 'tow'); o.ammo = 0; w.tows.push({ id: 900, owner: o.id, target: f.id, at: w.tick, until: w.tick + 200, from: 7 }); })).toEqual(['tethered']);
    expect(why((w, _, d) => { join(w, d.kart.x + 1, d.kart.z); })).toEqual(['occupied']);
    expect(why((w, _, d) => { const s = w.arena.solids.find((o) => o.kind !== 'wall')!; freeze(d, s.x, s.z); })).toEqual(['blocked']);
    // Either side of a container.
    expect(why((w, f, d) => across(w, f, d, 'container'))).toEqual(['sealed']);
    // One on the deck, the other below.
    expect(why((_, f, d) => { Object.assign(f.kart, { x: 0, z: 0, y: BAY.deck.top }); freeze(d, 3, 0); }, BELLSHOT_BAY, 0, 16)).toEqual(['sealed']);
  });

  it('goes over what a kart can hop, and not through what it cannot', () => {
    for (const [kind, reason] of [['barrier', null], ['crate', null], ['container', 'sealed']] as const) {
      const { w, f, s } = cast(), d = s.doubles[0];
      run(w, 1, f, IDLE);
      s.doubles = [d];
      across(w, f, d, kind);
      expect(swapTarget(w, f), kind).toEqual({ double: d, reason });
    }
  });

  // One slot cannot hold both items, so a match never gets here. The check is only there in case that changes.
  it('is not on offer in a dive', () => {
    const { w, f } = cast();
    w.lifts.push({ id: 901, owner: f.id, at: w.tick, until: w.tick + 200, members: [f.id], slam: { at: w.tick, go: w.tick + 21, x: 0, y: 0, z: 0, struck: 0 } });
    expect(swapTarget(w, f)!.reason).toBe('diving');
  });

  it('a double lost on the tick before is refused and no other is taken in its place', () => {
    const { w, f, s } = cast();
    const o = join(w, 0, -30);
    run(w, 1, f, IDLE);
    const d = s.doubles[0];
    freeze(d, 0, -20);
    equip(o, 'machineGun');
    d.hp = 1;
    const order = { token: s.id, target: d.id };
    const log = run(w, 1, o, FIRE);
    expect(of(log, 'doublePop')).toHaveLength(1);
    stepWorld(w, new Map([[f.id, { ...IDLE, swap: order }]]));
    expect(w.events.filter((e) => e.type === 'swap' || e.type === 'swapDenied')).toMatchObject([{ type: 'swapDenied', reason: 'gone', double: d.id }]);
    expect(s.swapped).toBe(false);
  });

  it('a live parcel stays with its driver, with its fuse and its credit, and goes nowhere in the swap', () => {
    const { w, f, s } = cast();
    const o = join(w, 40, -30);
    run(w, 1, f, IDLE);
    stickParcel(w, { id: 500, owner: o.id } as Projectile, f);
    expect(fakeParcels(w).map((p) => p.double.id)).toEqual(s.doubles.map((d) => d.id));
    const { due } = w.parcels[0];
    const d = s.doubles[1];
    freeze(d, 10, 32);
    // Right next to where they are going to be.
    const b = join(w, 13.2, 32);
    const log: Log = [];
    stepWorld(w, new Map([[f.id, { ...IDLE, swap: { token: s.id, target: d.id } }]]));
    log.push(...w.events.map((e) => ({ ...e, tick: w.tick })));
    expect(s.swapped).toBe(true);
    log.push(...run(w, 10, f, IDLE));
    expect(w.parcels).toMatchObject([{ carrier: f.id, attacker: o.id, passer: o.id, due, passes: 0 }]);
    expect(of(log, 'parcelPass')).toHaveLength(0);
    expect(b.hp).toBe(100);
    log.push(...run(w, due - w.tick + 1, f, IDLE));
    expect(of(log, 'explosion').filter((e) => e.weapon === 'parcel')).toHaveLength(1);
  });
});

describe('real weapons against doubles', () => {
  /** One double alone in the open, a rival in front of it, and everyone else far away. */
  function range(weapon: WeaponId, far: number) {
    const { w, f, s } = cast();
    run(w, 1, f, IDLE);
    Object.assign(f.kart, { x: 40, z: -36, vx: 0, vz: 0 });
    s.doubles[1].alive = s.doubles[2].alive = false;
    s.doubles.length = 1;
    const d = s.doubles[0];
    freeze(d, -14, 32);
    const o = join(w, -14, 32 - far);
    equip(o, weapon);
    return { w, f, s, d, o };
  }
  const direct: [WeaponId, number, number][] = [['rocket', 9, 60], ['machineGun', 9, 120], ['flamethrower', 4, 60], ['chappal', 7, 60], ['stealth', 7, 60]];

  it.each(direct)('%s is wasted on one: it loses health for show, and nobody is paid', (weapon, far, n) => {
    const { w, f, d, o } = range(weapon, far);
    const held = weapon === 'machineGun' || weapon === 'flamethrower';
    const log = run(w, n, o, (i) => (held || i === 0 || (weapon === 'stealth' && i === 3) ? FIRE : IDLE));
    const hits = of(log, 'doubleHit');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]).toMatchObject({ double: d.id, attacker: o.id, weapon, fighter: f.id });
    expect(d.hp).toBeLessThan(100);
    expect(log.filter((e) => REWARDS.includes(e.type) && !(e.type === 'damage' && e.target === o.id)).map((e) => e.type)).toEqual([]);
    expect([f.hp, o.kos, f.deaths]).toEqual([100, 0, 0]);
  });

  it('the last hit pops it, with a mock knockout for the attacker alone, and the use ends with the last one', () => {
    const { w, f, d, o } = range('stealth', 7);
    const log = run(w, 60, o, (i) => (i === 0 || i === 3 ? FIRE : IDLE));
    expect(of(log, 'dashEnd')).toMatchObject([{ outcome: 'clone', double: d.id, target: 0 }]);
    expect(of(log, 'doublePop')).toMatchObject([{ reason: 'dash', attacker: o.id }]);
    const [mock] = of(log, 'mockKo');
    expect([heardBy(mock, o.id), heardBy(mock, f.id), heardBy(mock, 99)]).toEqual([true, false, false]);
    expect(of(log, 'splitEnd')).toMatchObject([{ reason: 'spent' }]);
    expect([f.weapon, o.stall, o.kos, o.kart.fuel]).toEqual([null, 0, 0, 100]);
  });

  it('a rocket bursts as always, and only what is real nearby feels it', () => {
    const { w, d, o, f } = range('rocket', 12);
    const by = join(w, -11.4, 32);
    const log = run(w, 60, o, (i) => (i ? IDLE : FIRE));
    expect(of(log, 'explosion')).toHaveLength(1);
    expect(of(log, 'damage')).toMatchObject([{ target: by.id }]);
    expect(of(log, 'doubleHit').map((e) => e.double)).toEqual([d.id]);
    expect(f.hp).toBe(100);
  });

  it('a parcel does not stick, swapped steering finds no driver, and a mine is not set off', () => {
    const a = range('parcel', 9);
    expect(of(run(a.w, 60, a.o, (i) => (i ? IDLE : FIRE)), 'parcelMiss')).toHaveLength(1);
    expect(a.w.parcels).toHaveLength(0);
    const b = range('controlUday', 9);
    expect(of(run(b.w, 60, b.o, (i) => (i ? IDLE : FIRE)), 'controlMiss')).toMatchObject([{ reason: 'immune', target: 0 }]);
    const c = range('landmine', 30);
    c.w.mines.push({ id: 800, owner: c.o.id, x: c.d.kart.x, y: 0, z: c.d.kart.z, vx: 0, vz: 0, age: 100, ownerLeft: true });
    expect(of(run(c.w, 30), 'explosion')).toHaveLength(0);
  });

  it('a hook is used up on one, reels it in, and a throw takes it apart', () => {
    for (const thrown of [true, false]) {
      const { w, d, o, f } = range('tow', 12);
      const log = run(w, 30, o, (i) => (i ? IDLE : FIRE));
      expect(of(log, 'mockTow')).toMatchObject([{ fighter: o.id, double: d.id }]);
      expect(w.tows).toHaveLength(0);
      const before = d.kart.z;
      log.push(...run(w, 30, o, IDLE));
      expect(d.kart.z).toBeLessThan(before);
      log.push(...run(w, 100, o, (i) => (thrown && i === 0 ? FIRE : IDLE)));
      expect(of(log, 'doublePop')).toMatchObject([{ reason: 'tow', attacker: o.id }]);
      expect([o.weapon, f.hp, o.kos, of(log, 'towFling').length]).toEqual([null, 100, 0, 0]);
    }
  });

  it('a bat, a horn, a lift, a slam, a blast and a bomb all meet it without a reward', () => {
    const out: string[] = [];
    for (const [weapon, far] of [['bat', 2.6], ['horn', 5]] as const) {
      const { w, d, o } = range(weapon, far);
      const log = run(w, 20, o, (i) => (i ? IDLE : FIRE));
      out.push(...log.filter((e) => REWARDS.includes(e.type)).map((e) => `${weapon} ${e.type}`));
      expect(Math.hypot(d.kart.vx, d.kart.vz), weapon).toBeGreaterThan(1);
    }
    const l = range('utha', 5);
    run(l.w, 30, l.o, (i) => (i ? IDLE : FIRE));
    expect(l.d.kart.y).toBeGreaterThan(1);
    const m = range('maaro', 8);
    run(m.w, 2, m.o, (i) => (i ? IDLE : FIRE));
    m.o.absorb!.charge = 60;
    const log = run(m.w, 80, m.o, (i) => (i > 1 && i < 50 ? FIRE : IDLE));
    expect(of(log, 'maaroRelease')).toMatchObject([{ mode: 'blast', target: m.d.id }]);
    expect(of(log, 'doubleHit')).toHaveLength(1);
    const b = range('airstrike', 30);
    b.w.projectiles.push({ id: 700, kind: 'bomb', owner: b.o.id, x: b.d.kart.x, y: 6, z: b.d.kart.z, vx: 0, vy: -20, vz: 0, age: 0, launch: 20, bomb: { strike: 699, index: 0, turned: false } });
    const bombs = run(b.w, 40);
    expect([of(bombs, 'explosion').length, of(bombs, 'doubleHit').length]).toEqual([1, 1]);
    const u = range('utha', 20);
    Object.assign(u.o.kart, { x: u.d.kart.x, z: u.d.kart.z, y: 0 });
    u.o.ammo = 0;
    u.o.kart.air = 1; u.o.kart.y = 4.2;
    u.w.lifts.push({ id: 600, owner: u.o.id, at: u.w.tick, until: u.w.tick + 200, members: [u.o.id], slam: { at: u.w.tick - 22, go: u.w.tick - 1, x: u.d.kart.x, y: 0, z: u.d.kart.z, struck: 0 } });
    const slam = run(u.w, 30);
    expect(of(slam, 'doublePop')).toMatchObject([{ weapon: 'utha', reason: 'hit' }]);
    out.push(...[...log, ...bombs, ...slam].filter((e) => REWARDS.includes(e.type)).map((e) => e.type));
    expect(out).toEqual([]);
  });

  it('driving into one pushes nobody real and pays for no ram', () => {
    const { w, d, o } = range('bat', 6);
    equip(o, null);
    Object.assign(o.kart, { vz: 28, boosting: 1 });
    const log = run(w, 25, o, { ...IDLE, throttle: true, boost: true });
    expect(o.kart.z).toBeGreaterThan(d.kart.z);
    expect(o.kart.vz).toBeGreaterThan(20);
    expect(log.filter((e) => e.type === 'bump' || e.type === 'ram' || e.type === 'boostReward')).toHaveLength(0);
  });

  it('its driver being knocked out on the same tick comes first, and takes the doubles along', () => {
    const { w, f, d, o } = range('machineGun', 9);
    d.hp = 1;
    w.pending.push({ target: f.id, attacker: o.id, weapon: 'rocket', amount: 200, x: 0, z: 0, burn: false });
    const log = run(w, 1, o, FIRE);
    expect(of(log, 'ko')).toHaveLength(1);
    expect(of(log, 'mockKo')).toHaveLength(0);
    expect(of(log, 'splitEnd')).toMatchObject([{ reason: 'ko' }]);
    expect(o.kos).toBe(1);
  });
});

describe('fake attacks', () => {
  it('are fired, burst and hurt nobody, charge no Maaro, and come apart at a Ruko without taking a place in it', () => {
    const w = arena();
    const { f, log } = cast(w);
    const rivals = [-6, 2, 10].map((x) => join(w, x, 32, -Math.PI / 2));
    equip(rivals[0], 'maaro');
    equip(rivals[1], 'ruko');
    for (const o of rivals.slice(0, 2)) log.push(...run(w, 1, o, FIRE));
    const id = w.nextId++;
    for (const [i, o] of [rivals[0], rivals[1]].entries()) w.fakes.push({ id: id + i * 1000, owner: f.id, kind: 'rocket', x: o.kart.x, y: 0.7, z: 32 - 7, vx: 0, vy: 0, vz: 30, age: 0 });
    log.push(...run(w, 30, f, IDLE));
    expect(of(log, 'fakeEnd').filter((e) => e.shot === id || e.shot === id + 1000).map((e) => [e.shot === id ? 'maaro' : 'ruko', e.reason]).sort()).toEqual([['maaro', 'burst'], ['ruko', 'ruko']]);
    expect([rivals[0].absorb!.charge, rivals[1].ruko!.shots.length]).toEqual([0, 0]);

    // Several casts in a row, among people standing about.
    let fired = 0;
    for (let n = 0; n < 6; n++) {
      equip(f, 'decoys');
      f.fireHeld = false;
      Object.assign(f.kart, { x: -20, z: 32, vx: 0, vz: 0 });
      for (let i = 0; i < FULL + 60; i++) {
        stepWorld(w, new Map([[f.id, i ? IDLE : FIRE]]));
        fired += w.events.filter((e) => e.type === 'fakeFire').length;
        for (const e of w.events) expect(REWARDS).not.toContain(e.type);
      }
    }
    expect(fired).toBeGreaterThan(5);
    expect(rivals.map((o) => o.hp)).toEqual([100, 100, 100]);
    expect(w.fakes).toHaveLength(0);
  });

  it('two copies are two full splits, and the swap costs neither', () => {
    const w = arena(), f = join(w, -20, 32, Math.PI / 2);
    equip(f, 'decoys');
    f.stack = { id: 99, stage: 'kept', copies: 2, full: 1, held: 0, lock: false };
    const log = run(w, 40, f, (i) => (i ? IDLE : FIRE));
    stepWorld(w, new Map([[f.id, { ...IDLE, swap: swapOrder(w, f)! }]]));
    expect(f.stack.copies).toBe(2);
    log.push(...run(w, FULL + 40, f, IDLE));
    expect([f.weapon, f.ammo, f.stack?.copies]).toEqual(['decoys', 1, 1]);
    log.push(...run(w, FULL + 40, f, (i) => (i ? IDLE : FIRE)));
    expect([of(log, 'split').length, of(log, 'activate').length, of(log, 'copyNext').length, f.weapon]).toEqual([2, 1, 1, null]);
  });
});

it('draws: Mr. India 1 in 37, or 1 in 35 for a prize, and everything else twice that', () => {
  const total = (ids: readonly WeaponId[]) => ids.reduce((sum, id) => sum + PICKUPS.odds[id], 0);
  expect([PICKUPS.odds.stealth, total(WEAPON_IDS), total(WEAPON_IDS.filter((id) => id !== 'paisa'))]).toEqual([1, 37, 35]);
  expect(new Set(WEAPON_IDS.filter((id) => id !== 'stealth').map((id) => PICKUPS.odds[id]))).toEqual(new Set([2]));
  expect(WEAPON_IDS.slice(-3)).toEqual(['utha', 'stealth', 'decoys']);
});
