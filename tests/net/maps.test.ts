import { afterEach, describe, expect, it } from 'vitest';
import { BAY } from '../../src/shared/arenas/bellshot/layout';
import { bellCrateOf, findMap } from '../../src/shared/maps';
import { Player, startServer, until, wait } from './harness';

let stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});
async function open() {
  const server = await startServer();
  stops.push(server.stop);
  return () => {
    const p = new Player(server.port);
    stops.push(() => p.stop());
    return p;
  };
}
const go = async (a: Player, others: Player[]) => {
  a.socket.emit('start');
  await until('the match', () => [a, ...others].every((p) => p.room.phase === 'playing' && p.predictor.ready));
};
const place = (p: Player, member: number, x: number, z: number, yaw: number, y = 0) => p.socket.emit('dev', { do: 'place', member, x, z, yaw, y });

describe('choosing a map', () => {
  it('is up to the host, only between matches, and only from the list', async () => {
    const join = await open();
    const [a, b] = [join(), join()];
    await a.create();
    expect(a.room.map).toBe('depot-07');
    await b.join(a.room.code);
    b.socket.emit('map', 'bellshot-bay');
    a.socket.emit('map', 'nowhere');
    a.socket.emit('map', { id: 'bellshot-bay' } as unknown as string);
    await wait(120);
    expect([a.room.map, b.room.map]).toEqual(['depot-07', 'depot-07']);
    a.socket.emit('map', 'bellshot-bay');
    await until('both see it', () => a.room.map === 'bellshot-bay' && b.room.map === 'bellshot-bay');
    expect(b.room.mapRevision).toBe(findMap('bellshot-bay').revision);
    await go(a, [b]);
    a.socket.emit('map', 'depot-07');
    await wait(120);
    expect([a.room.map, b.world.pickups.length]).toEqual(['bellshot-bay', 11]);
    a.socket.emit('lobby');
    await until('the lobby', () => a.room.phase === 'lobby');
    expect(a.room.map).toBe('bellshot-bay');
    a.socket.emit('map', 'depot-07');
    await until('back to the depot', () => b.room.map === 'depot-07');
    await go(a, [b]);
    expect([b.world.pickups.length, b.world.arena.relief]).toEqual([8, undefined]);
  });

  it('passes to the next host, and survives a rematch', async () => {
    const join = await open();
    const [a, b, c] = [join(), join(), join()];
    await a.create();
    a.socket.emit('map', 'bellshot-bay');
    await b.join(a.room.code);
    await c.join(a.room.code);
    await go(a, [b, c]);
    const { match } = a.room;
    a.socket.emit('start');
    await until('the rematch', () => b.room.match > match && b.predictor.ready);
    expect(b.world.pickups).toHaveLength(11);
    a.socket.emit('leave');
    await until('a new host', () => b.room.host === b.welcome.you);
    b.socket.emit('lobby');
    await until('the lobby', () => c.room.phase === 'lobby');
    b.socket.emit('map', 'depot-07');
    await until('their choice', () => c.room.map === 'depot-07');
  });
});

describe('Bellshot Bay online', () => {
  it('keeps two rooms on different maps apart', async () => {
    const join = await open();
    const [a, b, c, d] = [join(), join(), join(), join()];
    await a.create();
    await b.join(a.room.code);
    await c.create();
    await d.join(c.room.code);
    a.socket.emit('map', 'bellshot-bay');
    await until('the choice', () => b.room.map === 'bellshot-bay');
    await Promise.all([go(a, [b]), go(c, [d])]);
    expect([b.world.pickups.length, d.world.pickups.length]).toEqual([11, 8]);
    place(a, a.welcome.you, 0, 0, 0, BAY.deck.top);
    place(c, c.welcome.you, 0, 5, 0);
    await wait(700);
    expect(b.other(a.me.id).kart.y).toBeCloseTo(BAY.deck.top, 3);
    expect(d.other(c.me.id).kart.y).toBe(0);
  });

  it('agrees on karts that cross over and under each other, drop off, and share one bell crate', async () => {
    const join = await open();
    const [a, b, c] = [join(), join(), join()];
    await a.create();
    a.socket.emit('map', 'bellshot-bay');
    await b.join(a.room.code);
    await c.join(a.room.code);
    const rung = [a, b, c].map(() => 0);
    [a, b, c].forEach((p, i) => { p.predictor.onTaken = (n) => { if (n === bellCrateOf(findMap(p.room.map))) rung[i]++; }; });
    await go(a, [b, c]);
    await until('the countdown', () => a.world.tick > 185, 6000);
    // Two race for the crate from both ends while a third drives underneath.
    place(a, a.welcome.you, -13, 0.5, Math.PI / 2, BAY.deck.top);
    place(a, b.welcome.you, 13.2, -0.5, -Math.PI / 2, BAY.deck.top);
    place(a, c.welcome.you, 0, -17, 0);
    await wait(250);
    for (const p of [a, b, c]) p.drive = () => ({ throttle: true });
    let under = false;
    c.onFrame = () => { under ||= Math.abs(c.me.kart.z) < 3 && c.me.kart.y === 0; };
    await until('someone to take it', () => rung.every((n) => n > 0));
    await wait(700);
    for (const p of [a, b, c]) p.drive = () => ({ brake: false });
    expect(rung).toEqual([1, 1, 1]);
    expect(under).toBe(true);
    // Off the side, seen the same by everyone.
    place(a, a.welcome.you, 0, 4, 0, BAY.deck.top);
    await wait(250);
    let flew = false;
    b.onFrame = () => { flew ||= b.other(a.me.id).kart.air === 1; };
    a.predictor.stats.corrections = a.predictor.stats.largest = 0;
    a.drive = () => ({ throttle: true });
    await wait(1500);
    a.drive = () => ({ brake: false });
    await wait(900);
    expect(flew).toBe(true);
    expect(a.predictor.stats.largest).toBeLessThan(0.6);
    const [own, seen] = [a.me.kart, b.other(a.me.id).kart];
    expect([own.y, seen.y]).toEqual([0, 0]);
    expect(Math.hypot(own.x - seen.x, own.z - seen.z)).toBeLessThan(0.3);
  });

  it('puts late and returning players on the same ground without old bells', async () => {
    const join = await open();
    const [a, b, late] = [join(), join(), join()];
    await a.create();
    a.socket.emit('map', 'bellshot-bay');
    await b.join(a.room.code);
    await go(a, [b]);
    await until('the countdown', () => a.world.tick > 185, 6000);
    place(a, a.welcome.you, 0, 0, 0, BAY.deck.top);
    let rung = 0;
    const count = (n: number) => { if (n === 10) rung++; };
    b.predictor.onTaken = count;
    await until('the bell', () => rung === 1);
    await wait(200);
    late.predictor.onTaken = count;
    await late.join(a.room.code);
    await until('the late one', () => late.predictor.ready);
    await wait(300);
    expect(late.world.pickups).toHaveLength(11);
    expect(late.other(a.me.id).kart.y).toBeCloseTo(BAY.deck.top, 3);
    expect(late.me.kart.y).toBe(0);

    const { token } = a.welcome;
    const { code } = a.room;
    a.stop();
    const back = join();
    back.predictor.onTaken = count;
    await back.resume(code, token);
    await until('the return', () => back.predictor.ready);
    await wait(300);
    expect(back.me.kart.y).toBeCloseTo(BAY.deck.top, 3);
    expect(rung).toBe(1);
  });
});
