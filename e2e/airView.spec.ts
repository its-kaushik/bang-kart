import { expect, test, type Page } from '@playwright/test';
import { begin, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

/** Notes every one-shot sound of a jump, what the gauge under the kart said, and how the camera moved. */
const listen = (page: Page) => page.evaluate(() => {
  const w = window as any;
  w.heard = []; w.said = []; w.camera = { step: 0, low: Infinity };
  const { audio } = kartDev, effect = audio.effect;
  audio.effect = function (key: string, at: any, shape: any) { w.heard.push(`${key}${at ? '*' : ''}`); return effect.apply(this, [key, at, shape]); };
  let last: number | null = null;
  const look = () => {
    const gauge = [...document.querySelectorAll<HTMLElement>('#hud .air .act')].find((e) => e.offsetParent);
    if (gauge?.classList.contains('on') && w.said.at(-1) !== gauge.dataset.mode) w.said.push(gauge.dataset.mode);
    const y = kartDev.state().camera[1];
    if (last !== null) w.camera.step = Math.max(w.camera.step, Math.abs(y - last));
    w.camera.low = Math.min(w.camera.low, last = y);
    requestAnimationFrame(look);
  };
  look();
});
const told = (page: Page) => page.evaluate(() => ({ heard: (window as any).heard as string[], said: (window as any).said as string[], camera: (window as any).camera }));
const only = (heard: string[], ...keys: string[]) => heard.filter((h) => keys.includes(h));
const open = async (page: Page, map: string, extra = '') => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto(`/?practice&dummies=0&map=${map}${extra}`);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  return problems;
};
const up = (page: Page) => page.waitForFunction(() => kartDev.state().air > 0);
const down = (page: Page) => page.waitForFunction(() => kartDev.state().air === 0, null, { timeout: 5000 });

test('real keys: jump, double jump and each flip are seen and heard once', async ({ page }) => {
  const problems = await open(page, 'depot-07');
  await page.evaluate(() => kartDev.place(-26, 31, Math.PI / 2));
  await listen(page);
  await page.keyboard.press('KeyQ');
  await up(page);
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(90);
  await page.screenshot({ path: 'test-results/live-double.png' });
  await down(page);
  await page.waitForTimeout(400);
  let now = await told(page);
  expect(only(now.heard, 'grenade_throw', 'shield_on')).toEqual(['grenade_throw', 'grenade_throw', 'shield_on']);
  expect(only(now.heard, 'wall_heavy', 'wall_light')).toHaveLength(1);
  expect(now.said).toEqual(['ready', 'spent']);
  for (const [key, name] of [['KeyW', 'front'], ['KeyS', 'back'], ['KeyA', 'left'], ['KeyD', 'right']]) {
    await page.evaluate(() => { kartDev.place(-10, 31, Math.PI / 2); (window as any).heard.length = 0; });
    await page.keyboard.press('KeyQ');
    await up(page);
    await page.waitForTimeout(130);
    await page.keyboard.down(key);
    await page.keyboard.press('KeyQ');
    await page.waitForFunction(() => kartDev.state().flipTime > 7);
    await page.screenshot({ path: `test-results/live-${name}.png` });
    await page.keyboard.up(key);
    await down(page);
    await page.waitForTimeout(450);
    expect(only((await told(page)).heard, 'swing'), name).toHaveLength(1);
  }
  now = await told(page);
  expect(now.camera.low).toBeGreaterThan(1.5);
  expect(problems).toEqual([]);
});

test('the bay: jumps on the deck and under it', async ({ page }) => {
  const problems = await open(page, 'bellshot-bay');
  for (const [name, y] of [['deck', 9], ['underpass', 0]] as const) {
    await page.evaluate((height) => kartDev.place(0, 0, Math.PI / 2, height), y);
    await page.waitForTimeout(1500);
    await page.evaluate((height) => { if (height) return; kartDev.place(0, 0, 0, 0); }, y);
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(260);
    await page.screenshot({ path: `test-results/live-bay-${name}.png` });
    if (!y) expect(await page.evaluate(() => kartDev.state().camera[1])).toBeLessThan(5);
    await page.waitForTimeout(700);
  }
  expect(problems).toEqual([]);
});

test('the controls fit beside everything else', async ({ page }) => {
  await open(page, 'depot-07');
  for (const [width, height] of [[1440, 900], [1280, 720], [1024, 640], [1024, 576]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const clash = await page.evaluate(() => {
      const hint = document.getElementById('hint')!;
      hint.hidden = false;
      const a = hint.getBoundingClientRect(), out: string[] = [];
      if (a.top < 0 || a.bottom > innerHeight) out.push(`hint leaves the screen ${a.top} ${a.bottom}`);
      for (const e of document.querySelectorAll<HTMLElement>('#hud > *:not(.edge):not(.hits):not(.decoys-over), #hud .decoys-over > *, #practice, #practice-cues, #hud .deed')) {
        const b = e.getBoundingClientRect();
        if (!b.width || !b.height || getComputedStyle(e).visibility === 'hidden') continue;
        const [w, h] = [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)];
        if (w > 1 && h > 1) out.push(`${e.id || e.className} ${Math.round(w)}x${Math.round(h)}`);
      }
      return out;
    });
    await page.screenshot({ path: `test-results/live-help-${width}x${height}.png` });
    expect.soft(clash, `${width}x${height}`).toEqual([]);
  }
});

test('online: each side sees and hears a jump and a flip once', async ({ browser }) => {
  const { all } = await gather(browser, ['Asha', 'Bo']), [a, b] = all;
  await begin(all);
  await a.dev({ do: 'place', member: await a.you(), x: -22, z: 31, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: -30, z: 31, yaw: Math.PI / 2 });
  await a.page.waitForTimeout(700);
  await Promise.all(all.map((c) => listen(c.page)));
  await a.page.evaluate(() => {
    let n = 0;
    kartDev.online.script(() => { n++; return { jump: n < 4 || (n > 12 && n < 16), steer: n > 10 && n < 18 ? -1 : 0 }; });
  });
  await b.page.waitForFunction(() => kartDev.online.state().fighters.some((f: any) => f.kart.flipTime > 6), null, { timeout: 5000 });
  await b.page.screenshot({ path: 'test-results/live-online-rival.png' });
  await b.page.waitForTimeout(1800);
  const [mine, theirs] = await Promise.all(all.map((c) => told(c.page)));
  expect(only(mine.heard, 'grenade_throw', 'swing')).toEqual(['grenade_throw', 'swing']);
  expect(only(theirs.heard, 'grenade_throw*', 'swing*')).toEqual(['grenade_throw*', 'swing*']);
  expect(only(mine.heard, 'wall_light', 'wall_heavy')).toHaveLength(1);
  expect(only(theirs.heard, 'wall_light*', 'wall_heavy*')).toHaveLength(1);
  expect(mine.said).toEqual(['ready', 'spent']);
  expect(theirs.said).toEqual([]);
  await finish(all);
});
