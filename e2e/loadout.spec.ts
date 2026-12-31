import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, test, type Page } from '@playwright/test';
import { arm, begin, Client, comeBack, faceOff, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const KEY = 'kart-arena.loadout';
const DEFAULT = { driver: 'rookie', body: 'apex', headgear: 'none', wheels: 'stock', paint: 'original', primary: 'factory', secondary: 'factory', trail: 'none', elimination: 'standard', victory: 'none' };
const FULL = { driver: 'frog', body: 'checkout', headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'galaxy', primary: 'teal', secondary: 'pink', trail: 'starfall', elimination: 'black-hole', victory: 'gigachad' };
const OTHER = { driver: 'shark', body: 'phantom', headgear: 'glitch-halo', wheels: 'neon-circuit', paint: 'neon-tokyo', primary: 'factory', secondary: 'red', trail: 'live-wire', elimination: 'comic-boom', victory: 'money-rain' };
type Look = typeof DEFAULT;

const problems = new WeakMap<Page, string[]>();
const listen = (page: Page) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
};
test.beforeEach(({ page }) => listen(page));
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

const load = async (page: Page, url = '/?practice&dummies=0') => {
  await page.goto(url);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
};
const enter = async (page: Page) => {
  await page.keyboard.press('Escape');
  await page.locator('#menu-garage').click();
  await expect(page.locator('#garage')).toBeVisible();
};
const choose = (page: Page, look: Partial<Look>) => page.evaluate((look) => {
  for (const [slot, id] of Object.entries(look)) document.querySelector<HTMLElement>(`button[data-${slot}="${id}"]`)!.click();
}, look);
const garage = (page: Page) => page.evaluate(() => kartDev.garage());
const saved = (page: Page): Promise<{ v: number; look: Look } | null> => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const worn = (page: Page): Promise<Look> => page.evaluate(() => kartDev.worn());
const seed = (page: Page, text: string) => page.addInitScript(([k, t]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, t); }, [KEY, text] as const);
const note = (page: Page) => page.locator('#g-save-note');

test('a first visit starts plain and saves nothing until something is equipped', async ({ page }) => {
  await load(page);
  expect(await worn(page)).toEqual(DEFAULT);
  await enter(page);
  await expect(page.locator('.g-equip')).toHaveText('Equipped');
  await expect(page.locator('.g-equip')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('.g-default')).toBeDisabled();
  await choose(page, FULL);
  await expect(page.locator('.g-equip')).toHaveText('Equip');
  await expect(note(page)).toHaveText('Preview. Both buttons equip it.');
  await expect(page.locator('[data-body=checkout]')).toHaveAttribute('aria-description', 'Preview, not equipped');
  await expect(page.locator('[data-body=apex]')).toHaveAttribute('aria-description', 'Equipped');
  expect(await garage(page)).toMatchObject({ picked: FULL, loadout: DEFAULT });
  await page.keyboard.press('Escape');
  expect(await saved(page)).toBeNull();
  expect(await worn(page)).toEqual(DEFAULT);
  await page.locator('#menu-garage').click();
  expect(await garage(page)).toMatchObject({ picked: DEFAULT, loadout: DEFAULT });
});

test('all 54 can be previewed without equipping, then equipped, saved and worn in practice', async ({ page }) => {
  await load(page);
  await enter(page);
  const count = await page.evaluate(({ key, stock }) => {
    const wrong: string[] = [];
    let n = 0;
    const equip = document.querySelector<HTMLElement>('.g-equip')!;
    for (const slot of ['driver', 'body', 'headgear', 'wheels', 'paint', 'trail', 'elimination', 'victory'] as const) {
      const tiles = [...document.querySelectorAll<HTMLElement>(`.g-grid button[data-${slot}]`)];
      // Defaults last, so that every tile is a change when its turn comes.
      for (const tile of [...tiles.filter((t) => t.dataset[slot] !== stock[slot]), ...tiles.filter((t) => t.dataset[slot] === stock[slot])]) {
        const id = tile.dataset[slot];
        const before = localStorage.getItem(key);
        tile.click();
        const g = kartDev.garage();
        if (g[slot] !== id || g.loadout[slot] === id || kartDev.worn()[slot] === id || localStorage.getItem(key) !== before || tile.hasAttribute('data-worn')) wrong.push(`${slot} ${id} preview`);
        equip.click();
        if (kartDev.garage().loadout[slot] !== id || kartDev.worn()[slot] !== id || JSON.parse(localStorage.getItem(key)!).look[slot] !== id || !tile.hasAttribute('data-worn')) wrong.push(`${slot} ${id} equip`);
        n++;
      }
    }
    return { n, wrong };
  }, { key: KEY, stock: DEFAULT as Record<string, string> });
  expect(count).toEqual({ n: 54, wrong: [] });
});

