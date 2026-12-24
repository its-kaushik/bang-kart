import { expect, test, type Page } from '@playwright/test';

declare const kartDev: any;

const names = ['Apex', 'Viper', 'Ruckus', 'Phantom', 'Checkout', 'Bunker'];
const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
  await page.goto('/?practice&dummies=0');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
});
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

async function enter(page: Page) {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  await page.waitForFunction(() => !kartDev.garage().painting);
}

test('six distinct model portraits in two columns, keyboard selection keeps focus, scroll and orbit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page);
  const tiles = page.locator('[data-body]');
  await expect(tiles).toHaveText(names);
  const facts = await tiles.evaluateAll(async (buttons) => Promise.all(buttons.map(async (b) => {
    const img = b.querySelector('img')!;
    await img.decode();
    const { x, y } = b.getBoundingClientRect();
    return { x, y, width: img.naturalWidth, src: img.src };
  })));
  expect(new Set(facts.map((f) => f.x)).size).toBe(2);
  expect(new Set(facts.map((f) => f.y)).size).toBe(3);
  expect(new Set(facts.map((f) => f.src)).size).toBe(6);
  expect(facts.every((f) => f.width > 100 && f.src.startsWith('data:image/png'))).toBe(true);
  const yaw = await page.evaluate(() => kartDev.garage().yaw);
  await tiles.first().focus();
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key);
  await expect(tiles.last()).toBeFocused();
  await expect(tiles.first()).toHaveAttribute('aria-pressed', 'true');
  const scroll = () => page.locator('.g-scroll').evaluate((s) => s.scrollTop);
  const top = await scroll();
  expect(top).toBeGreaterThan(0);
  await page.keyboard.press('Space');
  await expect(page.locator('[data-body][aria-pressed=true]')).toHaveText(['Bunker']);
  await expect(tiles.last()).toBeFocused();
  await page.locator('#g-tab-driver').click();
  await page.locator('#g-tab-kart').click();
  expect(await scroll()).toBe(top);
  expect(await page.evaluate(() => kartDev.garage())).toMatchObject({ body: 'bunker', yaw });
  await page.keyboard.press('Escape');
  await page.locator('#menu-garage').click();
  await expect(tiles.first()).toHaveAttribute('aria-pressed', 'true');
});

test('every driver and body pair renders in the Garage and resumes practice with the same pair', async ({ page }) => {
  const drivers = await page.locator('[data-driver]').evaluateAll((tiles) => tiles.map((t) => t.dataset.driver!));
  expect(new Set(drivers).size).toBe(12);
  for (const driver of drivers) for (const name of names) {
    const body = name.toLowerCase();
    await enter(page);
    const result = await page.evaluate(async ({ body, driver }) => {
      const click = (s: string) => document.querySelector<HTMLElement>(s)!.click();
      click('#g-tab-driver');
      click(`[data-driver="${driver}"]`);
      click('#g-tab-kart');
      click(`[data-body="${body}"]`);
      const label = document.querySelector('.g-name b')!.textContent;
      await new Promise(requestAnimationFrame);
      const { kart, body: preview, driver: seated } = kartDev.garage();
      click('.g-try');
      await new Promise(requestAnimationFrame);
      return { label, preview, seated, visible: kart.right > kart.left && kart.bottom > kart.top,
        body: kartDev.bodies()[0], driver: kartDev.drivers()[0], menu: kartDev.state().menu };
    }, { driver, body });
    expect(result).toEqual({ label: name, preview: body, seated: driver, visible: true, driver, body, menu: false });
  }
});

test('reset, pickup, wall contact, drift, reverse and firing match Apex on every body', async ({ page }) => {
  let baseline;
  for (const [index, name] of names.entries()) {
    await enter(page);
    await page.getByRole('button', { name, exact: true }).click();
    await page.locator('.g-try').click();
    await page.keyboard.press('r');
    expect(await page.evaluate(() => kartDev.bodies()[0])).toBe(name.toLowerCase());
    await page.evaluate((i) => {
      const { x, z } = kartDev.combat().pickups[i];
      kartDev.place(x, z, 0);
    }, index);
    await page.waitForFunction(() => kartDev.combat().me.weapon !== null);
    const run = await page.evaluate(() => new Promise<{ samples: unknown[]; impact: number; slide: number; speed: number; ammo: number }>((resolve) => {
      kartDev.place(0, 34, Math.PI / 2 - 0.45);
      kartDev.equip('machineGun');
      const samples: unknown[] = [];
      let impact = 0;
      let slide = 0;
      kartDev.script((t: number) => {
        const { me } = kartDev.combat();
        impact = Math.max(impact, me.contact.impact);
        const { vx, vz, yaw } = me.kart;
        if (t >= 90 && t < 115) slide = Math.max(slide, Math.abs(vx * Math.cos(yaw) - vz * Math.sin(yaw)));
        samples.push([me.kart, me.contact, me.ammo, me.hp]);
        if (t === 180) {
          const speed = kartDev.state().speed;
          resolve({ samples: samples.slice(), impact, slide, speed, ammo: me.ammo });
        }
        return { throttle: t < 120, brake: t >= 120, steer: t >= 90 && t < 120 ? 1 : 0,
          handbrake: t >= 90 && t < 115, fire: t > 10 && t < 44 };
      });
    }));
    await page.evaluate(() => kartDev.script(null));
    expect(run.impact).toBeGreaterThan(0);
    expect(run.slide).toBeGreaterThan(2);
    expect(run.speed).toBeLessThan(0);
    expect(run.ammo).toBeLessThan(20);
    baseline ??= run;
    expect(run, name).toEqual(baseline);
  }
});
