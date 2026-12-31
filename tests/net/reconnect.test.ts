import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Room, type Member } from '../../src/server/room';
import { equip } from '../../src/shared/combat/world';
import { hurt } from '../../src/shared/combat/damage';
import type { CombatEvent, Fighter } from '../../src/shared/combat/types';
import { MATCH, ROOM } from '../../src/shared/net/config';
import { DEFAULT_LOOK, type Look } from '../../src/shared/net/looks';
import type { ResultRow, RoomView } from '../../src/shared/net/protocol';
import { FIRE_BIT, GO_TICK } from '../../src/shared/net/rules';
import { Player, startServer, until, wait } from './harness';

const FROG: Look = { ...DEFAULT_LOOK, driver: 'frog', paint: 'galaxy' };

/** A browser that keeps what it was sent. Views are copied, as a socket would. */
class Seat {
  rooms: RoomView[] = [];
  events: CombatEvent[] = [];
  notices: string[] = [];
  link = {
    emit: (event: string, ...args: unknown[]) => {
      if (event === 'room') this.rooms.push(structuredClone(args[0] as RoomView));
      if (event === 'notice') this.notices.push(args[0] as string);
      if (event === 's') this.events.push(...structuredClone(args[5] as CombatEvent[]));
    },
  };
  get results() { return this.rooms.at(-1)!.results!; }
  count(type: CombatEvent['type'], fighter: number) {
    return this.events.filter((e) => e.type === type && ('target' in e ? e.target : 'fighter' in e ? e.fighter : 0) === fighter).length;
  }
}

/** A room driven by hand, past the countdown, so nobody waits half a minute. */
function match(names: string[], seconds: number = MATCH.duration) {
  const room = new Room('TEST', true);
  const seats = names.map(() => new Seat());
  const members = names.map((name, i) => room.join(name, i ? DEFAULT_LOOK : FROG, seats[i].link));
  const clock = { now: 1000 };
  const run = (s: number) => {
    const end = clock.now + s * 1000;
    while (clock.now < end - 1e-6) room.advance(clock.now = Math.min(end, clock.now + 10));
  };
  room.command({ do: 'seconds', seconds });
  room.start(clock.now);
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  const drop = (m: Member) => room.drop(m, clock.now);
  const hit = (target: Member, by: Member, amount: number) => hurt(room.world!, kart(target), by.fighter, 'rocket', amount, 0, 0);
  const score = (m: Member, kos: number, deaths: number) => Object.assign(kart(m), { kos, deaths });
  return { room, seats, members, clock, run, kart, drop, hit, score };
}
const brief = (rows: readonly ResultRow[]) => rows.map((r) => [r.name, r.kos, r.deaths, r.rank, r.away]);

