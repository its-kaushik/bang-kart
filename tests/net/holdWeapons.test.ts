import { describe, expect, it } from 'vitest';
import { Room, type Member } from '../../src/server/room';
import { Predictor } from '../../src/client/net/predictor';
import { looseMarks } from '../../src/shared/combat/airstrike';
import { PAISA, ROCKET, RUKO, ticks, type WeaponId } from '../../src/shared/combat/config';
import { roll } from '../../src/shared/combat/dice';
import { HOLD as RISK, outcomeOf } from '../../src/shared/combat/paisa';
import { HOLD } from '../../src/shared/combat/ruko';
import type { CombatEvent, CombatInput, Fighter, HeldShot, Outcome, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { ROOM } from '../../src/shared/net/config';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { DROPPED, FIRE_BIT, GO_TICK } from '../../src/shared/net/rules';

const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];
const dice = (outcome: Outcome) => { for (let rng = 0; ; rng++) if (outcomeOf(roll({ rng } as World)) === outcome) return rng; };
const queue = (n: number, from: number): HeldShot[] => Array.from({ length: n }, (_, i) => ({ id: 9000 + i, kind: 'rocket', from, age: 10, speed: ROCKET.speed, launch: ROCKET.speed }));

describe('on the wire', () => {
  it('a copy taken at any moment of catching, letting go and loose bombs plays on exactly the same', () => {
    const world = createWorld(DEPOT_07, 2);
    world.tick = 200;
    const [a, b, c] = [-20, 4, 18].map((x) => addFighter(world, { name: `${x}`, at: { x, z: 33, yaw: x < 0 ? Math.PI / 2 : -Math.PI / 2 }, collects: false }));
    equip(a, 'ruko');
    equip(b, 'grenade');
    equip(c, 'controlUday');
    world.strikes.push({ id: 500, owner: c.id, at: 100, x: -20, z: 33, yaw: 0 });
    world.nextId = 600;
    const inputs = (t: number): Map<number, CombatInput> => new Map([
      [a.id, { ...NO_COMBAT_INPUT, fire: t === 1 || t === 90 || (t > 140 && t < 170) }],
      [b.id, { ...NO_COMBAT_INPUT, fire: t === 3 || t === 60 }],
      [c.id, { ...NO_COMBAT_INPUT, fire: t === 70 }],
    ]);
    const plain = (w: World) => w.fighters.map((f) => [f.weapon, Math.round(f.hp), f.ruko?.held, f.ruko?.shots.map((h) => h.id)]);
    const most = { held: 0, bombs: 0, loose: 0 };
    for (let t = 0; t < 220; t++) {
      stepWorld(world, inputs(t));
      if (t % 4) continue;
      const copy = createWorld(DEPOT_07, 3);
      decodeWorld(encodeWorld(world, new Map()), copy, new Map());
      most.held = Math.max(most.held, a.ruko?.shots.length ?? 0);
      most.bombs = Math.max(most.bombs, a.ruko?.shots.filter((h) => h.bomb).length ?? 0);
      most.loose = Math.max(most.loose, looseMarks(world).length);
      const near = (r: Fighter['ruko']) => r && { ...r, shots: r.shots.map((h) => ({ ...h, speed: Math.fround(h.speed), launch: Math.fround(h.launch) })) };
      expect(copy.fighters.map((f) => f.ruko)).toEqual(world.fighters.map((f) => near(f.ruko)));
      expect(copy.projectiles.map((p) => [p.id, p.kind, p.from, p.freed, p.age, p.bomb])).toEqual(world.projectiles.map((p) => [p.id, p.kind, p.from, p.freed, p.age, p.bomb]));
      const ahead = structuredClone({ ...world, arena: null }) as unknown as World;
      ahead.arena = world.arena;
      for (let s = 1; s <= 15; s++) for (const w of [ahead, copy]) stepWorld(w, inputs(t + s));
      expect(plain(copy)).toEqual(plain(ahead));
    }
    expect([most.held > 1, most.bombs > 0, most.loose > 0]).toEqual([true, true, true]);
  });

  it('every state of a stack arrives as it is', () => {
    const world = createWorld(DEPOT_07, 1);
    const f = addFighter(world, { name: 'A', at: DEPOT_07.spawns[0] });
    for (const stage of ['armed', 'offer', 'kept'] as const) for (const lock of [false, true]) {
      equip(f, stage === 'armed' ? 'paisa' : 'flamethrower');
      f.stack = { id: 70000, stage, copies: 4, full: 300, held: 299, lock };
      const copy = createWorld(DEPOT_07, 1);
      decodeWorld(encodeWorld(world, new Map()), copy, new Map());
      expect(copy.fighters[0].stack).toEqual(f.stack);
    }
  });

  it('eight full queues fit', () => {
    const world = createWorld(DEPOT_07, 1);
    for (const at of DEPOT_07.spawns.slice(0, 8)) {
      const f = addFighter(world, { name: 'x', at });
      f.weapon = 'ruko';
      f.ruko = { id: 1, until: 300, held: 0, shots: queue(RUKO.capacity, 3).map((h) => ({ ...h, kind: 'bomb', bomb: { strike: 5, index: 2 } })) };
    }
    const data = encodeWorld(world, new Map());
    const copy = createWorld(DEPOT_07, 1);
    decodeWorld(data, copy, new Map());
    expect(copy.fighters.map((f) => f.ruko!.shots.length)).toEqual(Array(8).fill(8));
    expect(data.byteLength).toBeLessThan(4096);
  });
});

