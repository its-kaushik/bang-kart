import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMBAT, ticks } from '../src/shared/combat/config';
import plan from '../src/shared/arenas/bellshot/layout.json';
import { BAY, BELL_CRATE, COVERS, CRATES, deckHeight, deckSlope, overDeck, PLAN as W, SIZE, SOLIDS, SPAWNS } from '../src/shared/arenas/bellshot/layout';
import { circleVsBox } from '../src/shared/collision';
import type { WeaponId } from '../src/shared/combat/config';
import { explode, settleDamage } from '../src/shared/combat/damage';
import { addDummies, endDrill, startDrill, steerDummy } from '../src/shared/combat/practice';
import type { Fighter, World } from '../src/shared/combat/types';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { FixedLoop } from '../src/shared/fixedLoop';
import { forwardSpeed } from '../src/shared/kart';
import { bellCrateOf, courseOf, DEFAULT_MAP, findMap, isMap, MAPS } from '../src/shared/maps';
import { decodeWorld, encodeWorld } from '../src/shared/net/codec';
import { HANDLING, SIM } from '../src/shared/tuning';
import { bay, EAST, FIRE, follow, GO, put, step } from './bellshotHelp';

const D = BAY.deck;
const map = findMap('bellshot-bay');
const solidToKarts = SOLIDS.filter((s) => s.kind !== 'slab');
const lap = (way: 1 | -1) => Array.from({ length: 25 }, (_, i): [number, number] => {
  const a = Math.PI + (way * i * 2 * Math.PI) / 24;
  return [Math.cos(a) * 45 * W, Math.sin(a) * 29.3 * W];
});

describe('map list', () => {
  it('starts with Depot 07, and treats anything unknown as that', () => {
    expect([DEFAULT_MAP, ...MAPS.map((m) => m.id)]).toEqual(['depot-07', 'depot-07', 'bellshot-bay']);
    for (const bad of ['', 'toString', null, undefined, 3, {}]) {
      expect(isMap(bad)).toBe(false);
      expect(findMap(bad).id).toBe('depot-07');
    }
    expect([bellCrateOf(MAPS[0]), bellCrateOf(map)]).toEqual([-1, BELL_CRATE]);
    expect(MAPS[0].relief).toBeUndefined();
  });
});

describe('Bellshot Bay layout', () => {
  it('is the approved plan, with at least 60% more open sand than its first size', () => {
    const brief = 'bellshot-bay/layout.json';
    // The brief is not part of the container build.
    if (existsSync(brief)) expect(plan).toEqual(JSON.parse(readFileSync(brief, 'utf8')));
    expect([SPAWNS.length, CRATES.length, COVERS.length]).toEqual([12, 11, 10]);
    expect(CRATES[BELL_CRATE]).toMatchObject({ x: 0, z: 0, y: D.top });
    const open = (w: number) => Math.PI * (50 * 34 * w * w) - COVERS.reduce((sum, c) => sum + Math.PI * c.rx * c.rz, 0) - 2 * 19 * w * (10 * w + 2.2);
    expect(open(W) / open(SIZE)).toBeGreaterThan(1.6);
  });

  it('has one continuous surface from sand to deck', () => {
    expect([deckHeight(D.toe), deckHeight(D.flat), deckHeight(0)].map((v) => +v.toFixed(9))).toEqual([0, D.top, D.top].map((v) => +v.toFixed(9)));
    for (let x = -D.toe; x < D.toe; x += 0.05) {
      expect(Math.abs(deckHeight(x + 0.05) - deckHeight(x))).toBeLessThan(0.05 * 0.26);
      expect(deckHeight(x)).toBeCloseTo(deckHeight(-x), 9);
      expect(deckSlope(x + 0.025)).toBeCloseTo((deckHeight(x + 0.05) - deckHeight(x)) / 0.05, 1);
    }
  });

  it('keeps spawns, ground crates and practice clear of everything solid', () => {
    const out = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
    const { dummies, drills } = courseOf(map);
    const places = [...SPAWNS, ...CRATES.filter((_, i) => i !== BELL_CRATE), ...dummies.filter((d) => !d.y), ...Object.values(drills).flatMap((d) => [d.player, ...d.dummies.map((o) => o.at)])];
    for (const p of places) expect(solidToKarts.some((s) => circleVsBox(p.x, p.z, HANDLING.radius + 0.1, s, out)), JSON.stringify(p)).toBe(false);
  });
});

