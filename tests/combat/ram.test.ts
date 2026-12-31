import { describe, expect, it } from 'vitest';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { hurt } from '../../src/shared/combat/damage';
import { equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { throwGrenade } from '../../src/shared/combat/weapons/grenade';
import { box, field, FIRE, join, of, run, tap } from './helpers';

const GO: CombatInput = { ...NO_COMBAT_INPUT, throttle: true };
const HELD: CombatInput = { ...GO, boost: true };

/** `a` drives up +z at `speed` into `b`, which stands at the origin facing `yaw`. */
function hit(speed: number, yaw: number, o: { boost?: boolean; off?: number; theirs?: number; ticks?: number; fuel?: number } = {}) {
  const w = field();
  const a = join(w, o.off ?? 0, -3);
  const b = join(w, 0, 0, yaw);
  Object.assign(a.kart, { vz: speed, fuel: o.fuel ?? 50 });
  Object.assign(b.kart, { vx: Math.sin(yaw) * (o.theirs ?? 0), vz: Math.cos(yaw) * (o.theirs ?? 0) });
  const log = run(w, o.ticks ?? 40, a, o.boost === false ? GO : HELD);
  return { w, a, b, log, rams: of(log, 'ram') };
}

describe('ramming', () => {
  it.each([
    ['rear', 0], ['rear', 0.6], ['side', Math.PI / 2], ['side', -Math.PI / 2], ['side', 2], ['front', Math.PI], ['front', -2.6],
  ] as const)('a %s hit on a kart turned %d is one ram, without damage', (side, yaw) => {
    const { a, b, log, rams } = hit(30, yaw);
    expect(rams).toHaveLength(1);
    expect(rams[0]).toMatchObject({ attacker: a.id, target: b.id, side, mutual: false, over: false });
    expect(rams[0].speed).toBeGreaterThan(29);
    expect(rams[0].nz).toBeCloseTo(1, 2);
    expect(b.rammedBy).toBe(a.id);
    expect(b.rammedAt).toBe(rams[0].tick);
    expect(a.rammedBy).toBe(0);
    expect([a.hp, b.hp]).toEqual([100, 100]);
    expect(of(log, 'bump').filter((e) => e.tick === rams[0].tick)).toHaveLength(1);
  });

  it('sends a target on its way from behind, and sideways with a short turn from the side', () => {
    const rear = hit(30, 0);
    expect(rear.b.kart.z).toBeGreaterThan(6);
    expect(Math.abs(rear.b.kart.yaw)).toBeLessThan(1e-6);
    for (const yaw of [Math.PI / 2, -Math.PI / 2]) {
      const { b } = hit(30, yaw, { ticks: 60 });
      expect(b.kart.z).toBeGreaterThan(3);
      // The nose swings towards +z, the way it is thrown.
      const turned = (yaw - b.kart.yaw) * Math.sign(yaw);
      expect(turned).toBeGreaterThan(0.1);
      expect(turned).toBeLessThan(0.6);
      expect(Math.abs(b.kart.yawRate)).toBeLessThan(0.05);
    }
  });

  it('pushes a kart that is already at top speed, never past 33 m/s', () => {
    const w = field();
    const [a, b] = [join(w, 0, -3), join(w, 0, 0)];
    a.kart.vz = 33;
    b.kart.vz = 22;
    let fastest = 0;
    let rams = 0;
    for (let t = 0; t < 90; t++) {
      stepWorld(w, new Map([[a.id, HELD], [b.id, GO]]));
      rams += w.events.filter((e) => e.type === 'ram').length;
      fastest = Math.max(fastest, b.kart.vz);
    }
    expect(rams).toBe(1);
    expect(fastest).toBeGreaterThan(26);
    expect(fastest).toBeLessThanOrEqual(33);
    // Back to its own speed, apart from the ordinary nudges of the kart behind it.
    expect(b.kart.vz).toBeLessThan(23);
  });

  it('hits harder the faster they close, and softer at an angle', () => {
    const [slow, mid, fast] = [16, 24, 32].map((v) => hit(v, Math.PI / 2));
    expect(slow.rams[0].knock).toBeLessThan(mid.rams[0].knock);
    expect(mid.rams[0].knock).toBeLessThan(fast.rams[0].knock);
    expect(slow.b.kart.z).toBeLessThan(mid.b.kart.z);
    expect(mid.b.kart.z).toBeLessThan(fast.b.kart.z);
    const clipped = hit(32, Math.PI / 2, { off: 1.2 });
    expect(clipped.rams[0].knock).toBeLessThan(fast.rams[0].knock);
    expect(hit(32, Math.PI / 2, { off: 1.95 }).rams).toHaveLength(0);
  });

  it('takes boost, speed and the nose in front. Anything else is the ordinary bump', () => {
    expect(hit(22, Math.PI / 2, { boost: false }).rams).toHaveLength(0);
    expect(hit(5, Math.PI / 2, { ticks: 10 }).rams).toHaveLength(0);
    // Hardly gaining on them.
    expect(hit(30, 0, { theirs: 22, ticks: 10 }).rams).toHaveLength(0);
    // Sliding into them sideways.
    const w = field();
    const [a] = [join(w, 0, -3, Math.PI / 2), join(w, 0, 0)];
    a.kart.vz = 30;
    const log = run(w, 10, a, HELD);
    expect(of(log, 'bump').length).toBeGreaterThan(0);
    expect(of(log, 'ram')).toHaveLength(0);
  });

  it('an ordinary bump moves both karts exactly as it always did', () => {
    const { a, b, log } = hit(22, Math.PI, { boost: false, ticks: 5 });
    const [bump] = of(log, 'bump');
    const w = field();
    const [c, d] = [join(w, 0, -3), join(w, 0, 0, Math.PI)];
    c.kart.vz = 22;
    run(w, bump.tick, c, GO);
    // Equal masses with a bounce of 0.25.
    expect(d.kart.vz).toBeCloseTo(bump.speed * 1.25 / 2, 6);
    expect([a.kart.shoved, b.kart.shoved]).toEqual([0, 0]);
    expect(of(log, 'boostReward')).toEqual([]);
  });

  it('two that ram each other are both thrown back, and both are paid', () => {
    for (const swap of [false, true]) {
      const w = field();
      const make = [() => join(w, 0, -6), () => join(w, 0, 6, Math.PI)];
      const karts = swap ? make.reverse().map((f) => f()).reverse() : make.map((f) => f());
      const [a, b] = karts;
      a.kart.vz = 28;
      b.kart.vz = -26;
      a.kart.fuel = b.kart.fuel = 50;
      const rams = [];
      const paid = [];
      for (let t = 0; t < 30; t++) {
        stepWorld(w, new Map([[a.id, HELD], [b.id, HELD]]));
        rams.push(...w.events.filter((e) => e.type === 'ram'));
        paid.push(...w.events.filter((e) => e.type === 'boostReward'));
      }
      expect(rams).toMatchObject([{ attacker: a.id, target: b.id, mutual: true, side: 'front' }]);
      expect(paid.map((e) => e.fighter).sort()).toEqual([a.id, b.id].sort());
      expect(b.kart.z - a.kart.z).toBeGreaterThan(8);
      expect([a.rammedBy, b.rammedBy]).toEqual([b.id, a.id]);
      expect([a.hp, b.hp]).toEqual([100, 100]);
    }
  });

  it('says when emergency thrust was behind it', () => {
    const w = field();
    const a = join(w, 0, -3);
    join(w, 0, 0, Math.PI / 2);
    Object.assign(a.kart, { vz: 30, fuel: 0, boosting: 3 });
    expect(of(run(w, 10, a, HELD), 'ram')).toMatchObject([{ over: true }]);
  });

  it('leaves someone who has just respawned alone, and keeps the attacker\'s own protection', () => {
    const w = field();
    const [a, b] = [join(w, 0, -3), join(w, 0, 0, Math.PI / 2)];
    a.kart.vz = 30;
    b.protection = 90;
    expect(of(run(w, 10, a, HELD), 'ram')).toHaveLength(0);
    const v = field();
    const [c] = [join(v, 0, -3), join(v, 0, 0, Math.PI / 2)];
    c.kart.vz = 30;
    c.protection = 90;
    expect(of(run(v, 10, c, HELD), 'ram')).toHaveLength(1);
    expect(c.protection).toBe(80);
  });

  it('a new life forgets who rammed the last one', () => {
    const { w, b } = hit(30, 0);
    spawnFighter(w, b, { x: 50, z: 50, yaw: 0 });
    expect(b).toMatchObject({ rammedBy: 0, rammedAt: 0, kart: { shoved: 0 } });
  });
});

describe('ramming again', () => {
  it('leaning on a kart pays once, in the open and against a wall', () => {
    for (const wall of [[], [box(0, 5, 20, 1, 3)]]) {
      const w = field(wall);
      const [a] = [join(w, 0, -3), join(w, 0, 0, Math.PI / 2)];
      a.kart.vz = 30;
      const log = run(w, 600, a, () => { a.kart.fuel = 50; return HELD; });
      expect(of(log, 'ram').length).toBe(1);
      expect(of(log, 'boostReward').length).toBe(1);
    }
  });

  /** Rams once, then puts the attacker `gap` metres off for `ticks`, and sends it in again. */
  const again = (gap: number, ticks: number) => {
    const { w, a, b } = hit(30, Math.PI / 2, { ticks: 5 });
    const put = (f: Fighter, z: number, vz: number) => Object.assign(f.kart, { x: 0, z, yaw: 0, vx: 0, vz, yawRate: 0, boosting: 0 });
    for (let t = 0; t < ticks; t++) {
      put(b, 0, 0);
      put(a, -gap, 0);
      stepWorld(w, new Map());
    }
    put(b, 0, 0);
    put(a, -2.4, 30);
    return of(run(w, 5, a, HELD), 'ram').length;
  };
  it('takes room between them and a moment, then a fresh run', () => {
    expect(again(2.5, 200)).toBe(0);
    expect(again(6, 20)).toBe(0);
    expect(again(6, 40)).toBe(1);
  });
});

describe('adrenaline', () => {
  const setup = (fuel = 40) => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 8, Math.PI)];
    a.kart.fuel = b.kart.fuel = fuel;
    return { w, a, b };
  };
  const paid = (log: ReturnType<typeof run>) => of(log, 'boostReward').map(({ fighter, reason, fuel }) => ({ fighter, reason, fuel }));

  it('+15 for a ram, never past a full tank', () => {
    expect(paid(hit(30, 0).log)).toMatchObject([{ reason: 'ram', fuel: 15 }]);
    const { log, a } = hit(30, 0, { fuel: 100, ticks: 6 });
    expect(paid(log)[0].fuel).toBeLessThan(3);
    expect(a.kart.fuel).toBeLessThanOrEqual(100);
  });

  it('+30 for a weapon knockout, once', () => {
    const { w, a, b } = setup();
    hurt(w, b, a.id, 'rocket', 80, 0, 0);
    hurt(w, b, a.id, 'rocket', 80, 0, 0);
    expect(paid(run(w, 60))).toEqual([{ fighter: a.id, reason: 'ko', fuel: 30 }]);
    expect(a.kart.fuel).toBe(70);
  });

  it('nothing for knocking yourself out, or for going out together', () => {
    const { w, a, b } = setup();
    hurt(w, a, a.id, 'grenade', 100, 0, 0);
    expect(paid(run(w, 1))).toEqual([]);
    const v = setup();
    hurt(v.w, v.a, v.b.id, 'rocket', 100, 0, 0);
    hurt(v.w, v.b, v.a.id, 'rocket', 100, 0, 0);
    expect(paid(run(v.w, 1))).toEqual([]);
    expect(b.kart.fuel).toBe(40);
  });

  /** Swings at a grenade that arrives on every tick from early to late. Returns the perfect hits and the pay. */
  const swing = (mine: boolean) => {
    const out = { perfect: 0, plain: 0, paid: 0 };
    for (let z = 4; z < 12; z += 0.25) {
      const { w, a, b } = setup();
      b.kart.x = 60;
      equip(a, 'bat');
      w.projectiles.push({ ...throwGrenade(a, w.nextId++), owner: mine ? a.id : b.id, x: 0, y: 0.8, z, vx: 0, vy: 0, vz: -30 });
      const log = run(w, 20, a, tap);
      for (const e of of(log, 'batHit')) out[e.perfect ? 'perfect' : 'plain']++;
      out.paid += of(log, 'boostReward').filter((e) => e.reason === 'deflect' && e.fuel === 20).length;
    }
    return out;
  };
  it('+20 for a perfect return only, and never for your own shot', () => {
    const theirs = swing(false);
    expect(theirs.perfect).toBeGreaterThan(0);
    expect(theirs.plain).toBeGreaterThan(0);
    expect(theirs.paid).toBe(theirs.perfect);
    const own = swing(true);
    expect(own.perfect).toBeGreaterThan(0);
    expect(own.paid).toBe(0);
  });

  it('fuel comes back at 7 a second at 25 HP or less, on the usual conditions', () => {
    const gained = (hp: number, input: CombatInput, wait = 0) => {
      const { w, a } = setup();
      a.hp = hp;
      a.kart.yaw = -Math.PI / 2;
      a.kart.boostWait = wait;
      run(w, 60, a, GO);
      const { fuel } = a.kart;
      run(w, 60, a, input);
      return a.kart.fuel - fuel;
    };
    expect(gained(26, GO)).toBeCloseTo(5, 6);
    expect(gained(25, GO)).toBeCloseTo(7, 6);
    expect(gained(25, GO, 120)).toBe(0);
    expect(gained(25, HELD)).toBeLessThan(0);
  });

  it('a guessing client pays itself nothing', () => {
    const { w, a, b } = setup();
    a.kart.vz = 30;
    const seen: World['events'] = [];
    for (let t = 0; t < 30; t++) {
      stepWorld(w, new Map([[a.id, { ...HELD, fire: FIRE.fire }]]), false, a);
      seen.push(...w.events);
    }
    expect(b.rammedBy).toBe(a.id);
    expect(seen.some((e) => e.type === 'boostReward')).toBe(false);
    expect(a.kart.fuel).toBeLessThan(40);
  });
});