describe('coming back to a running match', () => {
  // Both sides of the moment the kart leaves the track, the audited case, and just inside the reservation.
  it.each([0.5, 2.9, 3.1, 4.2, 29.8])('after %s s changes nothing about the kart', (gone) => {
    const { room, seats, members: [a, b], run, kart, drop, score } = match(['Asha', 'Ravi', 'Meera']);
    run(5);
    const f = kart(a);
    equip(f, 'machineGun');
    Object.assign(f, { hp: 46, ammo: 7, announced: true });
    score(a, 2, 1);
    const { x, z, yaw } = f.kart;
    const { uses } = f;
    const { token, slot, fighter } = a;
    drop(a);
    run(gone);
    expect(kart(a).away).toBe(gone > ROOM.parkAfter);
    room.resume(a, seats[0].link);
    const same = { id: fighter, hp: 46, alive: true, away: false, protection: 0, weapon: 'machineGun', ammo: 7, announced: true, uses, kos: 2, deaths: 1 };
    expect(kart(a)).toMatchObject(same);
    run(0.5);
    expect(kart(a)).toMatchObject(same);
    expect(kart(a).kart).toMatchObject({ x, z, yaw });
    expect(a).toMatchObject({ token, slot, look: FROG });
    expect(room.members).toHaveLength(3);
    expect(room.world!.fighters).toHaveLength(3);
    expect(seats[1].count('respawn', a.fighter)).toBe(0);
    expect(kart(b).hp).toBe(100);
  });

  it('again and again never heals', () => {
    const { room, seats, members: [a], run, kart, drop } = match(['Asha', 'Ravi', 'Meera']);
    run(4);
    kart(a).hp = 46;
    for (let i = 0; i < 4; i++) {
      drop(a);
      run(4.2);
      room.resume(a, seats[0].link);
      run(0.1);
    }
    expect(kart(a)).toMatchObject({ hp: 46, alive: true, protection: 0, deaths: 0 });
  });

  it('runs timers on match time, whether or not the kart is on the track', () => {
    const { room, seats, members: [a, b], run, kart, drop } = match(['Asha', 'Ravi', 'Meera']);
    run(5);
    for (const m of [a, b]) {
      equip(kart(m), 'shield');
      Object.assign(kart(m), { shield: 300, cooldown: 30 });
    }
    drop(a);
    run(4.2);
    room.resume(a, seats[0].link);
    // Exactly what someone who stayed has left.
    const { shield, ammo, cooldown } = kart(b);
    expect(shield).toBeGreaterThan(0);
    expect(kart(a)).toMatchObject({ weapon: 'shield', shield, ammo, cooldown });

    drop(a);
    run(ROOM.parkAfter - 0.1);
    kart(a).protection = 90;
    equip(kart(a), 'shield');
    Object.assign(kart(a), { shield: 60, ammo: 60 });
    run(5);
    room.resume(a, seats[0].link);
    expect(kart(a)).toMatchObject({ weapon: null, shield: 0, ammo: 0, protection: 0, hp: 100 });
  });

  it('holds the clock while nobody at all is connected', () => {
    const { room, seats, members: [a, b], run, kart, drop } = match(['Asha', 'Ravi']);
    run(5);
    equip(kart(a), 'shield');
    kart(a).shield = 300;
    const { tick } = room.world!;
    drop(a);
    drop(b);
    run(10);
    room.resume(a, seats[0].link);
    expect(room.world!.tick).toBe(tick);
    expect(kart(a)).toMatchObject({ alive: true, shield: 300, ammo: 300 });
  });

  it('does not put out a burn, and the credit stays with whoever lit it', () => {
    const { room, seats, members: [a, b], run, kart, drop } = match(['Asha', 'Ravi', 'Meera']);
    run(5);
    drop(a);
    run(ROOM.parkAfter - 0.1);
    Object.assign(kart(a), { hp: 1, burn: 60, burnFrom: b.fighter });
    run(2);
    expect(kart(a)).toMatchObject({ away: true, deaths: 0 });
    room.resume(a, seats[0].link);
    run(1);
    expect(kart(a)).toMatchObject({ alive: false, deaths: 1 });
    expect(kart(b).kos).toBe(1);
    expect(seats[1].count('ko', a.fighter)).toBe(1);
  });
});

describe('fighting someone who dropped', () => {
  it('hurts them until the kart leaves the track, and not after', () => {
    const { room, seats, members: [a, b], run, kart, drop, hit } = match(['Asha', 'Ravi', 'Meera']);
    run(5);
    drop(a);
    run(1);
    hit(a, b, 30);
    run(3);
    expect(kart(a)).toMatchObject({ hp: 70, away: true });
    hit(a, b, 70);
    run(1);
    room.resume(a, seats[0].link);
    run(0.1);
    expect(kart(a)).toMatchObject({ hp: 70, alive: true, deaths: 0 });
    expect(kart(b).kos).toBe(0);
  });

  // Knocked out 2 s in, so the wait ends at 5 s, after the kart has left the track. Then it is theirs to end.
  it.each([3.5, 12, 25])('counts a knockout once, and the wait keeps its time, back after %s s', (gone) => {
    const { room, seats, members: [a, b], run, kart, drop, hit } = match(['Asha', 'Ravi', 'Meera']);
    run(5);
    drop(a);
    run(2);
    hit(a, b, 100);
    run(gone - 2);
    expect(kart(a)).toMatchObject({ alive: false, away: true, deaths: 1 });
    room.resume(a, seats[0].link);
    expect(kart(a).alive).toBe(false);
    const press = () => { room.input(a, room.match, room.world!.tick + 1, [FIRE_BIT, 0]); run(0.1); };
    if (gone < 5) {
      press();
      expect(kart(a).alive).toBe(false);
      run(5 - gone);
    } else run(0.1);
    expect(kart(a)).toMatchObject({ alive: false, away: false, respawn: 0 });
    press();
    expect(kart(a)).toMatchObject({ alive: true, hp: 100, deaths: 1, weapon: null });
    expect(kart(a).protection).toBeGreaterThan(0);
    run(3);
    expect(kart(b)).toMatchObject({ kos: 1, deaths: 0 });
    expect(seats[1].count('ko', a.fighter)).toBe(1);
    expect(seats[1].count('respawn', a.fighter)).toBe(1);
  });

  it('a shot that lands while its owner is away still scores for them, once', () => {
    const { room, seats, members: [a, b], run, kart, drop, hit } = match(['Asha', 'Ravi', 'Meera']);
    run(5);
    drop(a);
    run(5);
    hit(b, a, 100);
    run(1);
    room.resume(a, seats[0].link);
    run(4);
    expect(kart(a)).toMatchObject({ kos: 1, deaths: 0 });
    expect(kart(b).deaths).toBe(1);
  });
});