describe('driving Bellshot Bay', () => {
  it('laps the beach both ways', () => {
    for (const way of [1, -1] as const) {
      const w = bay();
      const me = put(w, -45 * W, 0, way > 0 ? Math.PI : 0);
      const { done, seconds } = follow(w, me, lap(way));
      expect(done).toBe(true);
      expect(seconds).toBeGreaterThan(16);
      expect(seconds).toBeLessThan(26);
      expect(me.kart.y).toBe(0);
    }
  });

  it('drives every flank between the hull and the landmarks', () => {
    for (const s of [1, -1]) for (const way of [1, -1]) {
      const w = bay();
      const me = put(w, -way * 34 * W, s * 7.6 * W, way * EAST);
      expect(follow(w, me, [[-way * 20 * W, s * 8.6 * W], [0, s * 8.6 * W], [way * 20 * W, s * 8.6 * W], [way * 31 * W, s * 6 * W]], 1200).done).toBe(true);
      expect(me.kart.y).toBe(0);
    }
  });

  it('crosses the deck from both ends, flat out and at a crawl, without leaving it', () => {
    for (const way of [1, -1]) for (const slow of [false, true]) {
      const w = bay();
      const me = put(w, -way * 34 * W, 0, way * EAST);
      const { kart: k } = me;
      let top = 0;
      for (let t = 0; t < 6000 && k.x * way < 33 * W; t++) {
        step(w, [[me, { ...GO, throttle: !slow || forwardSpeed(k) < 2.5 }]]);
        expect(k.air).toBe(0);
        if (overDeck(k.x, k.z)) expect(k.y).toBeCloseTo(deckHeight(k.x), 6);
        top = Math.max(top, k.y);
      }
      expect(k.x * way).toBeGreaterThan(32.9 * W);
      expect(top).toBeCloseTo(D.top, 6);
      expect(k.y).toBe(0);
    }
  });

  it('drives under the deck both ways and never jumps up to it', () => {
    for (const way of [1, -1]) for (const x of [0, -5 * W, 9.5 * W]) {
      const w = bay();
      const me = put(w, x, -way * 9 * W, way > 0 ? 0 : Math.PI);
      step(w, [[me, GO]], 200, () => expect(me.kart.y).toBe(0));
      expect(me.kart.z * way).toBeGreaterThan(9 * W);
    }
  });

  it('is stopped by the ship from the sand, and by the walls of the underpass', () => {
    for (const x of [13, 20, 27]) for (const s of [1, -1]) {
      const w = bay();
      const me = put(w, s * x * W, 8.5 * W, Math.PI);
      step(w, [[me, GO]], 120);
      expect(me.kart.z).toBeGreaterThan(D.halfZ + HANDLING.radius);
      expect(me.kart.y).toBe(0);
    }
    const w = bay();
    const me = put(w, 0, 0, EAST);
    step(w, [[me, GO]], 120);
    expect(me.kart.x).toBeLessThanOrEqual(D.flat - HANDLING.radius + 1e-6);
  });

  it('drops off both sides at any speed and angle, keeps its speed, and lands on the sand', () => {
    for (const side of [1, -1]) for (const speed of [0.8, 6, 22]) for (const angle of [-0.9, 0, 0.9]) {
      const w = bay();
      const me = put(w, -angle * 3, side * (D.halfZ - 1), (side > 0 ? 0 : Math.PI) + side * angle, D.top);
      const { kart: k } = me;
      Object.assign(k, { vx: Math.sin(k.yaw) * speed, vz: Math.cos(k.yaw) * speed });
      let [flew, before, fall] = [false, 0, 0];
      for (let t = 0; t < 600 && !(flew && !k.air); t++) {
        fall = k.vy;
        step(w, [[me, { ...GO, throttle: forwardSpeed(k) < speed }]]);
        if (k.air && !flew) {
          flew = true;
          before = Math.hypot(k.vx, k.vz);
        }
      }
      expect(flew).toBe(true);
      expect(-fall).toBeGreaterThan(10);
      expect(k.y).toBe(0);
      expect(Math.hypot(k.vx, k.vz)).toBeCloseTo(before, 6);
      expect(Math.abs(k.z)).toBeGreaterThan(D.halfZ + 0.9);
    }
  });

  it('can always reverse out, wherever it gets stuck', () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 120; n++) {
      const w = bay();
      const at = SPAWNS[n % SPAWNS.length];
      const me = put(w, at.x, at.z, rand() * 7);
      for (let t = 0; t < 240; t++) step(w, [[me, { ...GO, steer: Math.floor(rand() * 3) - 1 }]]);
      const { x, z } = me.kart;
      const steer = rand() < 0.5 ? 1 : -1;
      let far = 0;
      // Back up, then drive off: at least one of the two must work.
      for (let t = 0; t < 180; t++) {
        step(w, [[me, t < 80 ? { ...NO_COMBAT_INPUT, brake: true, steer } : { ...GO, steer: -steer }]]);
        far = Math.max(far, Math.hypot(me.kart.x - x, me.kart.z - z));
      }
      expect(far).toBeGreaterThan(3);
    }
  });

  it('ends in the same place at 30, 60 and 144 drawn frames a second', () => {
    const ends = [30, 60, 144].map((fps) => {
      const w = bay();
      const me = put(w, -36 * W, 0, EAST);
      const loop = new FixedLoop();
      let tick = 0;
      while (tick < 480) loop.advance(1 / fps, () => { if (tick++ < 480) step(w, [[me, { ...GO, steer: tick > 150 && tick < 180 ? 1 : 0 }]]); });
      return me.kart;
    });
    expect(ends[1]).toEqual(ends[0]);
    expect(ends[2]).toEqual(ends[0]);
  });
});

