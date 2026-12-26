import { expect, test } from '@playwright/test';
import { slowLine } from '../tests/net/slowLine';
import { arm, begin, faceOff, finish, gather, watch } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.setTimeout(75_000);

/** Both browsers reach the server through a line that delays everything. Loss shows up as TCP shows it: a resend, and a wait. */
for (const [rtt, jitter, loss] of [[50, 0, 0], [100, 0, 0], [150, 0, 0], [200, 0, 0], [100, 20, 0.02]]) {
  test(`plays over ${rtt} ms${loss ? `, ${jitter} ms jitter and ${loss * 100}% resends` : ''}`, async ({ browser, baseURL }) => {
    const target = Number(new URL(baseURL!).port);
    const lines = await Promise.all([0, 1].map(() => slowLine(target, rtt / 2, jitter, loss)));
    const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia'], lines.map((l) => `http://localhost:${l.port}`));
    await begin([a, b], 300);
    await expect.poll(() => a.page.evaluate(() => kartDev.online.ping()), { timeout: 8000 }).toBeGreaterThan(rtt * 0.7);

    // Weaving karts, far apart, each as seen by its driver and by the other.
    await a.dev({ do: 'place', member: await a.you(), x: -44, z: 34, yaw: Math.PI / 2 });
    await a.dev({ do: 'place', member: await b.you(), x: 44, z: -34, yaw: -Math.PI / 2 });
    // On both screens before anything is measured: on a bad line this can take a while.
    const { you, them } = { you: await a.you(), them: await b.you() };
    for (const c of [a, b]) {
      await expect.poll(async () => Math.abs((await c.fighter(you)).kart.x + 44) + Math.abs((await c.fighter(them)).kart.x - 44), { timeout: 8000 }).toBeLessThan(0.5);
    }
    await a.page.waitForTimeout(400);
    const [fa, fb] = [(await a.fighter()).id, (await b.fighter()).id];
    const start = await a.state();
    for (const c of [a, b]) await c.page.evaluate(() => {
      // Counted from here, so every run drives the same line.
      let n = 0;
      kartDev.online.script(() => ({ throttle: true, steer: [1, -1, -1, 1][Math.floor(n++ / 7) % 4] }));
    });
    const [own, other] = [await Promise.all([watch(a, fa, 2400), watch(b, fa, 2400)]), (await a.state()).stats];
    // Let go: the kart must stop on the server too, not run on.
    await Promise.all([a.hold(null), b.hold(null)]);
    await expect.poll(async () => { const { vx, vz } = (await b.fighter(await a.you())).kart; return Math.hypot(vx, vz); }, { timeout: 9000 }).toBeLessThan(0.6);
    await expect.poll(async () => {
      const [p, q] = [(await a.fighter()).kart, (await b.fighter(await a.you())).kart];
      return Math.hypot(p.x - q.x, p.z - q.z);
    }, { timeout: 6000 }).toBeLessThan(0.1);
    console.log(`${rtt} ms ${jitter ? '+ jitter, loss' : ''} ping ${await a.page.evaluate(() => kartDev.online.ping())} | own kart: jump ${own[0].jump.toFixed(2)} m over ${own[0].travelled.toFixed(0)} m, ${own[0].frames} frames, ${own[0].backwards} back`
      + ` | seen by the other: jump ${own[1].jump.toFixed(2)} m, ${own[1].backwards} back | corrections ${other.corrections - start.stats.corrections}, late ${other.missed - start.stats.missed}, resyncs ${other.resyncs - start.stats.resyncs}`);
    expect(own[0].travelled).toBeGreaterThan(20);
    expect(own[0].jump).toBeLessThan(loss ? 1.6 : 0.8);
    expect(own[1].jump).toBeLessThan(loss ? 2.5 : 1.6);

    // What you aim at is what gets hit, once.
    await faceOff(a, b);
    await arm(a, b, 'rocket');
    await b.tap();
    await expect.poll(async () => (await a.fighter()).deaths, { timeout: 6000 }).toBe(1);
    await a.page.waitForTimeout(rtt + 300);
    for (const c of [a, b]) {
      expect(await c.fighter(await b.you())).toMatchObject({ kos: 1 });
      await expect(c.page.locator('#match .m-feed li')).toHaveCount(1);
    }
    expect(fb).not.toBe(fa);
    await finish([a, b]);
    for (const l of lines) l.stop();
  });
}