/** A room driven by hand, past the countdown, with real controls. */
function match(names = ['Asha', 'Ravi']) {
  const room = new Room('TEST', true);
  const events: CombatEvent[] = [];
  const link = (first = false) => ({ emit: (e: string, ...args: unknown[]) => { if (first && e === 's') events.push(...structuredClone(args[5] as CombatEvent[])); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i === names.length - 1)));
  let now = 1000;
  const step = () => room.advance(now += 1000 / 60 + 1e-6);
  const idle = (n: number) => { for (let i = 0; i < n; i++) step(); };
  const run = (n: number, bits: number, who: Member = members[0]) => {
    for (let i = 0; i < n; i++) {
      room.input(who, room.match, room.world!.tick + 1, [bits]);
      step();
    }
  };
  room.start(now);
  idle(GO_TICK + 5);
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  members.forEach((m, i) => { Object.assign(kart(m).kart, { x: -20, z: 33 - i * 20, yaw: Math.PI / 2, vx: 0, vz: 0 }); kart(m).protection = 0; });
  const [a] = members;
  /** Ruko is on, with so many in it. */
  const hold = (n: number) => {
    equip(kart(a), 'ruko');
    run(1, 0);
    run(1, FIRE_BIT);
    run(3, 0);
    kart(a).ruko!.shots = queue(n, members[1].fighter);
  };
  const offer = (weapon: WeaponId = 'rocket', outcome: Outcome = 'jackpot') => {
    equip(kart(a), weapon);
    kart(a).stack = { id: 777, stage: 'offer', copies: PAISA.copies, full: kart(a).ammo, held: 0, lock: false };
    // Crates being filled would use up draws.
    for (const p of room.world!.pickups) Object.assign(p, { wait: 9999, holds: null });
    room.world!.rng = dice(outcome);
    run(2, 0);
  };
  /**
   * The key is really down for `n` ticks. What `late` says about a tick arrives that many ticks after it, and never out of order.
   * Then `after` more ticks.
   */
  const key = (n: number, late: (i: number) => number, after = 40) => {
    const start = room.world!.tick + 1;
    let sent = 0;
    for (let i = 0; i < n + after; i++) {
      while (sent <= i && sent + late(sent) <= i) { room.input(a, room.match, start + sent, [sent < n ? FIRE_BIT : 0]); sent++; }
      step();
    }
  };
  return { room, members, events, run, kart, hold, offer, key, link, idle, drop: (m: Member) => room.drop(m, now), restart: () => room.start(now) };
}