describe('two levels of combat', () => {
  const armed = (_: World, f: Fighter, weapon: WeaponId) => { equip(f, weapon); return f; };
  /** Fires once and lets everything play out. */
  const shoot = (w: World, f: Fighter, ticks: number, hold = false) => {
    const seen: World['events'] = [];
    for (let t = 0; t < ticks; t++) {
      step(w, [[f, hold || t === 0 ? FIRE : NO_COMBAT_INPUT]]);
      seen.push(...w.events);
    }
    return seen;
  };

  it('lets karts pass over each other but not through each other', () => {
    const w = bay();
    const [a, b] = [put(w, 0, 0, 0, D.top), put(w, 0, 0)];
    step(w);
    expect([a.kart.x, b.kart.x, a.kart.y, b.kart.y]).toEqual([0, 0, expect.closeTo(D.top, 9), 0]);
    const c = put(w, 1, 0);
    step(w);
    expect(Math.abs(c.kart.x - b.kart.x)).toBeGreaterThanOrEqual(HANDLING.radius * 2);
    expect(a.kart.x).toBe(0);
  });

  it('gives the bell crate once, to the kart on the deck and never to one beneath it', () => {
    const w = bay();
    w.pickups[BELL_CRATE].wait = 0;
    const under = put(w, 0, 0);
    step(w, [], 30, () => expect(w.events).toEqual([]));
    const rivals = [put(w, -1.5, 0, EAST, D.top), put(w, 1.4, 0, -EAST, D.top)];
    const taken: number[] = [];
    step(w, [], 60, () => { for (const e of w.events) if (e.type === 'pickup') taken.push(e.fighter); });
    expect(taken).toHaveLength(1);
    expect(rivals.map((f) => f.id)).toContain(taken[0]);
    expect(under.weapon).toBeNull();
  });

  it.each(['rocket', 'machineGun'] as const)('keeps a %s on its own level', (id) => {
    for (const high of [true, false]) {
      const w = bay();
      const me = armed(w, high ? put(w, -8, 2, EAST, D.top) : put(w, 0, 14, Math.PI), id);
      const [up, down] = [put(w, high ? 7 : 0, high ? 2 : -5, 0, D.top), put(w, high ? 7 : 0, high ? 2 : -5)];
      shoot(w, me, 30);
      const [target, other] = high ? [up, down] : [down, up];
      expect(target.hp).toBeLessThan(100);
      expect(other.hp).toBe(100);
    }
  });

  it.each(['rocket', 'machineGun'] as const)('sends a %s up a ramp and over the crest', (id) => {
    const w = bay();
    const me = armed(w, put(w, -40, 0, EAST, deckHeight(-40)), id);
    const high = put(w, -4, 0, 0, D.top);
    shoot(w, me, 70);
    expect(high.hp).toBeLessThan(100);
  });

  it('stops shots and blasts at the planks and inside the ramps', () => {
    const w = bay();
    const me = armed(w, put(w, 0, 6, Math.PI), 'grenade');
    const over = put(w, 0, 1, 0, D.top);
    shoot(w, me, 140);
    expect(over.hp).toBe(100);
    // Across the hull, sand to sand.
    const v = bay();
    const gun = armed(v, put(v, 35, 14, Math.PI), 'machineGun');
    const beyond = put(v, 35, -14);
    expect(shoot(v, gun, 3).find((e) => e.type === 'shot')).toMatchObject({ hit: 'solid' });
    expect(beyond.hp).toBe(100);
  });

  it('lets a blast over the open edge reach the sand, and a grenade roll off it', () => {
    const lob = (z: number) => {
      const w = bay();
      const me = armed(w, put(w, 0, 0, 0, D.top), 'grenade');
      const below = put(w, 4, z);
      const boom = shoot(w, me, 110).find((e) => e.type === 'explosion') as { y: number; z: number };
      return { boom, below, me };
    };
    const { boom } = lob(40);
    expect(boom.y).toBeLessThan(D.soffit);
    const { below, me } = lob(boom.z);
    expect(below.hp).toBeLessThan(100);
    expect(me.hp).toBe(100);
    // Straight down through the planks, but not past the edge.
    const w = bay();
    const [over, under, beside] = [put(w, 0, 6, 0, D.top), put(w, 0, 3), put(w, 0, D.halfZ + 2.2)];
    explode(w, 0, D.top + 0.6, D.halfZ - 0.2, { owner: 99, weapon: 'grenade', blast: { damage: 60, inner: 2, radius: 8, knockback: 1 } });
    settleDamage(w);
    expect(over.hp).toBeLessThan(100);
    expect(under.hp).toBe(100);
    expect(beside.hp).toBeLessThan(100);
  });

  it('keeps flames, burning floor and bats on one level', () => {
    for (const id of ['flamethrower', 'bat'] as const) {
      const w = bay();
      const me = armed(w, put(w, 0, 0, EAST, D.top), id);
      const [near, under] = [put(w, 2.4, 0, 0, D.top), put(w, 2.4, 0)];
      shoot(w, me, 30, id === 'flamethrower');
      if (id === 'bat') expect(near.kart.x).toBeGreaterThan(2.6);
      else {
        expect(near.hp).toBeLessThan(100);
        expect(w.fires.length).toBeGreaterThan(0);
        for (const f of w.fires) expect(f.y).toBeCloseTo(D.top, 6);
      }
      expect([under.hp, under.burn, under.kart.x]).toEqual([100, 0, 2.4]);
    }
  });

  it('returns a rocket with the bat on a ramp', () => {
    const w = bay();
    const shooter = armed(w, put(w, -12, 0, -EAST, D.top), 'rocket');
    const x = -36;
    const batter = armed(w, put(w, x, 0, EAST, deckHeight(x)), 'bat');
    let back = false;
    for (let t = 0; t < 120; t++) {
      const r = w.projectiles[0];
      step(w, [[shooter, t === 0 ? FIRE : NO_COMBAT_INPUT], [batter, r && Math.hypot(r.x - batter.kart.x, r.z) < 8 ? FIRE : NO_COMBAT_INPUT]]);
      back ||= w.events.some((e) => e.type === 'batHit' && e.target === 'rocket');
    }
    expect(back).toBe(true);
    expect(batter.hp).toBe(100);
    expect(shooter.hp).toBeLessThan(100);
  });

  it('blasts a horn along its own level, and past the edge at whoever it can see', () => {
    const w = bay();
    const me = armed(w, put(w, 0, 0, EAST, D.top), 'horn');
    const [near, under] = [put(w, 6, 0, 0, D.top), put(w, 6, 0)];
    shoot(w, me, 2);
    expect(near.kart.vx).toBeGreaterThan(3);
    expect(under.kart.vx).toBe(0);
    const v = bay();
    const edge = armed(v, put(v, 0, D.halfZ - 0.3, 0, D.top), 'horn');
    const below = put(v, 0, D.halfZ + 8);
    shoot(v, edge, 2);
    expect(below.kart.vz).toBeGreaterThan(3);
  });

  it('sets mines where the kart stands, and lets them fall when nothing is there', () => {
    const w = bay();
    const me = armed(w, put(w, 0, 0, EAST, D.top), 'landmine');
    shoot(w, me, 60);
    expect(w.mines[0].x).toBeCloseTo(-1.9, 6);
    expect(w.mines[0].y).toBeCloseTo(D.top, 6);
    me.kart.x = 14;
    const under = put(w, -1.9, 0);
    step(w, [], 5);
    expect(w.mines).toHaveLength(1);
    expect(under.hp).toBe(100);
    const over = put(w, -1.9, 0, 0, D.top);
    step(w, [], 2);
    expect([over.hp, under.hp]).toEqual([0, 100]);

    const v = bay();
    const edge = armed(v, put(v, 0, D.halfZ - 1, Math.PI, D.top), 'landmine');
    shoot(v, edge, 60);
    expect(v.mines[0].y).toBe(0);
    expect(v.mines[0].z).toBeGreaterThan(D.halfZ);
  });

  it('shields on either level, and comes back on the sand after a knockout', () => {
    const w = bay();
    const me = armed(w, put(w, 0, 0, 0, D.top), 'shield');
    shoot(w, me, 2);
    const foe = armed(w, put(w, -10, 0, EAST, D.top), 'rocket');
    shoot(w, foe, 30);
    expect(me.hp).toBe(100);
    me.shield = 0;
    me.weapon = null;
    armed(w, foe, 'rocket');
    foe.kart.z = me.kart.z;
    shoot(w, foe, 30);
    expect(me.alive).toBe(false);
    step(w, [], ticks(COMBAT.respawnDelay) + 10);
    expect([me.alive, me.kart.y, me.kart.air]).toEqual([true, 0, 0]);
  });

  it('survives a trip over the network exactly', () => {
    const w = bay(true);
    const fs = [put(w, 0, 8.4, 0, D.top), put(w, -40, 0, EAST, deckHeight(-40)), put(w, 0, 0)];
    for (const [i, id] of (['landmine', 'flamethrower', 'grenade'] as const).entries()) equip(fs[i], id);
    const copy = bay(true);
    for (let t = 0; t < 120; t++) {
      step(w, fs.map((f) => [f, { ...GO, fire: t % 20 < 10 }]));
      decodeWorld(encodeWorld(w, new Map()), copy, new Map());
      for (const key of ['fighters', 'mines', 'fires', 'projectiles'] as const) {
        w[key].forEach((a, i) => {
          const b = copy[key][i];
          const [p, q] = 'kart' in a ? [a.kart, (b as Fighter).kart] : [a, b as typeof a];
          expect(q.y).toBeCloseTo(p.y, 4);
          expect(q.x).toBeCloseTo(p.x, 4);
        });
      }
      if (fs[0].kart.air) expect(copy.fighters[0].kart).toMatchObject({ air: 1 });
    }
  });
});

