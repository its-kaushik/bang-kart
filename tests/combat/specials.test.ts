import { describe, expect, it } from 'vitest';
import { circleVsBox } from '../../src/shared/collision';
import { BAT, FLAMETHROWER, GRENADE, HORN, LANDMINE, PICKUPS, ROCKET, ticks } from '../../src/shared/combat/config';
import { addDummies, DRILLS, endDrill, orderDummy, parkMine, startDrill, steerDummy, TELEGRAPH } from '../../src/shared/combat/practice';
import { exposed } from '../../src/shared/combat/sweep';
import type { CombatInput, Fighter, Projectile, World } from '../../src/shared/combat/types';
import { ITEM_IDS, WEAPON_IDS } from '../../src/shared/combat/weapons';
import { throwGrenade } from '../../src/shared/combat/weapons/grenade';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { FixedLoop } from '../../src/shared/fixedLoop';
import { DEPOT_07 } from '../../src/shared/map';
import { HANDLING, SIM } from '../../src/shared/tuning';
import { box, field, FIRE, join, of, run, tap } from './helpers';

const IDLE = NO_COMBAT_INPUT;

/** A rocket flying straight down -Z at the origin, from `z` metres ahead. */
const rocketAt = (w: World, owner: Fighter, z: number, x = 0): Projectile => {
  const p: Projectile = { id: w.nextId++, kind: 'rocket', owner: owner.id, x, y: ROCKET.height, z, vx: 0, vy: 0, vz: -ROCKET.speed, age: 10, launch: ROCKET.speed };
  w.projectiles.push(p);
  return p;
};
/** Ticks into the swing at which a rocket from `z` metres reaches the bat, swinging on the first tick. */
const distanceFor = (contact: number) => BAT.reach + contact * ROCKET.speed * SIM.dt;

