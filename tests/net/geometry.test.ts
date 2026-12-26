import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CombatInput } from '../../src/shared/combat/types';
import { GO_TICK } from '../../src/shared/net/rules';
import { findMap } from '../../src/shared/maps';
import { Player, slowLine, startServer, until, wait } from './harness';

/** Where a kart is dropped from, the height it lands at, and the keys that then take it off again. */
const drops: { map: string; what: string; at: { x: number; y: number; z: number; yaw: number }; roof: number; then: Partial<CombatInput>; ends: number }[] = [
  { map: 'depot-07', what: 'a stacked container', at: { x: -22, y: 6.6, z: -8.25, yaw: 0 }, roof: 5.2, then: { throttle: true }, ends: 2.6 },
  { map: 'bellshot-bay', what: 'the dry dock', at: { x: 34, y: 4, z: 31.5, yaw: 0 }, roof: 1.65, then: { throttle: true }, ends: 0 },
  { map: 'bellshot-bay', what: 'the sand in the palm fort', at: { x: 41, y: 5, z: -28.8, yaw: 0 }, roof: 3, then: {}, ends: 3 },
];

describe('two pages and the server agree about roofs', () => {
  let server: Awaited<ReturnType<typeof startServer>>;
  const stops: (() => void)[] = [];
  beforeAll(async () => { server = await startServer(); });
  afterAll(async () => { stops.forEach((s) => s()); await server.stop(); });

  it.concurrent.each(drops.flatMap((d) => [0, 150].map((rtt) => ({ ...d, rtt }))))('$what in $map at $rtt ms', async ({ map, at, roof, then, ends, rtt }) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, 10) : null;
    if (line) stops.push(line.stop);
    const [a, b] = [0, 0].map(() => { const p = new Player(line?.port ?? server.port); stops.push(() => p.stop()); return p; });
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('map', map);
    await until('the map', () => a.room.map === map && b.room.map === map);
    expect(b.room.mapRevision).toBe(findMap(map).revision);
    a.socket.emit('start');
    await until('go', () => a.world.tick > GO_TICK && b.world.tick > GO_TICK);
    a.socket.emit('dev', { do: 'place', member: a.welcome.you, ...at });
    const both = () => [a, b].map((p) => p.other(a.me.id).kart);
    await until('on the roof', () => both().every((k) => Math.hypot(k.x - at.x, k.z - at.z) < 0.5 && !k.air && Math.abs(k.y - roof) < 0.01));
    await wait(rtt + 300);
    for (const k of both()) expect(k).toMatchObject({ air: 0, airActions: 1 });
    const { resyncs } = a.predictor.stats;
    // The height each page shows on the ground, in order.
    const levels = [a, b].map(() => new Set<number>());
    [a, b].forEach((p, i) => { p.onFrame = () => { const k = p.other(a.me.id).kart; if (!k.air) levels[i].add(+k.y.toFixed(1)); }; });
    // Slowly, so that it drops onto what is right beside it.
    a.drive = () => (Math.abs(a.me.kart.y - roof) < 0.01 && Math.hypot(a.me.kart.vx, a.me.kart.vz) < 1.8 ? then : {});
    await until('the end', () => both().every((k) => !k.air && Math.abs(k.y - ends) < 0.01), 12000);
    a.drive = () => ({});
    await wait(rtt + 1200);
    const [mine, theirs] = both();
    for (const axis of ['x', 'y', 'z'] as const) expect(theirs[axis]).toBeCloseTo(mine[axis], 0);
    expect([mine.air, theirs.air]).toEqual([0, 0]);
    expect([...levels[1]].sort()).toEqual([...levels[0]].sort());
    expect(a.predictor.stats.resyncs).toBe(resyncs);
    for (const p of [a, b]) p.stop();
  });
});
