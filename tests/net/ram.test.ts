import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Predictor } from '../../src/client/net/predictor';
import { Room, type Member } from '../../src/server/room';
import { hurt } from '../../src/shared/combat/damage';
import type { CombatEvent, Fighter } from '../../src/shared/combat/types';
import { createWorld, NO_COMBAT_INPUT } from '../../src/shared/combat/world';
import { findMap } from '../../src/shared/maps';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import type { ServerToClient } from '../../src/shared/net/protocol';
import { COMBAT, ticks } from '../../src/shared/combat/config';
import { FIRE_BIT, GO_TICK, packInput } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const GO = packInput({ ...NO_COMBAT_INPUT, throttle: true });
const HELD = packInput({ ...NO_COMBAT_INPUT, throttle: true, boost: true });
const TICK = 1000 / 60;
const BAY = 'bellshot-bay';
type Snapshot = Parameters<ServerToClient['s']>;
const of = (events: CombatEvent[], type: CombatEvent['type']) => events.filter((e) => e.type === type);

/** A room driven by hand, on the open sand of Bellshot Bay. */
function match() {
  const names = ['Asha', 'Ravi', 'Meera'];
  const room = new Room('TEST', true);
  const sent: Snapshot[][] = names.map(() => []);
  const link = (i: number) => ({ emit: (e: string, ...args: unknown[]) => { if (e === 's') sent[i].push(args as never); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i)));
  room.setMap(members[0], BAY);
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
  const place = (m: Member, x: number, yaw = Math.PI / 2, z = -38) => room.command({ do: 'place', member: m.id, x, z, yaw });
  run(GO_TICK);
  place(members[2], 0, 0, 40);
  return { room, members, hold, run, kart, place, sent, events, link, drop: (m: Member) => room.drop(m, now), start: () => { room.start(now); run(GO_TICK); } };
}

it('a snapshot carries heat, lockout, the shove and who may not ram whom yet', () => {
  const m = match();
  const world = createWorld(findMap(BAY), 3);
  world.fighters = structuredClone(m.room.world!.fighters);
  Object.assign(world.fighters[0].kart, { heat: 62.5, overheat: 299, reserve: 0, shoved: 36, boosting: 3 });
  world.rams = [{ a: 1, b: 3, wait: 36 }];
  const copy = createWorld(findMap(BAY), 9);
  copy.rams = [{ a: 7, b: 8, wait: 1 }];
  copy.rewards = [{ fighter: 1, reason: 'ko' }];
  decodeWorld(encodeWorld(world, new Map()), copy, new Map());
  expect(copy.fighters.map((f) => f.kart)).toMatchObject([{ heat: 62.5, overheat: 299, reserve: 0, shoved: 36, boosting: 3 }, { heat: 0, overheat: 0, reserve: 1, shoved: 0 }, {}]);
  expect(copy.rams).toEqual(world.rams);
  expect(copy.rewards).toEqual([]);
});

describe('coming back', () => {
  it.each([60, 252])('after %i ticks keeps the fuel, and heat and lockout as if they had stayed', (gone) => {
    for (const dropped of [true, false]) {
      const m = match();
      const [a] = m.members;
      m.place(a, -30);
      Object.assign(m.kart(a).kart, { fuel: 12, heat: 100, overheat: 300, reserve: 0 });
      m.hold.set(a, 0);
      if (dropped) m.drop(a);
      m.run(gone);
      expect(m.kart(a).away).toBe(dropped && gone > 180);
      if (dropped) m.room.resume(a, m.link(0));
      m.run(1);
      const { kart } = m.kart(a);
      expect(kart).toMatchObject({ fuel: 12, reserve: 0 });
      expect(kart.overheat).toBe(299 - gone);
      expect(kart.heat).toBeCloseTo(100 - (gone + 1) / 3, 4);
    }
  });

  it('refreshing in the middle of emergency thrust ends it, and does not give another', () => {
    const m = match();
    const [a] = m.members;
    m.place(a, -40);
    Object.assign(m.kart(a).kart, { vx: 22, fuel: 1 });
    m.hold.set(a, HELD);
    m.run(20);
    expect(m.kart(a).kart.boosting).toBe(3);
    m.drop(a);
    m.run(2);
    m.room.resume(a, m.link(0));
    m.run(10);
    expect(m.kart(a).kart).toMatchObject({ boosting: 0, reserve: 0 });
    expect(m.kart(a).kart.heat).toBeGreaterThan(0);
  });

  it('a knockout or a rematch starts cold', () => {
    const m = match();
    const [a, b] = m.members;
    const hot = () => Object.assign(m.kart(a).kart, { heat: 80, overheat: 290, reserve: 0 });
    hot();
    hurt(m.room.world!, m.kart(a), b.fighter, 'rocket', 100, 0, 0);
    m.run(1 + ticks(COMBAT.respawnDelay));
    m.hold.set(a, FIRE_BIT);
    m.run(1);
    expect(m.kart(a)).toMatchObject({ alive: true, kart: { heat: 0, overheat: 0, reserve: 1 } });
    hot();
    m.room.world!.rams.push({ a: 1, b: 2, wait: 30 });
    m.start();
    expect(m.kart(a).kart).toMatchObject({ heat: 0, overheat: 0, reserve: 1 });
    expect(m.room.world!.rams).toEqual([]);
  });
});

