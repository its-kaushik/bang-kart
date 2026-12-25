import { expect, test, type Page } from '@playwright/test';
import { begin, Client, faceOff, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const problems = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
});
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

const meter = (page: Page) => page.locator('#hud .boost');
const streams = (page: Page): Promise<string[]> => page.evaluate(() => kartDev.audio.stats().streams);
const kart = (page: Page) => page.evaluate(() => kartDev.combat().me.kart);

for (const trail of ['none', 'starfall']) test(`practice: E burns, shows and sounds until it is let go (${trail})`, async ({ page }) => {
  await page.goto('/?practice&dummies=0');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5 && kartDev.audio.stats().made > 0 && !kartDev.audio.stats().making);
  await page.evaluate((t) => { kartDev.dress(0, { trail: t }); kartDev.place(-38, 31, Math.PI / 2); }, trail);
  await expect(meter(page)).toHaveAttribute('data-state', 'ready');
  // E alone does nothing.
  await page.keyboard.down('e');
  await page.waitForTimeout(200);
  expect((await kart(page)).fuel).toBe(100);
  await page.keyboard.down('w');
  await expect(meter(page)).toHaveAttribute('data-state', 'burning');
  await expect.poll(async () => (await page.evaluate(() => kartDev.flair())).motes).toBeGreaterThan(0);
  const mine = `kart${await page.evaluate(() => kartDev.combat().me.id)}.trail`;
  await expect.poll(async () => (await streams(page)).filter((s) => s === mine)).toEqual([mine]);
  await page.screenshot({ path: `test-results/boost-practice-${trail}.png` });
  await page.keyboard.up('e');
  await expect(meter(page)).not.toHaveAttribute('data-state', 'burning');
  await expect.poll(async () => (await page.evaluate(() => kartDev.flair())).motes).toBe(0);
  await expect.poll(async () => await streams(page)).not.toContain(mine);
  await page.keyboard.up('w');
});

test('practice: a dry tank says what to do, and pausing or a respawn leaves nothing burning', async ({ page }) => {
  await page.goto('/?practice&dummies=0');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await page.keyboard.down('w');
  // Circles in the open, so it can burn the whole tank.
  await page.evaluate(() => { kartDev.place(-20, 31, Math.PI / 2); kartDev.script(() => ({ throttle: true, brake: false, steer: 1, handbrake: false, boost: true })); });
  // Held past the last of the fuel it goes into emergency thrust and overheats. Only then is it a dry tank.
  await expect(meter(page)).toHaveAttribute('data-state', 'over', { timeout: 8000 });
  await expect(meter(page)).toHaveAttribute('data-state', 'overheated', { timeout: 4000 });
  await expect(meter(page)).toHaveAttribute('data-state', 'spent', { timeout: 8000 });
  await expect(meter(page)).toContainText('Let go of E');
  // Fuel came back during the lockout. A fresh press burns it, and letting go near the end leaves a low tank.
  await page.evaluate(() => {
    let ticks = 0, done = false;
    kartDev.script(() => {
      done ||= ticks++ > 10 && kartDev.state().fuel < 10;
      return { throttle: !done, brake: false, steer: 1, handbrake: false, boost: ticks > 10 && !done };
    });
  });
  await expect(meter(page)).toHaveAttribute('data-state', 'burning');
  await expect(meter(page)).toHaveAttribute('data-state', /empty|low/, { timeout: 10_000 });
  await page.evaluate(() => kartDev.script(null));

  await page.keyboard.press('r');
  await expect(meter(page)).toHaveAttribute('data-state', 'ready');
  await page.keyboard.down('e');
  await expect(meter(page)).toHaveAttribute('data-state', 'burning');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await streams(page)).filter((s) => s.endsWith('.trail'))).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(meter(page)).toHaveAttribute('data-state', 'ready');
});

test('online: a friend sees and hears the equipped trail, and both see it stop with the same fuel', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await a.page.getByRole('button', { name: 'Change look' }).click();
  await a.page.locator('[data-tab=trail]').click();
  await a.page.locator('button[data-trail="starfall"]').click();
  await a.page.locator('.g-try').click();
  await begin([a, b]);
  for (const c of [a, b]) await expect(meter(c.page)).toHaveAttribute('data-state', 'ready');
  // Mia follows behind, facing the same way.
  await faceOff(a, b, -9);
  await a.dev({ do: 'place', member: await b.you(), x: -31, z: 31, yaw: Math.PI / 2 });
  const id = (await a.fighter()).id;
  const seen = async (c: Client) => (await c.state()).flair.motes;
  await a.hold({ throttle: true, boost: true });
  await Promise.all([a, b].map((c) => expect.poll(() => seen(c), { intervals: [50] }).toBeGreaterThan(5)));
  await expect.poll(() => streams(b.page), { intervals: [50] }).toContain(`kart${id}.trail`);
  await Promise.all([a, b].map((c, i) => c.page.screenshot({ path: `test-results/boost-online-${i ? 'rival' : 'driver'}.png` })));
  await expect(meter(b.page)).toHaveAttribute('data-state', 'ready');
  await a.hold(null);
  await Promise.all([a, b].map((c) => expect.poll(() => seen(c), { intervals: [50] }).toBe(0)));
  await expect.poll(() => streams(b.page)).not.toContain(`kart${id}.trail`);
  const fuel = async (c: Client) => (await c.state()).fighters.find((f: any) => f.id === id).kart.fuel;
  const left = await fuel(a);
  expect(left).toBeLessThan(100);
  expect(left).toBeGreaterThan(20);
  await expect.poll(async () => Math.abs(await fuel(a) - await fuel(b))).toBeLessThan(0.6);
  await finish([a, b]);
});
