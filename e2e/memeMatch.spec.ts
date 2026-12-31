import { expect, test, type Page } from '@playwright/test';
import { slowLine } from '../tests/net/slowLine';
import { count, film, listen, told } from './meme';
import { arm, begin, Client, comeBack, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(90_000);

/** Set to a folder to film both screens of the first match. */
const RECORD = process.env.KART_RECORD;
/** An open lane along x on each map. */
const LANE: Record<string, number> = { 'depot-07': 31, 'bellshot-bay': -38 };

/** Throws, and catches when the prompt is green, until it has been caught this often. */
const juggle = (c: Client, most: number) => c.page.evaluate((n) => {
  let was = false;
  kartDev.online.script(() => {
    const me = kartDev.online.state().me, open = !!document.querySelector('#hud .catch.open:not([hidden])');
    const fire = !was && me.weapon === 'chappal' && (me.ammo ? !me.cooldown && me.catches < n : open);
    was = fire;
    return { fire };
  });
}, most);
/** One press of Space, at this tick of the match. */
const pressAt = (c: Client, at: number) => c.page.evaluate((tick) => {
  let left = 2;
  kartDev.online.script((t: number) => ({ fire: t >= tick && left-- > 0 }));
}, at);

async function place(host: Client, who: Client, x: number, z: number, yaw = Math.PI / 2, y = 0) {
  await host.dev({ do: 'place', member: await who.you(), x, z, yaw, y });
  for (const c of [host, who]) await expect.poll(async () => Math.abs((await c.fighter(await who.you())).kart.x - x)).toBeLessThan(0.5);
}

for (const [map, rtt] of [['depot-07', 0], ['bellshot-bay', 150]] as const) {
  test(`${map} at ${rtt} ms: gold is batted back, a catch is missed, a parcel goes back in the last half second`, async ({ browser, baseURL }) => {
    const lines = rtt ? await Promise.all([0, 1].map(() => slowLine(Number(new URL(baseURL!).port), rtt / 2))) : [];
    const { all: [a, b], code } = await gather(browser, ['Ravi', 'Mia'], lines.map((l) => `http://localhost:${l.port}`));
    const z = LANE[map];
    if (map !== 'depot-07') await a.page.locator(`[data-key="map-${map}"]`).click();
    await expect.poll(async () => (await b.room()).map).toBe(map);
    await begin([a, b], 300);
    for (const c of [a, b]) await listen(c.page);
    await place(a, b, 26, z, -Math.PI / 2);
    await place(a, a, -14, z);

    const cut = RECORD && !rtt ? await Promise.all([a, b].map((c) => film(c.page, `${RECORD}/${c.name}`))) : [];

    // Five real catches, each on the green prompt.
    await arm(a, a, 'chappal');
    await juggle(a, 5);
    await expect.poll(async () => (await b.fighter(await a.you())).catches, { timeout: 15_000 }).toBe(5);
    await a.page.waitForTimeout(700);

    // Gold, straight into a bat.
    await place(a, b, -3, z, -Math.PI / 2);
    await arm(a, b, 'bat');
    await a.page.waitForTimeout(400);
    const at = (await a.state()).tick + 60;
    await Promise.all([pressAt(a, at), pressAt(b, at + 3)]);
    await expect.poll(async () => (await b.fighter(await a.you())).deaths, { timeout: 6000 }).toBe(1);
    for (const c of [a, b]) {
      await expect.poll(async () => (await c.fighter(await b.you())).kos).toBe(1);
      expect(await c.fighter(await b.you())).toMatchObject({ weapon: 'bat', deaths: 0, hp: 100 });
      expect(await c.fighter(await a.you())).toMatchObject({ weapon: null, kos: 0 });
    }
    let [mine, theirs] = [await told(a.page), await told(b.page)];
    for (const { heard } of [mine, theirs]) {
      expect(count(heard, 'voice chappal')).toBe(1);
      expect(count(heard, 'chappal_catch')).toBe(5);
      expect(count(heard, 'chappal_gold')).toBe(1);
    }
    expect(mine.said).toContain('Golden Chappal');

    // A new pickup, a new spoken line, and no catch.
    await a.hold(null);
    await comeBack(a.page);
    await place(a, b, 26, z, -Math.PI / 2);
    await place(a, a, -14, z);
    await arm(a, a, 'chappal');
    await a.tap();
    await expect.poll(async () => (await b.fighter(await a.you())).hp, { timeout: 5000 }).toBe(80);
    expect((await a.fighter()).weapon).toBeNull();
    expect((await told(a.page)).said).toContain('Missed the catch!');

    // A parcel for Mia, who waits until the last moment to give it back.
    await place(a, b, 2, z, -Math.PI / 2);
    await place(a, a, -10, z);
    await arm(a, a, 'parcel');
    await a.tap();
    await expect.poll(async () => (await b.state()).parcels[0]?.carrier, { timeout: 5000 }).toBe((await b.fighter()).id);
    const { due } = (await b.state()).parcels[0];
    // Someone arrives with the fuse burning.
    const c = await Client.open(browser, 'Zoya');
    await c.join(code);
    await c.playing();
    await listen(c.page);
    await expect.poll(async () => (await c.state()).parcels[0]).toMatchObject({ carrier: (await b.fighter()).id, due });
    await place(a, b, -2, z, -Math.PI / 2);
    await a.page.evaluate(() => {
      const w = window as any;
      const look = () => { const s = kartDev.online.state(); if (s.parcels[0]?.carrier === s.me.id) w.arrived = s.parcels[0].due - s.tick; else requestAnimationFrame(look); };
      look();
    });
    await b.page.evaluate((d) => kartDev.online.script((t: number) => ({ throttle: t >= d - 72, boost: t >= d - 72 })), due);
    await expect.poll(async () => (await b.fighter(await a.you())).deaths, { timeout: 12_000 }).toBe(2);
    await a.page.waitForTimeout(cut.length ? 1800 : 700);
    await Promise.all(cut.map((stop) => stop()));
    const left = await a.page.evaluate(() => (window as any).arrived);
    console.log(`${map} ${rtt} ms: ${left} ticks left when it came back`);
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(30);
    [mine, theirs] = [await told(a.page), await told(b.page)];
    const late = await told(c.page);
    for (const { heard } of [mine, theirs]) for (const [key, n] of [['voice chappal', 2], ['voice parcel', 1], ['parcel_pass', 1], ['parcel_final', 1], ['parcel_boom', 1]] as const) expect(count(heard, key), key).toBe(n);
    expect(count(late.heard, 'voice parcel')).toBe(0);
    expect(count(late.heard, 'parcel_boom')).toBe(1);
    // No tick after the bang.
    expect(mine.heard.lastIndexOf('parcel_tick')).toBeLessThan(mine.heard.indexOf('parcel_boom'));
    const score = async (p: Client) => (await p.state()).fighters.map((f: any) => [f.id, f.kos, f.deaths]);
    expect(await score(b)).toEqual(await score(a));
    expect(await score(c)).toEqual(await score(a));
    await finish([a, b, c]);
    for (const l of lines) l.stop();
  });
}

test('a short drop keeps the parcel, a long one leaves it on the track, and coming back brings neither it nor its line', async ({ browser }, info) => {
  const { all: [a, b], code } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b], 300);
  const [ravi, mia] = [await a.you(), await b.you()];
  const stick = async () => {
    await place(a, b, 2, 31, -Math.PI / 2);
    await place(a, a, -14, 31);
    await expect.poll(async () => (await a.fighter(mia)).protection).toBe(0);
    await arm(a, a, 'parcel');
    await a.tap();
    await expect.poll(async () => (await b.state()).parcels[0]?.carrier, { timeout: 5000 }).toBe((await b.fighter()).id);
    return (await a.state()).parcels[0];
  };
  let p = await stick();
  await listen(b.page);
  await b.page.evaluate(() => kartDev.online.cut());
  await b.page.waitForTimeout(300);
  await b.playing();
  for (const c of [a, b]) expect((await c.state()).parcels).toMatchObject([{ id: p.id, carrier: p.carrier, due: p.due }]);
  await expect.poll(async () => (await a.fighter(mia)).deaths, { timeout: 12_000 }).toBe(1);
  expect(await a.fighter(ravi)).toMatchObject({ kos: 1 });
  const heard = (await told(b.page)).heard;
  expect(count(heard, 'voice parcel')).toBe(0);
  expect(count(heard, 'parcel_boom')).toBe(1);

  await b.respawn();
  await expect.poll(async () => (await a.fighter(mia)).alive).toBe(true);
  p = await stick();
  await listen(a.page);
  await b.page.goto('about:blank');
  await expect.poll(async () => (await a.state()).parcels[0]?.carrier, { timeout: 5000 }).toBe(0);
  const dropped = (await a.state()).parcels[0];
  expect(dropped).toMatchObject({ id: p.id, due: p.due, passer: p.passer });
  expect(Math.hypot(dropped.x - 2, dropped.z - 31)).toBeLessThan(0.6);
  expect(await a.fighter(mia)).toMatchObject({ away: true });
  await a.page.screenshot({ path: info.outputPath('dropped.png') });
  await b.goto(`/?room=${code}`);
  await b.playing();
  await listen(b.page);
  await expect.poll(async () => (await b.fighter()).alive).toBe(true);
  expect((await b.state()).parcels).toMatchObject([{ id: p.id, carrier: 0, due: p.due }]);
  await place(a, b, 30, 31, -Math.PI / 2);
  await expect.poll(async () => (await b.state()).parcels.length, { timeout: 8000 }).toBe(0);
  await b.page.waitForTimeout(500);
  for (const c of [a, b]) {
    const t = await told(c.page);
    expect(count(t.heard, 'parcel_boom')).toBe(1);
    expect(count(t.heard, 'voice parcel')).toBe(0);
    expect(t.said).not.toContain('You\'ve got the bomb!');
    expect(await c.fighter(mia)).toMatchObject({ deaths: 1, alive: true });
    expect(await c.fighter(ravi)).toMatchObject({ kos: 1 });
  }
  await finish([a, b], true);
});

