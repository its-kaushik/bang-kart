import { describe, expect, it } from 'vitest';
import { Room, type Member } from '../../src/server/room';
import { Predictor } from '../../src/client/net/predictor';
import { UTHA as U, ticks } from '../../src/shared/combat/config';
import { gravityAt, liftOf, ownLift } from '../../src/shared/combat/lift';
import type { CombatEvent, CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { ROOM } from '../../src/shared/net/config';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { DROPPED, FIRE_BIT, GO_TICK, JUMP_BIT } from '../../src/shared/net/rules';
import { RELIEF } from '../../src/shared/relief';

const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];
const FULL = ticks(U.duration);
const WARN = ticks(U.slam.warning);

describe('on the wire', () => {
  it('a copy taken at any moment of a lift, a warning and a dive plays on exactly the same', () => {
    const world = createWorld(DEPOT_07, 2);
    world.tick = 200;
    const [a, b] = [-20, -14].map((x) => addFighter(world, { name: `${x}`, at: { x, z: 33, yaw: 0 }, collects: false }));
    equip(a, 'utha');
    const inputs = (t: number): Map<number, CombatInput> => new Map([[a.id, { ...NO_COMBAT_INPUT, fire: t === 1 || t === 40 }], [b.id, NO_COMBAT_INPUT]]);
    const plain = (w: World) => [w.lifts.map((l) => ({ ...l })), w.fighters.map((f) => [f.weapon, Math.round(f.hp), +f.kart.x.toFixed(2), +f.kart.y.toFixed(2)])];
    const stages = new Set<string>();
    for (let t = 0; t < 90; t++) {
      stepWorld(world, inputs(t));
      const copy = createWorld(DEPOT_07, 3);
      decodeWorld(encodeWorld(world, new Map()), copy, new Map());
      expect(copy.lifts).toEqual(world.lifts);
      stages.add(world.lifts[0] ? (world.lifts[0].slam ? (world.tick > world.lifts[0].slam.go ? 'dive' : 'warning') : 'lift') : 'none');
      if (t % 3) continue;
      const ahead = structuredClone({ ...world, arena: null }) as unknown as World;
      ahead.arena = world.arena;
      for (let s = 1; s <= 30; s++) for (const w of [ahead, copy]) stepWorld(w, inputs(t + s));
      expect(plain(copy)).toEqual(plain(ahead));
    }
    expect([...stages].sort()).toEqual(['dive', 'lift', 'none', 'warning']);
  });
});

/** A room driven by hand, past the countdown. */
function match(names = ['Asha', 'Ravi', 'Meera']) {
  const room = new Room('TEST', true);
  const events: CombatEvent[] = [];
  const link = (first = false) => ({ emit: (e: string, ...args: unknown[]) => { if (first && e === 's') events.push(...structuredClone(args[5] as CombatEvent[])); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i === names.length - 1)));
  let now = 1000;
  const step = () => room.advance(now += 1000 / 60 + 1e-6);
  const idle = (n: number) => { for (let i = 0; i < n; i++) step(); };
  const run = (n: number, bits: number, who: Member = members[0]) => {
    for (let i = 0; i < n; i++) { room.input(who, room.match, room.world!.tick + 1, [bits]); step(); }
  };
  room.start(now);
  idle(GO_TICK + 5);
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  members.forEach((m, i) => { Object.assign(kart(m).kart, { x: -20 + i * 6, z: 33, yaw: 0, vx: 0, vz: 0 }); kart(m).protection = 0; });
  const cast = () => { equip(kart(members[0]), 'utha'); run(1, 0); run(1, FIRE_BIT); run(1, 0); };
  return { room, members, events, run, idle, kart, cast, link, drop: (m: Member) => room.drop(m, now), restart: () => room.start(now) };
}