test('equipping confirms, saves IDs only, and survives a refresh everywhere', async ({ page }) => {
  await load(page);
  await enter(page);
  await choose(page, FULL);
  await page.locator('.g-equip').click();
  await expect(note(page)).toHaveText('Look saved');
  await expect(page.locator('#garage')).toBeVisible();
  await expect(page.locator('.g-equip')).toBeFocused();
  await expect(note(page)).toHaveText('This is your equipped look');
  expect(await saved(page)).toEqual({ v: 1, look: FULL });
  // Looking at something else, then reloading, brings back what was equipped.
  await choose(page, OTHER);
  await page.reload();
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  expect(await worn(page)).toEqual(FULL);
  await enter(page);
  expect(await garage(page)).toMatchObject({ picked: FULL, loadout: FULL });
  await load(page, '/');
  expect(await page.evaluate(() => kartDev.online.looks())).toEqual([expect.objectContaining(FULL)]);
});

test('closing the whole browser and opening it again keeps the look', async ({ baseURL }, info) => {
  const dir = mkdtempSync(join(tmpdir(), 'kart-'));
  const visit = async (act: (page: Page) => Promise<void>) => {
    const context = await chromium.launchPersistentContext(dir, { ...info.project.use.launchOptions, channel: 'chrome', baseURL });
    const page = context.pages()[0] ?? await context.newPage();
    listen(page);
    await load(page);
    await act(page);
    expect(problems.get(page)).toEqual([]);
    await context.close();
  };
  try {
    await visit(async (page) => {
      await enter(page);
      await choose(page, FULL);
      await page.locator('.g-try').click();
      await expect(page.locator('.s-toast')).toHaveText('Look saved');
    });
    await visit(async (page) => expect(await worn(page)).toEqual(FULL));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const [what, text, want] of [
  ['not JSON', '{"v":1,"lo', DEFAULT],
  ['the wrong shape', '{"v":"x","look":[1,2]}', DEFAULT],
  ['removed and unknown IDs', JSON.stringify({ v: 1, look: { ...FULL, driver: 'dodo', wheels: 'square', trail: 'constructor' } }), { ...FULL, driver: 'rookie', wheels: 'stock', trail: 'none' }],
  ['a newer version with more slots', JSON.stringify({ v: 9, look: { ...FULL, jacket: 'denim' } }), FULL],
  ['an older save without some slots', JSON.stringify({ v: 1, look: { driver: 'frog' } }), { ...DEFAULT, driver: 'frog' }],
] as const) test(`a save with ${what} still starts, and can be replaced`, async ({ page }) => {
  await seed(page, text);
  await load(page);
  expect(await worn(page)).toEqual(want);
  await enter(page);
  expect(await garage(page)).toMatchObject({ picked: want, loadout: want });
  await choose(page, OTHER);
  await page.locator('.g-try').click();
  expect(await saved(page)).toEqual({ v: 1, look: OTHER });
  await load(page);
  expect(await worn(page)).toEqual(OTHER);
});

test('blocked storage is admitted, and the look still works for the visit', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('no', 'QuotaExceededError'); }; });
  await load(page);
  await enter(page);
  await choose(page, FULL);
  await page.locator('.g-equip').click();
  await expect(note(page)).toHaveText('Equipped, but this browser cannot save it');
  await page.locator('.g-try').click();
  expect(await worn(page)).toEqual(FULL);
});