describe('final standings', () => {
  it('keep a leader who left, on every screen, without counting them as a player', () => {
    const { room, seats, members: [a, b, c], run, score } = match(['Asha', 'Ravi', 'Meera'], 20);
    run(8);
    score(a, 4, 1);
    score(b, 2, 0);
    score(c, 2, 0);
    room.remove(a);
    expect(room.host).toBe(b.id);
    expect(seats[1].notices).toContain('host-changed');
    expect(room.members).toHaveLength(2);
    expect(room.world!.fighters).toHaveLength(2);
    run(20);
    expect(room.phase).toBe('results');
    expect(brief(room.results!)).toEqual([['Asha', 4, 1, 1, true], ['Ravi', 2, 0, 2, false], ['Meera', 2, 0, 2, false]]);
    expect(room.results![0]).toMatchObject({ id: a.id, slot: a.slot, look: FROG });
    expect(seats[1].results).toEqual(room.results);
    expect(seats[2].results).toEqual(seats[1].results);
    expect(room.canStart(a)).toBe(false);
  });

  it('keep the seat for 30 s, then the score, exactly once', () => {
    const { room, members: [a], run, drop, score } = match(['Asha', 'Ravi', 'Meera'], 60);
    run(8);
    score(a, 3, 2);
    drop(a);
    run(ROOM.grace - 0.05);
    expect(room.members).toContain(a);
    run(0.1);
    expect(room.members).not.toContain(a);
    // Coming in again by the invite link is a new player from zero.
    const again = room.join('Asha', FROG, new Seat().link);
    expect(again.id).not.toBe(a.id);
    run(60);
    expect(brief(room.results!.filter((r) => r.id === a.id))).toEqual([['Asha', 3, 2, 1, true]]);
    expect(room.results!.find((r) => r.id === again.id)).toMatchObject({ kos: 0, deaths: 0, away: false });
    expect(room.results).toHaveLength(4);
  });

  it('have one row for someone who dropped and came back', () => {
    const { room, seats, members: [a], run, drop, score } = match(['Asha', 'Ravi', 'Meera'], 20);
    run(5);
    score(a, 2, 1);
    drop(a);
    run(4.2);
    room.resume(a, seats[0].link);
    run(20);
    expect(brief(room.results!)).toEqual([['Asha', 2, 1, 1, false], ['Ravi', 0, 0, 2, false], ['Meera', 0, 0, 2, false]]);
  });

  it('mark someone missing at the finish until they return, and never drop their row', () => {
    const { room, seats, members: [a, b], run, drop, score } = match(['Asha', 'Ravi', 'Meera'], 10);
    run(12);
    score(a, 2, 0);
    score(b, 1, 0);
    drop(a);
    drop(b);
    run(2);
    expect(brief(room.results!)).toEqual([['Asha', 2, 0, 1, true], ['Ravi', 1, 0, 2, true], ['Meera', 0, 0, 3, false]]);
    room.resume(a, seats[0].link);
    room.share();
    expect(brief(seats[2].results)).toEqual([['Asha', 2, 0, 1, false], ['Ravi', 1, 0, 2, true], ['Meera', 0, 0, 3, false]]);
    run(ROOM.grace);
    expect(room.members).not.toContain(b);
    expect(room.results).toHaveLength(3);
  });

  it('list everyone who played when seats are used again, past eight', () => {
    const names = Array.from({ length: ROOM.maxPlayers }, (_, i) => `P${i}`);
    const { room, seats, members, run, score } = match(names, 20);
    run(5);
    const all = [...members];
    for (let i = 0; i < 4; i++) {
      score(members[i], 9 - i, 0);
      room.remove(members[i]);
      const next = room.join(`N${i}`, DEFAULT_LOOK, new Seat().link);
      expect(next.slot).toBe(members[i].slot);
      all.push(next);
      run(0.5);
    }
    expect(room.full).toBe(true);
    run(20);
    const rows = seats[7].results;
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map((r) => r.id))).toEqual(new Set(all.map((m) => m.id)));
    expect(brief(rows.slice(0, 4))).toEqual([['P0', 9, 0, 1, true], ['P1', 8, 0, 2, true], ['P2', 7, 0, 3, true], ['P3', 6, 0, 4, true]]);
    expect(room.view().members).toHaveLength(8);
  });

  it('leave out anyone who never played', () => {
    const { room, seats, members: [a, b, c, d], run, clock, drop } = match(['Asha', 'Ravi', 'Meera', 'Dev'], 40);
    // Gone before the countdown ended.
    run(1);
    room.remove(d);
    run(3);
    drop(c);
    room.start(clock.now);
    run(35);
    expect(room.members).toEqual([a, b]);
    run(20);
    expect(seats[0].results.map((r) => r.name)).toEqual(['Asha', 'Ravi']);
  });

  it('start clean in a rematch, for those who left and for someone still away', () => {
    const { room, seats, members: [a, b, c], run, clock, kart, drop, score } = match(['Asha', 'Ravi', 'Meera', 'Dev'], 10);
    run(5);
    score(a, 5, 0);
    room.remove(a);
    Object.assign(kart(c), { hp: 20, kos: 2 });
    drop(c);
    run(9);
    expect(room.results!.map((r) => r.name)).toContain('Asha');
    room.start(clock.now);
    expect(room.results).toBeNull();
    run(5);
    expect(room.world!.tick).toBeGreaterThan(GO_TICK);
    room.resume(c, seats[2].link);
    run(0.1);
    // Their first moment in this match, so they enter like any late arrival, without having to ask.
    expect(kart(c)).toMatchObject({ alive: true, hp: 100, kos: 0, deaths: 0, weapon: null });
    expect(kart(c).protection).toBeGreaterThan(0);
    run(10);
    expect(brief(seats[1].results)).toEqual([['Ravi', 0, 0, 1, false], ['Meera', 0, 0, 1, false], ['Dev', 0, 0, 1, false]]);
    expect(b.id).toBe(room.host);
  });

  it('are not shown when only one player remains: the room goes back to the lobby', () => {
    const { room, seats, members: [a, b], run, clock, score } = match(['Asha', 'Ravi', 'Meera'], 10);
    run(5);
    score(a, 5, 0);
    room.remove(a);
    expect(room.phase).toBe('playing');
    room.remove(b);
    expect(room).toMatchObject({ phase: 'lobby', results: null });
    expect(seats[2].notices).toContain('alone');
    room.join('Dev', DEFAULT_LOOK, new Seat().link);
    room.start(clock.now);
    run(15);
    expect(room.results!.map((r) => r.name)).toEqual(['Meera', 'Dev']);
  });
});

