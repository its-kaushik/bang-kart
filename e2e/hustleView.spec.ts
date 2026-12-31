import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(60_000);

const listen = (page: Page) => page.evaluate(() => {
  const w = window as any, { audio } = kartDev, { effect, voice, stream, stopStream } = audio;
  w.heard = []; w.loops = [];
  audio.effect = function (key: string, ...rest: any[]) { w.heard.push(key); return effect.call(this, key, ...rest); };
  audio.voice = function (cue: any, ...rest: any[]) { w.heard.push(`voice ${cue.key}`); return voice.call(this, cue, ...rest); };
  audio.stream = function (id: string, ...rest: any[]) { if (/^(ruko|paisa)/.test(id) && !w.loops.includes(id)) w.loops.push(id); return stream.call(this, id, ...rest); };
  audio.stopStream = function (id: string) { w.loops = w.loops.filter((l: string) => l !== id); return stopStream.call(this, id); };
});
const heard = (page: Page, key: string) => page.evaluate((k) => (window as any).heard.filter((h: string) => h === k).length, key);
const loops = (page: Page) => page.evaluate(() => (window as any).loops);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/hustle-${name}.png` });
const card = (page: Page, name: string) => page.locator(`#hud .hustle .${name}`);
const tap = async (page: Page, ms = 60) => { await page.keyboard.down('Space'); await page.waitForTimeout(ms); await page.keyboard.up('Space'); };

const problems: string[] = [];
const start = async (page: Page, item: string) => {
  await page.goto('/?practice&map=depot-07');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await listen(page);
  await page.getByRole('button', { name: item }).click();
};
/** Onto the nearest full crate. */
const crate = (page: Page) => page.evaluate(() => { const { pickups } = kartDev.combat(), p = pickups.find((o: any) => !o.wait); kartDev.place(p.x, p.z, 0, p.y); });
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
});
test.afterEach(() => expect(problems).toEqual([]));

test('catches a real rocket, sends it back, and ends with one line and no loop', async ({ page }) => {
  await start(page, 'Ruko Zara');
  await page.evaluate(() => { const { me, fighters } = kartDev.combat(), { x, y, z, yaw } = fighters.find((f: any) => f.id !== me.id).kart; kartDev.place(x - Math.sin(yaw) * 14, z - Math.cos(yaw) * 14, yaw, y); });
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(450);
  await tap(page);
  await expect(card(page, 'queue')).toBeVisible();
  await expect(page.locator('#hud .count')).toHaveText('In use');
  await expect(card(page, 'queue').locator('.sum b')).toHaveText('1', { timeout: 4000 });
  await page.waitForTimeout(500);
  await shot(page, 'caught');
  await tap(page);
  await expect(card(page, 'queue').locator('.sum b')).toHaveText('0');
  await expect(card(page, 'queue')).toBeHidden({ timeout: 6000 });
  await expect.poll(() => loops(page)).toEqual([]);
  expect([await heard(page, 'voice freeze'), await heard(page, 'ruko_catch'), await heard(page, 'ruko_launch'), await heard(page, 'ruko_volley')]).toEqual([1, 1, 1, 0]);
});

test('waits for a crate, keeps ×2 on a tap, and counts the copies', async ({ page }) => {
  await start(page, 'Paisa Double');
  await tap(page);
  await expect(card(page, 'armed')).toBeVisible();
  await shot(page, 'armed');
  await crate(page);
  await expect(card(page, 'offer')).toBeVisible();
  await expect(page.locator('#hud .copies')).toHaveText('×2left');
  await shot(page, 'offer');
  await tap(page);
  await expect(card(page, 'offer')).toBeHidden();
  await expect(card(page, 'end')).toContainText('×2 kept');
  await expect(page.locator('#hud .copies')).toBeVisible();
  expect([await heard(page, 'voice double'), await heard(page, 'cash_bank')]).toEqual([1, 1]);
});

test('shows the odds while it is held, then one ending', async ({ page }) => {
  await start(page, 'Paisa Double');
  await tap(page);
  await crate(page);
  await expect(card(page, 'offer')).toBeVisible();
  await page.keyboard.down('Space');
  await expect(card(page, 'risk')).toBeVisible();
  await page.waitForTimeout(3600);
  await shot(page, 'risk');
  await expect(card(page, 'risk')).toBeHidden({ timeout: 4000 });
  await expect(card(page, 'end')).toBeVisible();
  await page.waitForTimeout(120);
  await shot(page, 'end');
  await page.keyboard.up('Space');
  await expect.poll(() => loops(page)).toEqual([]);
  expect(await page.evaluate(() => (window as any).heard.filter((h: string) => /^cash_(jackpot|double|scammed|bankrupt)$/.test(h)).length)).toBeLessThanOrEqual(2);
  expect(await heard(page, 'voice double')).toBe(1);
});

test('has room for sixteen items above the help card at 1280×720', async ({ page }) => {
  await start(page, 'Ruko Zara');
  if (await page.locator('#practice.closed').count()) await page.keyboard.press('KeyP');
  await shot(page, 'practice');
  const [panel, hint] = await Promise.all(['#practice', '#hint'].map((s) => page.locator(s).boundingBox()));
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(hint!.y);
});
