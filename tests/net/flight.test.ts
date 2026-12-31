import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COMBAT, ticks } from '../../src/shared/combat/config';
import { Predictor } from '../../src/client/net/predictor';
import { Room, type Member } from '../../src/server/room';
import { hurt } from '../../src/shared/combat/damage';
import type { CombatEvent, CombatInput, Fighter } from '../../src/shared/combat/types';
import { createWorld, NO_COMBAT_INPUT } from '../../src/shared/combat/world';
import { AIR_THRUST, AT_REST } from '../../src/shared/flight';
import { findMap } from '../../src/shared/maps';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import type { ServerToClient } from '../../src/shared/net/protocol';
import { FIRE_BIT, GO_TICK, packInput } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const keys = (o: Partial<CombatInput>) => packInput({ ...NO_COMBAT_INPUT, ...o });
const TICK = 1000 / 60;
type Snapshot = Parameters<ServerToClient['s']>;

/** A room driven by hand, in the open lane of Depot 07. */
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
  run(GO_TICK);
  members.forEach((m, i) => room.command({ do: 'place', member: m.id, x: -20, z: i ? -34 : 34, yaw: Math.PI / 2 }));
  // Keys nobody is holding, rather than keys that were taken away.
  for (const a of members) hold.set(a, 0);
  events.length = 0;
  return { room, members, hold, run, kart, sent, events, link, drop: (m: Member) => room.drop(m, now), start: () => { room.start(now); run(GO_TICK); } };
}
function page(m: ReturnType<typeof match>, who: Member, seat: number) {
  const p = new Predictor();
  p.begin(who.fighter, findMap('depot-07'));
  const seen: CombatEvent[] = [];
  let t = 0;
  const see = () => { for (const [, waiting, missed, data, first, events] of m.sent[seat].splice(0)) p.receive(data, waiting, missed, first, events, 100, t * TICK); };
  m.sent[seat].splice(0, m.sent[seat].length - 1);
  see();
  // From here on the page sends its own.
  m.hold.delete(who);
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
const Q = keys({ jump: true });
/** Off the ground and nose up with E held, then part of a roll by hand, and a whole one with Q. */
const flight = (t: number): number => {
  if (t < 4) return Q;
  if (t < 18) return keys({ brake: true, boost: true });
  if (t < 26) return keys({ boost: true });
  if (t < 38) return keys({ handbrake: true, steer: 1, boost: t % 10 < 4 });
  if (t < 44) return keys({ jump: true, steer: 1, boost: true });
  return 0;
};
/** Puts a kart in the air by hand. */
const lift = (m: ReturnType<typeof match>, a: Member) => {
  m.hold.set(a, Q); m.run(4);
  m.hold.set(a, keys({ brake: true, boost: true })); m.run(14);
};

describe('what is sent', () => {
  it('carries a whole flight, and nothing extra for a kart on the ground', () => {
    const m = match();
    const [a, b] = m.members;
    m.run(2);
    const parked = encodeWorld(m.room.world!, new Map()).byteLength;
    lift(m, a);
    m.hold.set(a, keys({ steer: 1, handbrake: true, boost: true }));
    m.run(8);
    m.kart(b).kart.autoLevel = 0;
    const world = m.room.world!;
    const data = encodeWorld(world, new Map());
    expect(data.byteLength - parked).toBe(38);
    const copy = createWorld(findMap('depot-07'));
    decodeWorld(data, copy, new Map());
    const [from, to] = [m.kart(a).kart, copy.fighters.find((f) => f.id === a.fighter)!.kart];
    expect(from.boosting).toBe(AIR_THRUST);
    expect(from.roll).toBeGreaterThan(0.1);
    for (const key of Object.keys(AT_REST) as (keyof typeof AT_REST)[]) expect(to[key], key).toBeCloseTo(from[key], 4);
    expect(copy.fighters.find((f) => f.id === b.fighter)!.kart).toMatchObject({ ...AT_REST, autoLevel: 0 });
    // A page that still thinks a kart is flying puts it level.
    Object.assign(copy.fighters.find((f) => f.id === b.fighter)!.kart, { pitch: 1, airThrust: 0.2, rolls: 1 });
    decodeWorld(data, copy, new Map());
    expect(copy.fighters.find((f) => f.id === b.fighter)!.kart).toMatchObject(AT_REST);
  });
});

describe('prediction', () => {
  it('agrees with the server all the way, and shows a stunt once however often it is replayed', () => {
    const m = match();
    const [a] = m.members;
    m.run(2);
    const { p, seen, step } = page(m, a, 0);
    for (let t = 0; t < 60; t++) step(keys({ throttle: true }));
    m.room.command({ do: 'place', member: a.id, x: -20, z: 34, yaw: Math.PI / 2 });
    for (let t = 0; t < 60; t++) step(keys({ throttle: true }));
    m.kart(a).kart.fuel = 60;
    for (let t = 0; t < 4; t++) step(0);
    const { corrections, resyncs } = p.stats;
    m.events.length = seen.length = 0;
    let thrust = 0;
    for (let t = 0; t < 220; t++) {
      step(flight(t), t % 7 === 0);
      thrust += Number(p.me.kart.boosting === AIR_THRUST);
    }
    for (let t = 0; t < 10; t++) step(0);
    expect(thrust).toBeGreaterThan(20);
    const stunts = (l: CombatEvent[]) => l.flatMap((e) => (e.type === 'stunt' ? [[e.trick, Math.round(e.fuel)]] : []));
    expect(stunts(m.events)).toHaveLength(1);
    expect(stunts(seen)).toEqual(stunts(m.events));
    expect([p.stats.corrections, p.stats.resyncs]).toEqual([corrections, resyncs]);
    expect(p.me.kart.fuel).toBeCloseTo(m.kart(a).kart.fuel, 0);
    expect(p.me.kart).toMatchObject({ ...AT_REST, air: 0 });
  });

  it('a wrong guess about the attitude becomes an offset that fades', () => {
    const m = match();
    const [a] = m.members;
    m.run(2);
    const { p, step } = page(m, a, 0);
    for (let t = 0; t < 12; t++) step(t < 4 ? Q : 0);
    m.kart(a).kart.pitch += 0.5;
    const shown = () => p.me.kart.pitch + (p.offsets.get(a.fighter)?.pitch ?? 0);
    const before = shown();
    step(0); step(0);
    expect(p.me.kart.pitch).toBeGreaterThan(0.2);
    expect(Math.abs(shown() - before)).toBeLessThan(0.1);
    for (let i = 0; i < 60; i++) p.smooth(1 / 60);
    expect(p.offsets.get(a.fighter)?.pitch ?? 0).toBeCloseTo(0, 3);
  });
});

describe('comings and goings', () => {
  it('losing the line lets go of E, and a return gives back neither thrust nor a trick', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [a] = m.members;
    lift(m, a);
    const left = m.kart(a).kart.airThrust;
    expect(left).toBeLessThan(0.95);
    m.drop(a);
    m.run(1);
    expect(m.kart(a).kart).toMatchObject({ boosting: 0, air: 1, airThrust: left });
    // Kept up in the air until it is taken off the track.
    Object.assign(m.kart(a).kart, { rolls: 1 });
    for (let t = 0; t < 200 && !m.kart(a).away; t++) { Object.assign(m.kart(a).kart, { y: 4, vy: 0 }); m.run(1); }
    expect(m.kart(a)).toMatchObject({ away: true, kart: { air: 1, spoilt: 1 } });
    m.hold.set(a, 0);
    m.room.resume(a, m.link(0));
    m.events.length = 0;
    m.run(1);
    expect(m.kart(a)).toMatchObject({ alive: true, kart: { airThrust: left } });
    m.run(80);
    expect(m.kart(a).kart).toMatchObject({ ...AT_REST, air: 0, y: 0 });
    expect(m.events.some((e) => e.type === 'stunt')).toBe(false);
  });

  it('someone who joins sees a rival in the middle of a flight', () => {
    const m = match();
    const [a] = m.members;
    lift(m, a);
    const c = m.room.join('Meera', DEFAULT_LOOK, m.link(2));
    m.run(2);
    const rival = page(m, c, 2).p.world.fighters.find((f) => f.id === a.fighter)!;
    expect(rival.kart).toMatchObject({ air: 1, boosting: AIR_THRUST });
    expect(rival.kart.pitch).toBeGreaterThan(0.3);
    expect(rival.kart.airThrust).toBeLessThan(0.95);
  });

  it('a knockout, the respawn and a rematch start clean, and keep manual control', () => {
    const m = match();
    const [a, b] = m.members;
    m.room.setAutoLevel(a, false);
    lift(m, a);
    hurt(m.room.world!, m.kart(a), b.fighter, 'rocket', 200, 0, 0);
    m.run(1);
    expect(m.kart(a)).toMatchObject({ alive: false, kart: { ...AT_REST, boosting: 0 } });
    m.run(ticks(COMBAT.respawnDelay));
    m.hold.set(a, m.hold.get(a)! | FIRE_BIT); m.run(1);
    // E was held all along, and takes a fresh press.
    expect(m.kart(a)).toMatchObject({ alive: true, kart: { ...AT_REST, air: 0, boosting: 0, autoLevel: 0, fuel: 100 } });
    m.start();
    expect(m.kart(a).kart.autoLevel).toBe(0);
    expect(m.kart(b).kart.autoLevel).toBe(1);
  });
});