describe('Gully Cricket', () => {
  const duel = (z: number) => {
    const w = field();
    const [me, enemy] = [join(w, 0, 0), join(w, 0, 60, Math.PI)];
    equip(me, 'bat');
    return { w, me, enemy, p: rocketAt(w, enemy, z) };
  };
  it('returns a rocket perfectly at 1.5x, credits the batter once, and never hits them', () => {
    const { w, me, enemy, p } = duel(distanceFor(7.5));
    const log = run(w, 90, me, tap);
    const hits = of(log, 'batHit');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ target: 'rocket', perfect: true });
    expect(p.vz).toBeCloseTo(ROCKET.speed * 1.5);
    expect(me.hp).toBe(100);
    expect([me.kos, enemy.deaths, enemy.kos]).toEqual([1, 1, 0]);
    expect(of(log, 'ko')).toHaveLength(1);
    expect(of(log, 'ko')[0]).toMatchObject({ attacker: me.id, weapon: 'rocket' });
  });
  it('keeps the speed on an early or late hit, and misses outside the window', () => {
    for (const [contact, sign] of [[2, 1], [13, -1]] as const) {
      const { w, me, p } = duel(distanceFor(contact));
      const [hit] = of(run(w, 20, me, tap), 'batHit');
      expect(hit.perfect).toBe(false);
      expect(Math.sign(hit.late)).toBe(sign);
      expect(p.vz).toBeCloseTo(ROCKET.speed);
    }
    const { w, me } = duel(distanceFor(17));
    const log = run(w, 30, me, tap);
    expect(of(log, 'batHit')).toHaveLength(0);
    expect(of(log, 'batMiss')).toMatchObject([{ early: true }]);
    expect(me.deaths).toBe(1);
  });
  it('has a perfect window of 0.10 s inside an active window of 0.25 s', () => {
    let [perfect, any] = [0, 0];
    for (let c = -1; c < 18; c += 0.05) {
      // The rocket must start beyond reach to be met on its way in.
      if (c <= 0) continue;
      const { w, me } = duel(distanceFor(c));
      const [hit] = of(run(w, 16, me, tap), 'batHit');
      if (hit) any += 0.05;
      if (hit?.perfect) perfect += 0.05;
    }
    expect(perfect / 60).toBeCloseTo(BAT.perfect, 2);
    expect(any / 60).toBeCloseTo(BAT.active, 2);
  });
  it('sends it where the kart points, up to twice the launch speed', () => {
    const { w, me, p } = duel(distanceFor(7.5));
    me.kart.yaw = 0.5;
    p.vz = -ROCKET.speed * 1.6;
    p.z = BAT.reach + 7.5 * 1.6 * ROCKET.speed * SIM.dt;
    run(w, 12, me, tap);
    expect(Math.atan2(p.vx, p.vz)).toBeCloseTo(0.5);
    expect(Math.hypot(p.vx, p.vz)).toBeCloseTo(ROCKET.speed * 2);
  });
  it('takes one swing per press, 0.45 s apart, three in all', () => {
    const w = field();
    const me = join(w, 0, 0);
    equip(me, 'bat');
    expect(of(run(w, 200, me, FIRE), 'fire')).toHaveLength(1);
    expect(me.ammo).toBe(2);
    run(w, 1);
    const log = run(w, 200, me, (i) => (i % 2 ? IDLE : FIRE));
    const swings = of(log, 'fire');
    expect(swings).toHaveLength(2);
    expect((swings[1].tick - swings[0].tick) / 60).toBeGreaterThanOrEqual(BAT.interval);
    expect(of(log, 'batMiss')).toHaveLength(2);
    expect(of(log, 'weaponEmpty')).toHaveLength(1);
    expect(me.weapon).toBeNull();
  });
  it('speaks once per pickup, and again after a new one', () => {
    const w = field();
    const me = join(w, 0, 0);
    equip(me, 'bat');
    expect(of(run(w, 200, me, (i) => (i % 2 ? IDLE : FIRE)), 'activate')).toHaveLength(1);
    equip(me, 'bat');
    expect(of(run(w, 5, me, tap), 'activate')).toHaveLength(1);
  });
  it('returns a thrown grenade without touching its fuse', () => {
    const w = field();
    const [me, enemy] = [join(w, 0, 0), join(w, 0, 15, Math.PI)];
    equip(me, 'bat');
    const p = throwGrenade(enemy, w.nextId++);
    w.projectiles.push(p);
    let tick = 0;
    const log = run(w, ticks(GRENADE.fuse), me, () => {
      tick++;
      return p.owner === enemy.id && Math.hypot(p.x, p.z) < 4.5 && tick % 2 ? FIRE : IDLE;
    });
    expect(of(log, 'batHit')).toHaveLength(1);
    expect(of(log, 'explosion')[0].tick).toBe(ticks(GRENADE.fuse));
    expect(of(log, 'explosion')[0].z).toBeGreaterThan(5);
    expect(of(log, 'damage').every((e) => e.attacker === me.id)).toBe(true);
  });
  it('knocks a kart away once per swing with no damage, but not through cover', () => {
    const open = field();
    const [me, near] = [join(open, 0, 0), join(open, 0, 2.6)];
    equip(me, 'bat');
    const hits = of(run(open, 25, me, tap), 'batHit');
    expect(hits).toMatchObject([{ target: 'kart', perfect: false }]);
    expect(near.kart.z).toBeGreaterThan(4);
    expect(near.hp).toBe(100);

    const w = field([box(0, 1.5, 3, 0.05, 1)]);
    const [a, b] = [join(w, 0, 0), join(w, 0, 3)];
    equip(a, 'bat');
    expect(of(run(w, 25, a, tap), 'batHit')).toHaveLength(0);
    expect(b.kart.z).toBeCloseTo(3);
  });
  it('ignores shots from behind and beyond cover', () => {
    const w = field();
    const [me, enemy] = [join(w, 0, 0, Math.PI), join(w, 0, 60)];
    equip(me, 'bat');
    rocketAt(w, enemy, distanceFor(7.5));
    expect(of(run(w, 20, me, tap), 'batHit')).toHaveLength(0);

    const walled = field([box(0, 2, 3, 0.05, 2)]);
    const [c, d] = [join(walled, 0, 0), join(walled, 0, 60)];
    equip(c, 'bat');
    rocketAt(walled, d, distanceFor(7.5));
    expect(of(run(walled, 20, c, tap), 'batHit')).toHaveLength(0);
  });
});

