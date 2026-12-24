import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
  await page.goto('/?dummies=0');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
});
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

const slug = (name: string) => name.toLowerCase().replace(' ', '-');
const CASES = readFileSync('phase-2c4/QA.csv', 'utf8').trim().split('\n').slice(1).map((line) => {
  const [id, ...names] = line.split(',');
  const [driver, body, headgear, wheels, paint] = names.map(slug);
  return { id, look: { driver, body, headgear, wheels, paint } };
});
const PLAIN = { headgear: 'none', wheels: 'stock', paint: 'original', primary: 'factory', secondary: 'factory' };
const NAMES = {
  headgear: ['Turbo Prop', 'Glitch Halo', 'Duck Pilot', 'Crooked Crown', 'Wind-Up', 'Periscope'],
  wheels: ['Pole Position', 'Neon Circuit', 'Road Spikes', 'Jelly Pop', 'Lava Flow', 'Donut Drift'],
  paint: ['Carbon Phantom', 'Liquid Chrome', 'Neon Tokyo', 'Molten Core', 'Galaxy', 'Comic Chaos'],
};
const garage = (page: Page) => page.evaluate(() => kartDev.garage());
const enter = async (page: Page, sub = 'Headgear') => {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  await page.getByRole('tab', { name: 'Style', exact: true }).click();
  await page.getByRole('tab', { name: new RegExp(`^${sub}`) }).click();
};
const choose = (page: Page, look: Record<string, string>) => page.evaluate((look) => {
  for (const [slot, id] of Object.entries(look)) document.querySelector<HTMLElement>(`button[data-${slot}="${id}"]`)!.click();
}, look);

