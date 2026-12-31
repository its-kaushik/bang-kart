import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COMBAT, ticks } from '../../src/shared/combat/config';
import { Predictor } from '../../src/client/net/predictor';
import { Room, type Member } from '../../src/server/room';
import { hurt } from '../../src/shared/combat/damage';
import type { CombatEvent, CombatInput, Fighter } from '../../src/shared/combat/types';
import { createWorld, NO_COMBAT_INPUT } from '../../src/shared/combat/world';
import { flipOf } from '../../src/shared/jump';
import { findMap } from '../../src/shared/maps';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import type { ServerToClient } from '../../src/shared/net/protocol';
import { FIRE_BIT, GO_TICK, packInput, unpackInput } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const keys = (o: Partial<CombatInput>) => packInput({ ...NO_COMBAT_INPUT, ...o });
const GO = keys({ throttle: true });
const Q = keys({ jump: true });
const RIGHT = keys({ jump: true, steer: 1 });
const TICK = 1000 / 60;
type Snapshot = Parameters<ServerToClient['s']>;

/** A room driven by hand, in the open middle of Depot 07. */
function match(names = ['Asha', 'Ravi']) {
  const room = new Room('TEST', true);
  const sent: Snapshot[][] = names.map(() => []);
  const link = (i: number) => ({ emit: (e: string, ...args: unknown[]) => { if (e === 's') (sent[i] ??= []).push(args as never); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i)));
  const hold = new Map<Member, number>();
  const events: CombatEvent[] = [];
  let now = 1000;
  room.start(now);
  const run = (ticks: number) => {
    for (let t = 0; t < ticks; t++) {
      for (const [m, b] of hold) if (m.link && room.world) room.input(m, room.match, room.world.tick + 1, [b]);
      room.advance(now += TICK);
      if (room.world) events.push(...structuredClone(room.world.events));
    }
  };
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  const place = (m: Member, x = -20, z = 34) => room.command({ do: 'place', member: m.id, x, z, yaw: Math.PI / 2 });
  run(GO_TICK);
  members.forEach((m, i) => place(m, -20, i ? -34 : 34));
  events.length = 0;
  return { room, members, hold, run, kart, place, sent, events, link, drop: (m: Member) => room.drop(m, now), start: () => { room.start(now); run(GO_TICK); } };
}
const leaps = (events: CombatEvent[], fighter: number) =>
  events.flatMap((e) => ((e.type === 'jump' || e.type === 'flip' || e.type === 'land') && e.fighter === fighter ? [e.type === 'jump' ? (e.second ? 'second' : 'jump') : e.type === 'flip' ? e.flip : 'land'] : []));

function page(m: ReturnType<typeof match>, who: Member, seat: number) {
  const p = new Predictor();
  p.begin(who.fighter, findMap('depot-07'));
  const seen: CombatEvent[] = [];
  let t = 0;
  const see = () => { for (const [, waiting, missed, data, first, events] of m.sent[seat].splice(0)) p.receive(data, waiting, missed, first, events, 100, t * TICK); };
  m.sent[seat].splice(0, m.sent[seat].length - 1);
  see();
  const step = (bits: number, listen = true) => {
    p.tick(bits, t++ * TICK);
    seen.push(...structuredClone(p.world.events));
    const out = p.collect(true)!;
    m.room.input(who, m.room.match, out.first, out.bits);
    m.run(1);
    if (listen) see();
  };
  return { p, seen, step };
}