describe('late news of the key', () => {
  it.each([[HOLD - 3, 'one'], [HOLD - 1, 'one'], [HOLD, 'all'], [HOLD + 6, 'all']] as const)('a press of %i ticks is "%s", however late its beginning or its end is heard', (n, mode) => {
    const delays: [string, (i: number) => number][] = [
      ['in time', () => 0], ['down late', (i) => (i < 6 ? 6 - i : 0)], ['up late', (i) => (i >= n - 4 && i < n + 5 ? n + 5 - i : 0)], ['all of it at once', (i) => (i < n + 3 ? n + 3 - i : 0)],
    ];
    for (const [name, late] of delays) {
      // With no word for longer than this the server lets go of the keys. See the next test.
      if (name === 'all of it at once' && n > 18) continue;
      const m = match();
      m.hold(3);
      m.key(n, late);
      const out = of(m.events, 'rukoRelease');
      expect(out, `${name} ${n}`).toMatchObject([{ mode, shots: mode === 'one' ? [9000] : [9000, 9001, 9002] }]);
    }
  });

  it('with no word at all a volley waits, and is dropped when none comes', () => {
    const m = match();
    m.hold(3);
    m.run(HOLD - 2, FIRE_BIT);
    m.idle(60);
    expect(of(m.events, 'rukoRelease')).toHaveLength(0);
    expect(m.kart(m.members[0]).ruko).toMatchObject({ held: 0 });
    expect(m.kart(m.members[0]).ruko!.shots).toHaveLength(3);
  });

  it('a menu whose news comes late lets nothing go and gambles nothing', () => {
    for (const what of ['hold', 'offer'] as const) {
      const m = match();
      if (what === 'hold') m.hold(2);
      else m.offer();
      const { room, members: [a] } = m;
      m.run(8, FIRE_BIT);
      m.idle(5);
      room.input(a, room.match, room.world!.tick - 4, [DROPPED, 0, 0, 0]);
      m.run(10, 0);
      expect(of(m.events, 'rukoRelease')).toHaveLength(0);
      expect(of(m.events, 'paisaBank')).toMatchObject(what === 'hold' ? [] : [{ cancelled: true, copies: 2 }]);
      if (what === 'hold') expect(m.kart(a).ruko!.shots).toHaveLength(2);
    }
  });

  it.each([[RISK - 1, 'paisaBank'], [RISK, 'paisaResult']] as const)('a gamble held for %i ticks is a %s, also when the server hears of the end late', (n, type) => {
    for (const late of [() => 0, (i: number) => (i >= n - 5 && i < n + 6 ? n + 6 - i : 0), (i: number) => (i < 7 ? 7 - i : 0)]) {
      const m = match();
      m.offer();
      m.key(n, late);
      expect([...of(m.events, 'paisaBank'), ...of(m.events, 'paisaResult')].map((e) => e.type)).toEqual([type]);
      expect(m.kart(m.members[0]).stack).toMatchObject({ stage: 'kept', copies: n < RISK ? 2 : 4 });
    }
  });

  it('a late whole tap keeps two, once, and does not also fire', () => {
    const m = match();
    m.offer();
    m.idle(6);
    m.room.input(m.members[0], m.room.match, m.room.world!.tick - 4, [FIRE_BIT, FIRE_BIT, 0, 0]);
    m.run(8, 0);
    expect(of(m.events, 'paisaBank')).toHaveLength(1);
    expect(of(m.events, 'fire')).toHaveLength(0);
    m.run(1, FIRE_BIT);
    m.run(3, 0);
    expect(of(m.events, 'fire')).toHaveLength(1);
  });
});

describe('a whole release that is only heard of late', () => {
  /** Down, up and down again. Word of the release and of the start of the second press comes in one go, after both. */
  const twice = (m: ReturnType<typeof match>, first: number, gap: number, second: number, heard: number) => {
    const { room, members: [a] } = m, start = room.world!.tick + 1, all = [...Array(first).fill(FIRE_BIT), ...Array(gap).fill(0), ...Array(second).fill(FIRE_BIT), ...Array(40).fill(0)] as number[];
    let sent = 0;
    for (let i = 0; i < all.length; i++) {
      const silent = i >= first && i < first + gap + heard;
      while (!silent && sent <= i) { room.input(a, room.match, start + sent, [all[sent]]); sent++; }
      m.idle(1);
    }
  };

  it('is still two taps to Ruko, and no volley', () => {
    for (const heard of [0, 1, 3]) {
      const m = match();
      m.hold(3);
      twice(m, 6, 5, 6, heard);
      expect(of(m.events, 'rukoRelease'), `${heard}`).toMatchObject([{ mode: 'one', shots: [9000] }, { mode: 'one', shots: [9001] }]);
    }
  });

  it('unlocks the prize after a gamble, and the next copy after a shot', () => {
    for (const heard of [0, 1, 3]) {
      const m = match();
      m.offer('machineGun');
      twice(m, RISK + 5, 5, 40, heard);
      expect(of(m.events, 'paisaResult')).toHaveLength(1);
      expect(of(m.events, 'shot').length, `gun, ${heard}`).toBeGreaterThan(3);

      const n = match();
      n.offer('rocket');
      n.run(3, FIRE_BIT);
      n.run(3, 0);
      twice(n, 60, 5, 6, heard);
      expect(of(n.events, 'fire'), `rockets, ${heard}`).toHaveLength(2);
      expect(n.kart(n.members[0]).weapon).toBeNull();
    }
  });
});

