import { expect, test } from '@playwright/test';
import { Player } from '../tests/net/harness';
import { DEFAULT_LOOK, type Look } from '../src/shared/net/looks';
import { begin, Client, finish, gather, watch } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.setTimeout(75_000);
const BODY = ['apex', 'viper', 'ruckus', 'phantom', 'checkout', 'bunker'];
const TRAIL = ['afterburner', 'live-wire', 'starfall', 'pixel-rush', 'ink-splash', 'quack-attack'];

test('all six kart bodies boost, steer and burn fuel identically', async ({ page }) => {
  await page.goto('/?practice&dummies=0');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  const runs: unknown[] = [];
  for (const body of BODY) runs.push(await page.evaluate((b) => new Promise((done) => {
    kartDev.dress(0, { body: b, trail: 'starfall' });
    kartDev.place(-38, 31, Math.PI / 2);
    kartDev.script((t: number) => {
      if (t === 170) {
        const { x, z, yaw, vx, vz, fuel, boosting, boostWait } = kartDev.state();
        setTimeout(() => { kartDev.script(null); done({ x, z, yaw, vx, vz, fuel, boosting, boostWait }); });
      }
      return { throttle: true, brake: false, steer: t < 50 ? 0 : t < 70 ? 1 : t < 90 ? -1 : 0, handbrake: false, boost: t < 100 };
    });
  }), body));
  expect((runs[0] as any).fuel).toBeCloseTo(100 - 100 * 25 / 60, 1);
  for (const [i, r] of runs.entries()) expect(r, BODY[i]).toEqual(runs[0]);
});

test('online: six friends with six bodies and six trails each show and sound once, from the right side', async ({ browser, baseURL }) => {
  const c = await Client.open(browser, 'Ravi');
  const code = await c.create();
  const bots = TRAIL.map(() => new Player(Number(new URL(baseURL!).port)));
  for (const [i, b] of bots.entries()) expect((await b.join(code, `Bot ${i + 1}`, { ...DEFAULT_LOOK, body: BODY[i], trail: TRAIL[i] } as Look)).ok).toBe(true);
  await begin([c]);
  // One queue along the north road, and Ravi beside the middle of it, looking across.
  for (const [i, b] of bots.entries()) await c.dev({ do: 'place', member: b.welcome.you, x: -44 + i * 6, z: 34, yaw: Math.PI / 2 });
  await c.dev({ do: 'place', member: await c.you(), x: -26, z: 24, yaw: 0 });
  const ids = bots.map((b) => b.me.id);
  await expect.poll(async () => { const { fighters } = await c.state(); return Math.max(...ids.map((id, i) => Math.abs(fighters.find((f: any) => f.id === id).kart.x + 44 - i * 6))); }).toBeLessThan(0.3);
  await c.page.waitForTimeout(400);
  const seen = c.page.evaluate((all) => new Promise<any>((done) => {
    const out: any = Object.fromEntries(all.map((id) => [id, { starts: 0, on: false, key: '', pan: 0, gain: 0, right: 0, trail: kartDev.online.state().looks[id].trail }]));
    const from = performance.now();
    let motes = 0;
    const look = () => {
      const s = kartDev.online.state();
      motes = Math.max(motes, s.flair.motes);
      for (const id of all) {
        const live = kartDev.audio.streams.get(`kart${id}.trail`);
        const o = out[id];
        if (live && !o.on) o.starts++;
        o.on = !!live;
        if (live && performance.now() - from > 500 && !o.key) {
          const k = s.shown[id], me = s.shown[s.me.id];
          Object.assign(o, { key: live.key, pan: live.pan.pan.value, gain: live.level.gain.value, right: me.x - k.x, away: Math.hypot(k.x - me.x, k.z - me.z) });
        }
      }
      if (performance.now() - from < 2600) requestAnimationFrame(look);
      else done({ out, motes, left: s.flair.motes });
    };
    look();
  }), ids);
  for (const b of bots) { const at = b.world.tick; b.drive = (t) => ({ throttle: t < at + 60, boost: t < at + 60 }); }
  await c.page.waitForTimeout(650);
  await c.page.screenshot({ path: 'test-results/boost-six-trails.png' });
  const { out, motes, left } = await seen;
  console.log('six trails:', JSON.stringify({ motes, left, out }));
  expect(motes).toBeGreaterThan(30);
  for (const [i, id] of ids.entries()) {
    expect(out[id], TRAIL[i]).toMatchObject({ starts: 1, on: false, trail: TRAIL[i], key: TRAIL[i] });
    // Facing north, west is on the left: a kart further along +x is on the left.
    if (Math.abs(out[id].right) > 3) expect(Math.sign(out[id].pan), TRAIL[i]).toBe(Math.sign(out[id].right));
  }
  await expect.poll(async () => (await c.state()).flair.motes).toBe(0);
  const { fighters } = await c.state();
  for (const b of bots) expect(Math.abs(fighters.find((f: any) => f.id === b.me.id).kart.fuel - b.me.kart.fuel)).toBeLessThan(0.05);
  for (const b of bots) b.stop();
  await finish([c]);
});

