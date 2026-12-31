import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Predictor } from '../../src/client/net/predictor';
import { Room, type Member } from '../../src/server/room';
import { hurt } from '../../src/shared/combat/damage';
import { NO_COMBAT_INPUT } from '../../src/shared/combat/world';
import type { CombatInput, Fighter } from '../../src/shared/combat/types';
import { COMBAT, ticks } from '../../src/shared/combat/config';
import { PROTOCOL } from '../../src/shared/net/config';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import type { ServerToClient } from '../../src/shared/net/protocol';
import { FIRE_BIT, GO_TICK, packInput } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const BOOSTING = packInput({ ...NO_COMBAT_INPUT, throttle: true, boost: true });
const DRIVING = packInput({ ...NO_COMBAT_INPUT, throttle: true });
const TICK = 1000 / 60;

/** A room driven by hand. Each seat holds its own controls, sent a tick ahead like a real page. */
function match(names: string[], seconds = 300) {
  const room = new Room('TEST', true);
  const snapshots: Parameters<ServerToClient['s']>[] = [];
  const link = (i: number) => ({ emit: (e: string, ...args: unknown[]) => { if (i === 0 && e === 's') snapshots.push(args as never); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i)));
  const hold = new Map<Member, number>();
  let now = 1000;
  room.command({ do: 'seconds', seconds });
  room.start(now);
  const run = (ticks: number) => {
    for (let t = 0; t < ticks; t++) {
      for (const [m, b] of hold) if (m.link && room.world) room.input(m, room.match, room.world.tick + 1, [b]);
      room.advance(now += TICK);
    }
  };
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  /** Room to drive straight for a few seconds. Starts are shuffled, so anyone waiting on that road is moved off it. */
  const place = (m: Member, z = 34) => {
    members.forEach((o, i) => { if (o !== m && Math.abs(kart(o).kart.z - z) < 3) room.command({ do: 'place', member: o.id, x: 40 - 4 * i, z: -34, yaw: 0 }); });
    room.command({ do: 'place', member: m.id, x: -40, z, yaw: Math.PI / 2 });
  };
  return { room, members, hold, run, kart, place, snapshots, link, drop: (m: Member) => room.drop(m, now), start: () => room.start(now) };
}

describe('the server keeps the tank', () => {
  it('burns nothing in the countdown, then exactly what was held', () => {
    const { members: [a, b], hold, run, kart, place, room } = match(['Asha', 'Ravi']);
    hold.set(a, BOOSTING);
    run(GO_TICK);
    expect(room.world!.tick).toBe(GO_TICK);
    expect(kart(a).kart).toMatchObject({ fuel: 100, boosting: 0 });
    place(a);
    run(60);
    expect(kart(a).kart.fuel).toBeCloseTo(75, 5);
    expect(kart(b).kart.fuel).toBe(100);
    hold.set(a, DRIVING);
    run(1);
    expect(kart(a).kart.boosting).toBe(0);
  });

  it.each([1, 4.2])('a dropped line lets go, and coming back after %s s refills nothing', (gone) => {
    const { room, members: [a], hold, run, kart, place, drop, link } = match(['Asha', 'Ravi', 'Meera']);
    run(GO_TICK);
    place(a);
    hold.set(a, BOOSTING);
    run(90);
    const { fuel } = kart(a).kart;
    expect(fuel).toBeCloseTo(62.5, 5);
    drop(a);
    run(1);
    expect(kart(a).kart).toMatchObject({ boosting: 0 });
    run(Math.round(gone * 60));
    expect(kart(a).away).toBe(gone > 3);
    // Rolling to a stop can win back a fraction, never more than the usual trickle.
    const left = kart(a).kart.fuel;
    expect(left - fuel).toBeLessThan(5);
    hold.set(a, 0);
    room.resume(a, link(0));
    run(30);
    expect(kart(a).kart).toMatchObject({ fuel: left, boosting: 0 });
  });

  it('refreshing again and again never fills it', () => {
    const { room, members: [a], hold, run, kart, place, drop, link } = match(['Asha', 'Ravi', 'Meera']);
    run(GO_TICK);
    place(a);
    kart(a).kart.fuel = 10;
    hold.set(a, 0);
    for (let i = 0; i < 4; i++) {
      drop(a);
      run(252);
      room.resume(a, link(0));
      run(6);
    }
    expect(kart(a).kart.fuel).toBe(10);
  });

  it('a knockout and a rematch give a full tank and no thrust', () => {
    const { room, members: [a, b], hold, run, kart, place, start } = match(['Asha', 'Ravi']);
    run(GO_TICK);
    place(a);
    hold.set(a, BOOSTING);
    run(60);
    hurt(room.world!, kart(a), b.fighter, 'rocket', 100, 0, 0);
    run(1);
    expect(kart(a)).toMatchObject({ alive: false, kart: { boosting: 0 } });
    run(ticks(COMBAT.respawnDelay));
    hold.set(a, BOOSTING | FIRE_BIT);
    run(1);
    expect(kart(a)).toMatchObject({ alive: true, kart: { fuel: 100, boosting: 0 } });
    hold.set(a, 0);
    run(2);
    hold.set(a, BOOSTING);
    run(10);
    expect(kart(a).kart.boosting).toBe(1);
    start();
    run(GO_TICK);
    expect(kart(a).kart).toMatchObject({ fuel: 100, boosting: 0 });
  });
});

