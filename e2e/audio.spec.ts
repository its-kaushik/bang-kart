import { expect, test, type Page } from '@playwright/test';
import { comeBack } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.use({ actionTimeout: 5000 });
let problems: string[];
let requests: string[];
test.beforeEach(({ page }) => {
  problems = [];
  requests = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => { if (/\.(wav|mp3)/.test(r.url())) requests.push(r.url().replace(/.*\/audio\//, '')); });
});
const open = async (page: Page) => {
  // No dummies and no engine, so these tests hear only what they ask for. e2e/gameAudio.spec.ts covers the rest.
  await page.goto('/?dummies=0');
  await page.waitForFunction(() => {
    if (!('kartDev' in window) || kartDev.info().frame <= 5) return false;
    const files = Object.values(kartDev.audio.stats().files);
    return files.length > 60 && files.every((s) => s !== 'loading');
  });
  await page.evaluate(() => kartDev.audio.settings.change((s: any) => { s.muted.engine = true; }));
};
const stats = (page: Page) => page.evaluate(() => kartDev.audio.stats());
/** Loudest output seen over a while. */
const peak = (page: Page, ms: number): Promise<number> => page.evaluate((t) => new Promise<number>((done) => {
  let top = 0;
  const until = performance.now() + t;
  const look = () => { top = Math.max(top, kartDev.audio.level()); if (performance.now() < until) requestAnimationFrame(look); else done(top); };
  look();
}), ms);
const caption = (page: Page) => page.locator('#practice-cues .voice');
const quiet = (page: Page) => expect.poll(async () => (await stats(page)).sounds).toBe(0);

test('loads only current items, and waits silently for the first key', async ({ page }) => {
  await open(page);
  expect(requests.filter((r) => !r.startsWith('game/')).sort()).toEqual(['absorb', 'chappal', 'control', 'decoy', 'double', 'freeze', 'gully_cricket', 'invisible', 'jaldi_hato', 'lift', 'mkb_aag', 'parcel', 'strike', 'tow'].map((n) => `vo_original/${n}.wav`));
  expect(new Set(requests).size).toBe(requests.length);
  await page.evaluate(() => kartDev.audio.effect('horn'));
  expect(await stats(page)).toMatchObject({ context: 'waiting for a key or click', sounds: 0 });
  await page.keyboard.press('w');
  await expect.poll(async () => (await stats(page)).context).toBe('running');
  // Nothing from before the key press is replayed.
  expect(await peak(page, 300)).toBe(0);
  expect(problems).toEqual([]);
});

test('horn: line and blast together, then silence', async ({ page }) => {
  await open(page);
  await page.keyboard.press('8');
  await page.waitForTimeout(400);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await stats(page)).sounds).toBe(2);
  await expect(caption(page)).toHaveText('Jaldi wahan se hato!');
  const top = await peak(page, 400);
  expect(top).toBeGreaterThan(0.1);
  expect(top).toBeLessThan(1);
  await quiet(page);
  expect(problems).toEqual([]);
});

test('flame: heard only while firing, lowered under the line, one line per tank', async ({ page }) => {
  await open(page);
  await page.keyboard.press('l');
  await page.keyboard.press('5');
  await page.waitForTimeout(300);
  await page.keyboard.down('Space');
  await expect.poll(() => stats(page)).toMatchObject({ loops: 1, speaking: true, ducking: true });
  await expect.poll(async () => (await stats(page)).speaking, { timeout: 4000 }).toBe(false);
  await expect.poll(async () => (await stats(page)).ducking).toBe(false);
  expect(await peak(page, 200)).toBeGreaterThan(0.03);
  await page.keyboard.up('Space');
  await quiet(page);
  await page.waitForTimeout(60);
  expect(await peak(page, 200)).toBeLessThan(0.001);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.down('Space');
    await expect.poll(() => stats(page)).toMatchObject({ loops: 1, sounds: 1, speaking: false });
    await page.keyboard.up('Space');
    await quiet(page);
  }
  await page.keyboard.press('5');
  await page.keyboard.down('Space');
  await expect.poll(async () => (await stats(page)).speaking).toBe(true);
  await page.keyboard.up('Space');
  expect(problems).toEqual([]);
});

