import { expect, test, type Page } from '@playwright/test';
import { slowLine } from '../tests/net/slowLine';
import { begin, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(75_000);

/** Notes one-shot sounds, notices, and the fastest the view turned and moved up or down in a frame. */
const listen = (page: Page) => page.evaluate(() => {
  const w = window as any, { audio } = kartDev, effect = audio.effect;
  w.heard = []; w.notices = [];
  audio.effect = function (key: string, at: any, shape: any) { w.heard.push(`${key}${at ? '*' : ''}`); return effect.apply(this, [key, at, shape]); };
  const look = () => {
    const e = document.querySelector<HTMLElement>('#hud .stunt.on');
    const text = e?.textContent?.trim();
    if (text && w.notices.at(-1) !== text) w.notices.push(text);
    requestAnimationFrame(look);
  };
  look();
});
const told = (page: Page): Promise<{ heard: string[]; notices: string[] }> => page.evaluate(() => ({ heard: (window as any).heard, notices: (window as any).notices }));
const count = (list: string[], key: string) => list.filter((k) => k === key).length;
const open = async (page: Page) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto('/?practice&dummies=0&map=depot-07');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  // Without the rules of Build 05 there is nothing to see.
  test.skip(await page.evaluate(() => kartDev.state().airThrust === undefined), 'needs the flight rules');
  return problems;
};
/** Up, the nose held high enough to stay there, and the rocket for as long as it is told. */
const fly = (page: Page, burn: number, onwards = false) => page.evaluate(([until, on]) => {
  if (!on) kartDev.place(-42, 31, Math.PI / 2);
  kartDev.script((t: number) => ({ throttle: false, brake: t > 20 && t < until && kartDev.state().pitch < 0.8, steer: 0, handbrake: false, jump: t === 2 || t === 18, boost: t > 20 && t < until }));
}, [burn, onwards] as const);

test('the gauge tells used-up thrust from an empty tank, and stays clear of the rest at every size', async ({ page }) => {
  const problems = await open(page), lift = page.locator('#hud .air .lift');
  await fly(page, 400);
  await expect(lift).toHaveAttribute('data-state', 'burning');
  await expect(lift).toHaveAttribute('data-state', 'used', { timeout: 6000 });
  await expect(lift).toContainText('Land to recharge');
  await page.waitForFunction(() => kartDev.state().air === 0);
  // Lands with a third of the tank left, which is less than a full allowance needs. That comes back on the ground first.
  await expect(lift).toHaveAttribute('data-state', 'refill');
  await expect(lift).toHaveClass(/\bon\b/);
  await expect(lift).toContainText('Recharging');
  await page.screenshot({ path: 'test-results/flight-gauge-ground.png' });
  await page.waitForFunction(() => kartDev.state().airThrust === 1);
  await expect(lift).not.toHaveClass(/\bon\b/);
  await fly(page, 400, true);
  await expect(lift).toHaveAttribute('data-state', 'nofuel', { timeout: 6000 });
  await expect(lift).toContainText('No fuel');
  for (const [width, height] of [[1440, 900], [1280, 720], [1024, 640], [1024, 576]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => kartDev.state().air === 0);
    await fly(page, 60);
    await page.waitForFunction(() => document.querySelector('#hud .air .lift')!.classList.contains('on'));
    await page.waitForTimeout(200);
    const clash = await page.evaluate(() => {
      const gauge = document.querySelector('#hud .air')!, parts = [...gauge.querySelectorAll<HTMLElement>(':scope > .on')].map((e) => e.getBoundingClientRect()), out: string[] = [];
      for (const a of parts) {
        if (a.bottom > innerHeight || a.left < 0 || a.right > innerWidth) out.push('leaves the screen');
        for (const e of document.querySelectorAll<HTMLElement>('#hud > *:not(.edge):not(.hits):not(.air):not(.decoys-over), #hud .decoys-over > *, #practice')) {
          const b = e.getBoundingClientRect();
          if (!b.width || !b.height || getComputedStyle(e).visibility === 'hidden') continue;
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(e.id || e.className);
        }
      }
      if (parts.length > 1 && parts[0].right > parts[1].left + 1 && parts[0].bottom > parts[1].top + 1) out.push('the two halves overlap');
      return out;
    });
    await page.screenshot({ path: `test-results/flight-gauge-${width}x${height}.png` });
    expect.soft(clash, `${width}x${height}`).toEqual([]);
  }
  expect(problems).toEqual([]);
});

