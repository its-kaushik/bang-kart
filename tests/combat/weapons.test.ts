import { describe, expect, it } from 'vitest';
import { FLAMETHROWER, GRENADE, LANDMINE, MACHINE_GUN, ROCKET, SHIELD, ticks } from '../../src/shared/combat/config';
import { predictGrenade } from '../../src/shared/combat/projectiles';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { box, field, FIRE, join, of, run, tap } from './helpers';

describe('rocket', () => {
  it('knocks out on a direct hit and spends its only round', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 25)];
    equip(a, 'rocket');
    const log = run(w, 60, a, tap);
    expect(b.alive).toBe(false);
    expect(of(log, 'damage')).toMatchObject([{ target: b.id, amount: 100 }]);
    expect(a.weapon).toBeNull();
    expect(a.kos).toBe(1);
  });
  it('hits a kart crossing at full speed', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, -10.5, 20, Math.PI / 2)];
    b.kart.vx = 22;
    equip(a, 'rocket');
    run(w, 1, a, tap);
    for (let i = 0; i < 60; i++) run(w, 1, b, { ...NO_COMBAT_INPUT, throttle: true });
    expect(b.deaths).toBe(1);
  });
  it('splash falls from 60 to zero over 4 m, and applies once', () => {
    // Karts rest against the wall the rocket hits; the blast is centred just in front of it.
    for (const side of [1.5, 3, 4]) {
      const w = field([box(0, 20.5, 8, 0.5, 3)]);
      const a = join(w, 0, 0);
      const b = join(w, side, 18.95);
      const d = Math.hypot(side, 20 - ROCKET.radius - 18.95, 0.05);
      equip(a, 'rocket');
      const hits = of(run(w, 60, a, tap), 'damage');
      if (d >= 4) expect(hits).toEqual([]);
      else {
        expect(hits).toHaveLength(1);
        expect(hits[0].target).toBe(b.id);
        expect(hits[0].amount).toBeCloseTo(60 * (1 - d / 4), 4);
      }
    }
  });
  it('never passes a paper-thin barrier, at any range or speed', () => {
    for (let gap = 1.1; gap < 6; gap += 0.07) {
      const w = field([box(0, gap, 5, 0.01, 0.9)]);
      const [a, b] = [join(w, 0, 0), join(w, 0, gap + 1.5)];
      a.kart.vz = 0;
      equip(a, 'rocket');
      run(w, 40, a, tap);
      expect(b.hp).toBe(100);
    }
  });
  it('spares its owner point blank but not after a safe launch', () => {
    const near = field([box(0, 1.6, 5, 0.3, 3)]);
    const a = join(near, 0, 0);
    equip(a, 'rocket');
    run(near, 30, a, tap);
    expect(a.hp).toBe(100);

    const far = field([box(0, 5.5, 5, 0.5, 3)]);
    const c = join(far, 0, 0);
    equip(c, 'rocket');
    c.kart.vz = 22;
    run(far, 40, c, (i) => ({ ...NO_COMBAT_INPUT, throttle: true, fire: i === 0 }));
    expect(c.hp).toBeLessThan(100);
    expect(c.kos).toBe(0);
  });
  it('needs a fresh press after collecting', () => {
    const w = field([], [{ x: 0, z: 0 }]);
    const a = join(w, 0, 0);
    run(w, 1, a, FIRE);
    expect(a.weapon).not.toBeNull();
    equip(a, 'rocket');
    run(w, 30, a, FIRE);
    expect(a.ammo).toBe(1);
    run(w, 1, a, NO_COMBAT_INPUT);
    run(w, 1, a, FIRE);
    expect(a.weapon).toBeNull();
  });
});