describe('the Build 05.5 limits online', () => {
  const stunts = (l: CombatEvent[]) => l.flatMap((e) => (e.type === 'stunt' ? [e] : []));
  /** Comes down on the next tick with a clean roll behind it. */
  const drop = (f: Fighter) => Object.assign(f.kart, { air: 1, y: 0.01, vy: -3, airTime: 60, fromX: f.kart.x - 10, fromZ: f.kart.z, rolls: 1, fuel: 0 });

  it('thrust comes back on the page as it does on the server, without a correction, and carries over', () => {
    const m = match();
    const [a, b] = m.members;
    m.run(2);
    const { p, step } = page(m, a, 0);
    for (let t = 0; t < 30; t++) step(0);
    const { corrections } = p.stats;
    for (let t = 0; t < 40; t++) step(t < 4 ? Q : keys({ boost: true }), t % 5 === 0);
    while (m.kart(a).kart.air || p.me.kart.air) step(0, false);
    const low = p.me.kart.airThrust;
    expect(low).toBeLessThan(0.9);
    const seen: number[] = [];
    for (let t = 0; t < 100; t++) {
      step(0, t % 7 === 0);
      seen.push(p.me.kart.airThrust);
      // The page runs a few ticks ahead of the server.
      expect(p.me.kart.airThrust - m.kart(a).kart.airThrust).toBeGreaterThanOrEqual(-1e-6);
      expect(p.me.kart.airThrust - m.kart(a).kart.airThrust).toBeLessThan(12 / 90);
    }
    expect(seen.every((v, i) => !i || v >= seen[i - 1] - 1e-6)).toBe(true);
    expect(seen.at(-1)).toBe(1);
    expect(p.stats.corrections).toBe(corrections);
    // Someone who joins while a kart is on the ground sees how much it has.
    m.kart(b).kart.airThrust = 0.2;
    const c = m.room.join('Meera', DEFAULT_LOOK, m.link(2));
    m.run(2);
    const rival = page(m, c, 2).p.world.fighters.find((f) => f.id === b.fighter)!;
    expect(rival.kart.air).toBe(0);
    expect(rival.kart.airThrust).toBeGreaterThan(0.2);
    expect(rival.kart.airThrust).toBeLessThan(0.45);
  });

  it('a lost connection gives back neither the repeat, the limit nor the thrust', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [a] = m.members;
    m.run(2);
    for (let i = 0; i < 2; i++) { drop(m.kart(a)); m.run(1); }
    expect(stunts(m.events).map((e) => [e.fuel, e.share, e.capped])).toEqual([[15, 1, false], [7.5, 0.5, false]]);
    m.events.length = 0;
    m.kart(a).kart.airThrust = 0;
    m.drop(a);
    m.run(20);
    m.room.resume(a, m.link(0));
    m.hold.set(a, 0);
    expect(m.kart(a).kart.airThrust).toBeCloseTo(20 / 90, 5);
    drop(m.kart(a)); m.run(1);
    // 2.5 is all that is left of 25, and a quarter of 15 is more.
    expect(stunts(m.events)).toMatchObject([{ fuel: 2.5, share: 0.25, capped: true }]);
    // Long enough to be taken off the track, with nothing coming back meanwhile.
    m.kart(a).kart.airThrust = 0;
    m.drop(a);
    m.run(200);
    const { airThrust } = m.kart(a).kart;
    m.run(100);
    expect(m.kart(a)).toMatchObject({ away: true, kart: { airThrust } });
    m.room.resume(a, m.link(0));
    m.events.length = 0;
    drop(m.kart(a)); m.run(1);
    expect(stunts(m.events)).toMatchObject([{ fuel: 0, share: 0, capped: false }]);
    // A rematch starts afresh.
    m.start();
    expect(m.kart(a)).toMatchObject({ stunts: { run: 0, paid: [] }, kart: { airThrust: 1 } });
  });

  it('what a kart was paid before stays on the server', () => {
    const m = match();
    const [a] = m.members;
    m.run(2);
    const { p, seen, step } = page(m, a, 0);
    drop(m.kart(a));
    for (let t = 0; t < 12; t++) step(0, t % 4 === 0);
    expect(stunts(seen)).toMatchObject([{ share: 1, capped: false, fuel: 15 }]);
    expect(m.kart(a).stunts).toMatchObject({ run: 1, paid: [{ fuel: 15 }] });
    expect(p.me.stunts).toMatchObject({ run: 0, paid: [] });
  });
});