test('levelling can be turned off, is remembered, and the gauge says so', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Escape');
  const tick = page.getByLabel('Level the kart by itself in the air');
  await expect(tick).toBeChecked();
  await tick.uncheck();
  expect(await page.evaluate(() => kartDev.state().autoLevel)).toBe(0);
  await page.reload();
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  expect(await page.evaluate(() => kartDev.state().autoLevel)).toBe(0);
  await fly(page, 60);
  await expect(page.locator('#hud .air .lift')).toHaveClass(/manual/);
});

for (const rtt of [0, 150]) {
  test(`online${rtt ? `, ${rtt} ms with jitter` : ''}: both sides see one flight and one roll, and only the pilot is told what it paid`, async ({ browser, baseURL }) => {
    const lines = rtt ? await Promise.all([0, 1].map(() => slowLine(Number(new URL(baseURL!).port), rtt / 2, 15))) : [];
    const { all } = await gather(browser, ['Asha', 'Bo'], lines.map((l) => `http://localhost:${l.port}`)), [a, b] = all;
    await begin(all);
    test.skip((await a.fighter()).kart.airThrust === undefined, 'needs the flight rules');
    await a.dev({ do: 'place', member: await a.you(), x: 0, z: 31, yaw: Math.PI / 2 });
    await a.dev({ do: 'place', member: await b.you(), x: -7, z: 31, yaw: Math.PI / 2 });
    await a.page.waitForTimeout(700 + rtt);
    const id = (await a.fighter()).id;
    await Promise.all(all.map((c) => listen(c.page)));
    await b.page.evaluate((who) => {
      const w = window as any;
      w.seen = { roll: 0, thrust: 0, high: 0 };
      const look = () => {
        const k = kartDev.online.state().fighters.find((f: any) => f.id === who).kart;
        w.seen.roll = Math.max(w.seen.roll, Math.abs(k.roll));
        w.seen.high = Math.max(w.seen.high, k.y);
        if (k.boosting === 4) w.seen.thrust++;
        requestAnimationFrame(look);
      };
      look();
    }, id);
    // Drive, jump, rocket with the nose a little up, and one whole roll, let go early enough to level out.
    await a.page.evaluate(() => {
      let n = 0, turned = 0, last = 0;
      kartDev.online.script(() => {
        const t = n++, k = kartDev.online.state().fighters.find((f: any) => f.id === kartDev.online.room().members.find((m: any) => m.id === kartDev.online.you()).fighter).kart;
        turned += Math.atan2(Math.sin(k.roll - last), Math.cos(k.roll - last));
        last = k.roll;
        const roll = t > 66 && turned < 5.6 && t < 160;
        // Down again, it stops short of the boost pad at the end of the straight.
        const landed = t > 90 && !k.air;
        return { throttle: t < 15, jump: (t > 50 && t < 54), brake: landed || (t > 56 && t < 135 && k.pitch < 0.75), boost: t > 56 && t < 130, handbrake: roll, steer: roll ? 1 : 0 };
      });
    });
    await b.page.waitForFunction(() => (window as any).seen.roll > 2.5, null, { timeout: 8000 });
    await b.page.screenshot({ path: `test-results/flight-online-rival-${rtt}.png` });
    await a.page.waitForTimeout(2200 + rtt);
    const [mine, theirs] = await Promise.all(all.map((c) => told(c.page))), seen = await b.page.evaluate(() => (window as any).seen);
    console.log(rtt, JSON.stringify({ mine, theirs, seen }));
    expect(count(mine.heard, 'rocket_launch')).toBe(1);
    expect(count(theirs.heard, 'rocket_launch*')).toBe(1);
    expect(seen.thrust).toBeGreaterThan(20);
    expect(seen.high).toBeGreaterThan(1.5);
    // The attempt, then what the server confirmed.
    expect(mine.notices[0]).toMatch(/^Barrel roll/);
    expect(mine.notices.filter((n) => n.startsWith('BARREL ROLL!'))).toHaveLength(1);
    expect(count(mine.heard, 'crate_pickup')).toBe(1);
    expect(theirs.notices).toEqual([]);
    expect(theirs.heard.filter((k) => k.startsWith('crate_pickup'))).toEqual([]);
    await finish(all, !!rtt);
    for (const l of lines) l.stop();
  });
}
