import { expect, test, type Page } from '@playwright/test';
import { arm, begin, Client, comeBack, faceOff, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const TRAILS = ['afterburner', 'live-wire', 'starfall', 'pixel-rush', 'ink-splash', 'quack-attack'];
const KOS = ['comic-boom', 'rip', 'alien-abduction', 'chicken-burst', 'black-hole', 'soul-departure'];
const WINS = ['trophy-flex', 'deal-with-it', 'money-rain', 'gigachad', 'grave-dancing', 'accidental-launch'];
const KINDS = [['trail', 'trail', TRAILS], ['ko', 'elimination', KOS], ['victory', 'victory', WINS]] as const;

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
});
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

const load = async (page: Page, query = '') => {
  await page.goto(`/?practice${query}`);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
};
const enter = async (page: Page) => {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Garage' }).click();
  await expect(page.locator('#garage')).toBeVisible();
};
const tab = (page: Page, name: string) => page.locator(`[data-tab=${name}]`).click();
const tile = (page: Page, slot: string, id: string) => page.locator(`button[data-${slot}="${id}"]`);
const garage = (page: Page) => page.evaluate(() => kartDev.garage());
const skip = (page: Page, s: number) => page.evaluate((t) => kartDev.skip(t), s);
const flair = (page: Page) => page.evaluate(() => kartDev.flair());
/** Nobody can be hurt just after they appear. */
const vulnerable = async (page: Page) => {
  // Firing ends the player's protection early.
  if (!(await page.evaluate(() => kartDev.combat().me.alive))) await comeBack(page);
  await page.evaluate(() => { kartDev.equip('machineGun'); kartDev.script(() => ({ throttle: false, brake: false, handbrake: false, steer: 0, fire: true })); });
  await page.waitForFunction(() => kartDev.combat().fighters.every((f: any) => f.alive && f.protection === 0));
  await page.evaluate(() => { kartDev.script(null); kartDev.equip(null); });
};
const tagged = (page: Page): Promise<string[]> => page.evaluate(() => kartDev.audio.stats().tagged);

test('all 18 have a picture, preview when picked, replay, and give the kart back', async ({ page }) => {
  await load(page);
  await enter(page);
  // Past the opening move of the camera.
  await skip(page, 2);
  const parked = (await garage(page)).camera;
  for (const [name, slot, ids] of KINDS) {
    await tab(page, name);
    await page.waitForFunction(() => !kartDev.garage().painting);
    await expect(page.locator(`[data-${slot}] canvas, [data-${slot}] img`)).toHaveCount(6);
    for (const id of ids) {
      await tile(page, slot, id).click();
      await expect(tile(page, slot, id)).toHaveAttribute('aria-pressed', 'true');
      await skip(page, 1);
      const { show } = await garage(page);
      expect(show.now, id).toMatchObject({ slot, id, done: false });
      if (slot === 'trail') expect(show, id).toMatchObject({ trails: 1, kart: true });
      if (slot === 'elimination') expect(show, id).toMatchObject({ shows: 1, kart: false });
      if (slot === 'victory') expect(show.now.act, id).toBeGreaterThan(0.9);
      await page.locator('.g-replay').click();
      const again = (await garage(page)).show;
      expect(again.now.age, `${id} starts over`).toBeLessThan(0.5);
      expect(again.trails + again.shows, `${id} once`).toBeLessThanOrEqual(1);
      if (slot === 'trail') continue;
      await skip(page, 8.5);
      const after = await garage(page);
      expect(after.show, id).toMatchObject({ kart: true, shows: 0, wreck: false });
      expect(after.show.now.done, id).toBe(true);
      after.camera.forEach((v: number, i: number) => expect(v, `${id} camera`).toBeCloseTo(parked[i], 3));
    }
  }
});