for (const [width, height] of [[1440, 810], [1024, 768], [390, 844]]) {
  test(`three categories with real pictures and a reset, ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await enter(page);
    const all: string[] = [];
    for (const [slot, names] of Object.entries(NAMES)) {
      await page.locator(`#g-sub-${slot}`).click();
      await page.waitForFunction(() => !kartDev.garage().painting);
      const tiles = page.locator(`#g-style-${slot} .g-roster .g-tile`);
      await expect(tiles).toHaveText(names);
      const facts = await tiles.evaluateAll((list) => list.map((t) => {
        const text = document.createRange();
        text.selectNodeContents(t.querySelector('b')!);
        const img = t.querySelector('img')!;
        return { src: img.src, wide: img.naturalWidth, fits: text.getBoundingClientRect().width <= t.clientWidth };
      }));
      expect(facts.every((f) => f.fits && f.wide > 100)).toBe(true);
      all.push(...facts.map((f) => f.src));
      const reset = page.locator(`#g-style-${slot} .g-reset`);
      await expect(reset).toHaveAttribute('aria-pressed', 'true');
      await expect(reset).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: 'Try in practice' })).toBeInViewport({ ratio: 1 });
    }
    expect(new Set(all).size).toBe(18);
    await page.locator('[data-secondary=black]').scrollIntoViewIfNeeded();
    await page.locator('[data-secondary=black]').click();
    expect(await garage(page)).toMatchObject({ secondary: 'black' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('pictures follow the driver and body on show, and come back from the cache', async ({ page }) => {
  await enter(page);
  const src = (id: string) => page.locator(`#g-panel-style [data-headgear=${id}] img, #g-panel-style [data-paint=${id}] img`).getAttribute('src');
  const ready = () => page.waitForFunction(() => !kartDev.garage().painting);
  await ready();
  const rookie = await src('duck-pilot');
  await choose(page, { driver: 'frog' });
  await ready();
  expect(await src('duck-pilot')).not.toBe(rookie);
  expect(await page.evaluate(() => { document.querySelector<HTMLElement>('[data-driver=rookie]')!.click(); return kartDev.garage().painting; })).toBe(0);
  expect(await src('duck-pilot')).toBe(rookie);
  await page.locator('#g-sub-paint').click();
  await ready();
  const apex = await src('galaxy');
  await choose(page, { body: 'bunker' });
  await ready();
  expect(await src('galaxy')).not.toBe(apex);
});

test('choices apply at once and stay independent of each other, the orbit and scrolling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page);
  await page.locator('#g-stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  const { yaw } = await garage(page);
  // The player test from the brief. Every state is read before the click returns.
  const click = (slot: string, id: string) => page.evaluate(([slot, id]) => {
    document.querySelector<HTMLElement>(`button[data-${slot}="${id}"]`)!.click();
    const { driver, body, headgear, wheels, paint, primary, secondary, yaw } = kartDev.garage();
    return { driver, body, headgear, wheels, paint, primary, secondary, yaw };
  }, [slot, id]);
  const want: Record<string, unknown> = { driver: 'rookie', body: 'apex', ...PLAIN, yaw };
  for (const [slot, id] of [['driver', 'frog'], ['headgear', 'duck-pilot'], ['body', 'checkout'], ['wheels', 'donut-drift'], ['paint', 'galaxy'],
    ['body', 'phantom'], ['body', 'bunker'], ['body', 'checkout'], ['primary', 'red'], ['driver', 'alien'], ['driver', 'frog']]) {
    want[slot] = id;
    expect(await click(slot, id)).toEqual(want);
  }
  await expect(page.locator('#g-sub-headgear span')).toHaveText('Duck Pilot');
  await expect(page.locator('#g-sub-wheels span')).toHaveText('Donut Drift');
  await expect(page.locator('#g-sub-paint span')).toHaveText('Galaxy +');
  // Reset clears paint with its colours, and nothing else.
  Object.assign(want, { paint: 'original', primary: 'factory' });
  expect(await click('paint', 'original')).toEqual(want);
  await page.getByRole('button', { name: 'Try in practice' }).click();
  expect(await page.evaluate(() => kartDev.styles()[0])).toEqual({ ...PLAIN, headgear: 'duck-pilot', wheels: 'donut-drift' });
});

test('keyboard: categories, reset, tiles and swatches', async ({ page }) => {
  await enter(page);
  const on = (selector: string) => expect(page.locator(selector)).toBeFocused();
  await page.locator('#g-sub-headgear').focus();
  await page.keyboard.press('ArrowLeft');
  await on('#g-sub-paint');
  await page.keyboard.press('Tab');
  await on('.g-reset[data-paint]');
  await page.keyboard.press('ArrowDown');
  await on('[data-paint=carbon-phantom]');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await on('[data-paint=galaxy]');
  expect((await garage(page)).paint).toBe('original');
  await page.keyboard.press('Enter');
  await on('[data-paint=galaxy]');
  expect((await garage(page)).paint).toBe('galaxy');
  await page.keyboard.press('Tab');
  await on('[data-primary=factory]');
  await page.keyboard.press('End');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await on('[data-secondary=factory]');
  await page.keyboard.press('Tab');
  await on('.g-equip');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Try in practice' })).toBeFocused();
  expect(await garage(page)).toMatchObject({ paint: 'galaxy', primary: 'black', secondary: 'factory' });
  // Back throws the preview away.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  expect(await garage(page)).toMatchObject(PLAIN);
});

test('the whole look stays through reset, damage, a knockout and respawn, and a reload', async ({ page }) => {
  const { look } = CASES[3];
  await enter(page);
  await choose(page, look);
  await page.getByRole('button', { name: 'Try in practice' }).click();
  const worn = () => page.evaluate(() => ({ driver: kartDev.drivers()[0], body: kartDev.bodies()[0], ...kartDev.styles()[0] }));
  const full = { ...PLAIN, ...look };
  expect(await worn()).toEqual(full);
  await page.keyboard.press('r');
  await page.waitForTimeout(1700);
  for (const amount of [20, 500]) {
    await page.evaluate((n) => { const { me } = kartDev.combat(); kartDev.hurt(me.id, n, me.kart.x, me.kart.z); }, amount);
    await page.waitForTimeout(150);
  }
  await expect.poll(() => page.evaluate(() => kartDev.combat().me.alive), { timeout: 8000 }).toBe(true);
  expect(await worn()).toEqual(full);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  expect(await garage(page)).toMatchObject(full);
  await page.reload();
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  expect(await worn()).toEqual(full);
});

for (let part = 0; part < 3; part++) test(`QA.csv part ${part + 1} of 3: every listed look mounts in the Garage and in practice`, async ({ page }) => {
  expect(CASES).toHaveLength(90);
  for (const { id, look } of CASES.slice(part * 30, part * 30 + 30)) {
    await page.keyboard.press('Escape');
    await page.locator('#menu-garage').click();
    await choose(page, look);
    const got = await page.evaluate(async () => {
      const frame = () => new Promise(requestAnimationFrame);
      await frame();
      const { driver, body, headgear, wheels, paint, kart } = kartDev.garage();
      const shown = kart.right > kart.left;
      document.querySelector<HTMLElement>('.g-try')!.click();
      await frame();
      const { headgear: h, wheels: w, paint: p } = kartDev.styles()[0];
      return { preview: { driver, body, headgear, wheels, paint }, shown,
        worn: { driver: kartDev.drivers()[0], body: kartDev.bodies()[0], headgear: h, wheels: w, paint: p } };
    });
    expect(got, id).toEqual({ preview: look, shown: true, worn: look });
  }
});

test('a dressed kart drives, slides, hits and fires exactly like a plain one', async ({ page }) => {
  let plain: unknown;
  for (const look of [{ body: 'apex' }, ...CASES.slice(0, 6).map((c) => c.look)]) {
    await enter(page);
    await choose(page, look);
    await page.getByRole('button', { name: 'Try in practice' }).click();
    // Forgets the last wall the previous run touched.
    await page.keyboard.press('r');
    const run = await page.evaluate(() => new Promise((done) => {
      kartDev.place(0, 34, Math.PI / 2 - 0.45);
      kartDev.equip('machineGun');
      const samples: unknown[] = [];
      kartDev.script((t: number) => {
        const { me } = kartDev.combat();
        samples.push([me.kart, me.contact, me.ammo, me.hp]);
        if (t === 150) setTimeout(() => { kartDev.script(null); done(samples.slice(0, 150)); });
        return { throttle: t < 110, brake: t >= 110, steer: t >= 80 && t < 110 ? 1 : 0, handbrake: t >= 80 && t < 105, fire: t > 10 && t < 44 };
      });
    }));
    plain ??= run;
    expect(run, JSON.stringify(look)).toEqual(plain);
  }
});

test('rapid switching and ten visits settle on the last choice and leave nothing behind', async ({ page }) => {
  const size = () => page.evaluate(() => {
    const { geometries, textures, programs, built } = kartDev.info();
    return { geometries, textures, programs, built, nodes: document.querySelectorAll('*').length, canvases: document.querySelectorAll('canvas').length };
  });
  const visit = async () => {
    await enter(page);
    await page.evaluate(async () => {
      const list = (slot: string) => [...document.querySelectorAll<HTMLElement>(`button[data-${slot}]`)];
      const slots = ['headgear', 'wheels', 'paint', 'primary', 'secondary', 'body'].map(list);
      // Every option drawn at least once, several changes to a frame.
      for (let i = 0; i < 168; i++) {
        for (const [k, all] of slots.entries()) all[(i + k * (1 + Math.floor(i / 7))) % all.length].click();
        if (i % 2 === 0) await new Promise(requestAnimationFrame);
      }
    });
    await choose(page, { ...CASES[0].look, primary: 'blue' });
    expect(await garage(page)).toMatchObject({ ...CASES[0].look, primary: 'blue', secondary: 'factory' });
    await page.waitForFunction(() => !kartDev.garage().painting);
    await page.getByRole('button', { name: 'Try in practice' }).click();
    await page.waitForTimeout(100);
  };
  await visit();
  await visit();
  const warm = await size();
  for (let i = 0; i < 8; i++) await visit();
  expect(await size()).toEqual(warm);
});
