import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(60_000);

const heard = (page: Page) => page.evaluate(() => (window as any).heard as string[]);
const loops = (page: Page) => page.evaluate(() => (window as any).loops as string[]);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/utha-${name}.png` });
const card = (page: Page, name: string) => page.locator(`#hud .utha .${name}`);
const tap = (page: Page) => page.keyboard.press('Space', { delay: 60 });

const problems: string[] = [];
const start = async (page: Page, map: string) => {
  await page.goto(`/?practice&map=${map}`);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await page.evaluate(() => {
    const w = window as any, { audio } = kartDev, { effect, voice, stream, stopStream } = audio;
    w.heard = []; w.loops = [];
    audio.effect = function (key: string, ...rest: any[]) { if (/^utha/.test(key)) w.heard.push(key); return effect.call(this, key, ...rest); };
    audio.voice = function (cue: any, ...rest: any[]) { w.heard.push(`voice ${cue.key}`); return voice.call(this, cue, ...rest); };
    audio.stream = function (id: string, ...rest: any[]) { if (/^utha/.test(id) && !w.loops.includes(id)) w.loops.push(id); return stream.call(this, id, ...rest); };
    audio.stopStream = function (id: string) { w.loops = w.loops.filter((l: string) => l !== id); return stopStream.call(this, id); };
  });
  await page.getByRole('button', { name: 'Utha Le Re Baba' }).click();
};
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
});
test.afterEach(() => expect(problems).toEqual([]));

for (const map of ['depot-07', 'bellshot-bay']) test(`lifts, marks, locks and lands on ${map}, with one line and no loop left`, async ({ page }) => {
  await start(page, map);
  await tap(page);
  await expect(card(page, 'cast')).toHaveAttribute('data-ask', 'slam');
  await expect(page.locator('#hud .count')).toHaveText('In use');
  await shot(page, `${map}-float`);
  await tap(page);
  await expect(card(page, 'cast')).toHaveAttribute('data-ask', /locked|diving/);
  await shot(page, `${map}-locked`);
  await expect.poll(async () => (await heard(page)).includes('utha_slam')).toBe(true);
  await shot(page, `${map}-landed`);
  await expect(card(page, 'cast')).toBeHidden();
  await expect.poll(() => loops(page)).toEqual([]);
  const all = await heard(page), count = (key: string) => all.filter((h) => h === key).length;
  expect(['voice lift', 'utha_lift', 'utha_lock', 'utha_dive', 'utha_slam', 'utha_cancel', 'utha_fade'].map(count)).toEqual([1, 1, 1, 1, 1, 0, 0]);
});

test('runs out by itself', async ({ page }) => {
  await start(page, 'depot-07');
  await tap(page);
  await expect(card(page, 'cast')).toBeVisible();
  await expect(card(page, 'cast')).toBeHidden({ timeout: 6000 });
  await expect.poll(() => loops(page)).toEqual([]);
  const all = await heard(page);
  expect([all.filter((h) => h === 'utha_fade').length, all.includes('utha_slam')]).toEqual([1, false]);
});

test('has room for seventeen items above the help card at 1280×720', async ({ page }) => {
  await start(page, 'depot-07');
  if (await page.locator('#practice.closed').count()) await page.keyboard.press('KeyP');
  await shot(page, 'practice');
  const [panel, hint] = await Promise.all(['#practice', '#hint'].map((s) => page.locator(s).boundingBox()));
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(hint!.y);
});

test('the spoken line stays clear of the keys for the air at 1280×720', async ({ page }) => {
  await start(page, 'depot-07');
  await tap(page);
  await expect(page.locator('#hud .air > .on').first()).toBeVisible();
  const [line, keys] = await Promise.all(['#practice-cues .voice', '#hud .air'].map((s) => page.locator(s).boundingBox()));
  expect(line!.y + line!.height).toBeLessThanOrEqual(keys!.y);
  await shot(page, 'line');
});