test('every one plays with all 12 drivers and all six karts, dressed up', async ({ page }) => {
  test.setTimeout(90_000);
  await load(page);
  await enter(page);
  const ids = (slot: string): Promise<string[]> => page.evaluate((s) => [...document.querySelectorAll<HTMLElement>(`button[data-${s}]`)].map((b) => b.dataset[s]!), slot);
  const all: Record<string, string[]> = {};
  for (const slot of ['driver', 'body', 'headgear', 'wheels', 'paint']) all[slot] = await ids(slot);
  expect([all.driver.length, all.body.length]).toEqual([12, 6]);
  // Every driver in every kart, each time with another set of cosmetics. Over the 72 pairs each of the 18 meets all 12 drivers and all six karts.
  const met: Record<string, { drivers: Set<string>; bodies: Set<string> }> = {};
  for (const [d, driver] of all.driver.entries()) {
    const bad = await page.evaluate(([driver, d, all, kinds]) => {
      const press = (slot: string, id: string) => (document.querySelector(`button[data-${slot}="${id}"]`) as HTMLElement).click();
      const wrong: string[] = [];
      for (const [b, body] of all.body.entries()) {
        const n = d * 6 + b;
        const look: Record<string, string> = { driver, body, headgear: all.headgear[n % all.headgear.length], wheels: all.wheels[n % all.wheels.length], paint: all.paint[(n + d) % all.paint.length] };
        for (const [slot, id] of Object.entries(look)) press(slot, id);
        for (const [tab, slot, ids] of kinds) {
          const id = ids[(d + b) % 6];
          (document.querySelector(`[data-tab=${tab}]`) as HTMLElement).click();
          press(slot, id);
          kartDev.skip(0.9);
          const { show, picked } = kartDev.garage();
          const on = show.now?.id === id && (slot === 'trail' ? show.trails === 1 && show.motes > 0 : slot === 'elimination' ? show.shows === 1 : show.now.act > 0.8);
          if (!on || Object.entries(look).some(([k, v]) => picked[k] !== v)) wrong.push(`${id} ${driver} ${body}`);
        }
      }
      return wrong;
    }, [driver, d, all, KINDS] as const);
    expect(bad).toEqual([]);
    for (const [b, body] of all.body.entries()) for (const [,, list] of KINDS) {
      const m = met[list[(d + b) % 6]] ??= { drivers: new Set(), bodies: new Set() };
      m.drivers.add(driver);
      m.bodies.add(body);
    }
  }
  expect(Object.values(met).map((m) => [m.drivers.size, m.bodies.size])).toEqual(Array(18).fill([12, 6]));
});

test('worn and picked are marked apart, stock takes it off, and practice wears the choice', async ({ page }) => {
  await load(page);
  await enter(page);
  for (const [name, slot, ids] of KINDS) {
    await tab(page, name);
    const stock = page.locator(`.g-reset[data-${slot}]`);
    await expect(stock.locator('.g-worn')).toBeVisible();
    await tile(page, slot, ids[1]).click();
    await expect(stock).toHaveAttribute('aria-pressed', 'false');
    await expect(stock.locator('.g-worn')).toBeVisible();
    await stock.click();
    await skip(page, 3);
    expect((await garage(page)).show).toMatchObject({ kart: true, trails: 0, shows: 0 });
    await tile(page, slot, ids[2]).click();
  }
  await page.getByRole('button', { name: 'Try in practice' }).click();
  await expect(page.locator('#garage')).toBeHidden();
  await enter(page);
  expect((await garage(page)).loadout).toMatchObject({ trail: TRAILS[2], elimination: KOS[2], victory: WINS[2] });
  for (const [name, slot, ids] of KINDS) {
    await tab(page, name);
    await expect(tile(page, slot, ids[2]).locator('.g-worn')).toBeVisible();
    await expect(tile(page, slot, ids[2])).toHaveAttribute('aria-description', 'Equipped');
  }
});

test('rapid picks, replays and tabs leave one preview, one sound and nothing behind', async ({ page }) => {
  await load(page, '&dummies=0');
  await enter(page);
  const size = () => page.evaluate(() => { const { geometries, textures, built } = kartDev.info(); return { geometries, textures, built }; });
  const rush = () => page.evaluate((kinds) => {
    let most = 0;
    for (let n = 0; n < 60; n++) {
      const [tab, slot, ids] = kinds[n % 3];
      (document.querySelector(`[data-tab=${tab}]`) as HTMLElement).click();
      (document.querySelector(`button[data-${slot}="${ids[n % 6]}"]`) as HTMLElement).click();
      kartDev.skip(0.05 + (n % 7) * 0.13);
      (document.querySelector('.g-replay') as HTMLElement).click();
      const { show } = kartDev.garage();
      most = Math.max(most, show.trails + show.shows + (show.now?.act != null ? 1 : 0));
    }
    return most;
  }, KINDS);
  const calm = async () => {
    await tab(page, 'driver');
    await skip(page, 3);
    await page.waitForFunction(() => !kartDev.garage().painting);
    expect((await garage(page)).show).toMatchObject({ now: null, kart: true, trails: 0, shows: 0, motes: 0, lent: 0, speed: 0 });
    await expect.poll(async () => (await tagged(page)).filter((t) => t.startsWith('garage'))).toEqual([]);
  };
  await rush();
  await calm();
  await rush();
  await calm();
  const before = await size();
  expect(await rush()).toBeLessThanOrEqual(1);
  await calm();
  expect(await size()).toEqual(before);
});