describe('leaving and coming back', () => {
  it('a short drop keeps the queue and its deadline, a long one ends it with nothing going off', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [a] = m.members;
    m.hold(2);
    const { until } = m.kart(a).ruko!;
    m.run(8, FIRE_BIT);
    m.drop(a);
    m.idle(30);
    m.room.resume(a, m.link());
    // Still down from before: no new press.
    m.run(HOLD + 5, FIRE_BIT);
    m.run(2, 0);
    expect(m.kart(a).ruko).toMatchObject({ until, held: 0 });
    expect(m.kart(a).ruko!.shots.map((h) => h.id)).toEqual([9000, 9001]);
    expect(of(m.events, 'rukoRelease')).toHaveLength(0);

    const n = match(['Asha', 'Ravi', 'Meera']);
    const [d] = n.members;
    n.hold(2);
    n.kart(d).stack = { id: 1, stage: 'kept', copies: 3, full: 1, held: 0, lock: false };
    n.drop(d);
    n.idle((ROOM.parkAfter + 0.5) * 60);
    // That use is over. The other two are still theirs.
    expect(n.kart(d)).toMatchObject({ away: true, ruko: null, weapon: 'ruko', ammo: 1, stack: { copies: 2 } });
    n.room.resume(d, n.link());
    n.idle(400);
    expect(of(n.events, 'rukoRelease')).toHaveLength(0);
    expect(of(n.events, 'activate').filter((e) => e.fighter === d.fighter)).toHaveLength(1);
  });

  it('a line lost during a gamble keeps two. One lost after it changes nothing about the result', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [a] = m.members;
    m.offer();
    m.run(200, FIRE_BIT);
    m.drop(a);
    m.idle(20);
    expect(of(m.events, 'paisaBank')).toMatchObject([{ cancelled: true, copies: 2 }]);
    m.room.resume(a, m.link());
    m.run(RISK + 20, FIRE_BIT);
    expect(of(m.events, 'paisaResult')).toHaveLength(0);
    expect(m.kart(a).stack).toMatchObject({ stage: 'kept', copies: 2 });

    for (const outcome of ['jackpot', 'scammed'] as const) {
      const n = match(['Asha', 'Ravi', 'Meera']);
      const [d] = n.members;
      n.offer('rocket', outcome);
      n.run(RISK, FIRE_BIT);
      n.drop(d);
      n.idle(30);
      n.room.resume(d, n.link());
      n.run(RISK + 20, FIRE_BIT);
      n.run(2, 0);
      expect(of(n.events, 'paisaResult')).toMatchObject([{ outcome }]);
      expect(n.kart(d).stack?.copies ?? 0).toBe(outcome === 'jackpot' ? 4 : 0);
    }
  });

  it('whoever joins in the middle is told both states, and a new match clears them', () => {
    const m = match();
    m.hold(2);
    const got: ArrayBuffer[] = [];
    m.room.join('Late', DEFAULT_LOOK, { emit: (e: string, ...args: unknown[]) => { if (e === 's') got.push(args[3] as ArrayBuffer); } });
    m.idle(3);
    const seen = createWorld(DEPOT_07, 1);
    decodeWorld(got[0], seen, new Map());
    expect(seen.fighters.find((f) => f.id === m.members[0].fighter)!.ruko).toMatchObject({ until: m.kart(m.members[0]).ruko!.until, shots: [{ id: 9000 }, { id: 9001 }] });
    m.restart();
    expect(m.room.world!.fighters.every((f) => !f.ruko && !f.stack)).toBe(true);
  });
});

