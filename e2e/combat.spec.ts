import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
});
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

/** Player on the north straight, facing a still dummy `ahead` metres away. */
const setUp = async (page: Page, ahead: number, url = '/') => {
  await page.goto(url.includes('?') ? url.replace('?', '?practice&') : '/?practice');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await page.evaluate((d) => {
    kartDev.pose(0, -22 + d, 31);
    kartDev.place(-22, 31, Math.PI / 2);
  }, ahead);
};
const combat = (page: Page) => page.evaluate(() => kartDev.combat());
const target = async (page: Page) => (await combat(page)).fighters[1];
const hud = (page: Page, part: string) => page.locator(`#hud ${part}`);
const kos = (page: Page) => expect(hud(page, '.kos b'));

test('number keys equip each weapon and 0 clears it', async ({ page }) => {
  await setUp(page, 20);
  for (const [key, name, ammo] of [
    ['1', 'Rocket Launcher', '1 / 1'], ['2', 'Machine Gun', '20 / 20'], ['3', 'Grenade', '2 / 2'],
    ['4', 'Landmine', '3 / 3'], ['5', 'MKB Aag', '5.0 s left'], ['6', 'Energy Shield', '5.0 s left'],
    ['7', 'Gully Cricket', '3 / 3'], ['8', 'Jaldi Wahan Se Hato', '1 / 1'],
  ]) {
    await page.keyboard.press(key);
    await expect(hud(page, '.name')).toHaveText(name);
    await expect(hud(page, '.count')).toHaveText(ammo);
  }
  await page.keyboard.press('0');
  await expect(hud(page, '.name')).toHaveText('Find a crate');
});

test('rocket destroys a dummy, which returns after two seconds', async ({ page }) => {
  await setUp(page, 20);
  await page.keyboard.press('1');
  await page.keyboard.press('Space');
  await kos(page).toHaveText('1');
  await expect(hud(page, '.feed')).toHaveText('You knocked out Dummy 1');
  await expect(hud(page, '.name')).toHaveText('Find a crate');
  expect((await target(page)).alive).toBe(false);
  await expect.poll(async () => (await target(page)).alive).toBe(true);
  expect(await target(page)).toMatchObject({ hp: 100, deaths: 1 });
});

test('machine gun fires while Space is held and stops on release', async ({ page }) => {
  await setUp(page, 20);
  await page.keyboard.press('2');
  await page.keyboard.down('Space');
  await expect.poll(async () => (await target(page)).hp).toBeLessThan(80);
  await page.keyboard.up('Space');
  await page.waitForTimeout(80);
  const { me } = await combat(page);
  expect(me.ammo).toBeGreaterThan(5);
  await page.waitForTimeout(300);
  expect((await combat(page)).me.ammo).toBe(me.ammo);
  await page.keyboard.down('Space');
  await kos(page).toHaveText('1');
  await page.keyboard.up('Space');
});

test('grenade lands where the marker shows', async ({ page }) => {
  await setUp(page, 16.5);
  await page.keyboard.press('3');
  await page.keyboard.press('Space');
  await expect(hud(page, '.count')).toHaveText('1 / 2');
  await kos(page).toHaveText('1');
});

test('landmine drops behind and catches a kart that reaches it', async ({ page }) => {
  await setUp(page, 20);
  await page.keyboard.press('4');
  await page.keyboard.press('Space');
  await expect(hud(page, '.count')).toHaveText('2 / 3');
  const mine = (await combat(page)).mines[0];
  expect(mine.x).toBeLessThan(-23);
  await page.waitForTimeout(900);
  await page.evaluate((m) => kartDev.pose(0, m.x - 1, m.z), mine);
  await kos(page).toHaveText('1');
  expect((await combat(page)).mines).toHaveLength(0);
});

test('flamethrower burns while held', async ({ page }) => {
  await setUp(page, 6);
  await page.keyboard.press('5');
  await page.keyboard.down('Space');
  await kos(page).toHaveText('1');
  await page.keyboard.up('Space');
  await expect(hud(page, '.count')).toContainText('s left');
});

test('shield blocks damage, then runs out', async ({ page }) => {
  await setUp(page, 20);
  await page.keyboard.press('6');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await combat(page)).me.shield).toBeGreaterThan(0);
  await page.evaluate(() => kartDev.hurt(1, 90, 0, 31));
  await page.waitForTimeout(200);
  await expect(hud(page, '.health b')).toHaveText('100');
  await expect(hud(page, '.name')).toHaveText('Find a crate', { timeout: 7000 });
  await page.evaluate(() => kartDev.hurt(1, 30, 0, 31));
  await expect(hud(page, '.health b')).toHaveText('70');
  await expect(hud(page, '.health')).not.toHaveClass(/mid|low/);
});

