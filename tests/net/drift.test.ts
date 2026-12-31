import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Predictor } from '../../src/client/net/predictor';
import { Room, type Member } from '../../src/server/room';
import { hurt } from '../../src/shared/combat/damage';
import type { CombatEvent, CombatInput, Fighter } from '../../src/shared/combat/types';
import { createWorld, NO_COMBAT_INPUT } from '../../src/shared/combat/world';
import { driftTier } from '../../src/shared/drift';
import { findMap, MAPS } from '../../src/shared/maps';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import type { ServerToClient } from '../../src/shared/net/protocol';
import { COMBAT, ticks } from '../../src/shared/combat/config';
import { DROPPED, FIRE_BIT, GO_TICK, INPUT_LIMIT, packInput, unpackInput } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const keys = (o: Partial<CombatInput>) => packInput({ ...NO_COMBAT_INPUT, ...o });
const GO = keys({ throttle: true });
const SLIDE = keys({ throttle: true, handbrake: true, steer: 1 });
const TICK = 1000 / 60;
type Snapshot = Parameters<ServerToClient['s']>;

/** A room driven by hand, on the open sand of Bellshot Bay. */
function match(names: string[]) {
  const room = new Room('TEST', true);
  const sent: Snapshot[][] = names.map(() => []);
  const link = (i: number) => ({ emit: (e: string, ...args: unknown[]) => { if (e === 's') sent[i].push(args as never); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i)));
  room.setMap(members[0], 'bellshot-bay');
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
  /** At speed on the wide northern beach. */
  const place = (m: Member, x = -30) => {
    room.command({ do: 'place', member: m.id, x, z: -38, yaw: Math.PI / 2 });
    kart(m).kart.vx = 20;
  };
  const slide = (m: Member, ticks: number) => {
    hold.set(m, SLIDE);
    for (let t = 0; t < 200 && kart(m).kart.drift < ticks; t++) run(1);
    expect(kart(m).kart.drift).toBe(ticks);
  };
  run(GO_TICK);
  return { room, members, hold, run, kart, place, slide, sent, events, link, drop: (m: Member) => room.drop(m, now), start: () => { room.start(now); run(GO_TICK); } };
}
const paid = (events: CombatEvent[]) => events.filter((e) => e.type === 'driftBoost');

describe('one byte of controls', () => {
  it('marks controls that were taken away, without a new bit', () => {
    expect(packInput({ ...NO_COMBAT_INPUT, throttle: true, handbrake: true, dropped: true })).toBe(DROPPED);
    expect(DROPPED).toBeLessThan(INPUT_LIMIT);
    expect(unpackInput(DROPPED)).toEqual({ ...NO_COMBAT_INPUT, dropped: true });
    for (let b = 0; b < INPUT_LIMIT; b++) if ((b & 12) !== 12) expect(unpackInput(b).dropped).toBeUndefined();
  });
});

describe('snapshots', () => {
  it('carry the drift, the free boost and every spent pad on both maps', () => {
    for (const map of MAPS) {
      const m = match(['Asha', 'Ravi']);
      const world = createWorld(map, 3);
      world.fighters = structuredClone(m.room.world!.fighters);
      Object.assign(world.fighters[0].kart, { drift: 77, driftGap: 9, burst: 0 });
      Object.assign(world.fighters[1].kart, { drift: 0, burst: 108, boosting: 2 });
      const ready = encodeWorld(world, new Map()).byteLength;
      world.pads[1].wait = 600;
      world.pads[map.pads.length - 1].wait = 1;
      const data = encodeWorld(world, new Map());
      // A pad costs nothing until it is spent.
      expect(data.byteLength).toBe(ready + 6);
      const copy = createWorld(map, 9);
      copy.pads[0].wait = 50;
      decodeWorld(data, copy, new Map());
      expect(copy.pads).toEqual(world.pads);
      expect(copy.fighters.map((f) => f.kart)).toMatchObject([{ drift: 77, driftGap: 9, burst: 0 }, { drift: 0, burst: 108, boosting: 2 }]);
    }
  });
});