describe('what is sent', () => {
  it('Q has the last bit of the byte', () => {
    expect(Q).toBe(128);
    expect(unpackInput(RIGHT)).toEqual({ ...NO_COMBAT_INPUT, jump: true, steer: 1 });
  });

  it('a snapshot in the middle of a flip carries all of it', () => {
    const m = match();
    const [a] = m.members;
    m.hold.set(a, Q);
    m.run(15);
    m.hold.set(a, 0);
    m.run(2);
    m.hold.set(a, RIGHT);
    m.run(6);
    const world = m.room.world!;
    const copy = createWorld(findMap('depot-07'));
    decodeWorld(encodeWorld(world, new Map()), copy, new Map());
    const [from, to] = [m.kart(a).kart, copy.fighters.find((f) => f.id === a.fighter)!.kart];
    for (const key of ['air', 'airActions', 'jumpWait', 'jumpHeld', 'aim', 'lean', 'flip', 'flipTime'] as const) expect(to[key], key).toBe(from[key]);
    expect(to.y).toBeCloseTo(from.y, 5);
    expect(to.vy).toBeCloseTo(from.vy, 5);
    expect(flipOf(to, copy.tick)).toEqual(flipOf(from, world.tick));
    expect(flipOf(to, copy.tick)).toMatchObject({ kind: 'right' });
  });
});

describe('prediction', () => {
  it('replays never jump twice, and both sides agree on every step', () => {
    const m = match();
    const [a] = m.members;
    m.run(2);
    const { p, seen, step } = page(m, a, 0);
    for (let t = 0; t < 40; t++) step(GO);
    const { corrections, resyncs } = p.stats;
    m.events.length = seen.length = 0;
    for (let round = 0; round < 3; round++) for (let t = 0; t < 100; t++) {
      // Snapshots come in clumps, so each one replays a different stretch, some with the press inside.
      const press = t < 12 ? Q : t >= 18 && t < 30 ? RIGHT : t >= 34 && t < 40 ? Q : 0;
      step(press, t % 7 === round);
    }
    for (let t = 0; t < 40; t++) step(0);
    const want = [1, 2, 3].flatMap(() => ['jump', 'right', 'land']);
    expect(leaps(m.events, a.fighter)).toEqual(want);
    expect(leaps(seen, a.fighter)).toEqual(want);
    expect([p.stats.corrections, p.stats.resyncs]).toEqual([corrections, resyncs]);
  });

  it('both sides agree on what W does to the second Q, held or fresh, whatever is replayed', () => {
    const m = match();
    const [a] = m.members;
    m.run(2);
    const { seen, step } = page(m, a, 0);
    for (let t = 0; t < 40; t++) step(0);
    m.events.length = seen.length = 0;
    const W = keys({ throttle: true });
    // W held all along, then let go and pressed again 5 ticks before Q, then only tapped before it.
    const ways = [() => W, (t: number) => (t < 6 || t >= 15 ? W : 0), (t: number) => (t >= 13 && t < 17 ? W : 0)];
    ways.forEach((way, round) => {
      m.room.command({ do: 'place', member: a.id, x: -20, z: 34, yaw: Math.PI / 2 });
      for (let t = 0; t < 100; t++) step(way(t) | (t < 4 || (t >= 20 && t < 40) ? Q : 0), t % 7 === round);
      for (let t = 0; t < 20; t++) step(0);
    });
    const want = ['jump', 'second', 'land', 'jump', 'front', 'land', 'jump', 'front', 'land'];
    expect(leaps(m.events, a.fighter)).toEqual(want);
    expect(leaps(seen, a.fighter)).toEqual(want);
  });

  it('a rival is seen in the air and mid-flip, and each of their events is heard once', () => {
    const m = match();
    const [a, b] = m.members;
    m.run(2);
    m.hold.set(b, 0);
    const { p, seen, step } = page(m, a, 0);
    for (let t = 0; t < 30; t++) step(0);
    m.events.length = seen.length = 0;
    let [high, turned] = [0, 0];
    for (let t = 0; t < 120; t++) {
      m.hold.set(b, t < 8 ? Q : t >= 16 && t < 24 ? RIGHT : 0);
      step(0, t % 3 === 0);
      const rival = p.world.fighters.find((f) => f.id === b.fighter)!;
      high = Math.max(high, rival.kart.y);
      turned = Math.max(turned, flipOf(rival.kart, p.world.tick)?.progress ?? 0);
    }
    expect(high).toBeGreaterThan(1.3);
    expect(turned).toBeGreaterThan(0.8);
    expect(leaps(seen, b.fighter)).toEqual(['jump', 'right', 'land']);
  });
});