describe('two real pages', () => {
  let server: Awaited<ReturnType<typeof startServer>>;
  const stops: (() => void)[] = [];
  beforeAll(async () => { server = await startServer(); });
  afterAll(async () => { stops.forEach((s) => s()); await server.stop(); });

  it.concurrent.each([[0, 0], [100, 15], [200, 0]])('fly, roll and land the same on both at %i ms round trip', async (rtt, jitter) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, jitter) : null;
    if (line) stops.push(line.stop);
    const [a, b] = [0, 0].map(() => { const p = new Player(line?.port ?? server.port); stops.push(() => p.stop()); return p; });
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('autoLevel', true);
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
      if (t < 0 || t >= 100) return {};
      return t < 40 ? { throttle: true } : t < 44 ? { jump: true } : t < 58 ? { brake: true, boost: true } : { handbrake: true, steer: 1, boost: t % 10 < 6 };
    };
    let [high, rolled, fired] = [0, 0, 0];
    b.onFrame = () => {
      const { kart } = b.other(a.me.id);
      high = Math.max(high, kart.y);
      rolled = Math.max(rolled, Math.abs(kart.roll));
      fired += Number(kart.boosting === AIR_THRUST);
    };
    const count = (p: Player, type: CombatEvent['type']) => p.events.filter((e) => e.type === type && 'fighter' in e && e.fighter === a.me.id).length;
    await until('landed on both', () => [a, b].every((p) => count(p, 'land')));
    await wait(rtt + 700);
    for (const p of [a, b]) {
      expect([count(p, 'jump'), count(p, 'land'), count(p, 'stunt')]).toEqual([1, 1, count(a, 'stunt')]);
      expect(p.other(a.me.id).kart).toMatchObject({ ...AT_REST, y: 0, air: 0 });
    }
    expect(high).toBeGreaterThan(1.6);
    expect(rolled).toBeGreaterThan(1);
    expect(fired).toBeGreaterThan(5);
    expect(a.predictor.stats.resyncs).toBe(resyncs);
    // The pilot's page runs ahead of the other, so the places only compare once the kart has rolled to a stop on both.
    await until('stopped on both', () => [a, b].every((p) => { const { vx, vz } = p.other(a.me.id).kart; return Math.hypot(vx, vz) < 0.05; }), 10_000);
    expect(b.other(a.me.id).kart.fuel).toBeCloseTo(a.me.kart.fuel, 0);
    for (const axis of ['x', 'z'] as const) expect(b.other(a.me.id).kart[axis]).toBeCloseTo(a.me.kart[axis], 0);
    for (const p of [a, b]) p.stop();
  });

  it('the server takes only a yes or a no for levelling', async () => {
    const p = new Player(server.port);
    stops.push(() => p.stop());
    await p.create('Asha');
    p.socket.emit('dev', { do: 'solo' });
    p.socket.emit('start');
    await until('playing', () => p.predictor.ready && p.me.alive);
    p.socket.emit('autoLevel', false);
    await until('manual', () => p.me.kart.autoLevel === 0);
    (p.socket as unknown as { emit(e: string, v: unknown): void }).emit('autoLevel', { on: true });
    await wait(200);
    expect(p.me.kart.autoLevel).toBe(0);
    p.stop();
  });
});
