import { expect, test, type Page } from '@playwright/test';
import { comeBack } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
  await page.goto('/?practice');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
});
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

const combat = (page: Page) => page.evaluate(() => kartDev.combat());
const hud = (page: Page, part: string) => page.locator(`#hud ${part}`);
const heard = (page: Page): Promise<string[]> => page.evaluate(() => kartDev.practice.heard.map((c: any) => (c.kind === 'voice' ? `voice.${c.id}` : c.phase === 'play' ? c.id : `${c.id}:${c.phase}`)));
/** Presses Space through the real keyboard path as soon as an enemy shot is this close. */
const swingAt = (page: Page, metres: number) => page.evaluate((d) => new Promise<void>((done) => {
  const look = () => {
    const { projectiles, me } = kartDev.combat();
    const p = projectiles.find((o: any) => o.owner !== me.id);
    if (!p || Math.hypot(p.x - me.kart.x, p.z - me.kart.z) > d) return requestAnimationFrame(look);
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    setTimeout(() => { dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); done(); }, 40);
  };
  look();
}), metres);

test('bat: a well-timed swing is a SIXER and knocks out the shooter', async ({ page }) => {
  await page.keyboard.press('7');
  await page.keyboard.press('l');
  await expect(hud(page, '.name')).toHaveText('Gully Cricket');
  await page.keyboard.press('t');
  await expect(page.locator('#practice-warning')).toContainText('rocket in');
  await swingAt(page, 8.5);
  await expect(hud(page, '.shout')).toHaveText('SIXER!');
  await expect(hud(page, '.kos b')).toHaveText('1');
  expect((await combat(page)).me).toMatchObject({ hp: 100, deaths: 0, ammo: 2 });
  expect(await heard(page)).toEqual(['voice.gully_cricket', 'swing', 'hit']);
});

test('bat: holding Space takes one swing, misses show, and the voice plays once', async ({ page }) => {
  await page.keyboard.press('7');
  await page.keyboard.press('l');
  await page.keyboard.down('Space');
  await expect(hud(page, '.shout')).toHaveText('Missed!');
  await page.waitForTimeout(900);
  await expect(hud(page, '.count')).toHaveText('2 / 3');
  await page.keyboard.up('Space');
  await page.waitForTimeout(100);
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(650); }
  await expect(hud(page, '.name')).toHaveText('Find a crate');
  expect(await heard(page)).toEqual(['voice.gully_cricket', 'swing', 'swing', 'swing']);
});

test('an ignored rocket hits, and the player comes back to the lane', async ({ page }) => {
  await page.keyboard.press('l');
  await page.keyboard.press('t');
  await expect(hud(page, '.down')).toBeVisible();
  await expect(hud(page, '.down p')).toContainText('Dummy 1 got you with a rocket launcher');
  await comeBack(page);
  expect((await combat(page)).me.kart).toMatchObject({ x: -22, z: 31 });
});

test('horn: turns back a rocket and a grenade', async ({ page }) => {
  for (const [key, near] of [['t', 10], ['g', 9]] as const) {
    await page.keyboard.press('8');
    await page.keyboard.press('l');
    await page.keyboard.press(key);
    await swingAt(page, near);
    await expect.poll(async () => { const { projectiles, me } = await combat(page); return projectiles.every((p: any) => p.owner === me.id); }).toBe(true);
    await page.waitForTimeout(900);
    expect((await combat(page)).me.deaths).toBe(0);
  }
  expect((await heard(page)).filter((c) => c === 'voice.jaldi_hato')).toHaveLength(2);
});

test('horn: moves the mine and open dummy, not the one behind cover', async ({ page }) => {
  await page.keyboard.press('8');
  await page.keyboard.press('j');
  const before = await combat(page);
  await page.keyboard.press('Space');
  await page.waitForTimeout(700);
  const after = await combat(page);
  const moved = (i: number) => Math.hypot(after.fighters[i].kart.x - before.fighters[i].kart.x, after.fighters[i].kart.z - before.fighters[i].kart.z);
  expect(moved(1)).toBeGreaterThan(1);
  expect(moved(2)).toBe(0);
  expect(Math.hypot(after.mines[0].x - before.mines[0].x, after.mines[0].z - before.mines[0].z)).toBeGreaterThan(2);
});

test('MKB Aag: three bursts give one voice, three starts and three stops', async ({ page }) => {
  await page.keyboard.press('5');
  await page.keyboard.press('l');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('Space');
    await page.waitForTimeout(400);
    await page.keyboard.up('Space');
    await page.waitForTimeout(150);
  }
  expect(await heard(page)).toEqual(['voice.mkb_aag', ...Array(3).fill(['flame:start', 'flame:stop']).flat()]);
  // Pausing and resetting both silence a burning flame at once.
  await page.keyboard.down('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  expect((await heard(page)).at(-1)).toBe('flame:stop');
  await page.keyboard.press('Escape');
  await page.keyboard.up('Space');
  await page.keyboard.down('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('r');
  await page.waitForTimeout(150);
  await page.keyboard.up('Space');
  const all = await heard(page);
  expect(all.filter((c) => c.endsWith('start')).length).toBe(all.filter((c) => c.endsWith('stop')).length);
  expect(await page.evaluate(() => kartDev.audio.stats().loops)).toBe(0);
});

test('MKB Aag: burns on after contact, and a shield stops it', async ({ page }) => {
  await page.evaluate(() => { kartDev.pose(0, -16, 31); kartDev.place(-22, 31, Math.PI / 2); });
  await page.keyboard.press('5');
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await page.waitForTimeout(100);
  const lit = (await combat(page)).fighters[1];
  expect(lit.burn).toBeGreaterThan(0);
  await expect.poll(async () => (await combat(page)).fighters[1].burn, { timeout: 4000 }).toBe(0);
  const out = (await combat(page)).fighters[1];
  expect(out.hp).toBeLessThan(lit.hp - 5);
  await page.keyboard.press('c');
  await page.waitForTimeout(100);
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  expect((await combat(page)).fighters[1]).toMatchObject({ hp: out.hp, burn: 0 });
});

test('panel buttons pick items without stealing Space', async ({ page }) => {
  const panel = page.locator('#practice');
  if (await panel.evaluate((e) => e.classList.contains('closed'))) await page.keyboard.press('p');
  await panel.getByRole('button', { name: 'Jaldi Wahan Se Hato' }).click();
  await expect(hud(page, '.name')).toHaveText('Jaldi Wahan Se Hato');
  await page.keyboard.press('Space');
  await expect(hud(page, '.name')).toHaveText('Find a crate');
});

test('special items reuse their effects', async ({ page }) => {
  await page.keyboard.press('l');
  const use = async () => {
    for (const key of ['7', '8', '5']) {
      await page.keyboard.press(key);
      await page.keyboard.press('t');
      await page.keyboard.down('Space');
      await page.waitForTimeout(500);
      await page.keyboard.up('Space');
    }
    await page.waitForTimeout(300);
    return page.evaluate(() => { const { textures, built } = kartDev.info(); return { textures, built }; });
  };
  const first = await use();
  expect(await use()).toEqual(first);
});
