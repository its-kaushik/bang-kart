import { describe, expect, it } from 'vitest';
import { circleVsBox } from '../../src/shared/collision';
import { COMBAT, PICKUPS, ticks } from '../../src/shared/combat/config';
import { hurt } from '../../src/shared/combat/damage';
import { addDummies, steerDummy } from '../../src/shared/combat/practice';
import type { CombatInput, World } from '../../src/shared/combat/types';
import { WEAPON_IDS } from '../../src/shared/combat/weapons';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { FixedLoop } from '../../src/shared/fixedLoop';
import { DEPOT_07 } from '../../src/shared/map';
import { HANDLING, SIM } from '../../src/shared/tuning';
import { field, FIRE, join, of, run, tap } from './helpers';

const contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };

describe('mystery crates', () => {
  it('arm exactly one of two karts, and return after 5 s', () => {
    const w = field([], [{ x: 0, z: 0 }]);
    const [a, b] = [join(w, 1.2, 0), join(w, -1.2, 0)];
    const log = run(w, 1);
    expect(of(log, 'pickup')).toHaveLength(1);
    expect([a.weapon, b.weapon].filter(Boolean)).toHaveLength(1);
    a.kart.x = b.kart.x = 50;
    b.kart.z = 10;
    expect(of(run(w, ticks(PICKUPS.respawn) - 1), 'pickupReady')).toHaveLength(0);
    expect(of(run(w, 1), 'pickupReady')).toHaveLength(1);
  });
  it('stay put for an armed kart, and for dummies', () => {
    const w = field([], [{ x: 0, z: 0 }]);
    const a = join(w, 0, 0);
    equip(a, 'grenade');
    a.ammo = 1;
    addFighter(w, { name: 'd', at: { x: 1, z: 3, yaw: 0 }, collects: false }).kart.z = 1.5;
    run(w, 5);
    expect(w.pickups[0].wait).toBe(0);
    expect([a.weapon, a.ammo]).toEqual(['grenade', 1]);
  });
  it('hand out every weapon at roughly its odds', () => {
    const w = field([], [{ x: 0, z: 0 }]);
    const a = join(w, 0, 0);
    const seen: Record<string, number> = {};
    for (let i = 0; i < 6000; i++) {
      equip(a, null);
      w.pickups[0].wait = 0;
      run(w, 1);
      seen[a.weapon!] = (seen[a.weapon!] ?? 0) + 1;
    }
    for (const id of WEAPON_IDS) expect(Math.abs(seen[id] - (6000 * PICKUPS.odds[id]) / 37)).toBeLessThan(120);
  });
  it('sit in clear, reachable floor in Depot 07', () => {
    expect(DEPOT_07.pickups).toHaveLength(8);
    for (const p of DEPOT_07.pickups) expect(DEPOT_07.solids.some((s) => circleVsBox(p.x, p.z, 2.5, s, contact))).toBe(false);
  });
});