test('reset asks first, and only Reset changes anything', async ({ page }) => {
  await seed(page, JSON.stringify({ v: 1, look: FULL }));
  await load(page);
  await enter(page);
  const ask = page.getByRole('alertdialog');
  await page.getByRole('button', { name: 'Reset to default' }).click();
  await expect(ask).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  // Tab stays on the question.
  for (const name of ['Reset', 'Cancel']) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name, exact: true })).toBeFocused();
  }
  await page.keyboard.press('Enter');
  await expect(ask).toBeHidden();
  await expect(page.getByRole('button', { name: 'Reset to default' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();
  await expect(page.locator('#garage')).toBeVisible();
  expect((await saved(page))!.look).toEqual(FULL);

  await page.getByRole('button', { name: 'Reset to default' }).click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(ask).toBeHidden();
  await expect(note(page)).toHaveText('Look saved');
  expect(await garage(page)).toMatchObject({ picked: DEFAULT, loadout: DEFAULT, ...DEFAULT });
  await expect(page.locator('.g-default')).toBeDisabled();
  await load(page);
  expect(await worn(page)).toEqual(DEFAULT);
});

test('rapid equipping settles on the last look and leaks nothing', async ({ page }) => {
  test.setTimeout(90_000);
  await load(page);
  await enter(page);
  const rush = (rounds: number) => page.evaluate((n) => {
    const slots = ['driver', 'body', 'headgear', 'wheels', 'paint', 'primary', 'secondary', 'trail', 'elimination', 'victory'];
    const ids = slots.map((s) => [...document.querySelectorAll<HTMLElement>(`button[data-${s}]`)]);
    for (let i = 0; i < n; i++) {
      ids.forEach((list, s) => list[(i * (s + 1) + s) % list.length].click());
      if (i % 2) document.querySelector<HTMLElement>('.g-equip')!.click();
      kartDev.skip(0.05);
    }
  }, rounds);
  const size = () => page.evaluate(() => { const { geometries, textures, programs, built } = kartDev.info(); return { geometries, textures, programs, built }; });
  await rush(168);
  await page.waitForFunction(() => !kartDev.garage().painting);
  const first = await size();
  await rush(168);
  await page.waitForFunction(() => !kartDev.garage().painting);
  expect(await size()).toEqual(first);
  const { loadout, picked } = await garage(page);
  expect(loadout).toEqual(picked);
  expect((await saved(page))!.look).toEqual(picked);
  expect(await worn(page)).toEqual(picked);
});

test('a saved look stays on through repeated knockouts, restarts and garage visits', async ({ page }) => {
  test.setTimeout(90_000);
  await seed(page, JSON.stringify({ v: 1, look: FULL }));
  await load(page);
  const size = () => page.evaluate(() => { const { textures, built } = kartDev.info(); return { textures, built, pools: kartDev.flair().pools, materials: kartDev.flair().materials }; });
  const down = async () => {
    await page.waitForFunction(() => kartDev.combat().me.alive && kartDev.combat().me.protection === 0);
    await page.evaluate(() => { const { me } = kartDev.combat(); kartDev.hurt(me.id, 500, me.kart.x, me.kart.z); });
    await expect.poll(() => page.evaluate(() => kartDev.flair().shows)).toBe(1);
    await comeBack(page);
    await page.waitForFunction(() => kartDev.combat().me.alive && kartDev.flair().shows === 0);
    expect(await worn(page)).toEqual(FULL);
  };
  for (let i = 0; i < 2; i++) await down();
  await page.keyboard.press('r');
  const first = await size();
  for (let i = 0; i < 6; i++) {
    await down();
    if (i % 3 === 2) {
      await enter(page);
      expect((await garage(page)).loadout).toEqual(FULL);
      await page.keyboard.press('Escape');
      await page.locator('#menu-reset').click();
      if (await page.locator('#menu').isVisible()) await page.locator('#menu-resume').click();
    }
    expect(await worn(page)).toEqual(FULL);
  }
  const last = await size();
  // The first Garage visit builds what the tiles need, once.
  expect({ pools: last.pools, materials: last.materials }).toEqual({ pools: first.pools, materials: first.materials });
});

test('complete looks drive, hit walls, take damage and shoot exactly like the default', async ({ page }) => {
  await load(page);
  const run = async (look: Look) => {
    await enter(page);
    await choose(page, look);
    await page.locator('.g-try').click();
    expect(await worn(page)).toEqual(look);
    return page.evaluate(() => new Promise<unknown[]>((done) => {
      const log: unknown[] = [];
      kartDev.place(-12, 30, 1.2);
      // Armed all the way, so it leaves crates alone.
      kartDev.equip('machineGun');
      kartDev.script((t: number) => {
        const { me } = kartDev.combat();
        if (t % 10 === 0 && t <= 200) log.push([t, me.kart, me.hp, me.weapon, me.ammo, me.contact]);
        if (t === 60) kartDev.hurt(me.id, 17, me.kart.x, me.kart.z);
        if (t === 200) { kartDev.script(null); done(log); }
        return { throttle: t < 140, brake: t >= 140, steer: t % 70 < 25 ? 1 : 0, handbrake: t > 90 && t < 110, fire: t > 80 && t < 100 };
      });
    }));
  };
  // Health is topped up and protection gone by the time each run begins.
  const settle = async () => {
    await page.keyboard.press('r');
    await page.waitForFunction(() => kartDev.combat().me.protection === 0 && kartDev.combat().projectiles.length === 0);
  };
  await settle();
  const plain = await run(DEFAULT);
  expect(plain).toHaveLength(21);
  for (const look of [FULL, OTHER]) {
    await settle();
    expect(await run(look), look.body).toEqual(plain);
  }
});

for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [390, 844], [360, 640], [844, 390]]) {
  test(`buttons, note and reset question fit, ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page);
    await enter(page);
    await choose(page, { body: 'viper' });
    const fits = (list: string[]) => page.evaluate((list) => list.filter((s) => {
      const el = document.querySelector<HTMLElement>(s)!;
      const b = el.getBoundingClientRect();
      const p = document.querySelector('.g-panel')!.getBoundingClientRect();
      return el.scrollWidth > el.clientWidth + 1 || b.left < p.left || b.right > p.right || b.bottom > p.bottom || b.bottom > innerHeight || b.height < 10;
    }), list);
    expect(await fits(['.g-equip', '.g-try', '#g-save-note', '.g-default'])).toEqual([]);
    const scroll = (await page.locator('.g-scroll').boundingBox())!;
    expect(scroll.height, 'room for the tiles').toBeGreaterThan(90);
    await page.locator('.g-default').click();
    expect(await fits(['#g-ask', '.g-yes', '.g-no'])).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('online: saved looks reach everyone, a late joiner too, and last through knockouts, a drop and a refresh', async ({ browser }) => {
  test.setTimeout(120_000);
  const dress = (c: Client, look: Look) => c.page.addInitScript(([k, t]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, t); }, [KEY, JSON.stringify({ v: 1, look })] as const);
  const [a, b, c] = [await Client.open(browser, 'Ravi'), await Client.open(browser, 'Mia'), await Client.open(browser, 'Late')];
  await dress(a, FULL);
  await dress(b, OTHER);
  const third = { ...FULL, driver: 'banana', body: 'bunker', victory: 'trophy-flex', elimination: 'rip' };
  await dress(c, third);
  const code = await a.create();
  await b.join(code);
  await expect.poll(async () => (await a.room()).members.map((m: any) => m.look)).toEqual([FULL, OTHER]);
  await begin([a, b], 300);
  /** What each browser really draws, by player name. */
  const drawn = async (who: Client) => {
    const [s, r] = [await who.state(), await who.room()];
    return Object.fromEntries(r.members.map((m: any) => [m.name, s.looks[m.fighter]]));
  };
  const everyone = { Ravi: FULL, Mia: OTHER, Late: third };
  await c.join(code);
  await c.playing();
  for (const who of [a, b, c]) await expect.poll(() => drawn(who)).toEqual(everyone);

  await faceOff(a, b);
  await arm(a, a, 'rocket');
  await a.tap();
  await Promise.all([a, b, c].map((who) => expect.poll(async () => (await who.state()).flair.shows, { intervals: [50] }).toBe(1)));
  await b.respawn();
  await expect.poll(async () => (await b.fighter()).alive, { timeout: 8000 }).toBe(true);
  for (const who of [a, b, c]) expect(await drawn(who)).toEqual(everyone);

  await b.page.evaluate(() => kartDev.online.cut());
  await expect(b.page.locator('.s-banner')).toContainText('Connection lost');
  await expect(b.page.locator('.s-banner')).toBeHidden({ timeout: 8000 });
  await b.page.reload();
  await b.playing();
  for (const who of [a, b, c]) await expect.poll(() => drawn(who)).toEqual(everyone);

  // Restarted, everyone still wears the same.
  await a.page.keyboard.press('Escape');
  await a.page.getByRole('button', { name: 'Restart match' }).click();
  await expect.poll(async () => (await a.state())?.match).toBe(2);
  await Promise.all([a, b, c].map((who) => who.playing(5)));
  for (const who of [a, b, c]) await expect.poll(() => drawn(who)).toEqual(everyone);
  await finish([a, b, c], true);
});

test('online: a look equipped while the line is down arrives once it is back', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await b.page.getByRole('button', { name: 'Change look' }).click();
  await choose(b.page, FULL);
  // Equipped in the same breath as the cut, before it can reconnect.
  await b.page.evaluate(() => {
    kartDev.online.cut();
    return new Promise<void>((done) => setTimeout(() => { document.querySelector<HTMLElement>('.g-equip')!.click(); done(); }, 60));
  });
  await expect.poll(async () => (await a.room()).members[1].look, { timeout: 10_000 }).toEqual(FULL);
  expect((await b.page.evaluate(() => kartDev.garage())).loadout).toEqual(FULL);
  await finish([a, b], true);
});
