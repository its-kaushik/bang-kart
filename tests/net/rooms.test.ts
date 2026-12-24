import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOM } from '../../src/shared/net/config';
import { DEFAULT_LOOK, type Look } from '../../src/shared/net/looks';
import { Room } from '../../src/server/room';
import { Player, startServer, until, wait } from './harness';

let server: Awaited<ReturnType<typeof startServer>>;
const players: Player[] = [];
const player = () => { const p = new Player(server.port); players.push(p); return p; };
beforeAll(async () => { server = await startServer(); });
// Tests run side by side, so everyone stays until the last one is done.
afterAll(async () => {
  for (const p of players) p.stop();
  await server.stop();
});

const error = (r: { ok: boolean }) => (r as { error?: string }).error;

describe.concurrent('rooms over real sockets', { timeout: 20_000 }, () => {
  it('creates, joins by code, and shows everyone the same lobby', async () => {
    const [a, b, c] = [player(), player(), player()];
    await a.create('Asha');
    const code = a.room.code;
    expect(code).toMatch(/^[ACDEFGHJKMNPQRTUVWXY34679]{6}$/);
    const look: Look = { driver: 'frog', body: 'checkout', headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'galaxy', primary: 'teal', secondary: 'factory', trail: 'starfall', elimination: 'rip', victory: 'gigachad' };
    await b.join(code.toLowerCase(), 'Ravi', look);
    await c.join(code, 'asha');
    await until('three members', () => [a, b, c].every((p) => p.room.members.length === 3));
    expect(b.room).toEqual(a.room);
    expect(c.room).toEqual(a.room);
    expect(a.room.members.map((m) => m.name)).toEqual(['Asha', 'Ravi', 'asha 2']);
    expect(a.room.members[1].look).toEqual(look);
    expect(a.room.host).toBe(a.welcome.you);
    expect(JSON.stringify(a.room)).not.toContain(b.welcome.token);

    b.socket.emit('look', { ...look, paint: 'nonsense' } as unknown as Look);
    await until('look change', () => a.room.members[1].look.paint === 'original');
    expect(c.room.members[1].look.wheels).toBe('donut-drift');
  });

  it('refuses the ninth player and says why other joins fail', async () => {
    const a = player();
    await a.create();
    for (let i = 1; i < ROOM.maxPlayers; i++) expect((await player().join(a.room.code, `P${i}`)).ok).toBe(true);
    expect(error(await player().join(a.room.code, 'Nine'))).toBe('full');
    expect(error(await player().join('AAAAAA', 'Nobody'))).toBe('not-found');
    expect(error(await player().join('A1', 'Nobody'))).toBe('bad-code');
    expect(error(await player().join(a.room.code, 'x'))).toBe('bad-name');
    const b = player();
    await b.create('Solo');
    const { code } = b.room;
    b.socket.emit('leave');
    await wait(60);
    expect(error(await player().join(code, 'Late'))).toBe('closed');
  });

  it('only the host starts, kicks and returns to the lobby, and two are needed', async () => {
    const [a, b, c] = [player(), player(), player()];
    await a.create('Asha');
    a.socket.emit('start');
    await wait(50);
    expect(a.room.phase).toBe('lobby');
    await b.join(a.room.code, 'Ravi');
    await c.join(a.room.code, 'Meera');
    b.socket.emit('start');
    b.socket.emit('kick', a.welcome.you);
    await wait(50);
    expect(a.room.phase).toBe('lobby');
    expect(a.room.members).toHaveLength(3);
    a.socket.emit('kick', c.welcome.you);
    await until('kicked', () => c.left === 'kicked' && a.room.members.length === 2);
    expect(error(await c.resume(a.room.code, c.welcome.token))).toBe('expired');
    a.socket.emit('start');
    await until('playing', () => a.room.phase === 'playing' && b.room.phase === 'playing');
    b.socket.emit('lobby');
    await wait(50);
    expect(a.room.phase).toBe('playing');
    a.socket.emit('lobby');
    await until('lobby', () => b.room.phase === 'lobby');
  });

  it('hands over the host when they leave, and closes an empty room', async () => {
    const [a, b] = [player(), player()];
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('leave');
    await until('new host', () => b.room.host === b.welcome.you);
    expect(b.room.members).toHaveLength(1);
    expect(b.notices).toContain('host-changed');
    const { code } = b.room;
    b.socket.emit('leave');
    await wait(80);
    expect(error(await player().join(code, 'Late'))).toBe('closed');
  });

  it('shrugs off malformed and hostile messages', async () => {
    const [a, b] = [player(), player()];
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('start');
    await until('playing', () => b.room.phase === 'playing');
    const raw = b.socket as unknown as { emit(e: string, ...a: unknown[]): void };
    for (const junk of [null, 1, 'x', [], {}, { code: {} }, NaN]) for (const e of ['create', 'join', 'resume', 'look', 'kick', 'i', 'start', 'lobby', 'dev']) raw.emit(e, junk, junk, junk);
    raw.emit('i', 1, 5, [999, -1, 0.5]);
    raw.emit('i', 1, 1e12, [1]);
    raw.emit('i', 1, 5, Array(5000).fill(1));
    await wait(100);
    expect(a.room.phase).toBe('playing');
    expect(a.room.members).toHaveLength(2);
    const c = player();
    expect((await c.create('Still up')).ok).toBe(true);
  });

  it('test commands do nothing on a production server', async () => {
    const live = await startServer(false);
    const a = new Player(live.port);
    const b = new Player(live.port);
    try {
      await a.create('Asha');
      await b.join(a.room.code, 'Ravi');
      a.socket.emit('dev', { do: 'seconds', seconds: 1 });
      a.socket.emit('start');
      await until('ready', () => a.predictor.ready);
      a.socket.emit('dev', { do: 'equip', member: a.welcome.you, weapon: 'rocket' });
      a.socket.emit('dev', { do: 'hp', member: b.welcome.you, hp: 1 });
      await wait(150);
      expect(a.room).toMatchObject({ seconds: 300, dev: false });
      expect(a.me.weapon).toBeNull();
      expect(a.other(a.fighterOf(b.welcome.you)).hp).toBe(100);
    } finally {
      a.stop();
      b.stop();
      await live.stop();
    }
  });
});