describe('in a room', () => {
  it('a second press whose release came late still locks, once, and one tap heard late does not do both', () => {
    for (const heard of [0, 2, 4]) {
      const m = match();
      const { room, members: [a] } = m;
      equip(m.kart(a), 'utha');
      m.run(1, 0);
      const start = room.world!.tick + 1;
      const all = Array.from({ length: 80 }, (_, i) => (i < 3 || (i >= 20 && i < 24) ? FIRE_BIT : 0));
      let sent = 0;
      for (let i = 0; i < all.length; i++) {
        const silent = i >= 3 && i < 20 + heard;
        while (!silent && sent <= i) { room.input(a, room.match, start + sent, [all[sent]]); sent++; }
        m.idle(1);
      }
      expect(of(m.events, 'lift'), `${heard}`).toHaveLength(1);
      expect(of(m.events, 'slamLock'), `${heard}`).toHaveLength(1);
      expect(of(m.events, 'slamImpact'), `${heard}`).toHaveLength(1);
    }
    const n = match();
    equip(n.kart(n.members[0]), 'utha');
    n.run(1, 0);
    n.idle(6);
    n.room.input(n.members[0], n.room.match, n.room.world!.tick - 4, [FIRE_BIT, FIRE_BIT, 0, 0]);
    n.run(60, 0);
    expect([of(n.events, 'lift').length, of(n.events, 'slamLock').length]).toEqual([1, 0]);
  });

  it('keys let go by a menu lock nothing', () => {
    const m = match();
    m.cast();
    m.run(15, 0);
    m.run(20, DROPPED);
    expect([of(m.events, 'slamLock').length, of(m.events, 'slamDenied').length]).toEqual([0, 0]);
  });

  it('a short drop keeps the lift and its end, holds no key, and lifts nobody again', () => {
    const m = match();
    const [a, b] = m.members;
    m.cast();
    const { until, id } = ownLift(m.room.world!, m.kart(a))!;
    m.run(3, JUMP_BIT);
    for (const who of [a, b]) m.drop(who);
    m.idle(40);
    const seen: ArrayBuffer[] = [];
    m.room.resume(a, { emit: (e: string, ...args: unknown[]) => { if (e === 's') seen.push(args[3] as ArrayBuffer); } });
    m.room.resume(b, m.link());
    m.idle(3);
    const page = createWorld(DEPOT_07, 1);
    decodeWorld(seen[0], page, new Map());
    expect(page.lifts).toMatchObject([{ id, until, slam: null }]);
    expect(page.lifts[0].members).toHaveLength(3);
    // Still down from before, which is no fresh press.
    m.idle(until - m.room.world!.tick - 1);
    expect(m.room.world!.lifts).toHaveLength(1);
    m.idle(1);
    expect(m.room.world!.lifts).toHaveLength(0);
    m.idle(3);
    expect(of(m.events, 'lift')).toHaveLength(1);
    expect(of(m.events, 'liftEnd')).toMatchObject([{ reason: 'timeout' }]);
  });

  it('a dive goes on without its player, and a long absence ends the lift for all', () => {
    const m = match();
    m.cast();
    m.run(20, 0);
    m.run(1, FIRE_BIT);
    m.drop(m.members[0]);
    m.idle(WARN + 20);
    expect(of(m.events, 'slamImpact')).toHaveLength(1);

    const n = match();
    const [a, b] = n.members;
    n.kart(a).stack = null;
    n.drop(a);
    n.idle((ROOM.parkAfter - 1) * 60);
    equip(n.kart(a), 'utha');
    n.kart(a).stack = { id: 1, stage: 'kept', copies: 3, full: 1, held: 0, lock: false };
    n.kart(a).ammo = 0;
    const w = n.room.world!;
    w.lifts.push({ id: 5000, owner: a.fighter, at: w.tick, until: w.tick + FULL, members: [a.fighter, b.fighter], slam: null });
    n.idle(90);
    expect(n.kart(a)).toMatchObject({ away: true, weapon: 'utha', ammo: 1, stack: { copies: 2 } });
    expect(of(n.events, 'liftEnd')).toMatchObject([{ use: 5000, reason: 'lost' }]);
    expect(gravityAt(w, n.kart(b))).toBe(RELIEF.gravity);
    n.room.resume(a, n.link());
    n.idle(60);
    expect(liftOf(w, n.kart(a))).toBeUndefined();
  });

  it('a lifted player away too long leaves alone, and a new match clears everything', () => {
    const m = match();
    const [, b] = m.members;
    m.drop(b);
    m.idle((ROOM.parkAfter - 1) * 60);
    m.cast();
    expect(ownLift(m.room.world!, m.kart(m.members[0]))!.members).toContain(b.fighter);
    m.idle(80);
    expect(ownLift(m.room.world!, m.kart(m.members[0]))!.members).not.toContain(b.fighter);
    m.restart();
    expect(m.room.world!.lifts).toHaveLength(0);
  });
});

