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

const STEP = Math.PI / 12;
const load = async (page: Page, url = '/') => {
  await page.goto(url.includes('?') ? url.replace('?', '?practice&') : '/?practice');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
};
const enter = async (page: Page) => {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  await expect(page.locator('#garage')).toBeVisible();
};
const garage = (page: Page) => page.evaluate(() => kartDev.garage());
const yaw = async (page: Page): Promise<number> => (await garage(page)).yaw;
const settled = async (page: Page) => {
  let last = NaN;
  await expect.poll(async () => { const now = await yaw(page); const same = now === last; last = now; return same; }).toBe(true);
  return last;
};

test('opens over the paused menu, hides play and returns to exactly the same state', async ({ page }) => {
  await load(page);
  await page.keyboard.press('p');
  const covered = ['#hud', '#hint', '#menu', '#debug', '#practice'];
  const look = () => page.evaluate((ids) => ids.map((id) => [document.querySelector(id)!.className, (document.querySelector(id) as HTMLElement).hidden]), covered);
  await page.keyboard.press('Escape');
  const before = { look: await look(), state: await page.evaluate(() => kartDev.state()), combat: await page.evaluate(() => kartDev.combat()) };
  await page.getByRole('button', { name: 'Garage' }).click();
  for (const id of covered) await expect(page.locator(id)).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Kart', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#g-stage')).toBeFocused();
  // Every game shortcut is swallowed.
  for (const key of ['5', 'p', 'l', 't', 'r', 'w', 'Space', 'F8']) await page.keyboard.press(key);
  await page.waitForTimeout(300);
  await expect(page.locator('#audio-test')).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(page.locator('#garage')).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Garage' })).toBeFocused();
  expect({ look: await look(), state: await page.evaluate(() => kartDev.state()), combat: await page.evaluate(() => kartDev.combat()) }).toEqual(before);
});

test('drag turns the kart, across the panel and outside the window, and nothing else does', async ({ page }) => {
  await load(page);
  await enter(page);
  const start = await settled(page);
  await page.mouse.move(400, 400);
  await page.mouse.down();
  await page.mouse.move(500, 400, { steps: 4 });
  await page.mouse.move(1000, 420, { steps: 4 });
  expect((await garage(page)).dragging).toBe(true);
  const over = await yaw(page);
  expect(over - start).toBeCloseTo((600 / 760) * 2 * Math.PI, 3);
  await page.mouse.move(1000, -40);
  await page.mouse.up();
  expect((await garage(page)).dragging).toBe(false);
  await page.mouse.move(300, 300, { steps: 3 });
  expect(await yaw(page)).toBe(over);
  // From the panel into the preview.
  await page.mouse.move(1100, 330);
  await page.mouse.down();
  await page.mouse.move(400, 330, { steps: 4 });
  await page.mouse.up();
  await page.mouse.wheel(0, 200);
  expect(await yaw(page)).toBe(over);
});

test('keys and buttons: a tap is 15 degrees, holding is smooth, focus loss lets go', async ({ page }) => {
  await load(page);
  await enter(page);
  const start = await settled(page);
  await page.keyboard.press('ArrowRight');
  expect(await settled(page)).toBeCloseTo(start + STEP, 4);
  await page.getByRole('button', { name: 'Rotate left' }).click();
  expect(await settled(page)).toBeCloseTo(start, 4);
  await page.keyboard.press('Enter');
  expect(await settled(page)).toBeCloseTo(start - STEP, 4);
  await page.locator('#g-stage').focus();

  await page.keyboard.down('ArrowRight');
  const rate = await page.evaluate(() => new Promise<number>((done) => {
    const [t, y] = [performance.now(), kartDev.garage().yaw];
    setTimeout(() => done((kartDev.garage().yaw - y) / ((performance.now() - t) / 1000)), 700);
  }));
  expect(rate).toBeGreaterThan(1.35);
  expect(rate).toBeLessThan(1.8);
  await page.evaluate(() => { dispatchEvent(new Event('blur')); });
  const lost = await yaw(page);
  await page.waitForTimeout(150);
  expect(await yaw(page)).toBe(lost);
  await page.keyboard.up('ArrowRight');

  await page.mouse.move(400, 400);
  await page.mouse.down();
  await page.evaluate(() => { dispatchEvent(new Event('blur')); });
  await page.mouse.move(600, 400, { steps: 3 });
  expect(await yaw(page)).toBe(lost);
  await page.mouse.up();
});