/** A server's world and a browser's guess, `lag` ticks each way, with a script for the browser's fire key. */
function pair(setUp: (w: World, me: Fighter, foe: Fighter) => void, lag = 5) {
  const server = createWorld(DEPOT_07, 4);
  server.tick = GO_TICK + 1;
  const [me, foe] = [-20, 0].map((x) => addFighter(server, { name: `${x}`, at: { x, z: 33, yaw: x < 0 ? Math.PI / 2 : -Math.PI / 2 }, collects: false }));
  setUp(server, me, foe);
  const page = new Predictor();
  page.begin(me.id, DEPOT_07);
  const shown: CombatEvent[] = [];
  const mine = new Map<number, number>();
  const post: { at: number; send: () => void }[] = [];
  let count = 1;
  let ready = false;
  return {
    server, me, foe, page, shown,
    run(n: number, fire: (tick: number) => boolean = () => false, foes: (tick: number) => boolean = () => false) {
      for (let i = 0; i < n; i++) {
        const tick = server.tick + 1;
        const bits = mine.get(tick) ?? 0;
        stepWorld(server, new Map([[me.id, { ...NO_COMBAT_INPUT, fire: (bits & FIRE_BIT) > 0 }], [foe.id, { ...NO_COMBAT_INPUT, fire: foes(tick) }]]));
        const [events, first] = [structuredClone(server.events), count];
        count += events.length;
        const data = encodeWorld(server, new Map([[me.id, bits]]));
        const now = tick * (1000 / 60);
        post.push({ at: tick + lag, send: () => page.receive(data, 3, 0, first, events, (lag * 2000) / 60, now + (lag * 1000) / 60) });
        while (post.length && post[0].at <= tick) { post.shift()!.send(); ready = true; }
        if (!ready) continue;
        const b = fire(page.world.tick + 1) ? FIRE_BIT : 0;
        page.tick(b, now);
        mine.set(page.world.tick, b);
        shown.push(...structuredClone(page.world.events));
      }
    },
  };
}

describe('in the browser', () => {
  it('a catch, a tap and a volley are each shown once, and no rocket is seen to go off that was caught', () => {
    for (const lag of [1, 5]) {
      const p = pair((w, me, foe) => {
        equip(me, 'ruko');
        equip(foe, 'rocket');
        w.nextId = 50;
      }, lag);
      p.run(40);
      const t = p.page.world.tick;
      p.run(40, (tick) => tick === t + 3);
      const s = p.server.tick;
      p.run(60, undefined, (tick) => tick === s + 2);
      expect(p.me.ruko!.shots).toHaveLength(1);
      p.me.ruko!.shots.push(...queue(3, p.foe.id));
      p.foe.kart.z = 0;
      p.run(20);
      const u = p.page.world.tick;
      p.run(220, (tick) => tick === u + 3 || (tick > u + 30 && tick < u + 60));
      expect(of(p.shown, 'rukoCatch')).toHaveLength(1);
      expect(of(p.shown, 'rukoRelease').map((e) => [e.mode, e.shots.length]), `${lag}`).toEqual([['one', 1], ['all', 3]]);
      expect(of(p.shown, 'activate')).toHaveLength(1);
      expect(of(p.shown, 'damage').filter((e) => e.target === p.me.id)).toHaveLength(0);
      // Every one of the four bursts once on the page, as on the server.
      const bangs = of(p.shown, 'explosion').map((e) => e.source);
      expect(new Set(bangs).size).toBe(4);
      expect(bangs).toHaveLength(4);
    }
  });

  it('a bank is shown at once and only once, a result only when the server has drawn it', () => {
    const offer = (outcome: Outcome) => (w: World, me: Fighter) => {
      equip(me, 'rocket');
      me.stack = { id: 777, stage: 'offer', copies: 2, full: 1, held: 0, lock: false };
      w.rng = dice(outcome);
    };
    const b = pair(offer('jackpot'));
    b.run(20);
    const t = b.page.world.tick;
    b.run(5, (tick) => tick > t && tick < t + 3);
    expect(of(b.shown, 'paisaBank')).toHaveLength(1);
    b.run(40);
    expect(of(b.shown, 'paisaBank')).toHaveLength(1);

    const g = pair(offer('jackpot'));
    g.run(20);
    const u = g.page.world.tick;
    g.run(RISK + 40, (tick) => tick > u);
    expect(of(g.shown, 'paisaResult')).toMatchObject([{ outcome: 'jackpot', copies: 4 }]);
    expect(of(g.shown, 'fire')).toHaveLength(0);
    expect(g.page.me.stack).toMatchObject({ copies: 4, stage: 'kept' });
    // Two of them, with their one line said once.
    const v = g.page.world.tick;
    g.run(60, (tick) => tick === v + 5 || tick === v + 25);
    expect(of(g.shown, 'fire')).toHaveLength(2);
    expect(g.page.me.stack).toMatchObject({ copies: 2 });
    expect(ticks(PAISA.hold)).toBe(300);
  });
});