describe('practice in Bellshot Bay', () => {
  const start = () => {
    const w = bay();
    const me = put(w, SPAWNS[0].x, SPAWNS[0].z, SPAWNS[0].yaw);
    return { w, me, dummies: addDummies(w, courseOf(map).dummies) };
  };
  const run = (w: World, dummies: ReturnType<typeof addDummies>, ticks: number, look?: () => void) => {
    for (let t = 0; t < ticks; t++) {
      stepWorld(w, new Map(dummies.map((d) => [d.fighter.id, steerDummy(d)])));
      look?.();
    }
  };

  it('has dummies that keep to their routes for minutes, on both levels', () => {
    const { w, dummies } = start();
    const seen = dummies.map(() => new Set<number>());
    let top = 0;
    run(w, dummies, 60 * 100, () => {
      dummies.forEach((d, i) => seen[i].add(d.next));
      top = Math.max(top, dummies[3].fighter.kart.y);
    });
    dummies.forEach((d, i) => { if (d.route.length) expect(seen[i].size, d.fighter.name).toBe(d.route.length); });
    expect(top).toBeCloseTo(D.top, 3);
    expect(dummies[0].fighter.kart.y).toBeCloseTo(D.top, 6);
  });

  it('sets up every drill, and goes back to normal', () => {
    const { w, me, dummies } = start();
    const { drills, dummies: usual } = courseOf(map);
    for (const drill of Object.values(drills)) {
      startDrill(w, me, dummies, drill);
      run(w, dummies, 60);
      for (const p of drill.dummies) if (!('route' in p)) expect(Math.hypot(dummies[p.index].fighter.kart.x - p.at.x, dummies[p.index].fighter.kart.z - p.at.z)).toBeLessThan(0.05);
      endDrill(w, me, dummies, usual);
      expect(dummies[0].fighter.kart).toMatchObject({ x: usual[0].x, y: D.top });
    }
  });

  it('has a reef that hides one dummy from the horn and not the other', () => {
    const { w, me, dummies } = start();
    startDrill(w, me, dummies, courseOf(map).drills.cover);
    equip(me, 'horn');
    stepWorld(w, new Map([[me.id, FIRE]]));
    const pushed = w.events.filter((e) => e.type === 'hornPush').map((e) => e.target);
    expect(pushed.sort()).toEqual(['kart', 'mine']);
    expect(dummies[1].fighter.kart.vx).toBe(0);
    expect(SIM.tickRate).toBe(60);
  });
});