describe('Jaldi Wahan Se Hato', () => {
  it('turns back a rocket and a live grenade, with credit and fuse intact', () => {
    const w = field();
    const [me, enemy] = [join(w, 0, 0), join(w, 0, 40, Math.PI)];
    equip(me, 'horn');
    const r = rocketAt(w, enemy, 9);
    const g = throwGrenade({ ...enemy, kart: { ...enemy.kart, z: 10, x: 1 } }, w.nextId++);
    g.age = 30;
    w.projectiles.push(g);
    const log = run(w, 1, me, tap);
    expect(of(log, 'hornPush').map((e) => e.target).sort()).toEqual(['grenade', 'rocket']);
    expect([r.owner, g.owner]).toEqual([me.id, me.id]);
    expect(r.vz).toBeCloseTo(ROCKET.speed);
    expect(g.vz).toBeGreaterThan(10);
    expect(g.age).toBe(31);
    run(w, 60);
    expect(me.kos).toBe(1);
    expect(me.hp).toBe(100);
  });
  it('shoves karts in a 12 m, 90 degree cone, harmlessly, and is used up', () => {
    const w = field();
    const me = join(w, 0, 0);
    const [ahead, edge, aside, behind, far] = [[0, 8], [5, 6], [8, 2], [0, -5], [0, 14]].map(([x, z]) => join(w, x, z, Math.PI / 2));
    equip(me, 'horn');
    run(w, 1, me, FIRE);
    const moved = (f: Fighter) => Math.hypot(f.kart.vx, f.kart.vz) > 1;
    expect([ahead, edge, aside, behind, far].map(moved)).toEqual([true, true, false, false, false]);
    expect(w.fighters.every((f) => f.hp === 100)).toBe(true);
    expect(me.weapon).toBeNull();
    expect(me.kart.vz).toBeCloseTo(-HORN.recoil);
    expect(of(run(w, 60, me, FIRE), 'hornPush')).toHaveLength(0);
  });
  it('is stopped by cover', () => {
    const w = field([box(0, 4, 3, 0.1, 1)]);
    const [me, hidden] = [join(w, 0, 0), join(w, 0, 7)];
    parkMine(w, hidden, 0, 9.5);
    equip(me, 'horn');
    expect(of(run(w, 1, me, tap), 'hornPush')).toHaveLength(0);
    expect(hidden.kart).toMatchObject({ x: 0, z: 7, vx: 0, vz: 0 });
  });
  it('slides an armed mine without changing its owner, and it still goes off', () => {
    const w = field();
    const [me, enemy] = [join(w, 0, 0), join(w, 60, 0)];
    parkMine(w, enemy, 0, 5);
    equip(me, 'horn');
    const { age } = w.mines[0];
    run(w, 1, me, tap);
    expect(w.mines[0]).toMatchObject({ owner: enemy.id, age: age + 1 });
    const target = join(w, 0, 11);
    const log = run(w, 60);
    expect(of(log, 'explosion')).toHaveLength(1);
    expect(target.deaths).toBe(1);
    expect(enemy.kos).toBe(1);
  });
  it('stops a sliding mine at a wall', () => {
    const w = field([box(0, 7, 5, 0.1, 1)]);
    const [me, enemy] = [join(w, 0, 0), join(w, 60, 0)];
    parkMine(w, enemy, 0, 5);
    equip(me, 'horn');
    run(w, 60, me, tap);
    expect(w.mines[0].z).toBeGreaterThan(6);
    expect(w.mines[0].z).toBeLessThan(6.9);
  });
  it('never pushes anyone through the arena wall', () => {
    for (let i = 0; i < 60; i++) {
      const w = createWorld(DEPOT_07);
      const yaw = (i / 60) * Math.PI * 2;
      // Backed against the wall, with a victim between the horn and the other side.
      const me = addFighter(w, { name: 'a', at: { x: 47, z: 0, yaw } });
      const o = addFighter(w, { name: 'b', at: { x: 47 + Math.sin(yaw) * 2, z: Math.cos(yaw) * 2.2, yaw } });
      o.kart.vx = 22;
      equip(me, 'horn');
      run(w, 60, me, (t) => ({ ...tap(t), brake: true }));
      for (const f of [me, o]) {
        expect(f.kart.x).toBeLessThan(DEPOT_07.halfX - HANDLING.radius + 0.05);
        expect(DEPOT_07.solids.some((s) => circleVsBox(f.kart.x, f.kart.z, HANDLING.radius - 0.05, s, { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 }))).toBe(false);
      }
    }
  });
});