describe.concurrent('reconnecting', { timeout: 20_000 }, () => {
  it('restores the same player with their score, once, and retires the old connection', async () => {
    const [a, b] = [player(), player()];
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('start');
    await until('ready', () => a.predictor.ready && b.predictor.ready);
    const { token, you } = b.welcome;
    const fighter = b.fighterOf(you);
    b.socket.disconnect();
    await until('seen as gone', () => a.room.members[1].connected === false);
    const again = player();
    expect((await again.resume(a.room.code, token)).ok).toBe(true);
    await until('back', () => a.room.members[1].connected && again.predictor.ready);
    expect(again.welcome.you).toBe(you);
    expect(again.fighterOf(you)).toBe(fighter);
    expect(a.world.fighters).toHaveLength(2);
    // The same seat opened in a second tab replaces the first.
    const third = player();
    await third.resume(a.room.code, token);
    await until('replaced', () => again.left === 'replaced');
    expect(a.room.members).toHaveLength(2);
    expect(error(await player().resume(a.room.code, 'guess'))).toBe('expired');
  });

  // Driven by hand, so nobody waits half a minute.
  it('parks a dropped kart after 3 s, gives up after 30 s, and passes on the host', () => {
    const room = new Room('TEST');
    const link = { emit: () => undefined };
    const a = room.join('Asha', DEFAULT_LOOK, link);
    const b = room.join('Ravi', DEFAULT_LOOK, link);
    room.join('Meera', DEFAULT_LOOK, link);
    room.start(0);
    const run = (from: number, to: number) => { for (let t = from; t <= to; t += 50) room.advance(t); };
    run(0, 4000);
    const kart = () => room.world!.fighters.find((f) => f.id === a.fighter)!;
    kart().kos = 4;
    kart().deaths = 2;
    room.drop(a, 4000);
    run(4000, 6900);
    expect(kart()).toMatchObject({ alive: true, away: false });
    run(6950, 7100);
    expect(kart()).toMatchObject({ alive: false, away: true });
    run(7100, 20000);
    expect(kart().alive).toBe(false);
    expect(room.host).toBe(a.id);

    room.resume(a, link);
    expect(kart()).toMatchObject({ alive: true, away: false, kos: 4, deaths: 2, hp: 100 });
    expect(room.world!.fighters.filter((f) => f.id === a.fighter)).toHaveLength(1);

    room.drop(a, 20000);
    run(20000, 49900);
    expect(room.members).toHaveLength(3);
    run(49950, 50100);
    expect(room.members.map((m) => m.name)).toEqual(['Ravi', 'Meera']);
    expect(room.host).toBe(b.id);
    expect(room.world!.fighters).toHaveLength(2);
    // One player cannot fight alone.
    room.remove(b);
    expect(room.phase).toBe('lobby');
  });
});