describe('over real sockets', { timeout: 30_000 }, () => {
  let server: Awaited<ReturnType<typeof startServer>>;
  const players: Player[] = [];
  const player = () => { const p = new Player(server.port); players.push(p); return p; };
  beforeAll(async () => { server = await startServer(); });
  afterAll(async () => {
    for (const p of players) p.stop();
    await server.stop();
  });

  it('46 HP is still 46 HP after 4.2 s, and both remaining screens agree on the results', async () => {
    const [a, b, c] = [player(), player(), player()];
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    await c.join(a.room.code, 'Meera');
    a.socket.emit('dev', { do: 'seconds', seconds: 9 });
    a.socket.emit('start');
    await until('go', () => [a, b, c].every((p) => p.world.tick > GO_TICK));
    const { you, token } = b.welcome;
    const fighter = b.fighterOf(you);
    a.socket.emit('dev', { do: 'hp', member: you, hp: 46 });
    await until('hurt', () => a.other(fighter).hp === 46);
    b.socket.disconnect();
    await wait(4200);
    expect(a.other(fighter)).toMatchObject({ hp: 46, away: true, alive: false });
    const back = player();
    expect((await back.resume(a.room.code, token)).ok).toBe(true);
    await until('back on every screen', () => [a, back, c].every((p) => p.predictor.ready && p.other(fighter)?.alive));
    for (const p of [a, back, c]) expect(p.other(fighter)).toMatchObject({ hp: 46, protection: 0, deaths: 0 });
    expect(a.world.fighters).toHaveLength(3);

    // The host leaves for good before the end.
    const host = a.welcome.you;
    a.socket.emit('leave');
    await until('new host', () => c.room.host === you);
    await until('results', () => [back, c].every((p) => p.room.phase === 'results'), 12_000);
    expect(back.room.results).toEqual(c.room.results);
    expect(c.room.results!.map((r) => [r.id, r.away])).toEqual([[you, false], [c.welcome.you, false], [host, true]]);
    expect(c.room.members).toHaveLength(2);
  });
});