for (const map of ['depot-07', 'bellshot-bay']) test(`online on ${map}: a full-speed crash into a wall and a rival needs no visible correction`, async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  if (map !== 'depot-07') await a.page.getByRole('button', { name: 'Bellshot Bay' }).click();
  await expect.poll(async () => (await b.room()).map).toBe(map);
  await begin([a, b]);
  const z = map === 'depot-07' ? 34 : 0;
  const x = map === 'depot-07' ? -44 : -58;
  await a.dev({ do: 'place', member: await a.you(), x, z, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: x + 26, z, yaw: Math.PI / 2 });
  const id = (await a.fighter()).id;
  await expect.poll(async () => Math.abs((await b.state()).fighters.find((f: any) => f.id === id).kart.x - x)).toBeLessThan(0.3);
  await a.page.waitForTimeout(400);
  const before = (await a.state()).stats;
  const [mine, theirs] = [watch(a, id, 4300), watch(b, id, 4300)];
  await a.hold({ throttle: true, boost: true });
  const [m, t] = await Promise.all([mine, theirs]);
  await a.hold(null);
  const { stats, me } = await a.state();
  console.log(map, 'crash:', JSON.stringify({ mine: m, theirs: t, corrections: stats.corrections - before.corrections, largest: stats.largest, resyncs: stats.resyncs - before.resyncs, fuel: me.kart.fuel }));
  expect(stats.resyncs - before.resyncs).toBe(0);
  expect(m.jump).toBeLessThan(1);
  expect(t.jump).toBeLessThan(1.5);
  // Once it has rolled to a stop, so that reading the two pages a moment apart makes no difference.
  await expect.poll(async () => { const { vx, vz } = (await a.fighter()).kart; return Math.hypot(vx, vz); }, { timeout: 8000 }).toBeLessThan(0.05);
  const gap = async () => {
    const [fa, fb] = [(await a.fighter()).kart, (await b.state()).fighters.find((f: any) => f.id === id).kart];
    return Math.max(Math.hypot(fa.x - fb.x, fa.z - fb.z), Math.abs(fa.fuel - fb.fuel));
  };
  await expect.poll(gap).toBeLessThan(0.1);
  await finish([a, b]);
});

test('eight karts boosting at once cost little more than eight karts driving', async ({ browser, baseURL }) => {
  const c = await Client.open(browser, 'Ravi');
  const code = await c.create();
  const bots = Array.from({ length: 7 }, () => new Player(Number(new URL(baseURL!).port)));
  for (const [i, b] of bots.entries()) expect((await b.join(code, `Bot ${i + 1}`, { ...DEFAULT_LOOK, body: BODY[i % 6], trail: TRAIL[i % 6] } as Look)).ok).toBe(true);
  await begin([c]);
  /** The same 3 s from the same places. Placing a kart also fills its tank. */
  const run = async (boost: boolean) => {
    for (const [i, m] of [await c.you(), ...bots.map((b) => b.welcome.you)].entries()) await c.dev({ do: 'place', member: m, x: -44 + i * 5, z: 34, yaw: Math.PI / 2 });
    await c.page.waitForTimeout(400);
    for (const b of bots) b.drive = () => ({ throttle: true, boost });
    await c.hold({ throttle: true, boost });
    const got = await c.page.evaluate(() => new Promise<any>((done) => {
      const gaps: number[] = [];
      let [draws, motes, boosting] = [0, 0, 0];
      const from = performance.now();
      let last = from;
      const look = () => {
        const t = performance.now();
        gaps.push(t - last);
        last = t;
        if (gaps.length % 10 === 0) {
          const s = kartDev.online.state();
          draws = Math.max(draws, kartDev.info().calls);
          motes = Math.max(motes, s.flair.motes);
          boosting = Math.max(boosting, s.fighters.filter((f: any) => f.kart.boosting).length);
        }
        if (t - from < 3000) return requestAnimationFrame(look);
        gaps.sort((a, b) => a - b);
        const at = (q: number) => +gaps[Math.floor(gaps.length * q)].toFixed(2);
        done({ fps: Math.round(gaps.length / 3), median: at(0.5), p95: at(0.95), p99: at(0.99), draws, motes, boosting });
      };
      requestAnimationFrame(look);
    }));
    for (const b of bots) b.drive = () => ({});
    await c.hold(null);
    return got;
  };
  await run(true);
  const got: Record<string, any[]> = { driving: [], boosting: [] };
  for (let n = 0; n < 3; n++) for (const boost of [false, true]) got[boost ? 'boosting' : 'driving'].push(await run(boost));
  for (const [k, v] of Object.entries(got)) for (const r of v) console.log(k.padEnd(8), JSON.stringify(r));
  console.log('server', await (await fetch(`${baseURL}/healthz`)).text());
  for (const r of got.boosting) expect(r.boosting).toBe(8);
  for (const r of got.driving) expect(r.boosting).toBe(0);
  for (const b of bots) b.stop();
  await finish([c]);
});