const flame = (page: Page) => ({
  burn: async () => {
    await page.keyboard.up('Space');
    await page.waitForTimeout(60);
    await page.evaluate(() => kartDev.equip('flamethrower'));
    await page.keyboard.down('Space');
    await expect.poll(async () => (await stats(page)).loops).toBe(1);
  },
  stopped: async () => {
    await expect.poll(async () => (await stats(page)).loops, { timeout: 7000 }).toBe(0);
    await page.waitForTimeout(150);
    expect((await stats(page)).loops).toBe(0);
  },
});

test('flame stops when the tank empties and on knockout', async ({ page }) => {
  await open(page);
  const { burn, stopped } = flame(page);
  await burn(); // Held until empty.
  await stopped();
  await burn();
  await page.evaluate(() => kartDev.hurt(1, 100, 0, 0));
  await stopped();
  await page.keyboard.up('Space');
  await comeBack(page);
  await burn();
  await page.keyboard.up('Space');
  await quiet(page);
  expect(problems).toEqual([]);
});

test('flame stops on reset, menu, blur and a hidden tab', async ({ page }) => {
  await open(page);
  const { burn, stopped } = flame(page);
  await burn();
  await page.keyboard.press('r');
  await stopped();
  await burn();
  await page.keyboard.press('Escape');
  await stopped();
  await page.keyboard.press('Escape');
  await stopped();
  await burn();
  await page.evaluate(() => { dispatchEvent(new Event('blur')); });
  await stopped();
  await burn();
  const hide = (hidden: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { value: h, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await expect.poll(async () => (await stats(page)).context).toBe('suspended');
  await hide(false);
  await expect.poll(async () => (await stats(page)).context).toBe('running');
  await stopped();
  await page.keyboard.up('Space');
  await quiet(page);
  await burn();
  await page.keyboard.up('Space');
  await quiet(page);
  expect(problems).toEqual([]);
});

test('repeated use leaves nothing behind', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 6; i++) {
    for (const key of ['7', '8', '5']) {
      await page.keyboard.press(key);
      await page.keyboard.down('Space');
      await page.waitForTimeout(60);
      await page.keyboard.up('Space');
      await page.waitForTimeout(40);
    }
  }
  const spoken = await page.evaluate(() => kartDev.practice.heard.filter((c: any) => c.kind === 'voice').length);
  expect(spoken).toBe(18);
  await quiet(page);
  expect(await stats(page)).toMatchObject({ loops: 0, speaking: false });
  expect(new Set(requests).size).toBe(requests.length);
  expect(problems).toEqual([]);
});

test('settings: mute, volume and streamer mode work and survive a refresh', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Escape');
  const menu = page.getByRole('dialog', { name: 'Paused' });
  await menu.getByRole('button', { name: 'Mute meme voices' }).click();
  await menu.getByRole('slider', { name: 'Effects' }).fill('60');
  await menu.getByRole('checkbox', { name: 'Streamer mode' }).check();
  await page.screenshot({ path: 'test-results/audio-menu.png' });
  await page.reload();
  await open(page);
  await page.keyboard.press('Escape');
  await expect(menu.getByRole('button', { name: 'Mute meme voices' })).toHaveAttribute('aria-pressed', 'true');
  await expect(menu.getByRole('slider', { name: 'Effects' })).toHaveValue('60');
  await expect(menu.getByRole('checkbox', { name: 'Streamer mode' })).toBeChecked();
  // Escape still closes the menu from a slider.
  await menu.getByRole('slider', { name: 'Master' }).focus();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  // Voices muted: the effect plays alone, with its caption.
  await page.keyboard.press('8');
  await page.keyboard.press('Space');
  await expect(caption(page)).toHaveText('Jaldi wahan se hato!');
  expect((await stats(page)).speaking).toBe(false);
  expect(await peak(page, 250)).toBeGreaterThan(0.02);
  await expect(caption(page)).toHaveCount(0, { timeout: 4000 });
  // Streamer mode: the explicit line and its caption are both gone, the fire is not.
  await page.evaluate(() => kartDev.audio.settings.change((s: any) => { s.muted.voice = false; }));
  await page.keyboard.press('5');
  await page.keyboard.down('Space');
  await expect.poll(() => stats(page)).toMatchObject({ loops: 1, speaking: false });
  await expect(caption(page)).toHaveCount(0);
  await page.keyboard.up('Space');
  // Master mute silences everything.
  await page.evaluate(() => kartDev.audio.settings.change((s: any) => { s.muted.master = true; }));
  await page.waitForTimeout(150);
  await page.keyboard.press('8');
  await page.keyboard.press('Space');
  expect(await peak(page, 300)).toBeLessThan(0.001);
  expect(problems).toEqual([]);
});