describe('the server keeps the drift', () => {
  it('pays each tier once', () => {
    for (const [ticks, tier] of [[36, 1], [72, 2], [120, 3]]) {
      const { members: [a], hold, run, kart, place, slide, events } = match(['Asha', 'Ravi']);
      place(a);
      slide(a, ticks);
      hold.set(a, GO);
      run(40);
      expect(paid(events)).toEqual([{ type: 'driftBoost', fighter: a.fighter, tier }]);
      expect(kart(a).kart.fuel).toBe(100);
    }
  });

  it('a dropped line, silence and a menu all lose it, and coming back does not pay for it', () => {
    const ways: ((m: ReturnType<typeof match>, a: Member) => void)[] = [
      (m, a) => { m.drop(a); m.run(5); m.room.resume(a, m.link(0)); },
      (m, a) => { m.drop(a); m.run(252); expect(m.kart(a).away).toBe(true); m.room.resume(a, m.link(0)); },
      (m, a) => { m.hold.delete(a); m.run(40); },
      (m, a) => { m.hold.set(a, DROPPED); m.run(1); },
      // The same, on a line so slow that the server had already moved on.
      (m, a) => { m.hold.delete(a); m.run(3); m.room.input(a, m.room.match, m.room.world!.tick - 1, [DROPPED]); },
    ];
    for (const lose of ways) {
      const m = match(['Asha', 'Ravi', 'Meera']);
      const [a] = m.members;
      m.place(a);
      m.slide(a, 80);
      lose(m, a);
      m.hold.set(a, GO);
      m.run(30);
      expect(paid(m.events)).toEqual([]);
      expect(m.kart(a).kart).toMatchObject({ drift: 0, burst: 0, boosting: 0 });
    }
  });

  it('a free boost stops with the line, a knockout and a rematch', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [a, b] = m.members;
    const boosting = () => {
      m.place(a);
      m.slide(a, 120);
      m.hold.set(a, GO);
      m.run(5);
      expect(m.kart(a).kart.boosting).toBe(2);
    };
    boosting();
    m.drop(a);
    m.run(1);
    expect(m.kart(a).kart.boosting).toBe(0);
    m.room.resume(a, m.link(0));
    m.run(130);
    boosting();
    hurt(m.room.world!, m.kart(a), b.fighter, 'rocket', 100, 0, 0);
    m.run(1);
    expect(m.kart(a)).toMatchObject({ alive: false, kart: { boosting: 0, burst: 0 } });
    m.run(ticks(COMBAT.respawnDelay));
    m.hold.set(a, m.hold.get(a)! | FIRE_BIT);
    m.run(1);
    expect(m.kart(a)).toMatchObject({ alive: true, kart: { boosting: 0, burst: 0, drift: 0, fuel: 100 } });
    boosting();
    m.room.world!.pads[0].wait = 100;
    m.start();
    expect(m.kart(a).kart).toMatchObject({ boosting: 0, burst: 0, drift: 0, fuel: 100 });
    expect(m.room.world!.pads.every((p) => p.wait === 0)).toBe(true);
  });
});