describe('prediction', () => {
  it('replaying the same controls over many snapshots spends the fuel once', () => {
    const { room, members: [a], run, kart, place, snapshots } = match(['Asha', 'Ravi']);
    run(GO_TICK);
    place(a);
    run(2);
    const p = new Predictor();
    p.begin(a.fighter);
    const see = () => { for (const [, waiting, missed, data, first, events] of snapshots.splice(0)) p.receive(data, waiting, missed, first, events, 100, 0); };
    snapshots.splice(0, snapshots.length - 1);
    see();
    const ahead = p.world.tick - room.world!.tick;
    expect(ahead).toBeGreaterThan(4);
    // Long enough for the clocks to line up before the first press.
    const from = p.world.tick + 41;
    let last = 100;
    for (let t = -40; t < 120; t++) {
      const bits = t < 0 ? 0 : t < 90 ? BOOSTING : DRIVING;
      p.tick(bits, t * TICK);
      const out = p.collect(true)!;
      room.input(a, room.match, out.first, out.bits);
      run(1);
      see();
      // Replays reach the same tank as the first guess did, and it never goes up.
      const fired = Math.max(0, Math.min(90, p.world.tick - from + 1));
      expect(p.me.kart.fuel).toBeCloseTo(100 - fired * 25 / 60, 2);
      expect(p.me.kart.fuel).toBeLessThanOrEqual(last + 1e-3);
      last = p.me.kart.fuel;
    }
    expect(p.stats).toMatchObject({ corrections: 0, resyncs: 0 });
    // Let the server use up the rest. That outruns this page's clock, which nothing is ticking any more.
    run(ahead + 2);
    see();
    expect(kart(a).kart.fuel).toBeCloseTo(62.5, 5);
    expect(p.me.kart.fuel).toBeCloseTo(62.5, 3);
  });
});

describe('a late snapshot', () => {
  it('does not chop a rival\'s boost into several, and the next one ends it', () => {
    const { members: [me, rival], hold, run, place, snapshots } = match(['Asha', 'Ravi']);
    run(GO_TICK);
    place(me, 20);
    place(rival);
    hold.set(rival, BOOSTING);
    run(20);
    const p = new Predictor();
    p.begin(me.fighter);
    const see = () => { for (const [, waiting, missed, data, first, events] of snapshots.splice(0)) p.receive(data, waiting, missed, first, events, 100, 0); };
    see();
    const theirs = p.world.fighters.find((f) => f.id === rival.fighter)!;
    expect(p.firing(theirs)).toBe(true);
    // Half a second of silence: past the point where the guess lets go of their keys.
    let guessedOff = false;
    for (let t = 0; t < 30; t++) {
      p.tick(0, t * TICK);
      guessedOff ||= !theirs.kart.boosting;
      expect(p.firing(theirs)).toBe(true);
    }
    expect(guessedOff).toBe(true);
    hold.set(rival, DRIVING);
    run(4);
    see();
    expect(p.firing(theirs)).toBe(false);
    p.begin(me.fighter);
    expect(p.firing(theirs)).toBe(false);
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
  const player = (port = server.port) => { const p = new Player(port); stops.push(() => p.stop()); return p; };

  it.each([[0, 0, 0], [50, 0, 0], [100, 20, 0.02], [200, 0, 0]])('both screens agree on a boost at %i ms round trip, %i ms jitter, %d resends', async (rtt, jitter, loss) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, jitter, loss) : null;
    if (line) stops.push(line.stop);
    const [a, b] = [player(line?.port), player(line?.port)];
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('start');
    await until('go', () => a.world.tick > GO_TICK && b.world.tick > GO_TICK);
    a.socket.emit('dev', { do: 'place', member: a.welcome.you, x: -40, z: 34, yaw: Math.PI / 2 });
    // Starts are shuffled, and one of them is on this road.
    a.socket.emit('dev', { do: 'place', member: b.welcome.you, x: 40, z: -34, yaw: 0 });
    await until('in place', () => [a, b].every((p) => Math.abs(p.other(a.me.id).kart.x + 40) < 0.5 && Math.abs(p.other(b.me.id).kart.x - 40) < 0.5));
    await wait(rtt + 100);
    let [seen, top] = [0, 0];
    b.onFrame = () => {
      const { kart } = b.other(a.me.id);
      seen += kart.boosting;
      top = Math.max(top, Math.hypot(kart.vx, kart.vz));
    };
    const from = a.world.tick;
    a.drive = (t): Partial<CombatInput> => ({ throttle: t < from + 110, boost: t < from + 90 });
    await until('boost over on both screens', () => a.world.tick > from + 100 && seen > 0 && !b.other(a.me.id).kart.boosting && !a.me.kart.boosting);
    await wait(rtt + 300);
    // More than a kart can do without it.
    expect(top).toBeGreaterThan(22.5);
    const [mine, theirs] = [a.me.kart.fuel, b.other(a.me.id).kart.fuel];
    expect(theirs).toBeCloseTo(mine, 2);
    // A lossy line may let a tick or two of controls repeat at the server. The clock may also skip a few.
    expect(Math.abs(mine - 62.5)).toBeLessThan(loss ? 6 : 1.5);
    expect(b.me.kart.fuel).toBe(100);
    for (const p of [a, b]) p.stop();
  });

  it('asks a page from another version to reload, in words it knows', async () => {
    const p = player();
    const host = player();
    await host.create('Asha');
    const { code } = host.room;
    const ask = (event: string, o: object) => (p.socket as unknown as { emitWithAck(e: string, o: object): Promise<unknown> }).emitWithAck(event, o);
    const seat = { code, token: host.welcome.token, name: 'Ravi', look: DEFAULT_LOOK };
    for (const event of ['create', 'join', 'resume']) {
      expect(await ask(event, { ...seat, protocol: PROTOCOL + 1 })).toEqual({ ok: false, error: 'outdated' });
      expect(await ask(event, seat)).toEqual({ ok: false, error: 'unreachable' });
    }
    expect(host.room.members).toHaveLength(1);
  });
});