describe('machine gun', () => {
  it('fires 20 rounds of 10 damage at 10 per second while held', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 30)];
    equip(a, 'machineGun');
    const log = run(w, 118, a);
    const shots = of(log, 'shot');
    expect(shots).toHaveLength(MACHINE_GUN.ammo);
    expect(shots[1].tick - shots[0].tick).toBe(6);
    expect(of(log, 'damage').every((e) => e.amount === 10)).toBe(true);
    expect(of(log, 'ko')[0].tick - shots[0].tick).toBe(54);
    expect(b.deaths).toBe(1);
    expect(a.weapon).toBeNull();
  });
  it('stops when released, and at cover', () => {
    const w = field([box(0, 10, 3, 0.1, 0.9)]);
    const [a, b] = [join(w, 0, 0), join(w, 0, 20)];
    equip(a, 'machineGun');
    const log = run(w, 30, a, (i) => (i < 13 ? FIRE : NO_COMBAT_INPUT));
    expect(of(log, 'shot').map((s) => s.hit)).toEqual(['solid', 'solid', 'solid']);
    expect(a.ammo).toBe(17);
    expect(b.hp).toBe(100);
  });
  it('hits only the first kart in line', () => {
    const w = field();
    const [a, b, c] = [join(w, 0, 0), join(w, 0, 10), join(w, 0, 20)];
    equip(a, 'machineGun');
    run(w, 7, a);
    expect([b.hp, c.hp]).toEqual([80, 100]);
  });
});

describe('grenade', () => {
  it('arcs, bounces and goes off after 1.6 s', () => {
    const w = field();
    const a = join(w, 0, 0);
    equip(a, 'grenade');
    let peak = 0;
    const log = run(w, 1, a, tap);
    for (let i = 0; i < 100; i++) {
      peak = Math.max(peak, w.projectiles[0]?.y ?? 0);
      log.push(...run(w, 1));
    }
    expect(peak).toBeGreaterThan(2);
    expect(of(log, 'bounce').length).toBeGreaterThan(1);
    // Thrown on tick 1 and flown on that same tick.
    expect(of(log, 'explosion')[0].tick).toBe(ticks(GRENADE.fuse));
    expect(a.ammo).toBe(1);
    expect(a.hp).toBe(100);
  });
  it('bounces back off a wall and never enters or crosses it', () => {
    for (let d = 1.3; d < 14; d += 0.31) {
      const w = field([box(0, d + 0.02, 40, 0.02, 100)]);
      const a = join(w, 0, 0, 0.3);
      equip(a, 'grenade');
      run(w, 1, a, tap);
      while (w.projectiles.length) {
        expect(w.projectiles[0].z).toBeLessThan(d);
        expect(w.projectiles[0].y).toBeGreaterThan(0.19);
        run(w, 1);
      }
    }
  });
  it('deals area damage with falloff, shoves karts, and cover blocks it', () => {
    const w = field();
    const a = join(w, 0, 0);
    equip(a, 'grenade');
    const end = predictGrenade(w.arena, a, []);
    const near = join(w, end.x + 1.4, end.z + 1.4 + 2.9);
    const far = join(w, end.x - 5, end.z);
    const hidden = join(w, end.x + 4, end.z);
    w.arena.cover = [box(end.x + 2.4, end.z, 0.1, 1, 2)];
    const log = run(w, ticks(GRENADE.fuse), a, tap);
    const amount = (id: number) => of(log, 'damage').find((e) => e.target === id)?.amount ?? 0;
    expect(amount(near.id)).toBeGreaterThan(20);
    expect(amount(far.id)).toBeGreaterThan(15);
    expect(amount(far.id)).toBeLessThan(35);
    expect(far.kart.vx).toBeLessThan(-1);
    expect(amount(hidden.id)).toBe(0);
  });
  it('stays beside a kart it hits, and knocks it out', () => {
    for (const ahead of [12, 14, 16.5]) {
      const w = field();
      const [a, b] = [join(w, 0, 0), join(w, 0, ahead)];
      equip(a, 'grenade');
      run(w, 100, a, tap);
      expect(b.deaths, `at ${ahead} m`).toBe(1);
      expect(a.hp).toBe(100);
    }
  });
  it('predicts exactly where it goes off', () => {
    const w = field([box(2, 12, 3, 1, 1.5)]);
    const a = join(w, 0, 0, 0.1);
    a.kart.vz = 9;
    equip(a, 'grenade');
    // The throw happens after the kart moves, so predict from that moment.
    const copy = structuredClone(a);
    run(w, 1, a, tap);
    Object.assign(copy.kart, a.kart);
    const p = predictGrenade(w.arena, copy, []);
    const log = run(w, 100);
    const boom = of(log, 'explosion')[0];
    expect(boom.x).toBeCloseTo(p.x, 6);
    expect(boom.z).toBeCloseTo(p.z, 6);
  });
});