describe('MKB Aag', () => {
  it('speaks once and starts and stops its flame once per burst', () => {
    const w = field();
    const me = join(w, 0, 0);
    equip(me, 'flamethrower');
    const log = run(w, 400, me, (i) => (i % 130 < 100 ? FIRE : IDLE));
    expect(of(log, 'activate')).toHaveLength(1);
    // Three bursts of 100 ticks empty the 300-tick tank.
    expect(of(log, 'flameStart')).toHaveLength(3);
    expect(of(log, 'flameStop')).toHaveLength(3);
    expect(me.weapon).toBeNull();
  });
  it('widens while held and narrows again after release', () => {
    const w = field();
    const me = join(w, 0, 0);
    const angle = 0.62;
    const side = join(w, Math.sin(angle) * 7.5, Math.cos(angle) * 7.5);
    equip(me, 'flamethrower');
    run(w, 30, me);
    expect(side.hp).toBe(100);
    run(w, 90, me);
    expect(side.hp).toBeLessThan(100);
    run(w, 1);
    expect(me.heat).toBe(0);
  });
  it('burns for 10 more over two seconds, never at the same time as direct flames, without stacking', () => {
    const w = field();
    const [me, b] = [join(w, 0, 0), join(w, 0, 5)];
    equip(me, 'flamethrower');
    run(w, 30, me);
    expect(b.hp).toBeCloseTo(80);
    run(w, 60);
    expect(b.hp).toBeCloseTo(75);
    // Relit half way: direct damage only, then a full burn again and no more.
    run(w, 15, me);
    expect(b.hp).toBeCloseTo(65);
    const log = run(w, 300);
    expect(b.hp).toBeCloseTo(55);
    expect(of(log, 'damage')).toHaveLength(ticks(FLAMETHROWER.burnTime));
    expect(of(log, 'damage').every((e) => e.burn)).toBe(true);
  });
  it('lights a second kart from the trail, which leaves none itself', () => {
    const w = field();
    const [me, a] = [join(w, 0, 0), join(w, 0, 5, Math.PI / 2)];
    const b = join(w, 16, 5, Math.PI / 2);
    equip(me, 'flamethrower');
    run(w, 5, me);
    const drive = { ...IDLE, throttle: true };
    run(w, 60, a, drive);
    expect(new Set(w.fires.map((s) => s.victim))).toEqual(new Set([a.id]));
    expect(w.fires.length).toBeGreaterThan(3);
    const spot = w.fires.at(-2)!;
    Object.assign(b.kart, { x: spot.x, z: spot.z, vx: 0, vz: 0 });
    const lit = of(run(w, 1), 'ignite');
    expect(lit).toMatchObject([{ target: b.id, attacker: me.id, source: 'trail' }]);
    run(w, 60, b, drive);
    expect(b.hp).toBeLessThan(100);
    expect(w.fires.every((s) => s.victim === a.id)).toBe(true);
    run(w, 300);
    expect(w.fires).toHaveLength(0);
  });
  it('caps burning floor and keeps it from reaching through cover', () => {
    const w = field([box(1, 0, 0.05, 5, 1)]);
    const [me, victim, hidden] = [join(w, -40, 0), join(w, -20, 0), join(w, 2.1, 0)];
    w.fires.push({ id: 900, owner: me.id, victim: victim.id, x: 0.7, y: 0, z: 0, age: 0 });
    run(w, 5);
    expect(hidden.burn).toBe(0);

    victim.trailing = 10_000;
    for (let i = 0; i < 200; i++) {
      victim.kart.x -= 2;
      run(w, 1);
      expect(w.fires.length).toBeLessThanOrEqual(FLAMETHROWER.trail.max);
    }
    expect(w.fires).toHaveLength(FLAMETHROWER.trail.max);
  });
  it('cannot light or burn a shielded or protected kart', () => {
    const w = field();
    const [me, b] = [join(w, 0, 0), join(w, 0, 5)];
    equip(b, 'shield');
    run(w, 1, b, FIRE);
    equip(me, 'flamethrower');
    const log = run(w, 60, me);
    expect(of(log, 'ignite')).toHaveLength(0);
    expect(b.hp).toBe(100);
    // Already alight, then protected: no damage while it burns out.
    equip(b, null);
    run(w, 5, me);
    const { hp } = b;
    b.protection = 200;
    run(w, 150);
    expect(b.hp).toBe(hp);
    expect(b.burn).toBe(0);
  });
  it('clears the burn on knockout, respawn and reset, and stops the flame on reset', () => {
    const w = field();
    const [me, b] = [join(w, 0, 0), join(w, 0, 5)];
    equip(me, 'flamethrower');
    b.hp = 21;
    run(w, 30, me);
    const log = run(w, 40);
    expect(of(log, 'ko')).toMatchObject([{ target: b.id, attacker: me.id, weapon: 'flamethrower' }]);
    expect(me.kos).toBe(1);
    expect([b.burn, b.trailing]).toEqual([0, 0]);

    run(w, 10, me);
    me.burn = me.trailing = 50;
    spawnFighter(w, me, { x: 0, z: 0, yaw: 0 });
    expect(me.burn).toBe(0);
    expect(of(run(w, 1, me), 'flameStop')).toHaveLength(1);
  });
  it('pushes back gently, and never beats the engine', () => {
    const w = field();
    const me = join(w, 0, 0);
    equip(me, 'flamethrower');
    run(w, 200, me);
    expect(Math.abs(me.kart.z)).toBeLessThan(0.05);
    run(w, 90, me, { ...FIRE, throttle: true });
    expect(me.kart.vz).toBeGreaterThan(15);
  });
});

