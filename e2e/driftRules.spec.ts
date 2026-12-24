import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const state = (page: Page) => page.evaluate(() => kartDev.state());
const problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems.length = 0;
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto('/?practice&dummies=0&map=bellshot-bay');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
});
test.afterEach(() => expect(problems).toEqual([]));

/** Up to speed along the north beach, then into a slide with real keys. */
async function slide(page: Page, ticks: number) {
  await page.evaluate(() => kartDev.place(-40, -38, Math.PI / 2));
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => kartDev.state().speed > 19);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyD');
  await page.waitForFunction((n) => kartDev.state().drift >= n, ticks, { timeout: 5000 });
}

test('real keys: a long slide pays a free boost when Shift is let go', async ({ page }) => {
  await slide(page, 120);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('ShiftLeft');
  await page.waitForFunction(() => kartDev.state().boosting === 2);
  expect((await state(page)).fuel).toBe(100);
  await page.waitForFunction(() => kartDev.state().boosting === 0);
  expect(await state(page)).toMatchObject({ fuel: 100, burst: 0, drift: 0 });
});

for (const [name, lose] of [
  ['opening the menu', async (page: Page) => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); }],
  ['losing focus', (page: Page) => page.evaluate(() => { dispatchEvent(new Event('blur')); })],
] as const) {
  test(`real keys: ${name} loses the slide and pays nothing`, async ({ page }) => {
    await slide(page, 60);
    await lose(page);
    await page.waitForFunction(() => kartDev.state().drift === 0);
    const paid = await page.evaluate(() => new Promise<number>((done) => {
      let [most, frames] = [0, 0];
      const look = () => {
        const { boosting, burst } = kartDev.state();
        most = Math.max(most, boosting, burst);
        if (++frames > 30) done(most);
        else requestAnimationFrame(look);
      };
      look();
    }));
    expect(paid).toBe(0);
  });
}

test('driving over a pad fills the tank and spends the pad', async ({ page }) => {
  const pad = await page.evaluate(() => kartDev.combat().pads.find((p: any) => p.kind === 'large' && p.z < -40));
  // Placing a kart fills it, so burn a little on the way there.
  await page.evaluate(([x, z]) => {
    kartDev.place(x - 12, z, Math.PI / 2);
    kartDev.script((t: number) => ({ throttle: true, brake: false, steer: 0, handbrake: false, boost: t < 20 }));
  }, [pad.x, pad.z]);
  await page.waitForFunction((id) => kartDev.combat().pads[id].wait > 0, pad.id);
  expect((await state(page)).fuel).toBe(100);
});