/** A page of its own, ahead of the server, fed by hand. Snapshots arrive in clumps, so each replays a different stretch. */
function page(m: ReturnType<typeof match>, who: Member, seat: number) {
  const p = new Predictor();
  p.begin(who.fighter, findMap(BAY));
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

describe('prediction', () => {
  it('a ram shows at once, once, and pays once through every replay', () => {
    const m = match();
    const [a, b] = m.members;
    m.run(2);
    const { p, seen, step } = page(m, a, 0);
    for (let t = 0; t < 40; t++) step(0);
    m.place(a, -30);
    m.place(b, -10, 0);
    for (let t = 0; t < 20; t++) step(0);
    m.kart(a).kart.fuel = 60;
    for (let t = 0; t < 10; t++) step(0);
    p.stats.largest = 0;
    let [guessed, told] = [0, 0];
    for (let t = 0; t < 150; t++) {
      step(t < 100 ? HELD : GO, t % 5 === 0);
      if (!guessed && of(seen, 'ram').length) guessed = p.world.tick;
      if (!told && of(m.events, 'ram').length) told = m.room.world!.tick;
      expect(p.me.kart.fuel).toBeLessThanOrEqual(75);
    }
    expect(guessed).toBeGreaterThan(0);
    for (const events of [seen, m.events]) {
      expect(of(events, 'ram')).toMatchObject([{ attacker: a.fighter, target: b.fighter, side: 'side', mutual: false }]);
      expect(of(events, 'boostReward')).toMatchObject([{ fighter: a.fighter, reason: 'ram', fuel: expect.closeTo(15, 6) }]);
    }
    expect(p.stats.largest).toBeLessThan(0.5);
    expect(p.me.kart.fuel).toBeCloseTo(m.kart(a).kart.fuel, 1);
  });

  it('the one who is hit sees the ram once, and is thrown without a jump', () => {
    const m = match();
    const [a, b] = m.members;
    m.run(2);
    const { p, seen, step } = page(m, b, 1);
    for (let t = 0; t < 40; t++) step(0);
    m.place(a, -30);
    m.place(b, -10, 0);
    for (let t = 0; t < 20; t++) step(0);
    p.stats.largest = 0;
    m.hold.set(a, HELD);
    for (let t = 0; t < 150; t++) step(0);
    expect(of(seen, 'ram')).toMatchObject([{ attacker: a.fighter, target: b.fighter }]);
    expect(p.stats.largest).toBeLessThan(1);
    expect(Math.abs(p.me.kart.x - m.kart(b).kart.x)).toBeLessThan(0.5);
  });

  it('a knockout pays once, and refreshing the page does not pay or show it again', () => {
    const m = match();
    const [a, b] = m.members;
    m.kart(a).kart.fuel = 40;
    m.run(2);
    const first = page(m, a, 0);
    for (let t = 0; t < 30; t++) first.step(0);
    hurt(m.room.world!, m.kart(b), a.fighter, 'rocket', 100, 0, 0);
    for (let t = 0; t < 40; t++) first.step(0, t % 6 === 0);
    expect(of(first.seen, 'boostReward')).toMatchObject([{ fighter: a.fighter, reason: 'ko', fuel: 30 }]);
    expect(first.p.me.kart.fuel).toBeCloseTo(70, 3);
    m.drop(a);
    m.run(5);
    m.room.resume(a, m.link(0));
    m.run(4);
    const second = page(m, a, 0);
    for (let t = 0; t < 40; t++) second.step(0);
    expect(of(second.seen, 'boostReward')).toEqual([]);
    expect(m.kart(a).kart.fuel).toBeCloseTo(70, 5);
  });

  it('emergency thrust and lockout run the same on both sides, without a correction', () => {
    const m = match();
    const [a] = m.members;
    m.place(a, -40);
    m.run(2);
    const { p, step } = page(m, a, 0);
    for (let t = 0; t < 40; t++) step(0);
    m.place(a, -40);
    m.kart(a).kart.fuel = 5;
    for (let t = 0; t < 20; t++) step(0);
    const { corrections } = p.stats;
    let over = 0;
    for (let t = 0; t < 180; t++) {
      step(HELD, t % 7 === 0);
      over += Number(p.me.kart.boosting === 3);
    }
    expect(over).toBe(120);
    expect(p.stats.corrections).toBe(corrections);
    expect(p.me.kart).toMatchObject({ boosting: 0, reserve: 0 });
    expect(m.kart(a).kart.overheat - p.me.kart.overheat).toBe(p.world.tick - m.room.world!.tick);
  });

  it('a late snapshot does not change what is shown of a rival\'s heat', () => {
    const m = match();
    const [me, rival] = m.members;
    Object.assign(m.kart(rival).kart, { heat: 70, overheat: 200 });
    m.run(2);
    const { p } = page(m, me, 0);
    const theirs = p.world.fighters.find((f) => f.id === rival.fighter)!;
    const { heat, overheat } = p.shown(theirs);
    for (let t = 0; t < 30; t++) p.tick(0, t * TICK);
    expect(p.shown(theirs)).toMatchObject({ heat, overheat });
  });
});

describe('over real sockets', { timeout: 30_000 }, () => {
  let server: Awaited<ReturnType<typeof startServer>>;
  const stops: (() => void)[] = [];
  beforeAll(async () => { server = await startServer(); });
  afterAll(async () => {
    for (const stop of stops) stop();
    await server.stop();
  });

  it.each([[0], [100]])('both screens show one ram and one reward at %i ms round trip', async (rtt) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, 0, 0) : null;
    if (line) stops.push(line.stop);
    const [a, b] = [0, 0].map(() => { const p = new Player(line?.port ?? server.port); stops.push(() => p.stop()); return p; });
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('map', BAY);
    await until('the bay', () => a.room.map === BAY && b.room.map === BAY);
    a.socket.emit('start');
    await until('go', () => a.world.tick > GO_TICK && b.world.tick > GO_TICK);
    const put = (p: Player, x: number, yaw: number) => a.socket.emit('dev', { do: 'place', member: p.welcome.you, x, z: -38, yaw });
    put(a, -30, Math.PI / 2);
    put(b, -8, 0);
    await until('in place', () => [a, b].every((p) => Math.abs(p.other(a.me.id).kart.x + 30) < 0.5 && Math.abs(p.other(b.me.id).kart.x + 8) < 0.5));
    await wait(rtt + 200);
    for (const p of [a, b]) p.events.length = 0;
    a.drive = () => ({ throttle: !of(a.events, 'ram').length, boost: !of(a.events, 'ram').length });
    await until('the reward on both screens', () => [a, b].every((p) => of(p.events, 'boostReward').length));
    await wait(rtt + 700);
    for (const p of [a, b]) {
      expect(of(p.events, 'ram')).toMatchObject([{ attacker: a.me.id, target: b.me.id }]);
      expect(of(p.events, 'boostReward')).toMatchObject([{ fighter: a.me.id, reason: 'ram' }]);
      expect(p.other(b.me.id).kart.x).toBeCloseTo(b.me.kart.x, 0);
    }
    for (const p of [a, b]) p.stop();
  });
});