describe('landmine', () => {
  const lay = () => {
    const w = field();
    const a = join(w, 0, 0);
    equip(a, 'landmine');
    run(w, 1, a, tap);
    return { w, a, mine: w.mines[0] };
  };
  it('drops behind, three times', () => {
    const { w, a, mine } = lay();
    expect(mine.z).toBeCloseTo(-LANDMINE.drop);
    for (let i = 0; i < 2; i++) { run(w, 30); run(w, 1, a, tap); }
    expect(w.mines).toHaveLength(3);
    expect(a.weapon).toBeNull();
  });
  it('arms after 0.8 s, then knocks out a kart driving over at full speed', () => {
    const early = lay();
    const b = join(early.w, 0, -3);
    const log = run(early.w, 100);
    expect(of(log, 'explosion')[0].tick).toBe(ticks(LANDMINE.armTime));
    expect(b.deaths).toBe(1);

    const late = lay();
    run(late.w, 60);
    const c = join(late.w, 8, -1.9, -Math.PI / 2);
    c.kart.vx = -22;
    run(late.w, 40, c, { ...NO_COMBAT_INPUT, throttle: true });
    expect(c.deaths).toBe(1);
    expect(late.a.kos).toBe(1);
  });
  it('ignores its owner until they drive off, then catches them without a score', () => {
    const { w, a } = lay();
    run(w, 120);
    expect(a.alive).toBe(true);
    run(w, 60, a, { ...NO_COMBAT_INPUT, throttle: true });
    expect(w.mines[0].ownerLeft).toBe(true);
    Object.assign(a.kart, { x: 0, z: -1.9, vx: 0, vz: 0 });
    run(w, 1);
    expect(a.alive).toBe(false);
    expect(a.kos).toBe(0);
  });
  it('expires after 15 s', () => {
    const { w } = lay();
    run(w, ticks(LANDMINE.life) - 2);
    expect(w.mines).toHaveLength(1);
    expect(of(run(w, 1), 'mineExpired')).toHaveLength(1);
    expect(w.mines).toHaveLength(0);
  });
});

describe('flamethrower', () => {
  it('burns 40 HP per second in front only, within range', () => {
    const w = field();
    const a = join(w, 0, 0);
    const front = join(w, 0, 6);
    const back = join(w, 0, -4);
    const side = join(w, 6, 0);
    const far = join(w, 0, FLAMETHROWER.range + 2);
    equip(a, 'flamethrower');
    run(w, 60, a);
    expect(front.hp).toBeCloseTo(60, 6);
    expect([back.hp, side.hp, far.hp]).toEqual([100, 100, 100]);
    run(w, 90, a);
    expect(front.alive).toBe(false);
    expect(a.kos).toBe(1);
  });
  it('uses fuel only while held, for 5 s in total', () => {
    const w = field();
    const a = join(w, 0, 0);
    equip(a, 'flamethrower');
    run(w, 120, a);
    run(w, 200);
    expect(a.ammo).toBe(180);
    run(w, 179, a);
    expect(a.weapon).toBe('flamethrower');
    run(w, 1, a);
    expect(a.weapon).toBeNull();
  });
  it('is stopped by cover', () => {
    const w = field([box(0, 3, 3, 0.1, 0.9)]);
    const [a, b] = [join(w, 0, 0), join(w, 0, 5)];
    equip(a, 'flamethrower');
    run(w, 60, a);
    expect(b.hp).toBe(100);
  });
});

describe('energy shield', () => {
  it('blocks everything for exactly 5 s, then stops', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 6)];
    equip(a, 'flamethrower');
    a.ammo = 10_000;
    equip(b, 'shield');
    const inputs = new Map([[a.id, FIRE], [b.id, FIRE]]);
    let safe = 0;
    while (b.hp === 100 && safe < 1000) {
      stepWorld(w, inputs);
      if (b.hp === 100) safe++;
    }
    expect(safe).toBe(ticks(SHIELD.duration));
    expect(b.weapon).toBeNull();
  });
  it('stops a rocket but still gets shoved and bumped', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 20)];
    equip(b, 'shield');
    run(w, 1, b, tap);
    equip(a, 'rocket');
    const log = run(w, 40, a, tap);
    expect(b.hp).toBe(100);
    expect(of(log, 'blocked')).toHaveLength(1);
    expect(b.kart.z).toBeGreaterThan(20.2);
    const z = b.kart.z;
    Object.assign(a.kart, { x: b.kart.x, z: z - 3, vz: 20 });
    expect(of(run(w, 20), 'bump').length).toBeGreaterThan(0);
    expect(b.kart.z).toBeGreaterThan(z);
  });
});