test('seven bots throw, catch and pass, all at once, on Bellshot Bay', async ({ browser }, info) => {
  const a = await Client.open(browser, 'Ravi');
  await a.create();
  await a.page.locator('[data-key="map-bellshot-bay"]').click();
  await a.page.getByRole('button', { name: 'Fill with bots' }).click();
  await expect.poll(async () => (await a.room()).members.length).toBe(8);
  await begin([a], 120);
  await listen(a.page);
  const bots = (await a.room()).members.filter((m: any) => m.bot).map((m: any) => m.id);
  const seats = new Map((await a.room()).members.map((m: any) => [m.id, m.fighter]));
  const [throws, live] = [new Set<number>(), new Set<number>()];
  let [passes, most, caught] = [0, 0, 0];
  const end = Date.now() + 25_000;
  while (Date.now() < end) {
    const s = await a.state();
    for (const [i, m] of bots.entries()) {
      const f = s.fighters.find((o: any) => o.id === seats.get(m));
      if (f?.alive && !f.weapon) await a.dev({ do: 'equip', member: m, weapon: i % 2 ? 'parcel' : 'chappal' });
    }
    for (const p of s.projectiles) if (p.chappal) throws.add(p.id);
    for (const p of s.parcels) { live.add(p.id); passes = Math.max(passes, p.passes); }
    for (const f of s.fighters) caught = Math.max(caught, f.catches);
    most = Math.max(most, s.parcels.length + s.projectiles.length);
    const carriers = s.parcels.map((p: any) => p.carrier).filter(Boolean);
    expect(new Set(carriers).size, 'one parcel each').toBe(carriers.length);
    await a.page.waitForTimeout(100);
  }
  await a.page.screenshot({ path: info.outputPath('bots.png') });
  console.log(`bots: ${throws.size} throws, best run ${caught} catches, ${live.size} parcels, most passes ${passes}, most at once ${most}`);
  expect(throws.size).toBeGreaterThan(5);
  expect(caught).toBeGreaterThan(0);
  expect(live.size).toBeGreaterThan(3);
  await finish([a]);
});