describe('special items', () => {
  it('are in crates at the same odds as the rest', () => {
    expect(WEAPON_IDS).toEqual(ITEM_IDS);
    expect(new Set(Object.values(PICKUPS.odds))).toEqual(new Set([1]));
  });
});

describe('practice drills', () => {
  const set = (name: keyof typeof DRILLS) => {
    const w = createWorld(DEPOT_07, 2);
    const me = addFighter(w, { name: 'You', at: DEPOT_07.spawns[0] });
    const dummies = addDummies(w);
    startDrill(w, me, dummies, DRILLS[name]);
    const log: (World['events'][number] & { tick: number })[] = [];
    const go = (n: number, input: (i: number) => CombatInput = () => IDLE) => {
      for (let i = 0; i < n; i++) {
        const inputs = new Map<number, CombatInput>(dummies.map((d) => [d.fighter.id, steerDummy(d)]));
        inputs.set(me.id, input(i));
        stepWorld(w, inputs);
        for (const e of w.events) log.push({ ...e, tick: w.tick });
      }
      return log;
    };
    return { w, me, dummies, go };
  };
  it('a dummy warns, then fires a real rocket that hits an idle player', () => {
    const { me, dummies, go } = set('lane');
    expect(orderDummy(dummies[0], 'rocket', me)).toBe(true);
    expect(orderDummy(dummies[0], 'rocket', me)).toBe(false);
    const log = go(180);
    expect(of(log, 'fire')[0]).toMatchObject({ fighter: dummies[0].fighter.id, weapon: 'rocket', tick: ticks(TELEGRAPH) });
    expect(of(log, 'ko')).toMatchObject([{ target: me.id, attacker: dummies[0].fighter.id }]);
  });
  it('a well-timed bat sends that rocket back for the knockout', () => {
    const { w, me, dummies, go } = set('lane');
    equip(me, 'bat');
    orderDummy(dummies[0], 'rocket', me);
    const log = go(200, () => {
      const p = w.projectiles[0];
      return p && p.owner !== me.id && p.x - me.kart.x < distanceFor(8) ? FIRE : IDLE;
    });
    expect(of(log, 'batHit')).toMatchObject([{ perfect: true }]);
    expect(of(log, 'ko')).toMatchObject([{ target: dummies[0].fighter.id, attacker: me.id }]);
  });
  it('a thrown grenade reaches the bat', () => {
    const { w, me, dummies, go } = set('lane');
    equip(me, 'bat');
    orderDummy(dummies[1], 'grenade', me);
    const log = go(260, () => {
      const p = w.projectiles[0];
      return p && p.owner !== me.id && Math.hypot(p.x - me.kart.x, p.z - me.kart.z) < 5 ? FIRE : IDLE;
    });
    expect(of(log, 'batHit')).toMatchObject([{ target: 'grenade' }]);
    expect(me.hp).toBe(100);
  });
  it('the cover drill moves the open target and mine, but not the hidden one', () => {
    const { w, me, dummies, go } = set('cover');
    const [open, hidden] = dummies.map((d) => d.fighter);
    expect(exposed(w.arena, me.kart.x, 0.9, me.kart.z, hidden)).toBe(false);
    equip(me, 'horn');
    const before = { ...hidden.kart };
    const pushed = of(go(30, tap), 'hornPush').map((e) => e.target);
    expect(pushed).toContain('kart');
    expect(pushed).toContain('mine');
    expect(pushed).toHaveLength(2);
    // Its first tick after being placed also lets go of Q.
    expect(hidden.kart).toEqual({ ...before, jumpHeld: 0 });
    expect(open.kart).not.toEqual(DRILLS.cover.dummies[0].at);
  });
  it('the fire drill lights the second kart from the first one\'s trail', () => {
    const { w, me, dummies, go } = set('fire');
    const [first, second] = dummies.map((d) => d.fighter);
    go(60);
    me.kart.yaw = Math.PI / 2;
    equip(me, 'flamethrower');
    const aimed = (f: Fighter) => Math.hypot(f.kart.x - me.kart.x, f.kart.z - me.kart.z) < 8;
    const log = go(900, () => ({ ...IDLE, fire: aimed(first) && !aimed(second) && first.burn === 0 }));
    expect(of(log, 'ignite').some((e) => e.source === 'trail')).toBe(true);
    expect(w.fighters.every((f) => Number.isFinite(f.kart.x))).toBe(true);
  });
  it('places nobody inside a solid, and normal practice comes back', () => {
    for (const name of Object.keys(DRILLS) as (keyof typeof DRILLS)[]) {
      const { w, me, dummies } = set(name);
      for (const f of w.fighters) {
        expect(DEPOT_07.solids.some((s) => circleVsBox(f.kart.x, f.kart.z, HANDLING.radius, s, { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 })), name).toBe(false);
      }
      for (const m of w.mines) for (const f of w.fighters) expect(Math.hypot(f.kart.x - m.x, f.kart.z - m.z)).toBeGreaterThan(LANDMINE.triggerRadius + 0.3);
      endDrill(w, me, dummies);
      expect(me.home).toBeNull();
      const fresh = addDummies(createWorld(DEPOT_07));
      expect(dummies.map((d) => [d.route, d.speed, d.fighter.kart.x])).toEqual(fresh.map((d) => [d.route, d.speed, d.fighter.kart.x]));
    }
  });
});

