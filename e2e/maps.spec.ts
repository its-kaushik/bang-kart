import { expect, test } from '@playwright/test';
import { arm, begin, Client, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.setTimeout(100_000);

const EAST = Math.PI / 2;
const TOP = 5.88;
const map = (c: Client): Promise<any> => c.page.evaluate(() => kartDev.map());

test('practice remembers the chosen map, with the same HUD and weapons, and the garage stays put', async ({ browser }) => {
  const a = await Client.open(browser, 'Ravi');
  await a.goto('/');
  await expect(a.page.getByRole('button', { name: 'Depot 07' })).toHaveAttribute('aria-pressed', 'true');
  await a.page.getByRole('button', { name: 'Bellshot Bay' }).click();
  await a.page.reload();
  await a.page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 3);
  await expect(a.page.getByRole('button', { name: 'Bellshot Bay' })).toHaveAttribute('aria-pressed', 'true');
  await a.page.getByRole('button', { name: 'Garage' }).click();
  await expect(a.page.locator('#garage')).toBeVisible();
  expect((await map(a)).shown).toBe('depot-07');
  await a.page.keyboard.press('Escape');
  await a.page.getByRole('button', { name: 'Practice' }).click();
  await expect.poll(async () => (await map(a)).shown).toBe('bellshot-bay');
  // Up the ramp on the keys alone.
  await a.page.evaluate(() => kartDev.place(-60, 3, Math.PI / 2, 0));
  await a.page.keyboard.down('w');
  await expect.poll(() => a.page.evaluate(() => kartDev.state().y), { timeout: 8000 }).toBeCloseTo(TOP, 1);
  await a.page.keyboard.up('w');
  await a.page.keyboard.press('Escape');
  await a.page.getByRole('button', { name: 'Main menu' }).click();
  // The title screen is set in the chosen map, and changing it moves there.
  expect((await map(a)).shown).toBe('bellshot-bay');
  await a.page.getByRole('button', { name: 'Depot 07' }).click();
  await expect.poll(async () => (await map(a)).shown).toBe('depot-07');
  await expect(a.page.locator('.s-wipe')).toBeHidden();
  await a.page.getByRole('button', { name: 'Practice' }).click();
  await expect.poll(async () => (await map(a)).shown).toBe('depot-07');
  await finish([a]);
});