describe('controls that arrive too late', () => {
  const late = (m: ReturnType<typeof match>, a: Member, bits: number[]) => m.room.input(a, m.room.match, m.room.world!.tick - bits.length + 1, bits);

  it('a whole tap still jumps, once', () => {
    const m = match();
    const [a] = m.members;
    m.hold.set(a, 0);
    m.run(5);
    m.hold.delete(a);
    m.run(6);
    late(m, a, [0, Q, Q, 0]);
    m.run(80);
    expect(leaps(m.events, a.fighter)).toEqual(['jump', 'land']);
  });

  it('a press in pieces, some late and some not, is one jump', () => {
    const m = match();
    const [a] = m.members;
    m.hold.set(a, 0);
    m.run(5);
    m.hold.delete(a);
    m.run(4);
    late(m, a, [0, Q]);
    m.run(2);
    late(m, a, [Q, Q]);
    m.run(3);
    late(m, a, [Q]);
    m.hold.set(a, Q);
    m.run(3);
    m.hold.set(a, 0);
    m.run(80);
    expect(leaps(m.events, a.fighter)).toEqual(['jump', 'land']);
  });

  it('a late tap of W still aims the late Q after it', () => {
    for (const held of [false, true]) {
      const m = match();
      const [a] = m.members;
      const W = held ? keys({ throttle: true }) : 0;
      m.hold.set(a, W);
      m.run(5);
      m.hold.set(a, W | Q);
      m.run(6);
      m.hold.set(a, W);
      m.run(4);
      m.hold.delete(a);
      m.run(5);
      late(m, a, held ? [W, W | Q, W] : [0, GO, 0, Q, 0]);
      m.run(80);
      expect(leaps(m.events, a.fighter)).toEqual(['jump', held ? 'second' : 'front', 'land']);
    }
  });

  it('a late second press is its own press, and keeps its direction', () => {
    const m = match();
    const [a] = m.members;
    m.hold.set(a, 0);
    m.run(5);
    m.hold.set(a, Q);
    m.run(6);
    m.hold.delete(a);
    m.run(4);
    late(m, a, [0, RIGHT, 0]);
    m.run(80);
    expect(leaps(m.events, a.fighter)).toEqual(['jump', 'right', 'land']);
  });
});

