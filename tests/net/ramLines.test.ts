import { afterAll, beforeAll, expect, it } from 'vitest';
import type { CombatEvent } from '../../src/shared/combat/types';
import { GO_TICK } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

/** Two players boost head-on over slow lines, then one overheats while a friend joins and comes back. */
const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];
let server: Awaited<ReturnType<typeof startServer>>;
const stops: (() => void)[] = [];
beforeAll(async () => { server = await startServer(); });
afterAll(async () => {
  for (const stop of stops) stop();
  await server.stop();
});

async function pair(map: string, rtt: number) {
  const line = await slowLine(server.port, rtt / 2, 0, 0);
  const [a, b] = [0, 0].map(() => new Player(line.port));
  stops.push(() => { a.stop(); b.stop(); line.stop(); });
  await a.create('Asha');
  await b.join(a.room.code, 'Ravi');
  a.socket.emit('map', map);
  await until(map, () => a.room.map === map && b.room.map === map);
  a.socket.emit('start');
  await until('go', () => a.world.tick > GO_TICK && b.world.tick > GO_TICK, 12_000);
  return { a, b, port: line.port };
}
const spot = { 'depot-07': 31, 'bellshot-bay': -38 } as Record<string, number>;

it.concurrent.each(['depot-07', 'bellshot-bay'].flatMap((map) => [50, 100, 200].map((rtt) => [map, rtt] as const)))(
  '%s at %i ms: a head-on boost is one ram on both screens, throws both back and pays each once', { timeout: 40_000 }, async (map, rtt) => {
    const { a, b } = await pair(map, rtt);
    const z = spot[map];
    const put = (p: Player, x: number, yaw: number) => a.socket.emit('dev', { do: 'place', member: p.welcome.you, x, z, yaw });
    put(a, -30, Math.PI / 2);
    put(b, -8, -Math.PI / 2);
    await until('in place', () => [a, b].every((p) => Math.abs(p.other(a.me.id).kart.x + 30) < 0.5 && Math.abs(p.other(b.me.id).kart.x + 8) < 0.5));
    await wait(rtt + 200);
    for (const p of [a, b]) p.events.length = 0;
    for (const p of [a, b]) p.drive = () => (of(p.events, 'ram').length ? {} : { throttle: true, boost: true });
    await until('both paid', () => [a, b].every((p) => of(p.events, 'boostReward').length >= 2), 10_000);
    await wait(rtt * 2 + 700);
    for (const p of [a, b]) {
      const rams = of(p.events, 'ram');
      expect(rams).toHaveLength(1);
      expect(rams[0]).toMatchObject({ mutual: true, side: 'front' });
      expect(of(p.events, 'boostReward').map((e) => `${e.fighter} ${e.reason}`).sort()).toEqual([a, b].map((q) => `${q.me.id} ram`).sort());
      expect(p.me.hp).toBe(100);
    }
    await until('both screens to agree', () => Math.abs(a.other(b.me.id).kart.x - b.me.kart.x) < 0.3 && Math.abs(b.other(a.me.id).kart.x - a.me.kart.x) < 0.3);
    expect(b.me.kart.x - a.me.kart.x).toBeGreaterThan(3);
  });

it.concurrent.each(['depot-07', 'bellshot-bay'])('%s: someone who joins late or comes back sees who is overheated', { timeout: 40_000 }, async (map) => {
  const { a, b, port } = await pair(map, 50);
  // Straight at the wall. Going round in circles, it crossed energy pads now and then, and never overheated.
  a.socket.emit('dev', { do: 'place', member: a.welcome.you, x: -30, z: spot[map], yaw: spot[map] > 0 ? 0 : Math.PI });
  await until('in place', () => Math.abs(a.me.kart.x + 30) < 0.5);
  await wait(200);
  a.drive = () => ({ throttle: true, boost: true });
  await until('overheated on both screens', () => a.me.kart.overheat > 0 && b.other(a.me.id).kart.overheat > 0, 12_000);
  const late = new Player(port);
  stops.push(() => late.stop());
  expect((await late.join(a.room.code, 'Meera')).ok).toBe(true);
  await until('a snapshot', () => late.snapshots > 2);
  const seen = late.predictor.shown(late.other(a.me.id)) as { overheat: number; heat: number };
  expect(seen.overheat).toBeGreaterThan(0);
  expect(seen.heat).toBeGreaterThan(0);

  const { welcome, me } = a, id = me.id, { fuel, overheat } = me.kart;
  b.events.length = 0;
  a.stop();
  const back = new Player(port);
  stops.push(() => back.stop());
  expect((await back.resume(welcome.room.code, welcome.token)).ok).toBe(true);
  await until('a snapshot', () => back.snapshots > 2 && back.predictor.ready);
  expect(back.me.id).toBe(id);
  expect(back.me.kart.overheat).toBeGreaterThan(0);
  expect(back.me.kart.overheat).toBeLessThan(overheat);
  // Coming back gives no fuel. The kart rolls on meanwhile, though, and may cross an energy pad, which the other player sees a little later.
  const came = back.me.kart.fuel;
  const pads = () => of(b.events, 'padTaken').filter((e) => e.fighter === id).reduce((sum, e) => sum + e.fuel, 0);
  await until('pads that explain its fuel', () => came < fuel + pads() + 10, 2000);
  expect(of(back.events, 'boostReward')).toEqual([]);
});
