import { afterEach, describe, expect, it } from 'vitest';
import { Room, type Link } from '../../src/server/room';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { GO_TICK } from '../../src/shared/net/rules';
import { Player, startServer, until } from './harness';

const link = (): Link => ({ emit: () => undefined });
const person = (r: Room, name: string) => r.join(name, DEFAULT_LOOK, link());
const bots = (r: Room) => r.members.filter((m) => m.bot);
let clock = 0;
const run = (r: Room, seconds: number) => { for (let t = 0; t < seconds * 5; t++) r.advance(clock += 200); };
const setup = (count = 6) => {
  clock = 0;
  const room = new Room('TEST');
  const host = person(room, 'Host');
  room.addBots(host, count, 'medium');
  return { room, host };
};

describe('bots in a room', () => {
  it('two friends and six bots fill it, and only the host can ask for them', () => {
    const { room, host } = setup(0);
    const friend = person(room, 'Friend');
    room.addBots(friend, 3, 'easy');
    expect(bots(room)).toHaveLength(0);
    room.addBots(host, 99, 'hard');
    expect(bots(room)).toHaveLength(6);
    expect(room.view().members.filter((m) => m.bot).every((m) => m.connected && m.bot === 'hard')).toBe(true);
    expect(new Set(room.members.map((m) => m.name)).size).toBe(8);
    expect(new Set(room.members.map((m) => m.slot)).size).toBe(8);
  });
  it('one person and one bot can start, one person alone cannot', () => {
    const { room, host } = setup(0);
    expect(room.canStart(host)).toBe(false);
    room.addBots(host, 1, 'easy');
    expect(room.canStart(host)).toBe(true);
  });
  it('difficulty changes for one bot or all, and not by a guest', () => {
    const { room, host } = setup(3);
    const guest = person(room, 'Guest');
    const [first] = bots(room);
    room.setBotLevel(host, first.id, 'hard');
    expect(bots(room).map((m) => m.bot)).toEqual(['hard', 'medium', 'medium']);
    room.setBotLevel(guest, 0, 'easy');
    expect(first.bot).toBe('hard');
    room.setBotLevel(host, 0, 'easy');
    expect(bots(room).map((m) => m.bot)).toEqual(['easy', 'easy', 'easy']);
    room.setBotLevel(host, host.id, 'hard');
    expect(host.bot).toBeNull();
  });
  it('they stay for the whole match, sit out the countdown, and land in the results', () => {
    const { room, host } = setup();
    room.seconds = 60;
    room.start(clock);
    const at = room.world!.fighters.map((f) => [f.kart.x, f.kart.z]);
    run(room, (GO_TICK / 60) - 0.2);
    expect(room.world!.fighters.map((f) => [f.kart.x, f.kart.z])).toEqual(at);
    run(room, 50);
    expect(bots(room)).toHaveLength(6);
    expect(room.world!.fighters.filter((f) => f.away)).toHaveLength(0);
    run(room, 15);
    expect(room.phase).toBe('results');
    expect(room.results).toHaveLength(7);
    expect(room.results!.filter((r) => r.bot && !r.away)).toHaveLength(6);
    expect(room.results!.find((r) => r.id === host.id)!.bot).toBeNull();
    // Straight into another.
    expect(room.canStart(host)).toBe(true);
    room.start(clock);
    run(room, 5);
    expect(room.world!.fighters).toHaveLength(7);
  });
  it('a friend who joins a full match takes the seat of the bot with the fewest KOs', () => {
    const { room } = setup(7);
    expect(room.full).toBe(false);
    room.start(clock);
    run(room, 5);
    const all = bots(room);
    all.forEach((m, i) => { room.world!.fighters.find((f) => f.id === m.fighter)!.kos = i === 4 ? 0 : 3; });
    const friend = person(room, 'Friend');
    expect(room.members).toHaveLength(8);
    expect(room.members).not.toContain(all[4]);
    expect(room.world!.fighters).toHaveLength(8);
    expect(room.world!.fighters.find((f) => f.id === friend.fighter)!.kos).toBe(0);
    room.seconds = 5;
    run(room, 5);
    // Nobody who was sent away is listed.
    expect(room.results).toHaveLength(8);
  });
  it('eight people leave no room, whoever was there before', () => {
    const { room } = setup(7);
    for (let i = 0; i < 7; i++) person(room, `P${i}`);
    expect(bots(room)).toHaveLength(0);
    expect(room.full).toBe(true);
  });
  it('a bot never becomes host, and none keep a room open', () => {
    const { room, host } = setup(3);
    const friend = person(room, 'Friend');
    room.start(clock);
    run(room, 5);
    room.remove(host);
    expect(room.host).toBe(friend.id);
    expect(room.phase).toBe('playing');
    room.drop(friend, clock);
    run(room, 5);
    expect(room.empty).toBe(false);
    run(room, 30);
    expect(room.empty).toBe(true);
  });
  it('the host can send one home', () => {
    const { room } = setup(2);
    room.remove(bots(room)[0], 'kicked');
    expect(bots(room)).toHaveLength(1);
  });
  it('bots cannot be added or changed during a match', () => {
    const { room, host } = setup(2);
    room.start(clock);
    room.addBots(host, 3, 'hard');
    room.setBotLevel(host, 0, 'hard');
    expect(bots(room).map((m) => m.bot)).toEqual(['medium', 'medium']);
  });
});

describe('over a real connection', () => {
  let stop: (() => Promise<void>) | null = null;
  const players: Player[] = [];
  afterEach(async () => {
    for (const p of players.splice(0)) p.stop();
    await stop?.();
    stop = null;
  });
  it('a player sees bots drive smoothly, and nonsense requests are ignored', async () => {
    const server = await startServer(false);
    stop = server.stop;
    const p = new Player(server.port);
    players.push(p);
    await p.create();
    for (const bad of [[-1, 'easy'], [1.5, 'easy'], [2, 'god'], ['x', 'easy'], [null, null]]) p.socket.emit('addBots', ...(bad as [number, 'easy']));
    p.socket.emit('addBots', 7, 'hard');
    await until('bots', () => p.room.members.length === 8);
    p.socket.emit('start');
    const shifts: number[] = [];
    p.predictor.onShift = (f, dx, dy, dz) => { if (f !== p.me && f.alive && p.predictor.world.tick > GO_TICK + 60) shifts.push(Math.hypot(dx, dy, dz)); };
    await until('bots to fight', () => p.predictor.world.tick > GO_TICK + 600, 20000);
    shifts.sort((a, b) => a - b);
    const at = (q: number) => shifts[Math.floor((shifts.length - 1) * q)];
    console.log(`correction to a bot per snapshot: median ${at(0.5).toFixed(3)} m, 95% ${at(0.95).toFixed(3)} m, 99% ${at(0.99).toFixed(2)} m; server ${JSON.stringify(server.game.stats().tickMs)}`);
    expect(at(0.95)).toBeLessThan(0.35);
    expect(p.world.fighters).toHaveLength(8);
  }, 30000);
});