describe('destruction and respawning', () => {
  it('returns after 3 s, healed, unarmed and briefly protected', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 20)];
    equip(b, 'shield');
    hurt(w, b, a.id, 'rocket', 100, 0, 0);
    const ko = of(run(w, 1), 'ko')[0];
    expect(b).toMatchObject({ alive: false, weapon: null, deaths: 1 });
    expect(a.kos).toBe(1);
    const back = of(run(w, ticks(COMBAT.respawnDelay) + 80), 'respawn')[0];
    expect(back.tick - ko.tick).toBe(ticks(COMBAT.respawnDelay));
    expect(b).toMatchObject({ alive: true, hp: 100 });

    // Some 80 ticks have passed since it returned, so protection still holds. Then it ends by itself.
    hurt(w, b, a.id, 'rocket', 40, 0, 0);
    expect(of(run(w, 1), 'blocked')).toHaveLength(1);
    expect(b.hp).toBe(100);
    run(w, ticks(COMBAT.protection));
    hurt(w, b, a.id, 'rocket', 40, 0, 0);
    run(w, 1);
    expect(b.hp).toBe(60);
  });
  describe('for a person', () => {
    const WAIT = ticks(COMBAT.respawnDelay);
    const knocked = () => {
      const w = field();
      const a = addFighter(w, { name: 'a', at: { x: 0, z: 0, yaw: 0 }, manualRespawn: true });
      hurt(w, a, 99, 'rocket', 100, 0, 0);
      run(w, 1);
      expect(a).toMatchObject({ alive: false, respawn: WAIT });
      return { w, a };
    };
    it('waits for a press of fire, however long that takes', () => {
      const { w, a } = knocked();
      expect(of(run(w, WAIT + 3600), 'respawn')).toEqual([]);
      expect(a).toMatchObject({ alive: false, respawn: 0 });
      expect(of(run(w, 1, a), 'respawn')).toHaveLength(1);
      expect(a).toMatchObject({ alive: true, hp: 100, weapon: null, protection: ticks(COMBAT.protection) });
    });
    it('ignores every press before the wait is over, and needs a new one after it', () => {
      const { w, a } = knocked();
      // Hammering the key the whole time, then holding it past the end.
      expect(of(run(w, WAIT - 1, a, (i) => (i % 2 ? FIRE : NO_COMBAT_INPUT)), 'respawn')).toEqual([]);
      expect(of(run(w, 200, a), 'respawn')).toEqual([]);
      run(w, 1, a, NO_COMBAT_INPUT);
      expect(of(run(w, 1, a), 'respawn')).toHaveLength(1);
    });
    it('can come back on the first tick after the wait, and no sooner', () => {
      const early = knocked();
      run(early.w, WAIT - 1);
      run(early.w, 1, early.a);
      expect(early.a.alive).toBe(false);
      const { w, a } = knocked();
      run(w, WAIT);
      run(w, 1, a);
      expect(a.alive).toBe(true);
    });
    it('does not fire with the press that brought them back, and keeps protection through a crate', () => {
      const { w, a } = knocked();
      run(w, WAIT);
      run(w, 1, a);
      w.pickups.push({ id: 0, x: a.kart.x, y: 0, z: a.kart.z, wait: 0, holds: 'rocket' });
      const log = run(w, 30, a);
      expect(a.weapon).toBe('rocket');
      expect(of(log, 'fire')).toEqual([]);
      expect(a.protection).toBe(ticks(COMBAT.protection) - 30);
      run(w, 1, a, NO_COMBAT_INPUT);
      expect(of(run(w, 1, a), 'fire')).toHaveLength(1);
      expect(a.protection).toBe(0);
    });
    it('counts down in a browser too, but only the server brings anyone back', () => {
      const { w, a } = knocked();
      for (let i = 0; i < WAIT + 5; i++) stepWorld(w, new Map(), false, a);
      expect(a.respawn).toBe(0);
      stepWorld(w, new Map([[a.id, FIRE]]), false, a);
      expect(a.alive).toBe(false);
    });
  });
  it('keeps protection while boosting and raising a shield', () => {
    const w = field();
    const a = join(w, 0, 0);
    a.protection = 80;
    equip(a, 'shield');
    run(w, 30, a, { ...FIRE, throttle: true, boost: true });
    expect(a.kart.boosting).toBeGreaterThan(0);
    expect(a.shield).toBeGreaterThan(0);
    expect(a.protection).toBe(50);
  });
  // Nor does pressing fire use an airstrike. See airstrike.test.ts. Arming an investment is no attack.
  it.each(WEAPON_IDS.filter((id) => id !== 'shield' && id !== 'airstrike' && id !== 'paisa'))('drops protection on using the %s', (id) => {
    const w = field();
    const a = join(w, 0, 0);
    a.protection = 80;
    equip(a, id);
    run(w, 1, a);
    expect(a.protection).toBe(0);
  });
  it('keeps protection on arming an investment, and drops it on using what it brings', () => {
    const w = field();
    const a = join(w, 0, 0);
    a.protection = 80;
    equip(a, 'paisa');
    run(w, 1, a);
    expect(a.stack?.stage).toBe('armed');
    expect(a.protection).toBe(79);
    equip(a, 'rocket');
    a.stack = { id: 1, stage: 'kept', copies: 2, full: 1, held: 0, lock: false };
    run(w, 1, a, { ...FIRE, fire: false });
    run(w, 1, a);
    expect(a.stack?.copies).toBe(1);
    expect(a.protection).toBe(0);
  });
  it('drops protection on firing', () => {
    const w = field();
    const a = join(w, 0, 0);
    a.protection = 80;
    equip(a, 'machineGun');
    run(w, 1, a);
    expect(a.protection).toBe(0);
  });
  it('lets two karts knock each other out on the same tick', () => {
    const w = field();
    const [a, b] = [join(w, 0, 0), join(w, 0, 10, Math.PI)];
    a.hp = b.hp = 10;
    equip(a, 'machineGun');
    equip(b, 'machineGun');
    stepWorld(w, new Map([[a.id, FIRE], [b.id, FIRE]]));
    expect([a.alive, b.alive, a.kos, b.kos]).toEqual([false, false, 1, 1]);
  });
  it('avoids spawning beside a live kart', () => {
    const w = field();
    const [a, b] = [join(w, -90, -88), join(w, 0, 0)];
    hurt(w, b, a.id, 'rocket', 100, 0, 0);
    run(w, ticks(COMBAT.respawnDelay) + 5);
    expect(b.kart.x).toBe(90);
  });
});