test('tabs have their own panel and arrows, and keep the angle', async ({ page }) => {
  await load(page);
  await enter(page);
  await page.keyboard.press('ArrowRight');
  const angle = await settled(page);
  await page.getByRole('tab', { name: 'Driver' }).click();
  for (const name of ['Driver', 'Kart', 'Style', 'Trail', 'KO', 'Victory']) {
    await expect(page.getByRole('tab', { name, exact: true })).toBeFocused();
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    await expect(page.getByRole('tabpanel', { name, exact: true })).toBeVisible();
    await page.keyboard.press('ArrowRight');
  }
  await expect(page.getByRole('tab', { name: 'Driver' })).toBeFocused();
  expect(await yaw(page)).toBe(angle);
  await expect(page.getByRole('button', { name: /^Rookie/ })).toHaveAttribute('aria-pressed', 'true');
});

test('Style changes headgear, wheels and paint on the preview, then in practice', async ({ page }) => {
  await load(page);
  await enter(page);
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  await page.waitForFunction(() => !kartDev.garage().painting);
  await page.getByRole('tab', { name: 'Style' }).click();
  const picks = { Headgear: ['Duck Pilot', 'headgear', 7], Wheels: ['Donut Drift', 'wheels', 7], Paint: ['Galaxy', 'paint', 7] } as const;
  const chosen: Record<string, string> = {};
  for (const [part, [name, slot, count]] of Object.entries(picks)) {
    await page.getByRole('button', { name: part, exact: true }).click();
    const tiles = page.locator(`[data-options=${slot}] .g-tile`);
    await expect(tiles).toHaveCount(count);
    // Only this part's list is on show, each with its own picture.
    await expect(page.locator('#g-panel-style ul:visible')).toHaveCount(1);
    expect(new Set(await tiles.locator('img').evaluateAll((all) => all.map((i) => (i as HTMLImageElement).src))).size).toBe(count);
    const tile = page.getByRole('button', { name, exact: true });
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed', 'true');
    chosen[slot] = (await tile.getAttribute(`data-${slot}`))!;
  }
  expect(await garage(page)).toMatchObject({ ...chosen, body: 'apex', driver: 'rookie' });
  await page.getByRole('button', { name: 'Try in practice' }).click();
  expect((await garage(page)).look).toMatchObject(chosen);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(stored);
});

test('tabs with nothing in them yet cannot be saved', async ({ page }) => {
  await load(page);
  await enter(page);
  for (const name of ['Trail', 'KO', 'Victory']) {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Save look' })).toBeDisabled();
    await expect(page.getByText('Default look equipped')).toBeVisible();
  }
});