test('a page from before the update is told to refresh', async ({ browser }) => {
  const c = await Client.open(browser, 'Old');
  // One version behind the server, whichever that is now.
  let now = 0;
  await c.page.route('**/src/shared/net/config.ts*', async (route) => {
    const r = await route.fetch(), body = await r.text(), found = body.match(/\bPROTOCOL = (\d+)/g);
    expect(found, 'the version is written in one place').toHaveLength(1);
    now = Number(found![0].split(' = ')[1]);
    await route.fulfill({ response: r, body: body.replace(found![0], `PROTOCOL = ${now - 1}`) });
  });
  await c.goto('/');
  await c.page.getByRole('button', { name: 'Create room' }).click();
  await c.page.getByLabel('Your name').fill('Old');
  await c.page.getByRole('button', { name: 'Create room' }).click();
  await expect(c.page.getByText('The game has been updated. Refresh the page to get the new version.')).toBeVisible();
  expect(now, 'the page really was an old one').toBeGreaterThan(1);
  expect(await c.page.evaluate(() => kartDev.online.room()), 'and got no room').toBeNull();
  await c.page.unroute('**/src/shared/net/config.ts*');
  // The same page after the refresh it asked for.
  await c.create();
  await finish([c]);
});

test.describe('practice', () => {
  const start = async (page: Page) => {
    await page.goto('/?practice');
    await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
    await page.evaluate(() => kartDev.pose(0, -30, -20));
    await listen(page);
  };
  const slot = (page: Page) => page.evaluate(() => kartDev.combat().me.weapon);

  test('keys 1 to 9, minus and 0, and a button for each of the ten', async ({ page }) => {
    await start(page);
    const all = ['rocket', 'machineGun', 'grenade', 'landmine', 'flamethrower', 'shield', 'bat', 'horn', 'chappal', 'parcel'];
    for (const [i, id] of all.entries()) {
      await page.keyboard.press(i < 9 ? `Digit${i + 1}` : 'Minus');
      await expect.poll(() => slot(page)).toBe(id);
      await page.keyboard.press('Digit0');
      await expect.poll(() => slot(page)).toBeNull();
    }
    for (const [name, id] of [['Legendary Chappal', 'chappal'], ['Pass the Parcel', 'parcel']]) {
      await page.locator('#practice button', { hasText: name }).click();
      await expect.poll(() => slot(page)).toBe(id);
    }
  });

  test('with a real Space key: green means catch, holding does not, and hammering spoils it', async ({ page }) => {
    await start(page);
    const throwing = async () => {
      await page.evaluate(() => { kartDev.equip(null); kartDev.place(-24, 30, Math.PI / 2); });
      // The pause after a catch.
      await page.waitForTimeout(300);
      await page.keyboard.press('Digit9');
    };
    await throwing();
    await page.keyboard.press('Space', { delay: 40 });
    await page.waitForFunction(() => !!document.querySelector('#hud .catch.open:not([hidden])'), null, { polling: 'raf', timeout: 4000 });
    await page.keyboard.press('Space', { delay: 40 });
    await expect.poll(() => page.evaluate(() => kartDev.combat().me)).toMatchObject({ weapon: 'chappal', ammo: 1, catches: 1, hp: 100 });

    await throwing();
    await page.keyboard.down('Space');
    await expect.poll(() => page.evaluate(() => kartDev.combat().me), { timeout: 4000 }).toMatchObject({ weapon: null, hp: 80 });
    await page.keyboard.up('Space');

    await throwing();
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Space', { delay: 50 }); await page.waitForTimeout(50); }
    await expect.poll(() => page.evaluate(() => kartDev.combat().me), { timeout: 4000 }).toMatchObject({ weapon: null, hp: 60 });
    const { heard, said } = await told(page);
    expect(count(heard, 'voice chappal')).toBe(3);
    expect(said).toContain('Too early!');
  });

  // Each drives, throws once it is at it, and presses on the green prompt.
  for (const [how, keys, from] of [
    ['boosting', { throttle: true, boost: true }, 70],
    ['drifting', { throttle: true, steer: 1, handbrake: true }, 90],
    ['jumping and thrusting', { throttle: true, boost: true, jump: true }, 78],
  ] as const) test(`caught on the prompt while ${how}`, async ({ page }, info) => {
    await start(page);
    await page.evaluate(([k, at]) => {
      kartDev.place(-44, 33, Math.PI / 2);
      kartDev.equip('chappal');
      let was = false;
      (window as any).air = 0;
      kartDev.script((t: number) => {
        const { me } = kartDev.combat(), open = !!document.querySelector('#hud .catch.open:not([hidden])');
        const fire = !was && me.weapon === 'chappal' && (me.ammo ? t >= at && !me.catches : open);
        was = fire;
        if (!me.ammo && me.kart.air) (window as any).air++;
        // Straight until it is time.
        return { throttle: true, brake: false, steer: 0, handbrake: false, ...(t > at - 12 ? k : { boost: (k as any).boost && !(k as any).jump }), fire };
      });
    }, [keys, from] as const);
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('#hud .catch')!.hidden, null, { polling: 'raf', timeout: 6000 });
    await page.screenshot({ path: info.outputPath('prompt.png') });
    await expect.poll(() => page.evaluate(() => kartDev.combat().me.catches), { timeout: 4000 }).toBe(1);
    expect((await page.evaluate(() => kartDev.combat().me)).hp).toBe(100);
    if ('jump' in keys) expect(await page.evaluate(() => (window as any).air)).toBeGreaterThan(20);
  });

  test('an arrow points at a chappal coming back from out of view, and goes when it is in view or gone', async ({ page }, info) => {
    await start(page);
    // Thrown ahead, then a hard turn away from it.
    await page.evaluate(() => {
      kartDev.place(-30, 31, Math.PI / 2);
      kartDev.equip('chappal');
      kartDev.script((t: number) => ({ throttle: true, brake: false, steer: t > 62 ? 1 : 0, handbrake: t > 62, fire: t === 70 }));
      const w = window as any, box = document.querySelector<HTMLElement>('#hud .return')!;
      w.arrow = [];
      const look = () => {
        const p = kartDev.combat().projectiles.find((o: any) => o.chappal), r = box.getBoundingClientRect();
        // Nothing is drawn over it, the practice panel included.
        box.style.pointerEvents = 'auto';
        const top = !box.hidden && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        w.arrow.push({ leg: p?.chappal.leg ?? null, clear: !!top && box.contains(top), on: !box.hidden, x: r.x + r.width / 2, y: r.y + r.height / 2 });
        requestAnimationFrame(look);
      };
      look();
    });
    await page.waitForFunction(() => (window as any).arrow.some((a: any) => a.on), null, { polling: 'raf', timeout: 6000 });
    await page.screenshot({ path: info.outputPath('arrow.png') });
    await page.waitForFunction(() => !kartDev.combat().me.weapon, null, { timeout: 5000 });
    await page.waitForTimeout(200);
    const seen: { leg: number | null; clear: boolean; on: boolean; x: number; y: number }[] = await page.evaluate(() => (window as any).arrow);
    const on = seen.filter((a) => a.on);
    console.log(`arrow for ${on.length} frames, at ${on.map((a) => `${a.x.toFixed(0)},${a.y.toFixed(0)}`).filter((_, i) => i % 6 === 0).join(' ')}`);
    for (const a of on) { expect(a.clear).toBe(true); expect(a.x).toBeGreaterThan(0); expect(a.x).toBeLessThan(1280); expect(a.y).toBeGreaterThan(0); expect(a.y).toBeLessThan(720); }
    // The turn is to the right, so it comes from the left.
    expect(on[0].x).toBeLessThan(640);
    expect(seen.at(-1)).toMatchObject({ leg: null, on: false });
  });
});