test('the host picks the bay, both cross it, fight on two levels, ring the bell once and rematch, beside a Depot room', async ({ browser }) => {
  const [one, two] = [await gather(browser, ['Ravi', 'Mia']), await gather(browser, ['Zoya', 'Kabir'])];
  const [a, b] = one.all;
  await expect(b.page.getByText('Map: Depot 07')).toBeVisible();
  await expect(b.page.getByRole('button', { name: 'Bellshot Bay' })).toHaveCount(0);
  await a.page.getByRole('button', { name: 'Bellshot Bay' }).click();
  await expect(b.page.getByText('Map: Bellshot Bay')).toBeVisible();
  await begin(one.all, 300);
  await begin(two.all, 300);
  for (const c of one.all) expect((await map(c)).shown).toBe('bellshot-bay');
  for (const c of two.all) expect((await map(c)).shown).toBe('depot-07');

  const put = async (who: Client, x: number, z: number, yaw: number, y = 0) => {
    await a.dev({ do: 'place', member: await who.you(), x, z, yaw, y });
    await expect.poll(async () => { const { kart } = await who.fighter(); return Math.hypot(kart.x - x, kart.z - z, kart.y - y); }).toBeLessThan(0.5);
  };

  // A crossing in both directions at once, each on their own side of the deck.
  await put(a, -62, 5, EAST);
  await put(b, 62, -5, -EAST);
  await Promise.all([a.hold({ throttle: true }), b.hold({ throttle: true })]);
  await expect.poll(async () => (await b.fighter(await a.you())).kart.y, { timeout: 8000 }).toBeCloseTo(TOP, 1);
  await expect.poll(async () => (await a.fighter(await b.you())).kart.y, { timeout: 8000 }).toBeCloseTo(TOP, 1);
  await expect.poll(async () => (await a.fighter()).kart.x, { timeout: 9000 }).toBeGreaterThan(56);
  await expect.poll(async () => (await b.fighter()).kart.x, { timeout: 9000 }).toBeLessThan(-56);
  await Promise.all([a.hold({}), b.hold({})]);

  // The deck stops a rocket from below. On the deck the same shot lands.
  await put(b, 0, 0, 0, TOP);
  await put(a, 0, -22, 0);
  await arm(a, a, 'rocket');
  await a.tap();
  await a.page.waitForTimeout(1200);
  expect(await b.fighter()).toMatchObject({ hp: 100, deaths: 0 });
  await put(a, -14, 2, EAST, TOP);
  await put(b, 3, 2, -EAST, TOP);
  await arm(a, a, 'rocket');
  await a.tap();
  await expect.poll(async () => (await b.fighter()).deaths).toBe(1);
  await b.respawn();
  await expect.poll(async () => (await a.fighter(await b.you())).alive, { timeout: 6000 }).toBe(true);

  // One award and one ring each, however many are listening.
  const before = [(await map(a)).rings, (await map(b)).rings];
  const bell = (await a.state()).pickups.find((p: any) => p.y > 1);
  await expect.poll(async () => (await a.state()).pickups.find((p: any) => p.id === bell.id).wait, { timeout: 20_000 }).toBe(0);
  await a.dev({ do: 'equip', member: await a.you(), weapon: null });
  await put(b, 0, -24, 0);
  await put(a, bell.x - 9, bell.z, EAST, TOP);
  await b.hold({ throttle: true });
  await a.hold({ throttle: true });
  await expect.poll(async () => (await b.fighter(await a.you())).weapon).not.toBeNull();
  await Promise.all([a.hold({}), b.hold({})]);
  await a.page.waitForTimeout(700);
  expect([(await map(a)).rings - before[0], (await map(b)).rings - before[1]]).toEqual([1, 1]);
  for (const c of two.all) {
    const s = await c.state();
    expect(s.pickups).toHaveLength(8);
    expect(s.fighters.every((f: any) => f.hp === 100 && f.kart.y === 0)).toBe(true);
  }

  // A refresh lands back on the same map. A rematch keeps it, and then the host may change it.
  await b.page.reload();
  await b.playing();
  expect((await map(b)).shown).toBe('bellshot-bay');
  expect((await map(b)).rings).toBe(0);
  await a.dev({ do: 'seconds', seconds: 1 });
  await expect(a.page.getByRole('button', { name: 'Rematch' })).toBeVisible({ timeout: 15_000 });
  await a.page.getByRole('button', { name: 'Rematch' }).click();
  await Promise.all([a.playing(5), b.playing(5)]);
  expect((await a.state()).pickups).toHaveLength(11);
  await a.page.keyboard.press('Escape');
  await a.page.getByRole('button', { name: 'All to lobby' }).click();
  await expect(b.page.getByText('Map: Bellshot Bay')).toBeVisible();
  await a.page.getByRole('button', { name: 'Depot 07' }).click();
  await expect(b.page.getByText('Map: Depot 07')).toBeVisible();
  await begin(one.all);
  for (const c of one.all) {
    expect((await map(c)).shown).toBe('depot-07');
    expect((await c.state()).pickups).toHaveLength(8);
  }
  await finish([...one.all, ...two.all]);
});

test('a full lobby fits a small laptop with the map buttons in it', async ({ browser }) => {
  const { all } = await gather(browser, ['Ravi Shankar Iyer', 'Mia', 'Zoya', 'Kabir', 'Anu', 'Dev', 'Tara', 'Omar'].map((n) => n.slice(0, 16)));
  const { page } = all[0];
  for (const [width, height] of [[1280, 720], [1366, 640], [820, 600]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Start match' }).scrollIntoViewIfNeeded();
    for (const name of ['Depot 07', 'Bellshot Bay', 'Start match']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/lobby-${width}.png` });
  }
  await finish(all);
});
