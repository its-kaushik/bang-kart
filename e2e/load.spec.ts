import { expect, test } from '@playwright/test';
import { Player } from '../tests/net/harness';
import { begin, Client, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

const weave = () => {
  let n = 0;
  kartDev.online.script(() => ({ throttle: true, steer: [0, 1, 0, -1, 1][Math.floor(n++ / 25) % 5], fire: n % 40 < 5 }));
};
/** Frame rate, traffic and server time over a few seconds of play. */
async function measure(c: Client, base: string, ms = 8000) {
  const seen = await c.page.evaluate((time) => new Promise<any>((done) => {
    const from = { t: performance.now(), traffic: kartDev.online.traffic(), stats: kartDev.online.state().stats };
    const gaps: number[] = [];
    let last = from.t;
    const look = () => {
      const t = performance.now();
      gaps.push(t - last);
      last = t;
      if (t - from.t < time) return requestAnimationFrame(look);
      gaps.sort((a, b) => a - b);
      const [now, stats, s] = [kartDev.online.traffic(), kartDev.online.state().stats, (t - from.t) / 1000];
      done({
        fps: Math.round(gaps.length / s), frameP95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), inKBs: +((now.in - from.traffic.in) / 1024 / s).toFixed(1),
        outKBs: +((now.out - from.traffic.out) / 1024 / s).toFixed(1), snapshotsHz: +((now.snapshots - from.traffic.snapshots) / s).toFixed(1),
        corrections: stats.corrections - from.stats.corrections, resyncs: stats.resyncs - from.stats.resyncs,
      });
    };
    requestAnimationFrame(look);
  }), ms);
  return { ...seen, server: (await (await fetch(`${base}/healthz`)).json()) };
}

test('eight players: one real browser and seven simulated clients', async ({ browser, baseURL }) => {
  const c = await Client.open(browser, 'Ravi');
  const code = await c.create();
  const bots = Array.from({ length: 7 }, () => new Player(Number(new URL(baseURL!).port)));
  for (const [i, b] of bots.entries()) {
    expect((await b.join(code, `Bot ${i + 1}`)).ok).toBe(true);
    b.drive = (t) => ({ throttle: true, steer: [0, 1, 0, -1, 1][Math.floor((t + i * 37) / 25) % 5], fire: (t + i * 9) % 40 < 5 });
  }
  const ninth = new Player(Number(new URL(baseURL!).port));
  expect(await ninth.join(code)).toMatchObject({ ok: false, error: 'full' });
  ninth.stop();
  await begin([c]);
  await c.page.evaluate(weave);
  const got = await measure(c, baseURL!);
  console.log('1 rendered + 7 simulated:', JSON.stringify(got));
  await c.page.screenshot({ path: 'test-results/eight-players.png' });
  expect((await c.state()).fighters).toHaveLength(8);
  expect(got.snapshotsHz).toBeGreaterThan(17);
  expect(got.server.tickMs.p99).toBeLessThan(8);
  for (const b of bots) b.stop();
  await finish([c]);
});

test('eight players: eight real browsers on this one computer', async ({ browser, baseURL }) => {
  const { all } = await gather(browser, ['Ravi', 'Mia', 'Zoya', 'Kabir', 'Asha', 'Dev', 'Tara', 'Neel']);
  await begin(all);
  await Promise.all(all.map((c) => c.page.evaluate(weave)));
  const got = await Promise.all(all.slice(0, 3).map((c) => measure(c, baseURL!)));
  console.log('8 rendered on one GPU:', JSON.stringify(got));
  for (const c of all) expect((await c.state()).fighters).toHaveLength(8);
  await finish(all);
});