/** A page of its own, ahead of the server, fed by hand. */
function page(m: ReturnType<typeof match>, who: Member, seat: number) {
  const p = new Predictor();
  p.begin(who.fighter, findMap('bellshot-bay'));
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
  it('replays count a drift once, pay for it once and say so once', () => {
    const m = match(['Asha', 'Ravi']);
    const [a] = m.members;
    m.place(a);
    m.run(2);
    const { p, seen, step } = page(m, a, 0);
    for (let t = 0; t < 40; t++) step(GO);
    m.place(a, -40);
    for (let t = 0; t < 20; t++) step(GO);
    const { corrections } = p.stats;
    let last = p.me.kart.drift;
    let slid = 0;
    while (p.me.kart.drift < 80 && slid++ < 200) {
      // Snapshots come in clumps, so each one replays a different stretch.
      step(SLIDE, slid % 7 === 0);
      expect(p.me.kart.drift - last).toBeLessThanOrEqual(1);
      last = p.me.kart.drift;
    }
    expect(driftTier(p.me.kart)).toBe(2);
    let boosted = 0;
    for (let t = 0; t < 120; t++) {
      step(GO, t % 5 === 0);
      boosted += Number(p.me.kart.boosting === 2);
    }
    expect(boosted).toBe(60);
    expect(paid(seen)).toEqual([{ type: 'driftBoost', fighter: a.fighter, tier: 2 }]);
    expect(paid(m.events)).toHaveLength(1);
    expect(p.stats.corrections).toBe(corrections);
  });

  it('a pad taken on a guess is filled once and heard once. The other page hears it too', () => {
    const m = match(['Asha', 'Ravi']);
    const [a, b] = m.members;
    const pad = m.room.world!.pads.find((q) => q.kind === 'small' && q.z === -38 && q.x > 0)!;
    const before = () => { m.place(a, pad.x - 22); m.kart(a).kart.fuel = 40; m.kart(a).kart.boostWait = 200; };
    before();
    m.room.command({ do: 'place', member: b.id, x: 0, z: 40, yaw: 0 });
    m.run(2);
    const mine = page(m, a, 0);
    const theirs = page(m, b, 1);
    for (let t = 0; t < 45; t++) { mine.step(0); theirs.p.tick(0, t * TICK); }
    before();
    for (let t = 0; t < 110; t++) {
      mine.step(GO, t % 4 === 0);
      expect(mine.p.me.kart.fuel).toBeLessThan(61);
    }
    const taken = (events: CombatEvent[]) => events.filter((e) => e.type === 'padTaken');
    expect(taken(mine.seen)).toMatchObject([{ pad: pad.id, fighter: a.fighter, fuel: 20 }]);
    expect(taken(m.events)).toHaveLength(1);
    expect(mine.p.world.pads[pad.id].wait).toBeGreaterThan(0);
    expect(taken(m.sent[1].flatMap((s) => s[5]))).toMatchObject([{ pad: pad.id, fighter: a.fighter }]);
  });

  it('someone who joins late sees which pads are spent, and for how long', () => {
    const m = match(['Asha', 'Ravi']);
    m.room.world!.pads[2].wait = 300;
    m.run(10);
    const sent: Snapshot[] = [];
    const late = m.room.join('Meera', DEFAULT_LOOK, { emit: (e: string, ...args: unknown[]) => { if (e === 's') sent.push(args as never); } });
    m.run(2);
    const p = new Predictor();
    p.begin(late.fighter, findMap('bellshot-bay'));
    const [, waiting, missed, data, first, events] = sent.at(-1)!;
    p.receive(data, waiting, missed, first, events, 0, 0);
    expect(p.world.pads.map((q) => q.wait > 0)).toEqual(p.world.pads.map((q) => q.id === 2));
    expect(p.world.pads[2].wait).toBeLessThan(290);
  });

  it('a late snapshot does not make a rival seem to end a drift or start a boost', () => {
    const m = match(['Asha', 'Ravi']);
    const [me, rival] = m.members;
    m.room.command({ do: 'place', member: me.id, x: 0, z: 40, yaw: 0 });
    m.place(rival);
    m.slide(rival, 80);
    m.run(2);
    const p = new Predictor();
    p.begin(me.fighter, findMap('bellshot-bay'));
    const [, waiting, missed, data, first, events] = m.sent[0].at(-1)!;
    p.receive(data, waiting, missed, first, events, 100, 0);
    const theirs = p.world.fighters.find((f) => f.id === rival.fighter)!;
    for (let t = 0; t < 40; t++) {
      p.tick(0, t * TICK);
      expect(driftTier(p.shown(theirs))).toBe(2);
      expect(p.firing(theirs)).toBe(false);
      expect(theirs.kart.burst).toBe(0);
    }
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

  it.each([[0, 0, 0], [100, 20, 0], [200, 0, 0]])('two players race for one pad, and one drifts, at %i ms round trip', async (rtt, jitter, loss) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, jitter, loss) : null;
    if (line) stops.push(line.stop);
    const [a, b] = [0, 0].map(() => { const p = new Player(line?.port ?? server.port); stops.push(() => p.stop()); return p; });
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('map', 'bellshot-bay');
    await until('the bay', () => b.room.map === 'bellshot-bay' && a.room.map === 'bellshot-bay');
    a.socket.emit('start');
    await until('go', () => a.world.tick > GO_TICK && b.world.tick > GO_TICK);
    const pad = a.world.pads.find((p) => p.kind === 'large' && p.z < -40)!;
    // Burn some fuel well away from the pad, then line up on either side of it.
    const put = (p: Player, x: number, z: number, yaw: number) => a.socket.emit('dev', { do: 'place', member: p.welcome.you, x, z, yaw });
    put(a, -26, pad.z + 6, Math.PI / 2);
    put(b, 26, pad.z + 6, -Math.PI / 2);
    await until('in place', () => [a, b].every((p) => Math.abs(p.other(a.me.id).kart.x + 26) < 0.5 && Math.abs(p.other(b.me.id).kart.x - 26) < 0.5));
    await wait(rtt + 100);
    for (const p of [a, b]) p.drive = () => ({ throttle: p.me.kart.fuel > 85, boost: p.me.kart.fuel > 85, brake: p.me.kart.fuel <= 85 });
    await until('some fuel gone', () => [a, b].every((p) => p.me.kart.fuel <= 85));
    for (const p of [a, b]) {
      p.events.length = 0;
      // Straight for the pad, then on past it.
      p.drive = () => {
        const { x, z, yaw } = p.me.kart;
        const want = Math.atan2(pad.x - x, pad.z - z);
        const off = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
        return { throttle: true, steer: Math.abs(off) < 0.1 ? 0 : off > 0 ? -1 : 1 };
      };
    }
    const taken = (p: Player) => p.events.filter((e) => e.type === 'padTaken' && e.pad === pad.id);
    await until('the pad is gone on both screens', () => [a, b].every((p) => p.world.pads[pad.id].wait > 0 && taken(p).length), 15_000);
    for (const p of [a, b]) p.drive = () => ({});
    await wait(rtt + 300);
    const winner = b.other(a.me.id).kart.fuel > 99 ? a : b;
    const loser = winner === a ? b : a;
    for (const p of [a, b]) {
      expect(p.other(winner.me.id).kart.fuel).toBeGreaterThan(99);
      expect(p.other(loser.me.id).kart.fuel).toBeLessThan(95);
    }

    // Now one of them drifts on the open beach.
    put(a, -30, -38, Math.PI / 2);
    put(b, 0, 40, 0);
    await until('in place again', () => [a, b].every((p) => Math.abs(p.other(a.me.id).kart.x + 30) < 0.5));
    await wait(rtt + 100);
    for (const p of [a, b]) p.events.length = 0;
    const from = a.world.tick;
    let fuel = 0;
    a.drive = (t) => {
      if (t < from + 70) return { throttle: true };
      if (!paid(a.events).length && driftTier(a.me.kart) < 2) return { throttle: true, handbrake: true, steer: 1 };
      fuel ||= a.me.kart.fuel;
      return { throttle: true };
    };
    await until('paid on both screens', () => paid(a.events).length && paid(b.events).length);
    await wait(rtt + 1300);
    for (const p of [a, b]) expect(paid(p.events)).toEqual([{ type: 'driftBoost', fighter: a.me.id, tier: 2 }]);
    expect(a.me.kart.fuel).toBeGreaterThanOrEqual(fuel);
    expect(b.other(a.me.id).kart.boosting).toBe(0);
    for (const p of [a, b]) p.stop();
  });
});
