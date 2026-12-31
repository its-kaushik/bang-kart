import { expect, test, type Page } from '@playwright/test';
import { count, listen, told } from './meme';
import { begin, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(60_000);

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/meme-${name}.png` });

test.describe('practice', () => {
  const problems: string[] = [];
  const start = async (page: Page, map = 'depot-07') => {
    await page.goto(`/?practice&map=${map}`);
    await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
    await listen(page);
  };
  test.beforeEach(({ page }) => {
    problems.length = 0;
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  });
  test.afterEach(() => expect(problems).toEqual([]));
  /** Throws, and catches as soon as the prompt turns green. */
  const juggle = (page: Page, catches: number) => page.evaluate((most) => {
    let was = false;
    kartDev.equip('chappal');
    kartDev.script((t: number) => {
      const { me } = kartDev.combat(), open = !!document.querySelector('#hud .catch.open:not([hidden])');
      const fire = !was && me.weapon === 'chappal' && (me.ammo ? t > 20 && !me.cooldown && me.catches <= most : open && me.catches < most);
      was = fire;
      return { throttle: false, brake: false, steer: 0, handbrake: false, fire };
    });
  }, catches);

  test('five catches make gold, with one spoken line for the whole pickup', async ({ page }) => {
    await start(page);
    await page.evaluate(() => { kartDev.pose(0, -30, -20); kartDev.place(-24, 30, Math.PI / 2); });
    await juggle(page, 5);
    await page.waitForFunction(() => (window as any).said.includes('Golden Chappal'), null, { timeout: 15_000 });
    await page.waitForTimeout(450);
    await shot(page, 'gold');
    await page.waitForFunction(() => !kartDev.combat().me.weapon, null, { timeout: 6000 });
    const { heard, said } = await told(page);
    expect(count(heard, 'voice chappal')).toBe(1);
    expect(count(heard, 'chappal_catch')).toBe(5);
    expect(count(heard, 'chappal_gold')).toBe(1);
    expect(count(heard, 'chappal_whoosh')).toBe(6);
    expect(count(said, 'Missed the catch!')).toBe(0);
  });

  test('an uncaught chappal bonks its thrower once', async ({ page }) => {
    await start(page);
    await page.evaluate(() => kartDev.place(-24, 30, Math.PI / 2));
    await juggle(page, 0);
    await page.waitForFunction(() => (window as any).said.includes('Missed the catch!'), null, { timeout: 6000 });
    await shot(page, 'bonk');
    const { heard } = await told(page);
    expect(count(heard, 'chappal_bonk')).toBe(1);
    expect((await page.evaluate(() => kartDev.combat().me)).hp).toBe(80);
  });

  for (const map of ['depot-07', 'bellshot-bay']) test(`a parcel sticks, ticks, is passed and goes off, on ${map}`, async ({ page }) => {
    await start(page, map);
    await page.evaluate(() => {
      const { me } = kartDev.combat(), { x, z, yaw } = me.kart;
      kartDev.pose(0, x + Math.sin(yaw) * 9, z + Math.cos(yaw) * 9, yaw, me.kart.y);
      kartDev.dress(0, { body: 'viper' }); kartDev.dress(1, { body: 'bunker' });
      kartDev.equip('parcel');
      kartDev.script((t: number) => ({ throttle: t > 150 && t < 215, brake: false, steer: 0, handbrake: false, boost: t > 150 && t < 215, fire: t === 20 }));
    });
    await page.waitForFunction(() => kartDev.combat().parcels.length === 1, null, { timeout: 6000 });
    await page.waitForTimeout(500);
    await shot(page, `stuck-${map}`);
    await page.waitForFunction(() => (window as any).said.includes('You\'ve got the bomb!'), null, { timeout: 8000 });
    await page.waitForTimeout(400);
    await shot(page, `mine-${map}`);
    await expect(page.locator('#hud .timer')).toBeVisible();
    await page.waitForFunction(() => { const c = kartDev.combat(); return c.parcels[0] && c.parcels[0].due - c.tick < 35; }, null, { timeout: 9000, polling: 'raf' });
    await shot(page, `last-${map}`);
    await page.waitForFunction(() => !kartDev.combat().parcels.length, null, { timeout: 4000, polling: 'raf' });
    await shot(page, `blast-${map}`);
    await expect(page.locator('#hud .timer')).toBeHidden();
    const { heard } = await told(page);
    for (const once of ['voice parcel', 'parcel_final', 'parcel_boom']) expect(count(heard, once), once).toBe(1);
    expect(heard.filter((k) => k === 'parcel_tick').length).toBeGreaterThan(15);
  });
});

test('online: both players see one pass, one bang and the right carrier, and hear one line', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b]);
  await a.dev({ do: 'place', member: await a.you(), x: -30, z: 31, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: -18, z: 31, yaw: 0 });
  await expect.poll(async () => Math.abs((await b.fighter()).kart.x + 18)).toBeLessThan(0.5);
  await expect.poll(async () => (await a.fighter()).protection + (await b.fighter()).protection, { timeout: 8000 }).toBe(0);
  await a.dev({ do: 'equip', member: await a.you(), weapon: 'parcel' });
  await expect.poll(async () => (await a.fighter()).weapon).toBe('parcel');
  await Promise.all([listen(a.page), listen(b.page)]);
  await a.tap();
  await b.page.waitForFunction(() => (window as any).said.includes('You\'ve got the bomb!'), null, { timeout: 6000 });
  await a.page.waitForTimeout(350);
  await Promise.all([shot(b.page, 'online-carrier'), shot(a.page, 'online-rival')]);
  // Mia turns the bomb over to Ravi by being driven into.
  await a.page.evaluate(() => { let from = 0; kartDev.online.script((t: number) => { from ||= t; return { throttle: t - from < 70 }; }); });
  await a.page.waitForFunction(() => (window as any).said.includes('You\'ve got the bomb!'), null, { timeout: 7000 });
  await b.page.waitForTimeout(200);
  await shot(b.page, 'online-passed');
  await a.page.waitForFunction(() => !kartDev.online.state().parcels.length, null, { timeout: 9000 });
  await a.page.waitForTimeout(500);
  const [mine, theirs] = [await told(a.page), await told(b.page)];
  console.log('online parcel:', JSON.stringify([mine.said, theirs.said]));
  expect(theirs.said).toContain('Passed to Ravi!');
  expect(mine.said).toContain('Stuck to Mia!');
  for (const { heard } of [mine, theirs]) for (const once of ['voice parcel', 'parcel_boom', 'parcel_pass', 'grenade_throw']) expect(count(heard, once), once).toBe(1);
  await finish([a, b]);
});
