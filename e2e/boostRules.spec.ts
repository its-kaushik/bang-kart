import { expect, test, type Page } from '@playwright/test';
import { slowLine } from '../tests/net/slowLine';
import { begin, finish, gather, type Client } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.setTimeout(75_000);
const state = (page: Page) => page.evaluate(() => kartDev.state());

for (const map of ['depot-07', 'bellshot-bay']) {
  test(`practice on ${map}: E boosts with the throttle, and stops on release, brake and pause`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    await page.goto(`/?practice&dummies=0&map=${map}`);
    await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
    expect(await page.evaluate(() => kartDev.map().practice)).toBe(map);
    if (map === 'depot-07') await page.evaluate(() => kartDev.place(-44, 34, Math.PI / 2));

    await page.keyboard.down('KeyE');
    await page.waitForTimeout(300);
    expect(await state(page)).toMatchObject({ fuel: 100, boosting: 0 });
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => kartDev.state().speed > 24, null, { timeout: 5000 });
    expect((await state(page)).boosting).toBe(1);

    await page.keyboard.up('KeyE');
    await page.waitForFunction(() => kartDev.state().boosting === 0);
    const { fuel } = await state(page);
    expect(fuel).toBeLessThan(80);
    await page.waitForTimeout(400);
    expect((await state(page)).fuel).toBe(fuel);

    // Brake wins over both.
    await page.keyboard.down('KeyE');
    await page.waitForFunction(() => kartDev.state().boosting === 1);
    await page.keyboard.down('KeyS');
    await page.waitForFunction(() => kartDev.state().boosting === 0);
    await page.keyboard.up('KeyS');

    // The menu lets go, and the key that is still down does nothing afterwards.
    await page.waitForFunction(() => kartDev.state().boosting === 1);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    expect((await state(page)).boosting).toBe(0);
    expect(problems).toEqual([]);
  });

  test(`online on ${map}: a friend sees the boost start, the same speed and the same tank after it stops`, async ({ browser }) => {
    const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
    if (map !== 'depot-07') await a.page.getByRole('button', { name: 'Bellshot Bay' }).click();
    await expect.poll(async () => (await b.room()).map).toBe(map);
    await begin([a, b]);
    const you = await a.you();
    await a.dev(map === 'depot-07' ? { do: 'place', member: you, x: -44, z: 34, yaw: Math.PI / 2 } : { do: 'place', member: you, x: -58, z: 0, yaw: Math.PI / 2 });
    // Starts are shuffled, so keep the friend off the road, on open ground.
    const [x, aside] = map === 'depot-07' ? [-44, { x: 40, z: -34 }] : [-58, { x: 30, z: 38 }];
    await a.dev({ do: 'place', member: await b.you(), ...aside, yaw: 0 });
    await expect.poll(async () => Math.abs((await b.fighter(you)).kart.x - x)).toBeLessThan(0.5);
    await expect.poll(async () => Math.abs((await a.fighter(await b.you())).kart.x - aside.x)).toBeLessThan(0.5);

    const id = (await a.fighter()).id;
    const watching = b.page.evaluate((f) => new Promise<{ starts: number; top: number }>((done) => {
      let [starts, top, was, quiet] = [0, 0, 0, 0];
      const look = () => {
        const { kart } = kartDev.online.state().fighters.find((o: any) => o.id === f);
        if (kart.boosting && !was) starts++;
        was = kart.boosting;
        top = Math.max(top, Math.hypot(kart.vx, kart.vz));
        quiet = starts && !was ? quiet + 1 : 0;
        if (quiet > 30) done({ starts, top });
        else requestAnimationFrame(look);
      };
      look();
    }), id);
    await a.page.bringToFront();
    await a.page.keyboard.down('KeyW');
    await a.page.keyboard.down('KeyE');
    await a.page.waitForTimeout(1500);
    await a.page.keyboard.up('KeyE');
    await a.page.keyboard.up('KeyW');
    const seen = await watching;
    expect(seen.starts).toBe(1);
    expect(seen.top).toBeGreaterThan(22.5);
    const [mine, theirs] = [(await a.fighter()).kart, (await b.fighter(you)).kart];
    expect(mine.fuel).toBeLessThan(75);
    expect(theirs.fuel).toBeCloseTo(mine.fuel, 1);
    expect((await b.fighter()).kart.fuel).toBe(100);
    console.log(map, JSON.stringify({ ...seen, fuel: mine.fuel }));
    await finish([a, b]);
  });
}