test('ten visits leave nothing behind, then practice plays as before', async ({ page }) => {
  await load(page, '/?dummies=0');
  const loop = () => page.evaluate(() => new Promise<number>((done) => {
    // Draws per display frame: one means a single render loop.
    const from = kartDev.info().frame;
    let n = 0;
    const count = () => { if (++n < 30) requestAnimationFrame(count); else done((kartDev.info().frame - from) / 30); };
    requestAnimationFrame(count);
  }));
  const size = () => page.evaluate(() => {
    const { geometries, textures, built } = kartDev.info();
    return { geometries, textures, built, canvases: document.querySelectorAll('canvas').length, nodes: document.querySelectorAll('*').length, sounds: kartDev.audio.stats().sounds };
  });
  await enter(page);
  await page.waitForFunction(() => !kartDev.garage().painting);
  const first = await size();
  await page.getByRole('button', { name: 'Back' }).click();
  for (let i = 0; i < 9; i++) {
    await page.getByRole('button', { name: 'Garage' }).click();
    await page.waitForTimeout(60);
    if (i % 2) await page.keyboard.press('Escape');
    else await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.locator('#garage')).toBeHidden();
    await expect(page.locator('#menu')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Garage' }).click();
  await page.waitForTimeout(500);
  expect(await size()).toEqual(first);
  expect(await loop()).toBeCloseTo(1, 1);

  // Leaves with keys held: nothing may drive or fire on return.
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('Space');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Resume' }).click();
  expect(await page.evaluate(() => kartDev.input())).toEqual({ throttle: false, brake: false, steer: 0, handbrake: false, fire: false });
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Space');
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#debug')).toBeVisible();

  await page.keyboard.down('w');
  await expect.poll(() => page.evaluate(() => kartDev.state().speed)).toBeGreaterThan(15);
  await page.keyboard.down('Shift');
  await page.keyboard.down('d');
  await page.waitForTimeout(300);
  for (const key of ['w', 'Shift', 'd']) await page.keyboard.up(key);
  await page.evaluate(() => kartDev.place(-12, 34, Math.PI / 2));
  await page.keyboard.down('w');
  await expect.poll(() => page.evaluate(() => kartDev.combat().me.weapon)).not.toBeNull();
  await page.keyboard.up('w');
  await page.evaluate(() => kartDev.equip('rocket'));
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => kartDev.combat().me.weapon)).toBeNull();
  const { camera, x, z } = await page.evaluate(() => kartDev.state());
  expect(Math.hypot(camera[0] - x, camera[2] - z)).toBeLessThan(8);
});

test('Enter held down on Back does not reopen the garage', async ({ page }) => {
  await load(page);
  await enter(page);
  await page.getByRole('button', { name: 'Back' }).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
  await page.waitForTimeout(100);
  await expect(page.locator('#garage')).toBeHidden();
  await page.keyboard.up('Enter');
});

for (const [width, height] of [[1440, 810], [1280, 720], [1024, 768], [390, 844]]) {
  test(`kart stays clear of the panel at every angle, ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page);
    await enter(page);
    await page.waitForTimeout(500);
    const box = async (s: string) => (await page.locator(s).boundingBox())!;
    const panel = await box('.g-panel');
    const tabs = await box('.g-tabs');
    for (let i = 0; i < 24; i++) {
      const { kart } = await garage(page);
      expect(kart.left).toBeGreaterThan(0);
      expect(kart.top).toBeGreaterThan(width < 760 ? tabs.y + tabs.height : tabs.height);
      if (width < 760) expect(kart.bottom).toBeLessThan(panel.y);
      else expect(kart.right).toBeLessThan(panel.x);
      expect(kart.right).toBeLessThan(width);
      await page.keyboard.press('ArrowRight');
      await settled(page);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && scrollX === 0)).toBe(true);
    for (const name of ['Back', 'Rotate left', 'Rotate right', 'Try in practice']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('tab', { name: 'Kart', exact: true })).toBeInViewport({ ratio: 1 });
  });
}

test('touch: dragging the preview turns, scrolling the panel does not', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await load(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).tap();
  const cdp = await context.newCDPSession(page);
  const swipe = async (x1: number, y1: number, x2: number, y2: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + ((x2 - x1) * i) / 8, y: y1 + ((y2 - y1) * i) / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const start = await settled(page);
  await swipe(100, 250, 250, 250);
  const turned = await settled(page);
  expect(turned - start).toBeGreaterThan(0.8);
  await swipe(200, 700, 200, 500);
  await expect.poll(() => page.evaluate(() => document.querySelector('.g-scroll')!.scrollTop)).toBeGreaterThan(50);
  expect(await yaw(page)).toBe(turned);
  await page.locator('[data-body=bunker]').tap();
  expect(await garage(page)).toMatchObject({ body: 'bunker', yaw: turned });
  await page.locator('.g-try').tap();
  expect(await page.evaluate(() => kartDev.bodies()[0])).toBe('bunker');
  await context.close();
});
