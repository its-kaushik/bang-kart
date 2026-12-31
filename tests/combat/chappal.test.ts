import { describe, expect, it } from 'vitest';
import { catchTiming, LEG, sizeOf } from '../../src/shared/combat/chappal';
import { CHAPPAL as C, ticks } from '../../src/shared/combat/config';
import type { CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { deckHeight } from '../../src/shared/arenas/bellshot/layout';
import { MAPS } from '../../src/shared/maps';
import { box, field, FIRE, join, of, run, tap } from './helpers';

const WINDOW = ticks(C.window);
const armed = (w: World, x = 0, z = 0, catches = 0) => {
  const f = join(w, x, z);
  equip(f, 'chappal');
  f.catches = catches;
  return f;
};
const shot = (w: World) => w.projectiles.find((p) => p.kind === 'chappal');
/** Throws, then presses when it is `at` ticks away. */
const throwAndCatch = (w: World, f: Fighter, at = 5, drive: CombatInput = NO_COMBAT_INPUT) => {
  const log = run(w, 1, f, { ...drive, fire: true });
  for (let i = 0; i < 160 && shot(w); i++) {
    const due = catchTiming(w, shot(w)!);
    log.push(...run(w, 1, f, { ...drive, fire: !!due && due.ticks === at }));
  }
  return log;
};

describe('Legendary Chappal: the throw', () => {
  it('flies 14 m at 28 m/s, turns, and takes about a second in all, keeping the slot', () => {
    const w = field();
    const f = armed(w);
    run(w, 1, f);
    expect(f).toMatchObject({ weapon: 'chappal', ammo: 0 });
    let far = 0;
    let t = 1;
    for (; shot(w); t++) {
      far = Math.max(far, shot(w)!.z);
      run(w, 1);
    }
    expect(far - C.muzzle).toBeCloseTo(C.range, 0);
    expect(t / 60).toBeGreaterThan(0.9);
    expect(t / 60).toBeLessThan(1.15);
  });

  it.each([0, 22, 33])('has the same rhythm at %d m/s', (speed) => {
    const w = field();
    const f = armed(w);
    f.kart.vz = speed;
    const log = throwAndCatch(w, f, 5, { ...NO_COMBAT_INPUT, throttle: speed > 0, boost: speed > 25 });
    const [caught] = of(log, 'chappalCatch');
    expect(caught.tick).toBeGreaterThan(48);
    expect(caught.tick).toBeLessThan(62);
  });

  it('missed, it costs the item and 20 health, with no knockout for anyone', () => {
    const w = field();
    const f = armed(w);
    const log = run(w, 120, f, tap);
    expect(of(log, 'chappalEnd')).toMatchObject([{ reason: 'missed', fighter: f.id }]);
    expect(of(log, 'damage')).toMatchObject([{ target: f.id, attacker: f.id, amount: 20 }]);
    expect(of(log, 'weaponEmpty')).toHaveLength(1);
    expect(f).toMatchObject({ weapon: null, hp: 80 });

    equip(f, 'chappal');
    f.hp = 10;
    expect(of(run(w, 120, f, tap), 'ko')).toMatchObject([{ target: f.id, attacker: f.id }]);
    expect(f).toMatchObject({ kos: 0, deaths: 1 });
  });

  it('hits everyone once per throw: out until the first, then all on the way back', () => {
    const w = field();
    const f = armed(w);
    const [near, far] = [join(w, 0, 6), join(w, 0, 12)];
    const log = throwAndCatch(w, f);
    expect(of(log, 'damage').map((e) => [e.target, e.amount])).toEqual([[near.id, 30]]);
    expect(far.hp).toBe(100);
    expect(f.catches).toBe(1);

    const w2 = field();
    const g = armed(w2);
    // Each is just off the line out, and on it once the thrower has moved.
    const [a, b] = [join(w2, 0, 5), join(w2, 0, 11)];
    a.kart.x = 6;
    run(w2, 1, g);
    run(w2, 18, g, NO_COMBAT_INPUT);
    a.kart.x = 0;
    const back = run(w2, 30, g, NO_COMBAT_INPUT);
    expect(of(back, 'damage').map((e) => e.target).filter((id) => id !== g.id)).toEqual(expect.arrayContaining([a.id]));
    expect([a.hp, b.hp]).toEqual([70, 70]);
  });

  it('a shield stops the harm', () => {
    const w = field();
    const f = armed(w);
    const foe = join(w, 0, 6);
    Object.assign(foe, { weapon: 'shield', ammo: 200, shield: 200 });
    const log = throwAndCatch(w, f);
    expect(of(log, 'blocked')).toHaveLength(1);
    expect(foe.hp).toBe(100);
  });
});

describe('catching', () => {
  it('works on every tick of the last quarter second, and an earlier press spoils it', () => {
    for (let at = 1; at <= WINDOW + 3; at++) {
      const w = field();
      const f = armed(w);
      const log = throwAndCatch(w, f, at);
      expect(of(log, 'chappalCatch'), `${at}`).toHaveLength(at <= WINDOW ? 1 : 0);
      expect(f.catches).toBe(at <= WINDOW ? 1 : 0);
      expect(f.hp).toBe(at <= WINDOW ? 100 : 80);
      expect(of(log, 'fire')).toHaveLength(1);
    }
  });

  it('holding fire neither catches it nor throws again', () => {
    const w = field();
    const log = run(w, 300, armed(w), FIRE);
    expect(of(log, 'fire')).toHaveLength(1);
    expect(of(log, 'chappalCatch')).toHaveLength(0);
  });

  it('hammering fire does not catch it', () => {
    for (const every of [2, 3, 5, 8]) {
      const w = field();
      const log = run(w, 200, armed(w), (i) => (i % every ? NO_COMBAT_INPUT : FIRE));
      expect(of(log, 'chappalCatch'), `${every}`).toHaveLength(0);
    }
  });

  it('the press that catches does not throw, even when held', () => {
    const w2 = field();
    const g = armed(w2);
    run(w2, 1, g);
    let held = false;
    const log = [];
    for (let i = 0; i < 200; i++) {
      held ||= (shot(w2) && catchTiming(w2, shot(w2)!)?.ticks) === 5;
      log.push(...run(w2, 1, g, { ...NO_COMBAT_INPUT, fire: held }));
    }
    expect(of(log, 'chappalCatch')).toHaveLength(1);
    expect(of(log, 'fire')).toHaveLength(0);
    expect(g).toMatchObject({ weapon: 'chappal', ammo: 1, catches: 1 });
  });

  it('five catches: more harm, size and speed each time, one voice line, then one golden throw', () => {
    const w = field();
    const f = armed(w);
    const seen: number[] = [];
    const log = [];
    for (let i = 0; i < 6; i++) {
      const foe = join(w, 0, 5);
      const some = throwAndCatch(w, f);
      log.push(...some);
      seen.push(...of(some, 'damage').map((e) => e.amount));
      w.fighters = w.fighters.filter((o) => o !== foe);
      run(w, 15);
    }
    expect(seen).toEqual([30, 40, 50, 60, 70, 100]);
    expect(of(log, 'chappalCatch').map((e) => e.catches)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(of(log, 'fire').map((e) => e.shot)).size).toBe(6);
    expect(of(log, 'activate')).toHaveLength(1);
    expect(of(log, 'chappalEnd')).toMatchObject([{ reason: 'spent', catches: 5 }]);
    expect(f).toMatchObject({ weapon: null, catches: 0, hp: 100, kos: 1 });
    expect([0, 1, 2, 5, 9].map(sizeOf)).toEqual([1, 1.08, 1.16, 1.4, 1.4]);
    equip(f, 'chappal');
    expect(of(run(w, 1, f), 'activate')).toHaveLength(1);
  });

  it('gold goes through several rivals, once each', () => {
    const w = field();
    const f = armed(w, 0, 0, 5);
    const all = [4, 8, 12].map((z) => join(w, 0, z));
    const log = run(w, 120, f, tap);
    expect(of(log, 'ko').map((e) => e.target)).toEqual(all.map((o) => o.id));
    expect(f.kos).toBe(3);
  });

  it('can be thrown and caught in the air', () => {
    const w = field();
    const f = armed(w);
    Object.assign(f.kart, { y: 4, air: 1, vy: 12 });
    const log = throwAndCatch(w, f);
    expect(f.kart.air || of(log, 'land').length).toBeTruthy();
    expect(of(log, 'chappalCatch')).toHaveLength(1);
  });
});

describe('things in the way', () => {
  it('turns back at a wall, never beyond it', () => {
    const w = field([box(0, 8, 6, 0.3, 3)]);
    const f = armed(w);
    const foe = join(w, 0, 10.2);
    run(w, 1, f);
    let far = 0;
    while (shot(w)) {
      far = Math.max(far, shot(w)!.z);
      run(w, 1);
    }
    expect(far).toBeLessThan(7.7);
    expect(foe.hp).toBe(100);
    expect(f.hp).toBe(80);
  });

  it('thrown with the nose to a wall, there is still time to catch it', () => {
    const w = field([box(0, 1.6, 6, 0.5, 3)]);
    const f = armed(w);
    expect(of(throwAndCatch(w, f), 'chappalCatch')).toHaveLength(1);
  });

  it('a blocked return fizzles after 2.5 s and frees the slot, without harm and without a catch through the wall', () => {
    const w = field([box(20, 7, 12, 0.3, 3)]);
    const f = armed(w);
    run(w, 1, f);
    run(w, 24, f, NO_COMBAT_INPUT);
    // Round the corner: the wall is now between them.
    Object.assign(f.kart, { x: 20, z: 4.5 });
    const log = run(w, 200, f, (i) => (i % 9 ? NO_COMBAT_INPUT : FIRE));
    expect(of(log, 'chappalEnd')).toMatchObject([{ reason: 'lost' }]);
    expect(of(log, 'chappalEnd')[0].tick).toBe(1 + ticks(C.life) - 1);
    expect(of(log, 'chappalCatch')).toHaveLength(0);
    expect(f).toMatchObject({ weapon: null, hp: 100 });
  });

  it('is gone with its thrower, their life, or their item', () => {
    for (const end of [
      (w: World, f: Fighter) => { f.hp = 1; w.pending.push({ target: f.id, attacker: 0, weapon: 'rocket', amount: 50, x: 0, z: 0, burn: false }); },
      (w: World, f: Fighter) => { w.fighters = w.fighters.filter((o) => o !== f); },
      (w: World, f: Fighter) => spawnFighter(w, f, w.arena.spawns[0]),
      (_: World, f: Fighter) => equip(f, 'chappal'),
      (_: World, f: Fighter) => { f.alive = false; f.away = true; },
    ]) {
      const w = field();
      const f = armed(w);
      run(w, 10, f, tap);
      expect(shot(w)).toBeDefined();
      end(w, f);
      const log = run(w, 2);
      expect(shot(w)).toBeUndefined();
      expect(of(log, 'damage').filter((e) => e.weapon === 'chappal')).toHaveLength(0);
    }
  });

  it('a thrower who comes back without it gets a free slot', () => {
    const w = field();
    const f = armed(w);
    run(w, 5, f, tap);
    w.projectiles.length = 0;
    run(w, 1);
    expect(f.weapon).toBeNull();
  });

  it.each(MAPS)('$name: eight throwers everywhere, and no slot is ever held for longer than a flight', (map) => {
    const w = createWorld(map, 4);
    const all = map.spawns.slice(0, 8).map((at, i) => addFighter(w, { name: `${i}`, at }));
    const out = new Map<number, number>();
    let [flights, longest] = [0, 0];
    let seed = 9;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const inputs = new Map<number, CombatInput>();
    for (let t = 0; t < 3000; t++) {
      for (const f of all) {
        if ((t + f.id * 3) % 12 === 0) inputs.set(f.id, { throttle: true, brake: false, steer: Math.floor(rand() * 3) - 1, handbrake: false, boost: rand() < 0.5, fire: rand() < 0.4, jump: rand() < 0.3 });
        if (f.alive && !f.weapon) equip(f, 'chappal');
      }
      stepWorld(w, inputs);
      for (const f of all) {
        const n = f.alive && f.weapon === 'chappal' && !f.ammo ? (out.get(f.id) ?? 0) + 1 : 0;
        out.set(f.id, n);
        flights += Number(n === 1);
        longest = Math.max(longest, n);
        expect(n).toBeLessThanOrEqual(ticks(C.life) + 2);
      }
      for (const p of w.projectiles) {
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        expect(p.y).toBeGreaterThan(0.2);
        for (const s of map.solids) {
          const [c, n, dx, dz] = [Math.cos(s.yaw), Math.sin(s.yaw), p.x - s.x, p.z - s.z];
          const inside = Math.abs(dx * c - dz * n) < s.hx - 0.05 && Math.abs(dx * n + dz * c) < s.hz - 0.05 && p.y < s.height - 0.05 && p.y > (s.base ?? 0) + 0.05;
          expect(inside, `${s.kind} ${p.x},${p.y},${p.z}`).toBe(false);
        }
      }
    }
    // Other items come out of the crates too, so count that there were chappals to time.
    console.log(`${map.name}: ${flights} chappals thrown, the longest slot held ${longest} ticks`);
    expect(flights).toBeGreaterThan(50);
    expect(longest).toBeGreaterThan(ticks(C.life) / 4);
  });

  it('comes back up and down the ship’s ramp', () => {
    const bay = MAPS.find((m) => m.relief)!;
    const { flat } = bay.relief!.deck;
    for (const [x, yaw] of [[flat + 8, -Math.PI / 2], [flat - 4, Math.PI / 2]] as const) {
      const w = createWorld(bay, 1);
      const f = addFighter(w, { name: 'a', at: { x, z: 0, yaw, y: deckHeight(x) } });
      equip(f, 'chappal');
      expect(of(throwAndCatch(w, f), 'chappalCatch'), `${x}`).toHaveLength(1);
    }
  });
});

describe('batted back', () => {
  const duel = (catches: number, hp = 100) => {
    const w = field();
    const f = armed(w, 0, 0, catches);
    const foe = addFighter(w, { name: 'bat', at: { x: 0, z: 13, yaw: Math.PI } });
    equip(foe, 'bat');
    f.hp = hp;
    const log = [];
    for (let i = 0; i < 250; i++) {
      const p = shot(w);
      const swing = !!p && p.owner === f.id && Math.hypot(p.x - foe.kart.x, p.z - foe.kart.z) < 6;
      stepWorld(w, new Map([[f.id, { ...NO_COMBAT_INPUT, fire: i === 0 }], [foe.id, { ...NO_COMBAT_INPUT, fire: swing }]]));
      log.push(...w.events.map((e) => ({ ...e, tick: w.tick })));
    }
    return { w, f, foe, log };
  };

  it('normal or gold, it strikes its thrower once, for the batter', () => {
    for (const [catches, amount] of [[0, 30], [3, 60], [5, 100]]) {
      const { f, foe, log } = duel(catches);
      expect(of(log, 'batHit')).toMatchObject([{ fighter: foe.id, target: 'chappal' }]);
      expect(of(log, 'damage')).toMatchObject([{ target: f.id, attacker: foe.id, weapon: 'chappal', amount }]);
      expect(f.weapon).toBeNull();
      expect(foe).toMatchObject({ weapon: 'bat', kos: amount === 100 ? 1 : 0 });
      expect(of(log, 'chappalEnd')).toHaveLength(1);
      expect(of(log, 'chappalCatch')).toHaveLength(0);
      expect(f.kos).toBe(0);
    }
  });

  it('a horn does the same, and neither can turn it a second time', () => {
    const w = field();
    const f = armed(w);
    const foe = addFighter(w, { name: 'horn', at: { x: 0, z: 14, yaw: Math.PI } });
    equip(foe, 'horn');
    run(w, 10, f, tap);
    const log = run(w, 1, foe);
    expect(of(log, 'hornPush').filter((e) => e.target === 'chappal')).toHaveLength(1);
    expect(shot(w)).toMatchObject({ owner: foe.id, chappal: { thrower: f.id, leg: LEG.batted } });
    equip(f, 'horn');
    expect(of(run(w, 1, f), 'hornPush').filter((e) => e.target === 'chappal')).toHaveLength(0);
  });
});
