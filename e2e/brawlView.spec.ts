import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(60_000);

const listen = (page: Page) => page.evaluate(() => {
  const w = window as any, { audio } = kartDev, { effect, voice, stream, stopStream } = audio;
  w.heard = []; w.loops = [];
  audio.effect = function (key: string, ...rest: any[]) { w.heard.push(key); return effect.call(this, key, ...rest); };
  audio.voice = function (cue: any, ...rest: any[]) { w.heard.push(`voice ${cue.key}`); return voice.call(this, cue, ...rest); };
  audio.stream = function (id: string, ...rest: any[]) { if (/^(hook|chain|bank)/.test(id) && !w.loops.includes(id)) w.loops.push(id); return stream.call(this, id, ...rest); };
  audio.stopStream = function (id: string) { w.loops = w.loops.filter((l: string) => l !== id); return stopStream.call(this, id); };
});
const heard = (page: Page, key: string) => page.evaluate((k) => (window as any).heard.filter((h: string) => h === k).length, key);
const loops = (page: Page) => page.evaluate(() => (window as any).loops);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/brawl-${name}.png` });
const card = (page: Page, name: string) => page.locator(`#hud .brawl .${name}`);
const tap = async (page: Page, ms = 60) => { await page.keyboard.down('Space'); await page.waitForTimeout(ms); await page.keyboard.up('Space'); };

const problems: string[] = [];
/** Puts the player behind the first dummy, facing it. */
const start = async (page: Page, map: string, item: string, gap = 9) => {
  await page.goto(`/?practice&map=${map}`);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await listen(page);
  await page.evaluate(([id, far]) => {
    const { me, fighters } = kartDev.combat(), { x, y, z, yaw } = fighters.find((f: any) => f.id !== me.id).kart;
    kartDev.place(x - Math.sin(yaw) * (far as number), z - Math.cos(yaw) * (far as number), yaw, y);
    kartDev.equip(id);
  }, [item, gap] as const);
  await page.waitForTimeout(2600);
};
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
});
test.afterEach(() => expect(problems).toEqual([]));

for (const map of ['depot-07', 'bellshot-bay']) {
  test(`hooks, swings and flings with one line and no loop left over, on ${map}`, async ({ page }) => {
    await start(page, map, 'tow');
    await tap(page);
    await expect(card(page, 'fling')).toBeVisible({ timeout: 3000 });
    await expect(page.locator('#hud .count')).toHaveText('In use');
    await shot(page, `latched-${map}`);
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(1300);
    await shot(page, `swing-${map}`);
    expect((await loops(page))[0]).toMatch(/^chain/);
    await tap(page);
    await page.waitForTimeout(60);
    await shot(page, `fling-${map}`);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyA');
    await expect(card(page, 'fling')).toBeHidden();
    await expect.poll(() => loops(page)).toEqual([]);
    expect([await heard(page, 'voice tow'), await heard(page, 'tow_siren'), await heard(page, 'tow_fling')]).toEqual([1, 1, 1]);
  });

  test(`banks, bursts and blasts, on ${map}`, async ({ page }) => {
    await start(page, map, 'maaro', 7);
    // A real rocket from the dummy. The player's own hits do not count.
    const fill = async () => {
      await page.keyboard.press('KeyT');
      await page.waitForTimeout(350);
      await tap(page);
      await expect(card(page, 'bank')).toBeVisible();
      await expect(card(page, 'bank').locator('.sum b')).not.toHaveText('0', { timeout: 3500 });
    };
    await fill();
    await shot(page, `banked-${map}`);
    await tap(page);
    await page.waitForTimeout(90);
    await shot(page, `burst-${map}`);
    await expect(card(page, 'bank')).toBeHidden();
    expect([await heard(page, 'voice absorb'), await heard(page, 'bank_burst'), await heard(page, 'bank_blast')]).toEqual([1, 1, 0]);
    await page.waitForTimeout(700);
    await page.evaluate(() => kartDev.equip('maaro'));
    await page.waitForTimeout(80);
    await fill();
    await page.keyboard.down('Space');
    await expect(card(page, 'bank')).toHaveAttribute('data-ask', 'aim');
    await shot(page, `aim-${map}`);
    await page.keyboard.up('Space');
    await page.waitForTimeout(70);
    await shot(page, `blast-${map}`);
    await expect.poll(() => loops(page)).toEqual([]);
    expect([await heard(page, 'voice absorb'), await heard(page, 'bank_burst'), await heard(page, 'bank_blast')]).toEqual([2, 1, 1]);
  });
}

test('fourteen items fit the practice panel above the help card', async ({ page }) => {
  await start(page, 'depot-07', 'tow');
  await expect(page.locator('#practice')).not.toHaveClass(/closed/);
  await expect(page.locator('#practice').getByRole('button', { name: 'Delhi Traffic Police' })).toBeVisible();
  await expect(page.locator('#practice').getByRole('button', { name: 'Maaro Mujhe Maaro' })).toBeVisible();
  const box = (await page.locator('#practice').boundingBox())!, help = (await page.getByText('Accelerate', { exact: true }).boundingBox())!;
  await shot(page, 'panel');
  expect(box.y + box.height).toBeLessThan(help.y);
});