describe('comings and goings', () => {
  it('losing the line in the air lands the kart, and holding Q through it does not jump again', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [a] = m.members;
    m.hold.set(a, Q);
    m.run(12);
    expect(m.kart(a).kart.air).toBe(1);
    m.drop(a);
    m.run(30);
    m.room.resume(a, m.link(0));
    m.run(80);
    expect(leaps(m.events, a.fighter)).toEqual(['jump', 'land']);
    expect(m.kart(a).kart).toMatchObject({ y: 0, air: 0 });
    // Taken off the track and back.
    m.drop(a);
    m.run(250);
    expect(m.kart(a).away).toBe(true);
    m.room.resume(a, m.link(0));
    m.run(30);
    expect(leaps(m.events, a.fighter)).toEqual(['jump', 'land']);
    m.hold.set(a, 0);
    m.run(2);
    m.hold.set(a, Q);
    m.run(2);
    expect(m.kart(a).kart.air).toBe(1);
  });

  it('someone who joins sees a rival in the middle of a flip', () => {
    const m = match();
    const [a] = m.members;
    m.hold.set(a, Q);
    m.run(15);
    m.hold.set(a, 0);
    m.run(1);
    m.hold.set(a, RIGHT);
    m.run(5);
    const c = m.room.join('Meera', DEFAULT_LOOK, m.link(2));
    m.run(2);
    const { p } = page(m, c, 2);
    const rival = p.world.fighters.find((f) => f.id === a.fighter)!;
    expect(rival.kart).toMatchObject({ air: 1, airActions: 0 });
    expect(flipOf(rival.kart, p.world.tick)).toMatchObject({ kind: 'right' });
  });

  it('a knockout in a flip, the respawn and a rematch all start clean', () => {
    const m = match();
    const [a, b] = m.members;
    const flip = () => {
      m.hold.set(a, 0); m.run(15);
      m.hold.set(a, Q); m.run(12);
      m.hold.set(a, 0); m.run(1);
      m.hold.set(a, RIGHT); m.run(4);
      expect(m.kart(a).kart.flip).toBe(4);
    };
    const clean = { flip: 0, flipTime: 0 };
    flip();
    hurt(m.room.world!, m.kart(a), b.fighter, 'rocket', 200, 0, 0);
    m.run(1);
    expect(m.kart(a)).toMatchObject({ alive: false, kart: clean });
    m.run(ticks(COMBAT.respawnDelay));
    m.hold.set(a, FIRE_BIT); m.run(1);
    expect(m.kart(a)).toMatchObject({ alive: true, kart: { ...clean, y: 0, vy: 0, air: 0, airActions: 1, jumpWait: 0 } });
    flip();
    m.start();
    expect(m.kart(a).kart).toMatchObject({ ...clean, y: 0, vy: 0, air: 0, airActions: 1 });
  });
});

describe('two real pages', () => {
  let server: Awaited<ReturnType<typeof startServer>>;
  const stops: (() => void)[] = [];
  beforeAll(async () => { server = await startServer(); });
  afterAll(async () => { stops.forEach((s) => s()); await server.stop(); });

  it.each([[0, 0], [100, 15], [200, 0]])('jump, flip and land the same on both at %i ms round trip', async (rtt, jitter) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, jitter) : null;
    if (line) stops.push(line.stop);
    const [a, b] = [0, 0].map(() => { const p = new Player(line?.port ?? server.port); stops.push(() => p.stop()); return p; });
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('start');
    await until('go', () => a.world.tick > GO_TICK && b.world.tick > GO_TICK);
    for (const [p, z] of [[a, 34], [b, -34]] as const) a.socket.emit('dev', { do: 'place', member: p.welcome.you, x: -20, z, yaw: Math.PI / 2 });
    await until('in place', () => [a, b].every((p) => Math.abs(p.other(a.me.id).kart.x + 20) < 0.5 && Math.abs(p.other(b.me.id).kart.x + 20) < 0.5));
    await wait(rtt + 600);
    for (const p of [a, b]) p.events.length = 0;
    const { resyncs } = a.predictor.stats;
    const from = a.world.tick + 10;
    a.drive = (tick) => {
      const t = tick - from;
      return { throttle: t >= 0 && t < 60, jump: (t >= 60 && t < 66) || (t >= 78 && t < 84) || (t >= 90 && t < 96), steer: t >= 76 && t < 84 ? -1 : 0 };
    };
    let high = 0;
    b.onFrame = () => { high = Math.max(high, b.other(a.me.id).kart.y); };
    await until('landed on both', () => [a, b].every((p) => leaps(p.events, a.me.id).includes('land')));
    await wait(rtt + 700);
    for (const p of [a, b]) {
      expect(leaps(p.events, a.me.id)).toEqual(['jump', 'left', 'land']);
      expect(p.other(a.me.id).kart).toMatchObject({ y: 0, air: 0 });
    }
    expect(high).toBeGreaterThan(1.2);
    expect(a.predictor.stats.resyncs).toBe(resyncs);
    for (const axis of ['x', 'z'] as const) expect(b.other(a.me.id).kart[axis]).toBeCloseTo(a.me.kart[axis], 0);
    for (const p of [a, b]) p.stop();
  });
});
