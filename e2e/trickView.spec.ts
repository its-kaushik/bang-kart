import { expect, test, type Page } from '@playwright/test';
import { begin, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(60_000);

/** Notes every sound, and everything the HUD of these two weapons said. */
const listen = (page: Page) => page.evaluate(() => {
  const w = window as any, { audio } = kartDev, { effect, voice } = audio;
  w.heard = []; w.said = [];
  audio.effect = function (key: string, ...rest: any[]) { w.heard.push(key); return effect.call(this, key, ...rest); };
  audio.voice = function (cue: any, ...rest: any[]) { w.heard.push(`voice ${cue.key}`); return voice.call(this, cue, ...rest); };
  const look = () => {
    for (const s of ['.said.on', '.flip:not([hidden]) strong', '.danger:not([hidden]) strong', '.aiming:not([hidden]) strong']) for (const e of document.querySelectorAll(`#hud .tricks ${s}`)) {
      const text = e.textContent!.trim();
      if (!w.said.includes(text)) w.said.push(text);
    }
    requestAnimationFrame(look);
  };
  look();
});
const told = (page: Page): Promise<{ heard: string[]; said: string[] }> => page.evaluate(() => ({ heard: (window as any).heard, said: (window as any).said }));
const count = (list: string[], what: string) => list.filter((s) => s === what).length;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/trick-${name}.png` });
const me = (page: Page) => page.evaluate(() => kartDev.combat().me);
const above = (page: Page) => page.evaluate(() => document.body.classList.contains('from-above'));
const height = (page: Page) => page.evaluate(() => kartDev.state().camera[1] as number);

test.describe('practice', () => {
  const problems: string[] = [];
  const start = async (page: Page, map = 'depot-07') => {
    await page.goto(`/?practice&map=${map}`);
    await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
    await listen(page);
    await page.evaluate(() => kartDev.equip('airstrike'));
    await page.waitForTimeout(100);
  };
  test.beforeEach(({ page }) => {
    problems.length = 0;
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
  });
  test.afterEach(() => expect(problems).toEqual([]));

  test('nothing but letting go of Space calls a strike, and every way out gives the camera and the arrows back', async ({ page }) => {
    await start(page);
    const quiet = async () => {
      await expect.poll(() => above(page)).toBe(false);
      await expect.poll(() => height(page)).toBeLessThan(8);
      const { weapon } = await me(page);
      expect(weapon).toBe('airstrike');
      expect(await page.evaluate(() => kartDev.combat().strikes.length)).toBe(0);
    };
    // A tap.
    await page.keyboard.down('Space');
    await page.waitForTimeout(40);
    await page.keyboard.up('Space');
    await page.waitForTimeout(300);
    await quiet();
    await page.evaluate(() => { (window as any).heard.length = 0; });
    // Escape, with an arrow and Space still down.
    await page.keyboard.down('ArrowLeft');
    await page.keyboard.down('Space');
    await expect.poll(() => above(page)).toBe(true);
    await expect.poll(() => height(page)).toBeGreaterThan(80);
    expect((await page.evaluate(() => kartDev.input())).steer, 'the arrow aims now').toBe(0);
    await page.keyboard.press('Escape');
    await quiet();
    expect((await page.evaluate(() => kartDev.state())).menu).toBe(false);
    expect((await page.evaluate(() => kartDev.input())).steer, 'a held arrow does not leak into driving').toBe(0);
    await page.keyboard.up('Space');
    await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(100);
    await quiet();
    await page.keyboard.down('ArrowLeft');
    expect((await page.evaluate(() => kartDev.input())).steer, 'arrows drive again').toBe(-1);
    await page.keyboard.up('ArrowLeft');
    // The window loses focus.
    await page.keyboard.down('Space');
    await expect.poll(() => above(page)).toBe(true);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await quiet();
    await page.keyboard.up('Space');
    // Out of time.
    await page.keyboard.down('Space');
    await expect.poll(() => above(page)).toBe(true);
    await page.waitForTimeout(5300);
    await quiet();
    await page.keyboard.up('Space');
    // Longer than a tick, as any finger is. Let go and pressed within one tick, a key was never up for the rules.
    await page.waitForTimeout(60);
    await quiet();
    // Knocked out while aiming.
    await page.keyboard.down('Space');
    await expect.poll(() => above(page)).toBe(true);
    await page.evaluate(() => { const { me } = kartDev.combat(); kartDev.hurt(me.id, 500, 0, 0); });
    await expect.poll(() => above(page)).toBe(false);
    await expect.poll(() => height(page)).toBeLessThan(8);
    await page.keyboard.up('Space');
    expect(await page.evaluate(() => kartDev.combat().strikes.length)).toBe(0);
    // The pause menu still opens with Escape.
    await page.keyboard.press('Escape');
    expect((await page.evaluate(() => kartDev.state())).menu).toBe(true);
    const { heard } = await told(page);
    expect(count(heard, 'strike_ok') + count(heard, 'voice strike')).toBe(0);
    expect([count(heard, 'aim_open'), count(heard, 'aim_close')]).toEqual([4, 4]);
  });

  for (const [map, px, py] of [['depot-07', 640, 330], ['bellshot-bay', 640, 330]] as const) test(`aims with the arrows and the mouse, and calls one strike, on ${map}`, async ({ page }) => {
    await start(page, map);
    await page.keyboard.down('Space');
    await expect.poll(() => above(page)).toBe(true);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(500);
    await shot(page, `aim-keys-${map}`);
    await page.keyboard.up('ArrowRight');
    await page.mouse.move(px - 60, py);
    await page.mouse.move(px, py, { steps: 5 });
    await page.waitForTimeout(250);
    await shot(page, `aim-mouse-${map}`);
    await page.keyboard.up('Space');
    await expect.poll(() => page.evaluate(() => kartDev.combat().strikes.length)).toBe(1);
    const { x, z } = await page.evaluate(() => kartDev.combat().strikes[0]);
    console.log(map, 'strike at', x.toFixed(1), z.toFixed(1));
    expect(Math.hypot(x, z), 'the middle of the screen is the middle of the map').toBeLessThan(6);
    expect((await me(page)).weapon).toBeNull();
    await page.waitForTimeout(1200);
    await shot(page, `warning-${map}`);
    await page.waitForTimeout(1500);
    await shot(page, `bombs-${map}`);
    await page.waitForFunction(() => !kartDev.combat().strikes.length, null, { timeout: 6000 });
    await page.waitForTimeout(300);
    const { heard } = await told(page);
    for (const once of ['voice strike', 'strike_ok', 'strike_jet']) expect(count(heard, once), once).toBe(1);
    expect(count(heard, 'strike_boom')).toBe(8);
  });

  test('a dummy hit by the shot gets the question mark, and the player gets no fake crates', async ({ page }) => {
    await start(page);
    await page.evaluate(() => { kartDev.place(-24, 30, Math.PI / 2); kartDev.pose(0, -10, 30, Math.PI / 2); kartDev.equip('controlUday'); });
    await page.waitForTimeout(1200);
    await page.keyboard.press('Space', { delay: 60 });
    await page.waitForFunction(() => kartDev.combat().fighters.some((f: any) => f.control), null, { timeout: 3000 });
    await page.waitForTimeout(350);
    await shot(page, 'dazed-dummy');
    const { heard, said } = await told(page);
    for (const once of ['voice control', 'uday_zap', 'uday_daze']) expect(count(heard, once), once).toBe(1);
    expect(said.some((s) => /confused/.test(s))).toBe(true);
    expect(said).not.toContain('Steering reversed');
  });
});

test('online: only the victim is reversed and sees the fakes, and both hear one strike', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b]);
  await a.dev({ do: 'place', member: await a.you(), x: -34, z: 30, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: -22, z: 30, yaw: Math.PI / 2 });
  await expect.poll(async () => Math.abs((await b.fighter()).kart.x + 22)).toBeLessThan(0.5);
  await expect.poll(async () => (await a.fighter()).protection + (await b.fighter()).protection, { timeout: 8000 }).toBe(0);
  await a.dev({ do: 'equip', member: await a.you(), weapon: 'controlUday' });
  await expect.poll(async () => (await a.fighter()).weapon).toBe('controlUday');
  await Promise.all([listen(a.page), listen(b.page)]);
  await a.tap();
  await b.page.waitForFunction(() => (window as any).said.includes('Steering reversed'), null, { timeout: 5000 });
  await b.page.waitForTimeout(400);
  await Promise.all([shot(b.page, 'online-victim'), shot(a.page, 'online-attacker')]);
  await expect(b.page.locator('#hud .flip')).toBeHidden({ timeout: 5000 });
  await a.dev({ do: 'equip', member: await a.you(), weapon: 'airstrike' });
  await expect.poll(async () => (await a.fighter()).weapon).toBe('airstrike');
  await a.page.evaluate(() => kartDev.online.script(null));
  await a.page.bringToFront();
  await a.page.keyboard.down('Space');
  await expect.poll(() => above(a.page)).toBe(true);
  await a.page.waitForTimeout(400);
  await shot(a.page, 'online-aim');
  await a.page.keyboard.up('Space');
  await b.page.waitForFunction(() => (window as any).said.includes('Airstrike!'), null, { timeout: 5000 });
  await shot(b.page, 'online-danger');
  await a.page.waitForTimeout(4600);
  const [mine, theirs] = [await told(a.page), await told(b.page)];
  console.log('online:', JSON.stringify([mine.said, theirs.said]));
  expect(mine.said).not.toContain('Steering reversed');
  expect(theirs.said).not.toContain('Strike called!');
  for (const { heard } of [mine, theirs]) {
    for (const once of ['voice control', 'voice strike', 'uday_zap', 'uday_daze', 'strike_jet']) expect(count(heard, once), once).toBe(1);
    expect(count(heard, 'strike_boom')).toBe(8);
  }
  await finish([a, b]);
});