/** Real arena, five dummies and a player on scripted controls that uses every weapon. */
function battle(seed: number) {
  const w = createWorld(DEPOT_07, seed);
  const player = addFighter(w, { name: 'You', at: DEPOT_07.spawns[0] });
  const dummies = addDummies(w);
  const tick = () => {
    const t = w.tick;
    if (t % 240 === 0) equip(player, WEAPON_IDS[(t / 240) % 6]);
    const inputs = new Map<number, CombatInput>(dummies.map((d) => [d.fighter.id, steerDummy(d)]));
    inputs.set(player.id, {
      throttle: t % 300 < 230, brake: t % 300 > 250, steer: t % 170 < 50 ? 1 : t % 170 < 95 ? -1 : 0,
      handbrake: t % 400 > 370, fire: t % 50 < 30,
    });
    stepWorld(w, inputs);
  };
  return { w, player, dummies, tick };
}
const plain = ({ arena: _, ...state }: World) => state;

describe('practice in Depot 07', () => {
  it('has two still dummies and three that lap their routes', () => {
    const w = createWorld(DEPOT_07);
    const dummies = addDummies(w);
    const laps = dummies.map(() => 0);
    const start = dummies.map((d) => ({ ...d.fighter.kart }));
    for (let t = 0; t < 60 * 60; t++) {
      const before = dummies.map((d) => d.next);
      stepWorld(w, new Map(dummies.map((d) => [d.fighter.id, steerDummy(d)])));
      dummies.forEach((d, i) => { if (d.next === 0 && before[i] > 0) laps[i]++; });
    }
    expect(dummies.filter((d) => !d.route.length)).toHaveLength(2);
    dummies.forEach((d, i) => {
      if (d.route.length) expect(laps[i]).toBeGreaterThan(1);
      else expect(d.fighter.kart).toEqual(start[i]);
    });
  });
  it('keeps karts and projectiles inside the arena, and health valid, through 3 minutes of fighting', () => {
    const { w, player, tick } = battle(5);
    for (let t = 0; t < 180 * 60; t++) {
      tick();
      for (const f of w.fighters) {
        expect(Math.abs(f.kart.x)).toBeLessThan(DEPOT_07.halfX);
        expect(Math.abs(f.kart.z)).toBeLessThan(DEPOT_07.halfZ);
        expect(f.hp >= 0 && f.hp <= 100 && f.alive === f.hp > 0).toBe(true);
        if (f.alive) expect(DEPOT_07.solids.some((s) => circleVsBox(f.kart.x, f.kart.z, HANDLING.radius - 0.08, s, contact))).toBe(false);
      }
      for (const p of w.projectiles) {
        expect(Math.abs(p.x)).toBeLessThan(DEPOT_07.halfX);
        expect(Math.abs(p.z)).toBeLessThan(DEPOT_07.halfZ);
      }
    }
    expect(player.kos).toBeGreaterThan(0);
  });
  it('gives the same battle at 30, 60 and 144 frames per second', () => {
    const play = (fps: number) => {
      const { w, tick } = battle(9);
      const loop = new FixedLoop();
      while (w.tick < 1800) loop.advance(1 / fps, () => { if (w.tick < 1800) tick(); });
      return plain(w);
    };
    const base = play(60);
    expect(play(30)).toEqual(base);
    expect(play(144)).toEqual(base);
  });
  it('resumes identically from a serialised copy, as a server would need', () => {
    const { w, tick, player } = battle(3);
    for (let i = 0; i < 700; i++) tick();
    const copy: World = { ...JSON.parse(JSON.stringify(plain(w))), arena: w.arena };
    for (let i = 0; i < 300; i++) {
      const input = new Map([[player.id, i % 40 < 20 ? { ...FIRE, throttle: true } : NO_COMBAT_INPUT]]);
      stepWorld(w, input);
      stepWorld(copy, input);
    }
    expect(plain(copy)).toEqual(plain(w));
  });
  it('steps well inside a 60 Hz budget', () => {
    const { tick } = battle(4);
    const from = performance.now();
    for (let i = 0; i < 3000; i++) tick();
    const ms = (performance.now() - from) / 3000;
    console.log(`combat tick ${ms.toFixed(4)} ms (budget ${(SIM.dt * 1000).toFixed(1)})`);
    expect(ms).toBeLessThan(2);
  });
});

it('keeps single shots to one per press', () => {
  const w = field();
  const a = join(w, 0, 0);
  equip(a, 'grenade');
  run(w, 60, a, FIRE);
  expect(a.ammo).toBe(1);
  run(w, 1);
  run(w, 1, a, tap);
  expect(a.weapon).toBeNull();
});