/** A server's world and a browser's guess, `lag` ticks each way. */
function pair(lag: number, setUp: (w: World, me: Fighter, foe: Fighter) => void) {
  const server = createWorld(DEPOT_07, 4);
  server.tick = GO_TICK + 1;
  const [me, foe] = [-20, -13].map((x) => addFighter(server, { name: `${x}`, at: { x, z: 33, yaw: 0 }, collects: false }));
  setUp(server, me, foe);
  const page = new Predictor();
  page.begin(me.id, DEPOT_07);
  const shown: CombatEvent[] = [];
  const mine = new Map<number, number>();
  const post: { at: number; send: () => void }[] = [];
  const jumps: number[] = [];
  let [count, ready] = [1, false];
  const input = (bits: number) => ({ ...NO_COMBAT_INPUT, fire: (bits & FIRE_BIT) > 0, jump: (bits & JUMP_BIT) > 0 });
  return {
    server, me, foe, page, shown, jumps,
    run(n: number, keys: (tick: number) => number = () => 0, foes: (tick: number) => boolean = () => false) {
      for (let i = 0; i < n; i++) {
        const tick = server.tick + 1;
        const bits = mine.get(tick) ?? 0;
        stepWorld(server, new Map([[me.id, input(bits)], [foe.id, { ...NO_COMBAT_INPUT, fire: foes(tick) }]]));
        const [events, first] = [structuredClone(server.events), count];
        count += events.length;
        const data = encodeWorld(server, new Map([[me.id, bits]]));
        const now = tick * (1000 / 60);
        post.push({ at: tick + lag, send: () => page.receive(data, 3, 0, first, events, (lag * 2000) / 60, now + (lag * 1000) / 60) });
        while (post.length && post[0].at <= tick) {
          const before = ready ? { ...page.me!.kart } : null;
          post.shift()!.send();
          if (before) jumps.push(Math.hypot(page.me!.kart.x - before.x, page.me!.kart.y - before.y, page.me!.kart.z - before.z));
          ready = true;
        }
        if (!ready) continue;
        const b = keys(page.world.tick + 1);
        page.tick(b, now);
        mine.set(page.world.tick, b);
        shown.push(...structuredClone(page.world.events));
      }
    },
  };
}

describe('in the browser', () => {
  it.each([1, 5, 9])('with %i ticks of delay its own lift, lock and dive are guessed right, and everything is told once', (lag) => {
    const p = pair(lag, (_, me) => equip(me, 'utha'));
    p.run(40);
    p.jumps.length = 0;
    const t = p.page.world.tick;
    p.run(130, (tick) => (tick === t + 3 || tick === t + 40 ? FIRE_BIT : 0));
    for (const type of ['activate', 'fire', 'lift', 'slamLock', 'slamImpact', 'liftEnd'] as const) expect(of(p.shown, type), type).toHaveLength(1);
    expect(of(p.shown, 'slamCancel')).toHaveLength(0);
    // What a snapshot rounds, and no more.
    expect(Math.max(...p.jumps)).toBeLessThan(0.05);
    expect(p.foe.hp).toBe(70);
  });

  it('a refused press is told at once and once, and jumps in the lift are guessed in its gravity', () => {
    const p = pair(5, (_, me) => equip(me, 'utha'));
    p.run(40);
    p.jumps.length = 0;
    const t = p.page.world.tick;
    p.run(180, (tick) => (tick === t + 3 || tick === t + 6 ? FIRE_BIT : tick > t + 115 && tick < t + 120 ? JUMP_BIT : 0));
    expect(of(p.shown, 'slamDenied')).toHaveLength(1);
    expect(of(p.shown, 'jump')).toHaveLength(1);
    expect(Math.max(...p.jumps)).toBeLessThan(0.05);
  });

  it('lifted by somebody else, it is corrected once and then agrees', () => {
    const p = pair(5, (_, __, foe) => { equip(foe, 'utha'); });
    p.run(40);
    const s = p.server.tick;
    p.run(12, undefined, (tick) => tick === s + 1);
    p.jumps.length = 0;
    p.run(100);
    expect(Math.max(...p.jumps)).toBeLessThan(0.05);
    expect(of(p.shown, 'lift')).toHaveLength(1);
  });
});