test('preview sounds can be switched off, follow the settings, and stop on leaving', async ({ page }) => {
  await load(page, '&dummies=0');
  await page.waitForFunction(() => kartDev.audio.stats().made > 0 && !kartDev.audio.stats().making);
  await enter(page);
  await tab(page, 'victory');
  await tile(page, 'victory', 'gigachad').click();
  await expect.poll(() => tagged(page)).toEqual(['garage.victory']);
  await tile(page, 'victory', 'money-rain').click();
  await expect.poll(() => tagged(page)).toEqual(['garage.victory']);
  const speaker = page.getByRole('button', { name: 'Preview sound' });
  await speaker.click();
  await expect(speaker).toHaveAttribute('aria-pressed', 'false');
  expect(await tagged(page)).toEqual([]);
  await page.locator('.g-replay').click();
  await page.waitForTimeout(300);
  expect(await tagged(page)).toEqual([]);
  await speaker.click();
  await expect.poll(() => tagged(page)).toEqual(['garage.victory']);
  await tab(page, 'ko');
  await tile(page, 'elimination', 'rip').click();
  await expect.poll(async () => (await tagged(page)).sort()).toEqual(['garage.crash', 'garage.knockout']);
  await tab(page, 'trail');
  await tile(page, 'trail', 'afterburner').click();
  await expect.poll(async () => (await page.evaluate(() => kartDev.audio.stats().streams))).toContain('garage.trail');
  expect(await tagged(page)).toEqual([]);
  await page.getByRole('button', { name: 'Back' }).click();
  expect(await page.evaluate(() => kartDev.audio.stats().streams)).not.toContain('garage.trail');
  await page.waitForTimeout(400);

  // Muting effects in the settings silences previews, and the button says so.
  await page.evaluate(() => { kartDev.audio.settings.change((s: any) => { s.muted.effects = true; }); });
  await page.getByRole('button', { name: 'Garage' }).click();
  await tab(page, 'victory');
  await expect(speaker).toBeDisabled();
});

test('knockouts play once each, all at the same time, and a respawn ends them', async ({ page }) => {
  await load(page);
  const n = await page.evaluate((kos) => {
    const { fighters, me } = kartDev.combat();
    kartDev.place(0, 30, Math.PI / 2);
    fighters.forEach((_: unknown, i: number) => kartDev.dress(i, { elimination: kos[i % 6] }));
    fighters.filter((f: any) => f.id !== me.id).forEach((_: unknown, i: number) => kartDev.pose(i, 8 + i * 5, 30, 0));
    return fighters.length;
  }, KOS);
  await vulnerable(page);
  await page.evaluate(() => { for (const { id, kart } of kartDev.combat().fighters) kartDev.hurt(id, 500, kart.x, kart.z); });
  await expect.poll(async () => (await flair(page)).shows).toBe(Math.min(n, 8));
  // The dummies are back by themselves and the player on a press, with nothing left over.
  await comeBack(page);
  await page.waitForFunction(() => kartDev.combat().fighters.every((f: any) => f.alive), null, { timeout: 5000 });
  await expect.poll(async () => (await flair(page))).toMatchObject({ shows: 0, lent: 0 });
  expect((await tagged(page)).filter((t) => t.startsWith('ko'))).toEqual([]);
});

test('the boost hook drives trails, and no cosmetic changes how a kart drives or how long a respawn takes', async ({ page }) => {
  await load(page, '&dummies=0');
  const drive = (look: object, boost: number | null) => page.evaluate(([look, boost]) => new Promise<any>((done) => {
    kartDev.dress(0, look);
    kartDev.boost(boost);
    kartDev.place(-30, 31, Math.PI / 2);
    let most = 0;
    kartDev.script((t: number) => {
      most = Math.max(most, kartDev.flair().motes);
      if (t === 90) {
        const { x, z, yaw, vx, vz } = kartDev.state();
        kartDev.script(null);
        done({ at: [x, z, yaw, vx, vz], motes: most });
      }
      return { throttle: true, brake: false, handbrake: false, steer: t > 40 ? 0.6 : 0 };
    });
  }), [look, boost] as const);
  const plain = await drive({ trail: 'none' }, null);
  const pending = await drive({ trail: 'starfall' }, null);
  expect(pending).toEqual(plain);
  for (const trail of TRAILS) {
    const on = await drive({ trail }, 1);
    expect(on.at, trail).toEqual(plain.at);
    expect(on.motes, trail).toBeGreaterThan(0);
  }
  await page.evaluate(() => kartDev.boost(null));
  const down = async (elimination: string) => {
    await vulnerable(page);
    return page.evaluate((elimination) => new Promise<number>((done) => {
    kartDev.dress(0, { elimination });
    kartDev.hurt(kartDev.combat().me.id, 500, 0, 0);
    let from = -1;
    kartDev.script((t: number) => {
      const { alive, respawn } = kartDev.combat().me;
      if (!alive && from < 0) from = t;
      if (alive && from >= 0) { kartDev.script(null); done(t - from); }
      return { throttle: false, brake: false, handbrake: false, steer: 0, fire: !alive && !respawn };
    });
  }), elimination);
  };
  const usual = await down('standard');
  for (const id of ['comic-boom', 'soul-departure']) expect(await down(id), id).toBe(usual);
});

