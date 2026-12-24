import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const NAMES = ['Rookie', 'Cyber Ninja', 'Astronaut', 'Skull Rider', 'Raccoon', 'Frog', 'Shark', 'Capybara', 'Monitor Head', 'Goldfish', 'Banana', 'Alien'];
const idOf = (name: string) => name.toLowerCase().replace(' ', '-');

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
});
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

const load = async (page: Page, url = '/') => {
  await page.goto(url.includes('?') ? url.replace('?', '?practice&') : '/?practice');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
};
const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const garage = (page: Page) => page.evaluate(() => kartDev.garage());
const riders = (page: Page): Promise<string[]> => page.evaluate(() => kartDev.drivers());
/** Opens the Driver tab from play. */
const enter = async (page: Page) => {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  await expect.poll(async () => (await garage(page)).painting).toBe(0);
  await page.getByRole('tab', { name: 'Driver' }).click();
};
const tryOut = (page: Page) => page.getByRole('button', { name: 'Try in practice' }).click();

for (const [width, height, columns] of [[1440, 810, 3], [390, 844, 2]]) {
  test(`roster shows all 12 in order, ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page);
    await enter(page);
    const tiles = page.locator('#g-panel-driver .g-tile');
    await expect(tiles).toHaveText(NAMES);
    const facts = await tiles.evaluateAll((all) => all.map((t) => {
      const b = t.querySelector('b')!;
      const text = document.createRange();
      text.selectNodeContents(b);
      const img = t.querySelector('img')!;
      return { left: Math.round(t.getBoundingClientRect().left), fits: text.getBoundingClientRect().width <= t.clientWidth, src: img.src, wide: img.naturalWidth };
    }));
    expect(new Set(facts.map((f) => f.left)).size).toBe(columns);
    expect(facts.every((f) => f.fits && f.wide > 100)).toBe(true);
    expect(new Set(facts.map((f) => f.src)).size).toBe(12);
    await expect(page.getByRole('button', { name: 'Try in practice' })).toBeInViewport({ ratio: 1 });
    // The tabs with something to pick can start a trial.
    await page.getByRole('tab', { name: 'Kart', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Try in practice' })).toBeVisible();
    await page.getByRole('tab', { name: 'Style' }).click();
    await expect(page.getByRole('button', { name: 'Try in practice' })).toBeVisible();
    await page.getByRole('tab', { name: 'Trail' }).click();
    await expect(page.getByRole('button', { name: 'Save look' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Try in practice' })).toBeHidden();
  });
}

test('picking swaps only the driver, at once, and survives a change of tab', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await load(page);
  await enter(page);
  await page.locator('#g-stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  const { yaw } = await garage(page);
  for (const name of NAMES) {
    // The new driver is seated before the click returns.
    const now = await tile(page, name).evaluate((t: HTMLElement) => { t.click(); return kartDev.garage(); });
    expect(now).toMatchObject({ driver: idOf(name), equipped: 'rookie', yaw });
    await expect(page.locator('#g-panel-driver [aria-pressed=true]')).toHaveText([name]);
    await expect(page.locator('.g-name')).toHaveText(`Apex${name}`);
    expect(now.kart.top).toBeGreaterThan(70);
  }
  await page.getByRole('tab', { name: 'Style' }).click();
  await page.getByRole('tab', { name: 'Driver' }).click();
  await expect(tile(page, 'Alien')).toHaveAttribute('aria-pressed', 'true');
  expect(new Set(await riders(page))).toEqual(new Set(['rookie']));
});

test('keyboard: arrows move around the roster, Enter and Space pick, Escape forgets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await load(page);
  await enter(page);
  const { yaw } = await garage(page);
  const before = await page.evaluate(() => kartDev.state());
  // Rotate left, Rotate right, then the roster as a single stop.
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await expect(tile(page, 'Rookie')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(tile(page, 'Rookie')).toBeFocused();
  // Two columns here.
  await page.keyboard.press('ArrowDown');
  await expect(tile(page, 'Astronaut')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tile(page, 'Skull Rider')).toBeFocused();
  expect((await garage(page)).driver).toBe('rookie');
  await page.keyboard.press('Enter');
  expect((await garage(page)).driver).toBe('skull-rider');
  await page.keyboard.press('End');
  await expect(tile(page, 'Alien')).toBeFocused();
  await expect(tile(page, 'Alien')).toBeInViewport();
  const scroll = () => page.evaluate(() => document.querySelector('.g-scroll')!.scrollTop);
  const at = await scroll();
  expect(at).toBeGreaterThan(50);
  await page.keyboard.press('Space');
  expect((await garage(page)).driver).toBe('alien');
  await expect(tile(page, 'Alien')).toBeFocused();
  expect(await scroll()).toBe(at);
  await page.getByRole('tab', { name: 'KO' }).click();
  await page.getByRole('tab', { name: 'Driver' }).click();
  expect(await scroll()).toBe(at);
  await page.keyboard.press('Tab');
  await tile(page, 'Alien').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Try in practice' })).toBeFocused();
  expect((await garage(page)).yaw).toBe(yaw);
  expect(await page.evaluate(() => kartDev.state())).toEqual(before);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  expect(await garage(page)).toMatchObject({ driver: 'rookie', equipped: 'rookie' });
});

test('trying a driver resumes the same practice, and it stays through reset, a knockout and respawn', async ({ page }) => {
  await load(page);
  await page.evaluate(() => { kartDev.place(-12, 20, 1); kartDev.equip('grenade'); });
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  const facts = () => page.evaluate(() => { const { me, tick } = kartDev.combat(); return { me, tick }; });
  await page.keyboard.press('Escape');
  const before = await facts();
  await page.getByRole('button', { name: 'Garage' }).click();
  await tile(page, 'Bunker').click();
  await page.getByRole('tab', { name: 'Driver' }).click();
  await tile(page, 'Goldfish').click();
  // Read in the same task as the click, before practice ticks again.
  const after = await page.getByRole('button', { name: 'Try in practice' }).evaluate((b: HTMLElement) => {
    b.click();
    const { me, tick } = kartDev.combat();
    return { me, tick };
  });
  expect(after).toEqual(before);
  await expect(page.locator('#garage')).toBeHidden();
  await expect(page.locator('#menu')).toBeHidden();
  const seated = async () => {
    const [mine, ...others] = await riders(page);
    expect(mine).toBe('goldfish');
    expect(await page.evaluate(() => kartDev.bodies())).toEqual(['bunker', ...others.map(() => 'apex')]);
    expect(others.length).toBe(5);
    expect(new Set(others)).toEqual(new Set(['rookie']));
  };
  await seated();
  await page.keyboard.press('r');
  await seated();
  await page.waitForTimeout(1700);
  await page.evaluate(() => { const { me } = kartDev.combat(); kartDev.hurt(me.id, 20, me.kart.x, me.kart.z); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const { me } = kartDev.combat(); kartDev.hurt(me.id, 500, me.kart.x, me.kart.z); });
  await expect.poll(async () => (await facts()).me.alive).toBe(false);
  await expect.poll(async () => (await facts()).me.alive, { timeout: 8000 }).toBe(true);
  await seated();
  await page.keyboard.down('w');
  await expect.poll(() => page.evaluate(() => kartDev.state().speed)).toBeGreaterThan(10);
  await page.keyboard.up('w');

  // Back in the garage it is the current choice. Leaving without trying another changes nothing.
  await enter(page);
  await expect(tile(page, 'Goldfish')).toHaveAttribute('aria-pressed', 'true');
  await tile(page, 'Frog').click();
  await page.getByRole('tab', { name: 'Kart', exact: true }).click();
  await expect(tile(page, 'Bunker')).toHaveAttribute('aria-pressed', 'true');
  await tile(page, 'Phantom').click();
  await page.getByRole('tab', { name: 'Trail' }).click();
  await expect(page.getByText('Trying Goldfish in Bunker')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await seated();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(stored);
  await load(page);
  expect(new Set(await page.evaluate(() => kartDev.bodies()))).toEqual(new Set(['apex']));
  expect(new Set(await riders(page))).toEqual(new Set(['rookie']));
});

for (const group of [NAMES.slice(1, 4), NAMES.slice(4, 7), NAMES.slice(7, 10), NAMES.slice(10)]) test(`drives, drifts and fires exactly like Rookie: ${group.join(', ')}`, async ({ page }) => {
  await load(page, '/?dummies=0');
  const runs: Record<string, unknown> = {};
  for (const name of ['Rookie', ...group]) {
    await enter(page);
    await tile(page, name).click();
    await tryOut(page);
    expect((await riders(page))[0]).toBe(idOf(name));
    runs[name] = await page.evaluate(() => new Promise((done) => {
      kartDev.place(0, 30, Math.PI / 2);
      kartDev.equip('machineGun');
      kartDev.script((t: number) => {
        if (t === 150) {
          const { x, z, yaw, vx, vz } = kartDev.state();
          const { me } = kartDev.combat();
          // Let the tick finish before letting go of the controls.
          setTimeout(() => { kartDev.script(null); done({ x, z, yaw, vx, vz, ammo: me.ammo, hp: me.hp }); });
        }
        return { throttle: true, brake: false, steer: t < 40 ? 0 : t < 90 ? 1 : -1, handbrake: t > 60 && t < 110, fire: t > 20 && t < 50 };
      });
    }));
    await page.evaluate(() => kartDev.equip(null));
  }
  for (const name of group) expect(runs[name], name).toEqual(runs.Rookie);
});

test('rapid switching and repeated visits leave nothing behind', async ({ page }) => {
  await load(page, '/?dummies=0');
  const size = () => page.evaluate(() => {
    const { geometries, textures, built } = kartDev.info();
    return { geometries, textures, built, canvases: document.querySelectorAll('canvas').length, nodes: document.querySelectorAll('*').length };
  });
  /** Settles on one driver in both places, so counts are comparable. */
  const visit = async (last: string) => {
    await enter(page);
    // Several swaps per frame, and every one of them drawn at least once over the run.
    await page.evaluate(async () => {
      document.getElementById('g-tab-kart')!.click();
      const bodies = ['checkout', 'bunker', 'phantom'].map((id) => document.querySelector<HTMLElement>(`[data-body=${id}]`)!);
      for (let i = 0; i < 60; i++) {
        bodies[i % 3].click();
        if (i % 4 === 0) await new Promise(requestAnimationFrame);
      }
      document.getElementById('g-tab-driver')!.click();
      const tiles = [...document.querySelectorAll<HTMLElement>('[data-driver]')];
      for (let i = 0; i < 60; i++) {
        tiles[(i * 5) % 12].click();
        if (i % 3 === 0) await new Promise(requestAnimationFrame);
        if (i % 20 === 0) for (const t of ['kart', 'driver']) document.getElementById(`g-tab-${t}`)!.click();
      }
    });
    await tile(page, last).click();
    expect((await garage(page)).driver).toBe(idOf(last));
    await expect(page.locator('#g-panel-driver [aria-pressed=true]')).toHaveText([last]);
    await tryOut(page);
    await page.waitForTimeout(150);
    expect((await riders(page))[0]).toBe(idOf(last));
    expect(await page.evaluate(() => kartDev.bodies()[0])).toBe('phantom');
  };
  await visit('Goldfish');
  await visit('Goldfish');
  const first = await size();
  for (let i = 0; i < 8; i++) await visit(i % 2 ? 'Goldfish' : 'Banana');
  expect(await size()).toEqual(first);

  // Keys held on the way out neither drive nor fire.
  await enter(page);
  await page.getByRole('button', { name: 'Try in practice' }).focus();
  await page.keyboard.down('ArrowUp');
  await page.keyboard.press('Space');
  await expect(page.locator('#garage')).toBeHidden();
  expect(await page.evaluate(() => kartDev.input())).toEqual({ throttle: false, brake: false, steer: 0, handbrake: false, fire: false });
  await page.keyboard.up('ArrowUp');
});
