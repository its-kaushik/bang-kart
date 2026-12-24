import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
});
const open = async (page: Page, url = '/?dummies=0') => {
  await page.goto(url.includes('?') ? url.replace('?', '?practice&') : '/?practice');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5
    && Object.values(kartDev.audio.stats().files).length > 60 && Object.values(kartDev.audio.stats().files).every((s) => s === 'ready'));
  await page.keyboard.press('x');
  await expect.poll(async () => (await stats(page)).context).toBe('running');
};
const stats = (page: Page) => page.evaluate(() => kartDev.audio.stats());
const levels = (page: Page, ms: number): Promise<{ peak: number; mean: number }> => page.evaluate((t) => new Promise<any>((done) => {
  const seen: number[] = [];
  const until = performance.now() + t;
  const look = () => {
    seen.push(kartDev.audio.level());
    if (performance.now() < until) requestAnimationFrame(look);
    else done({ peak: Math.max(...seen), mean: seen.reduce((a, b) => a + b, 0) / seen.length });
  };
  look();
}), ms);

test('engine idles, builds with speed, reverses, and stops while paused', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(300);
  const idle = await levels(page, 500);
  expect(idle.mean).toBeGreaterThan(0.01);
  await page.keyboard.down('w');
  await page.waitForTimeout(700);
  const fast = await levels(page, 400);
  await page.keyboard.up('w');
  expect(fast.mean).toBeGreaterThan(idle.mean);
  expect(fast.peak).toBeLessThan(0.9);
  await page.keyboard.press('r');
  await page.keyboard.down('s');
  await expect.poll(async () => (await stats(page)).streams).toContain('kart1.reverse');
  await page.keyboard.up('s');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await stats(page)).streams).toEqual([]);
  await page.waitForTimeout(500);
  expect((await levels(page, 200)).peak).toBeLessThan(0.001);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await stats(page)).streams.length).toBeGreaterThan(0);
  console.log('levels', JSON.stringify({ idle, fast }));
  expect(problems).toEqual([]);
});

test('every kart engine can be heard in the garage', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  await page.waitForTimeout(400);
  for (const body of ['viper', 'ruckus', 'phantom', 'checkout', 'bunker', 'apex']) {
    await page.locator(`[data-body="${body}"]`).click();
    await expect.poll(async () => (await stats(page)).streams).toContain('preview.0');
    const l = await levels(page, 1200);
    console.log(body, JSON.stringify(l));
    expect(l.peak, body).toBeGreaterThan(0.05);
    expect(l.peak, body).toBeLessThan(0.95);
    await expect.poll(async () => (await stats(page)).streams).toEqual([]);
  }
  expect(problems).toEqual([]);
});

test('a full arena of combat stays unclipped and leaves nothing behind', async ({ page }) => {
  await open(page, '/');
  await page.keyboard.down('w');
  for (const key of ['1', '2', '3', '4', '6', '1', '3']) {
    await page.keyboard.press(key);
    await page.keyboard.down('Space');
    const l = await levels(page, 500);
    await page.keyboard.up('Space');
    expect(l.peak).toBeGreaterThan(0.05);
    expect(l.peak).toBeLessThan(1);
  }
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  await expect.poll(async () => { const s = await stats(page); return s.sounds + s.streams.length + s.loops; }).toBe(0);
  expect(problems).toEqual([]);
});