test('repeated trips between garage and practice, mid-effect, leave nothing behind', async ({ page }) => {
  // Twelve trips, and each waits out 2.5 s of spawn protection.
  test.setTimeout(90_000);
  await load(page, '&dummies=0');
  const trip = async (n: number) => {
    await enter(page);
    for (const [name, slot, ids] of KINDS) {
      await tab(page, name);
      await tile(page, slot, ids[n % 6]).click();
    }
    await page.waitForFunction(() => !kartDev.garage().painting);
    await page.getByRole('button', { name: 'Try in practice' }).click();
    await expect(page.locator('#garage')).toBeHidden();
    await vulnerable(page);
    await page.evaluate(() => { kartDev.boost(1); kartDev.hurt(kartDev.combat().me.id, 500, 0, 0); });
    await expect.poll(async () => (await flair(page)).shows).toBe(1);
  };
  const size = () => page.evaluate(() => { const { geometries, textures, built } = kartDev.info(); return { geometries, textures, built, pools: kartDev.flair().pools, materials: kartDev.flair().materials }; });
  const rest = async () => {
    await comeBack(page);
    await page.waitForFunction(() => kartDev.combat().me.alive && kartDev.flair().shows === 0);
  };
  for (let n = 0; n < 6; n++) await trip(n);
  await rest();
  const first = await size();
  for (let n = 0; n < 6; n++) await trip(n);
  await rest();
  // Shared shapes are built when first needed and reach the graphics card when first drawn, so the last few may still arrive.
  // A leak would add at least one per trip.
  const { geometries, built, ...last } = await size();
  const { geometries: before, built: builtBefore, ...rest1 } = first;
  expect(last).toEqual(rest1);
  expect(geometries - before).toBeLessThan(6);
  expect(built - builtBefore).toBeLessThan(6);
});

test('online: everyone sees the equipped knockout, and the winner celebrates once per match', async ({ browser }) => {
  test.setTimeout(75_000);
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  const equip = async (c: Client, picks: Record<string, string>) => {
    await c.page.getByRole('button', { name: 'Change look' }).click();
    for (const [name, slot] of KINDS) {
      await tab(c.page, name);
      await tile(c.page, slot, picks[slot]).click();
    }
    await c.page.locator('.g-try').click();
    await expect(c.page.locator('#garage')).toBeHidden();
  };
  const looks = [{ trail: 'starfall', elimination: 'black-hole', victory: 'trophy-flex' }, { trail: 'quack-attack', elimination: 'comic-boom', victory: 'gigachad' }];
  await equip(a, looks[0]);
  await equip(b, looks[1]);
  for (const c of [a, b]) await expect.poll(async () => (await c.room()).members.map((m: any) => m.look)).toMatchObject(looks);
  await begin([a, b], 9);
  await faceOff(a, b);
  await arm(a, a, 'rocket');
  await a.tap();
  await Promise.all([a, b].map((c) => expect.poll(async () => (await c.state()).flair.shows, { intervals: [50] }).toBe(1)));
  await Promise.all([a, b].map((c) => expect(c.page.getByRole('heading', { name: /win/ })).toBeVisible({ timeout: 14_000 })));
  const party = (c: Client) => c.page.evaluate(() => kartDev.online.party());
  await Promise.all([a, b].map((c) => expect.poll(async () => (await party(c)).act?.id).toBe('trophy-flex')));
  await a.page.screenshot({ path: 'test-results/victory-winner.png' });
  // Once, then the winner is simply parked again.
  await Promise.all([a, b].map((c) => expect.poll(async () => (await party(c)).act, { timeout: 12_000 }).toBeNull()));
  await a.page.waitForTimeout(500);
  expect((await party(a)).act).toBeNull();
  await a.page.getByRole('button', { name: 'Rematch' }).click();
  await Promise.all([a.playing(5), b.playing(5)]);
  for (const c of [a, b]) {
    expect(await party(c)).toMatchObject({ act: null, waiting: [] });
    expect(await tagged(c.page)).not.toContain('victory');
  }
  await finish([a, b]);
});