test('a missing file silences only its own cue and is asked for once', async ({ page }) => {
  await page.route('**/jaldi_hato.wav', (r) => r.fulfill({ status: 404, body: '' }));
  await open(page);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('8');
    await page.waitForTimeout(200);
    await page.keyboard.press('Space');
    await expect.poll(() => stats(page)).toMatchObject({ sounds: 1, speaking: false });
    await quiet(page);
  }
  expect(requests.filter((r) => r.includes('jaldi_hato'))).toHaveLength(1);
  // The browser's own note about the 404, and nothing from the game.
  expect(problems).toHaveLength(1);
});

test('F8 panel plays all 14 recordings, effects, mixes and stops', async ({ page }) => {
  await open(page);
  await page.keyboard.press('F8');
  const panel = page.locator('#audio-test');
  await expect(panel).toBeVisible();
  await expect.poll(async () => Object.entries((await stats(page)).files).filter(([f, s]) => f.includes('vo_original') && s === 'ready').length).toBe(14);
  const plays = panel.getByRole('button', { name: /^Play #/ });
  await expect(plays).toHaveCount(14);
  for (let i = 0; i < 14; i++) {
    await plays.nth(i).click();
    // One at a time: each cuts off the one before.
    expect((await stats(page)).speaking).toBe(true);
    expect(await peak(page, 250)).toBeGreaterThan(0.02);
  }
  await page.screenshot({ path: 'test-results/audio-panel.png' });
  await panel.getByRole('button', { name: 'Stop all sounds' }).click();
  await quiet(page);
  for (const name of ['Bat swing', 'Bat hit', 'Horn blast', 'Catching fire', 'Grenade explosion', 'Landmine drop', 'Low health', "Ship's bell"]) {
    await panel.getByRole('button', { name: `Play ${name}`, exact: true }).click();
    expect(await peak(page, 250), name).toBeGreaterThan(0.01);
    await quiet(page);
  }
  await panel.getByRole('button', { name: /Rocket · launch to impact/ }).click();
  await expect.poll(async () => (await stats(page)).loops).toBe(1);
  await expect.poll(async () => (await stats(page)).loops).toBe(0);
  expect(await peak(page, 300)).toBeGreaterThan(0.02);
  await panel.getByRole('button', { name: 'Stop all sounds' }).click();
  await quiet(page);
  await panel.getByRole('button', { name: /Machine gun · 20 rounds/ }).click();
  await expect.poll(async () => (await stats(page)).sounds).toBeGreaterThan(1);
  await panel.getByRole('button', { name: 'Stop all sounds' }).click();
  await quiet(page);
  await panel.getByRole('button', { name: 'Play Flamethrower (2 s)' }).click();
  await expect.poll(async () => (await stats(page)).loops).toBe(1);
  await panel.getByRole('button', { name: 'Stop all sounds' }).click();
  await quiet(page);
  await panel.getByRole('button', { name: /Pile-up/ }).click();
  const top = await peak(page, 1200);
  expect(top).toBeGreaterThan(0.1);
  expect(top).toBeLessThan(1);
  expect((await stats(page)).loops).toBe(3);
  await panel.getByRole('button', { name: 'Stop all sounds' }).click();
  await quiet(page);
  await page.waitForTimeout(500);
  expect(await stats(page)).toMatchObject({ sounds: 0, loops: 0 });
  await panel.locator('select').selectOption({ label: 'Other kart, 30 m ahead' });
  await plays.first().click();
  expect((await stats(page)).speaking).toBe(false);
  // Levels are kept too.
  await panel.getByRole('slider', { name: 'Horn blast', exact: true }).fill('150');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kart-arena.audio')!).trim.horn)).toBe(1.5);
  await page.keyboard.press('F8');
  await expect(panel).toBeHidden();
  expect(requests.some((r) => /preview/i.test(r))).toBe(false);
  expect(problems).toEqual([]);
});
