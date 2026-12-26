import { expect, test, type Page } from '@playwright/test';
import { begin, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(75_000);

/** Notes every one-shot sound, and everything the meter, the gauge and the reward notices said. */
const listen = (page: Page) => page.evaluate(() => {
  const w = window as any;
  w.heard = []; w.said = [];
  const { audio } = kartDev, effect = audio.effect;
  audio.effect = function (key: string, at: any, shape: any) { w.heard.push({ key, far: !!at }); return effect.apply(this, [key, at, shape]); };
  const look = () => {
    const seen = (s: string) => [...document.querySelectorAll<HTMLElement>(`#hud ${s}`)].filter((e) => e.offsetParent).map((e) => e.textContent!.trim());
    for (const s of [...seen('.heat.on'), ...seen('.rewards .on'), ...seen('.boost .wait').map((n) => n && `locked ${n}`)]) if (s && !w.said.includes(s)) w.said.push(s);
    requestAnimationFrame(look);
  };
  look();
});
const told = (page: Page): Promise<{ heard: { key: string; far: boolean }[]; said: string[] }> => page.evaluate(() => ({ heard: (window as any).heard, said: (window as any).said }));
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/ram-${name}.png` });

test.describe('practice', () => {
  const problems: string[] = [];
  test.beforeEach(async ({ page }) => {
    problems.length = 0;
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    await page.goto('/?practice&map=depot-07');
    await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
    await listen(page);
  });
  test.afterEach(() => expect(problems).toEqual([]));

  test('a held E goes into overboost, overheats, counts down and comes back', async ({ page }) => {
    await page.evaluate(() => { kartDev.place(-44, 34, Math.PI / 2); kartDev.script((t: number) => ({ throttle: true, brake: false, steer: t > 90 ? 0.6 : 0, handbrake: false, boost: t < 480 })); });
    await page.waitForFunction(() => kartDev.state().boosting === 3 && kartDev.state().heat > 60, null, { timeout: 10_000 });
    await shot(page, 'overboost');
    await page.waitForFunction(() => kartDev.state().overheat > 0 && kartDev.state().overheat < 260);
    await shot(page, 'overheated');
    await page.waitForFunction(() => kartDev.state().overheat === 0, null, { timeout: 8000 });
    await page.waitForTimeout(500);
    await shot(page, 'ready');
    const { said } = await told(page);
    console.log('practice heat:', JSON.stringify(said));
    expect(said).toContain('Overheated 5');
    for (const n of [5, 4, 3, 2, 1]) expect(said).toContain(`locked ${n}`);
    expect(said.some((s) => /ready/i.test(s))).toBe(true);
  });

  test('ramming a dummy shows one hit and pays once', async ({ page }) => {
    await page.evaluate(() => { kartDev.pose(0, -8, 31, 0); kartDev.place(-30, 31, Math.PI / 2); kartDev.script((t: number) => ({ throttle: t < 130, brake: false, steer: 0, handbrake: false, boost: t < 130 })); });
    await page.waitForFunction(() => (window as any).said.some((s: string) => /RAM/i.test(s)), null, { timeout: 6000 });
    await shot(page, 'hit');
    await page.waitForTimeout(1200);
    const { said, heard } = await told(page);
    console.log('practice ram:', JSON.stringify({ said, heard: heard.map((h) => h.key) }));
    expect(said.filter((s) => /RAM/i.test(s))).toEqual([expect.stringMatching(/^\+15\s*RAM$/i)]);
  });
});

test('online: both sides see a ram once, and only the attacker is told of the fuel', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b]);
  await a.dev({ do: 'place', member: await a.you(), x: -36, z: 31, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: -12, z: 31, yaw: 0 });
  await expect.poll(async () => Math.abs((await b.fighter()).kart.x + 12)).toBeLessThan(0.5);
  await expect.poll(async () => Math.abs((await a.fighter()).kart.x + 36)).toBeLessThan(0.5);
  await listen(a.page);
  await listen(b.page);
  await a.page.evaluate(() => { let from = 0; kartDev.online.script((t: number) => { from ||= t; return { throttle: t - from < 100, boost: t - from < 100 }; }); });
  await a.page.waitForFunction(() => (window as any).said.some((s: string) => /RAM/i.test(s)), null, { timeout: 8000 });
  await a.page.waitForTimeout(1200);
  await a.hold(null);
  const [mine, theirs] = [await told(a.page), await told(b.page)];
  console.log('online ram:', JSON.stringify({ mine: mine.said, theirs: theirs.said, heardA: mine.heard.map((h) => h.key), heardB: theirs.heard.map((h) => h.key) }));
  expect(mine.said.filter((s) => /RAM/i.test(s))).toHaveLength(1);
  expect(theirs.said).toEqual([]);
  for (const { heard } of [mine, theirs]) expect(heard.filter((h) => h.key === 'bump')).toHaveLength(1);
  await finish([a, b]);
});

test('online: a rival sees and hears an overboost, without the personal notices', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b]);
  await a.dev({ do: 'place', member: await a.you(), x: -44, z: 34, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: -30, z: 26, yaw: 0 });
  await listen(a.page);
  await listen(b.page);
  await a.page.evaluate(() => { let from = 0; kartDev.online.script((t: number) => { from ||= t; const n = t - from; return { throttle: true, boost: n < 480, steer: n > 60 ? 1 : 0 }; }); });
  await expect.poll(async () => (await b.state()).fighters.some((f: any) => f.kart.boosting === 3), { timeout: 12_000, intervals: [50] }).toBe(true);
  await shot(b.page, 'rival-overboost');
  await expect.poll(async () => (await a.fighter()).kart.overheat, { timeout: 8000, intervals: [50] }).toBeGreaterThan(0);
  await expect.poll(async () => (await a.fighter()).kart.overheat, { timeout: 8000, intervals: [50] }).toBe(0);
  await a.page.waitForTimeout(500);
  const [mine, theirs] = [await told(a.page), await told(b.page)];
  console.log('online heat:', JSON.stringify({ mine: mine.said, theirs: theirs.said, heardB: theirs.heard.map((h) => h.key) }));
  expect(mine.said).toContain('Overheated 5');
  // Which of them depends on whether any fuel came back.
  expect(mine.said.some((s) => /^(Boost ready!|Cooled\. No fuel)$/.test(s))).toBe(true);
  expect(theirs.said).toEqual([]);
  await finish([a, b]);
});
