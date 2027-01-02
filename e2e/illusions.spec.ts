import { expect, test, type Page } from '@playwright/test';
import { arm, begin, finish, gather, type Client } from './online';

// Needs the rules of phase 3D.6 and phase-3d6/integration.patch.
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(90_000);

const listen = (page: Page) => page.evaluate(() => {
  const w = window as any, { audio } = kartDev, { effect, voice } = audio;
  w.heard = [];
  audio.effect = function (key: string, ...rest: any[]) { if (/^(stealth|decoy)/.test(key)) w.heard.push(key); return effect.call(this, key, ...rest); };
  audio.voice = function (cue: any, ...rest: any[]) { w.heard.push(`voice ${cue.key}`); return voice.call(this, cue, ...rest); };
});
const heard = (page: Page) => page.evaluate(() => (window as any).heard as string[]);
const times = async (page: Page, key: string) => (await heard(page)).filter((h) => h === key).length;
const tap = (page: Page) => page.keyboard.press('Space', { delay: 60 });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/illusions-${name}.png` });

for (const map of ['depot-07', 'bellshot-bay']) test.describe(`practice on ${map}`, () => {
  const problems: string[] = [];
  test.beforeEach(async ({ page }) => {
    problems.length = 0;
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
    await page.goto(`/?practice&map=${map}`);
    await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
    await listen(page);
  });
  test.afterEach(() => expect(problems).toEqual([]));

  test('Mr. India hides, says so once, and is spent by one dash', async ({ page }) => {
    await page.getByRole('button', { name: 'Mr. India' }).click();
    await tap(page);
    await expect(page.locator('#hud .stealth .own')).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, `${map}-hidden`);
    await tap(page);
    await expect.poll(() => times(page, 'stealth_lock')).toBe(1);
    await expect(page.locator('#hud .stealth .own')).toBeHidden({ timeout: 3000 });
    await shot(page, `${map}-dashed`);
    expect([await times(page, 'voice invisible'), await times(page, 'stealth_vanish')]).toEqual([1, 1]);
  });

  test('Teen Guna splits, marks for the driver, swaps once and leaves nothing behind', async ({ page }) => {
    const decoys = () => page.evaluate(() => kartDev.illusions().decoys);
    await page.getByRole('button', { name: 'Teen Guna Lagaan' }).click();
    await tap(page);
    await expect.poll(async () => (await decoys()).doubles).toBe(3);
    await expect(page.locator('#hud .decoys .own')).toBeVisible();
    await page.waitForTimeout(700);
    await shot(page, `${map}-split`);
    await expect.poll(async () => { await tap(page); return page.evaluate(() => kartDev.combat().splits[0]?.swapped); }, { timeout: 6000, intervals: [350] }).toBe(true);
    await shot(page, `${map}-swapped`);
    await expect.poll(async () => (await decoys()).doubles, { timeout: 10_000 }).toBe(0);
    await expect(page.locator('#hud .decoys .own')).toBeHidden();
    expect(await times(page, 'voice decoy')).toBe(1);
    expect(await page.evaluate(() => { const { me } = kartDev.combat(); return [me.kos, me.deaths]; })).toEqual([0, 0]);
  });
});

test('all items and the help fit in the practice panel at 1280 by 720', async ({ page }) => {
  await page.goto('/?practice');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await page.getByRole('button', { name: 'Teen Guna Lagaan' }).click();
  await shot(page, 'panel');
  const { gap, cut, over } = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll<HTMLElement>('#practice button')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect());
    const help = document.querySelector('#hint')?.getBoundingClientRect();
    const all = document.querySelector('#practice')!.getBoundingClientRect();
    return { gap: help ? help.top - all.bottom : 0, cut: boxes.filter((b) => b.bottom > innerHeight || b.right > innerWidth).length, over: help ? boxes.filter((b) => b.bottom > help.top + 1 && b.top < help.bottom - 1 && b.right > help.left + 1 && b.left < help.right - 1).length : 0 };
  });
  expect(gap).toBeGreaterThan(0);
  expect({ cut, over }).toEqual({ cut: 0, over: 0 });
});

/** The furthest any body on screen is from where one of the last frame would have rolled on to, whoever drives it. */
const follow = (c: Client) => c.page.evaluate(() => {
  const w = window as any;
  w.worst = 0; w.most = 0; w.following = true;
  let last: any[] = [], at = performance.now();
  const look = () => {
    if (!w.following) return;
    const now = kartDev.online.state().bodies as any[], t = performance.now(), dt = (t - at) / 1000;
    // Only while nobody comes or goes.
    if (now.length === last.length && now.length > 2) for (const b of now) w.worst = Math.max(w.worst, Math.min(...last.map((o) => Math.hypot(o.x - b.x, o.z - b.z))) - Math.max(b.v, 4) * dt);
    w.most = Math.max(w.most, now.length);
    [last, at] = [now, t];
    requestAnimationFrame(look);
  };
  look();
});

test('online: only the driver knows, and no body jumps at a swap', async ({ browser }) => {
  const { all } = await gather(browser, ['Ravi', 'Mia']), [a, b] = all;
  await begin(all);
  for (const c of all) await listen(c.page);
  const mine = (await a.fighter()).id;

  await arm(a, a, 'stealth');
  await a.tap();
  await expect.poll(async () => (await b.state()).stealth.hidden).toBe(1);
  await expect(a.page.locator('#hud .stealth .own')).toBeVisible();
  await expect(b.page.locator('#hud .stealth .own')).toBeHidden();
  expect((await b.state()).bodies.find((o: any) => o.id === mine).hidden).toBe(true);
  expect((await a.state()).bodies.find((o: any) => o.id === mine).hidden).toBe(false);
  await a.page.waitForTimeout(400);
  await a.tap();
  await expect.poll(async () => (await b.state()).stealth.hidden, { timeout: 5000 }).toBe(0);
  expect([await times(a.page, 'voice invisible'), await times(b.page, 'voice invisible'), await times(b.page, 'stealth_vanish')]).toEqual([1, 0, 0]);
  expect(await times(b.page, 'stealth_lock')).toBeLessThanOrEqual(1);

  await arm(a, a, 'decoys');
  await a.tap();
  for (const c of all) await expect.poll(async () => (await c.state()).decoys.doubles).toBe(3);
  await a.hold({ throttle: true });
  await a.page.waitForTimeout(700);
  for (const c of all) await follow(c);
  await a.hold(null);
  await a.page.bringToFront();
  await expect.poll(async () => { await tap(a.page); return (await a.state()).splits[0]?.swapped; }, { timeout: 6000, intervals: [350] }).toBe(true);
  await a.page.waitForTimeout(500);
  for (const c of all) await shot(c.page, `online-${c.name}`);
  const seen = await Promise.all(all.map((c) => c.page.evaluate(() => { const w = window as any; w.following = false; return { worst: w.worst, most: w.most }; })));
  console.log('largest jump of a body, in metres:', JSON.stringify(seen));
  for (const s of seen) { expect(s.most).toBe(5); expect(s.worst).toBeLessThan(1); }
  await expect(b.page.locator('#hud .decoys .own')).toBeHidden();
  expect((await heard(b.page)).filter((h) => /swap|denied/.test(h))).toEqual([]);
  expect(await times(a.page, 'voice decoy')).toBe(1);
  await finish(all);
});