describe('a long mixed fight', () => {
  const battle = () => {
    const w = createWorld(DEPOT_07, 11);
    const me = addFighter(w, { name: 'You', at: DEPOT_07.spawns[0] });
    const dummies = addDummies(w);
    const tick = () => {
      const t = w.tick;
      if (t % 200 === 0) equip(me, (['bat', 'horn', 'flamethrower'] as const)[(t / 200) % 3]);
      if (t % 150 === 20) orderDummy(dummies[(t / 10) % 5 | 0], t % 300 < 150 ? 'rocket' : 'grenade', me, 0.5);
      if (t % 500 === 90) parkMine(w, dummies[0].fighter, me.kart.x * 0.9, me.kart.z * 0.9);
      if (t % 600 === 0) for (const d of dummies.slice(2)) if (!d.order) orderDummy(d, 'flamethrower', null, 0.2);
      const inputs = new Map<number, CombatInput>(dummies.map((d) => [d.fighter.id, steerDummy(d)]));
      inputs.set(me.id, {
        throttle: t % 300 < 230, brake: t % 300 > 250, steer: t % 170 < 50 ? 1 : t % 170 < 95 ? -1 : 0, handbrake: false, fire: t % 40 < 25,
      });
      stepWorld(w, inputs);
    };
    return { w, tick };
  };
  const plain = ({ arena: _, ...state }: World) => state;
  it('ends the same at 30, 60 and 144 frames per second', () => {
    const play = (fps: number) => {
      const { w, tick } = battle();
      const loop = new FixedLoop();
      while (w.tick < 2400) loop.advance(1 / fps, () => { if (w.tick < 2400) tick(); });
      return plain(w);
    };
    const base = play(60);
    expect(play(30)).toEqual(base);
    expect(play(144)).toEqual(base);
  });
  it('stays inside the arena, bounded and serialisable for two minutes', () => {
    const { w, tick } = battle();
    for (let i = 0; i < 7200; i++) {
      tick();
      for (const f of w.fighters) {
        expect(Math.abs(f.kart.x) < DEPOT_07.halfX && Math.abs(f.kart.z) < DEPOT_07.halfZ).toBe(true);
        expect(f.alive === f.hp > 0).toBe(true);
      }
      for (const p of [...w.projectiles, ...w.mines]) expect(Math.abs(p.x) < DEPOT_07.halfX && Math.abs(p.z) < DEPOT_07.halfZ, JSON.stringify([w.tick, p, w.fighters[0].kart])).toBe(true);
      expect(w.fires.length).toBeLessThanOrEqual(FLAMETHROWER.trail.max);
    }
    expect(JSON.parse(JSON.stringify(plain(w)))).toEqual(plain(w));
  });
});