test('player is destroyed, counts down, comes back on Space protected, and can drive', async ({ page }) => {
  await setUp(page, 20);
  await page.keyboard.press('2');
  await page.evaluate(() => kartDev.hurt(1, 100, 0, 31));
  await expect(hud(page, '.down')).toBeVisible();
  for (const n of ['3', '2', '1']) {
    await expect(hud(page, '.down b')).toHaveText(n);
    await page.keyboard.press('Space');
  }
  // Held from before the end, it does not count either.
  await page.keyboard.down('Space');
  await expect(hud(page, '.down b')).toHaveText('Press Space to respawn');
  await page.waitForTimeout(700);
  expect((await combat(page)).me.alive).toBe(false);
  await page.keyboard.up('Space');
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await expect(hud(page, '.down')).toBeHidden();
  const { me } = await combat(page);
  expect(me).toMatchObject({ alive: true, hp: 100, weapon: null, kos: 0 });
  expect(me.protection).toBeGreaterThan(0);
  await page.keyboard.down('w');
  await expect.poll(() => page.evaluate(() => kartDev.state().speed)).toBeGreaterThan(8);
  await page.keyboard.up('w');
});

test('driving through a crate arms the kart, and the crate returns', async ({ page }) => {
  await setUp(page, 40);
  await page.evaluate(() => kartDev.place(-14, 34, Math.PI / 2));
  await page.keyboard.down('w');
  await expect.poll(async () => (await combat(page)).me.weapon).not.toBeNull();
  await page.keyboard.up('w');
  await expect(hud(page, '.name')).not.toHaveText('Find a crate');
  expect((await combat(page)).pickups[0].wait).toBeGreaterThan(0);
  await expect.poll(async () => (await combat(page)).pickups[0].wait, { timeout: 8000 }).toBe(0);
});

test('pause, blur and reset are safe mid-fight', async ({ page }) => {
  await setUp(page, 20);
  await page.keyboard.press('2');
  await page.keyboard.down('Space');
  await page.waitForTimeout(250);
  await page.keyboard.press('Escape');
  const paused = await combat(page);
  await page.waitForTimeout(300);
  expect((await combat(page)).tick).toBe(paused.tick);
  await page.getByRole('button', { name: 'Resume' }).click();
  const { ammo } = (await combat(page)).me;
  await page.waitForTimeout(300);
  // The held key was let go by the menu, so nothing fires until a fresh press.
  expect((await combat(page)).me.ammo).toBe(ammo);
  await page.keyboard.up('Space');
  await page.evaluate(() => kartDev.hurt(1, 100, 0, 31));
  await expect(hud(page, '.down')).toBeVisible();
  await page.keyboard.press('r');
  await expect(hud(page, '.down')).toBeHidden();
  expect((await combat(page)).me).toMatchObject({ alive: true, hp: 100 });
});

test('heavy fighting reuses effects', async ({ page }) => {
  await setUp(page, 14);
  const fight = async () => {
    for (const key of ['1', '3', '3', '4', '4', '2', '5', '6']) {
      await page.keyboard.press(key);
      await page.keyboard.down('Space');
      await page.waitForTimeout(200);
      await page.keyboard.up('Space');
    }
    await page.evaluate(() => { for (let id = 2; id <= 6; id++) kartDev.hurt(id, 100, 0, 0); });
    await page.waitForTimeout(500);
    return page.evaluate(() => { const { geometries, textures, built } = kartDev.info(); return { geometries, textures, built }; });
  };
  const first = await fight();
  const second = await fight();
  expect(second.built).toBe(first.built);
  expect(second.textures).toBe(first.textures);
  // The GPU only ever holds what was built at start, plus shared shadow and background helpers.
  expect(second.geometries).toBeLessThanOrEqual(second.built + 2);
});

// Laptop screens, with and without the browser's own bars, and both sides of every height at which the help card changes.
for (const [width, height] of [[640, 480], [1024, 699], [1024, 700], [1280, 720], [1536, 730], [1280, 755], [1280, 756], [1366, 768], [1280, 785], [1280, 786], [1440, 789], [1280, 800], [1280, 830], [1280, 831], [1536, 864], [1440, 880], [1440, 881], [1440, 900], [1440, 920], [1440, 921], [1440, 950], [1440, 951], [1920, 1080]]) {
  test(`HUD fits without overlap at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setUp(page, 20);
    await page.keyboard.press('5');
    await page.evaluate(() => kartDev.hurt(1, 45, 0, 31));
    await expect(hud(page, '.health b')).toHaveText('55');
    const boxes = await Promise.all(['#hint', '#practice', '#hud .gear', '#hud .kos', '#debug'].map((s) => page.locator(s).boundingBox()));
    boxes.forEach((a, i) => {
      expect(a!.x >= 0 && a!.y >= 0 && a!.x + a!.width <= width && a!.y + a!.height <= height).toBe(true);
      for (const b of boxes.slice(i + 1)) {
        const apart = a!.x + a!.width <= b!.x || b!.x + b!.width <= a!.x || a!.y + a!.height <= b!.y || b!.y + b!.height <= a!.y;
        expect(apart).toBe(true);
      }
    });
    await page.screenshot({ path: `test-results/hud-${width}.png` });
  });
}