const meter = (c: Client) => c.page.locator('#hud .boost');
const streams = (c: Client): Promise<string[]> => c.page.evaluate(() => kartDev.audio.stats().streams.filter((s: string) => s.endsWith('.trail')));
/** The first on the north road, everyone else beside it: out of the way, but close enough to hear. */
const clearRoad = async (all: Client[]) => {
  for (const [i, c] of all.entries()) await all[0].dev({ do: 'place', member: await c.you(), x: -44, z: i ? 30 - i * 6 : 34, yaw: i ? 0 : Math.PI / 2 });
  for (const c of all) await expect.poll(async () => Math.hypot((await c.fighter(await all[0].you())).kart.x + 44, (await c.fighter(await all[0].you())).kart.z - 34)).toBeLessThan(0.5);
};

test('4.2 s away refills nothing, and a match that ends mid-boost leaves nothing on for the rematch', async ({ browser }) => {
  const { all, code } = await gather(browser, ['Ravi', 'Mia', 'Zoya']);
  const [a, b, c] = all;
  await begin(all, 22);
  await clearRoad(all);
  const you = await a.you();
  await a.hold({ throttle: true, boost: true });
  await expect.poll(async () => (await a.fighter()).kart.fuel, { intervals: [50] }).toBeLessThan(60);
  await a.page.goto('about:blank');
  await expect.poll(async () => (await b.fighter(you)).kart.boosting).toBe(0);
  await expect.poll(() => streams(b)).toEqual([]);
  await a.page.waitForTimeout(4200);
  const { fuel } = (await b.fighter(you)).kart;
  expect(await b.fighter(you)).toMatchObject({ away: true });
  // It rolls for 3 s before it is taken off the track, and the third of those wins back 5. The page was also a few ticks ahead.
  expect(fuel).toBeLessThan(67);
  await a.goto(`/?room=${code}`);
  await a.playing();
  expect(await a.you()).toBe(you);
  await expect.poll(async () => (await a.fighter()).alive).toBe(true);
  for (const p of all) expect((await p.fighter(you)).kart).toMatchObject({ fuel: expect.closeTo(fuel, 2), boosting: 0 });
  await expect(meter(a)).toHaveAttribute('data-state', 'ready');
  expect(await a.page.evaluate(() => kartDev.online.state().flair.motes)).toBe(0);

  // Firing as the clock runs out.
  await b.playing(180 + 20.5 * 60);
  await b.hold({ throttle: true, boost: true });
  await expect(meter(b)).toHaveAttribute('data-state', 'burning');
  for (const p of all) await expect(p.page.locator('.s-table tbody tr')).toHaveCount(3, { timeout: 15_000 });
  for (const p of all) await expect.poll(() => streams(p)).toEqual([]);
  await b.hold(null);
  // The host may have changed while Ravi was away.
  const host = (await a.room()).host;
  const starter = host === you ? a : host === await b.you() ? b : c;
  await starter.page.getByRole('button', { name: 'Rematch' }).click();
  await Promise.all(all.map((p) => p.playing(5)));
  for (const p of all) {
    await expect(meter(p)).toHaveAttribute('data-state', 'ready');
    for (const f of (await p.state()).fighters) expect(f.kart).toMatchObject({ fuel: 100, boosting: 0 });
  }
  await finish(all, true);
});

for (const [rtt, jitter, loss] of [[100, 20, 0.02], [200, 0, 0]]) {
  test(`over ${rtt} ms${loss ? ' with jitter and resends' : ''}, a friend sees and hears one boost, and the tanks agree`, async ({ browser, baseURL }) => {
    const lines = await Promise.all([0, 1].map(() => slowLine(Number(new URL(baseURL!).port), rtt / 2, jitter, loss)));
    const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia'], lines.map((l) => `http://localhost:${l.port}`));
    await begin([a, b]);
    await clearRoad([a, b]);
    await a.page.waitForTimeout(400);
    const id = (await a.fighter()).id;
    const watching = Promise.all([a, b].map((c) => c.page.evaluate((f) => new Promise<number>((done) => {
      let [starts, on, quiet] = [0, false, 0];
      const from = performance.now();
      const look = () => {
        const now = kartDev.audio.stats().streams.includes(`kart${f}.trail`);
        if (now && !on) starts++;
        on = now;
        quiet = starts && !on ? quiet + 1 : 0;
        if (quiet > 40 || performance.now() - from > 9000) done(starts);
        else requestAnimationFrame(look);
      };
      look();
    }), id)));
    await a.page.evaluate(() => { let left = 90; kartDev.online.script(() => ({ throttle: left > 0, boost: left-- > 0 })); });
    expect(await watching).toEqual([1, 1]);
    const fuel = async (c: Client) => (await c.state()).fighters.find((f: any) => f.id === id).kart.fuel;
    await expect.poll(async () => Math.abs(await fuel(a) - await fuel(b)), { timeout: 6000 }).toBeLessThan(0.05);
    console.log(`${rtt} ms: fuel left ${(await fuel(a)).toFixed(2)}, expected 62.5`);
    expect(Math.abs(await fuel(a) - 62.5)).toBeLessThan(loss ? 6 : 1.5);
    await finish([a, b], true);
    for (const l of lines) l.stop();
  });
}
