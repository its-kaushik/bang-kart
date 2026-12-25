import { expect, test } from '@playwright/test';
import { slowLine } from '../tests/net/slowLine';
import { arm, begin, Client, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(75_000);
const EAST = Math.PI / 2;

/** Counts every separate card for something confirmed, and each reward sound, on one page. */
const listen = (c: Client) => c.page.evaluate(() => {
  const w = window as any, { audio } = kartDev, effect = audio.effect;
  w.cards = []; w.sounds = [];
  audio.effect = function (key: string, at: any, shape: any) { w.sounds.push(`${key}${at ? '*' : ''}`); return effect.apply(this, [key, at, shape]); };
  const root = document.querySelector('#hud .stunt')!;
  let was = '';
  new MutationObserver(() => {
    const on = root.classList.contains('on') && !root.classList.contains('try') ? root.textContent!.trim() : '';
    if (on && on !== was) w.cards.push(on);
    was = on;
  }).observe(root, { attributes: true, childList: true, subtree: true });
});
const cards = (c: Client): Promise<string[]> => c.page.evaluate(() => (window as any).cards);
/** The most of everything seen of one kart, frame by frame. */
const watch = (c: Client, fighter: number) => c.page.evaluate((id) => {
  const w = window as any, s = (w.seen ??= {})[id] = { pitch: 0, roll: 0, high: 0, thrust: 0, fuel: 100, allowance: 1, frames: 0, landings: 0 };
  let air = 0;
  const look = () => {
    const k = kartDev.online.state()?.fighters.find((f: any) => f.id === id)?.kart;
    if (k) {
      s.frames++;
      if (air && !k.air) s.landings++;
      air = k.air;
      s.pitch = Math.max(s.pitch, Math.abs(k.pitch)); s.roll = Math.max(s.roll, Math.abs(k.roll)); s.high = Math.max(s.high, k.y);
      s.fuel = Math.min(s.fuel, k.fuel); s.allowance = Math.min(s.allowance, k.airThrust); s.thrust += Number(k.boosting === 4);
    }
    requestAnimationFrame(look);
  };
  look();
}, fighter);
const seen = (c: Client): Promise<Record<string, any>> => c.page.evaluate(() => (window as any).seen);
/** Up, rocket, a roll, and down again, over and over. */
const loops = (c: Client, fire = false) => c.page.evaluate((shoot) => {
  let n = 0, turned = 0, last = 0;
  kartDev.online.script(() => {
    const t = n++ % 200, s = kartDev.online.state(), who = kartDev.online.room().members.find((m: any) => m.id === kartDev.online.you()).fighter;
    const k = s.fighters.find((f: any) => f.id === who).kart;
    turned = t < 24 ? 0 : turned + Math.atan2(Math.sin(k.roll - last), Math.cos(k.roll - last));
    last = k.roll;
    // Let go in time to level out after one whole turn.
    const roll = t > 34 && t < 130 && turned < 5.6 && k.air > 0;
    return { throttle: t < 20, jump: t >= 20 && t < 24, brake: (t > 24 && t < 90 && k.pitch < 0.75) || (t > 60 && !k.air), boost: t > 24 && t < 90, handbrake: roll, steer: roll ? 1 : 0, fire: shoot && t > 30 && t < 70 };
  });
}, fire);

for (const [map, rtt] of [['depot-07', 0], ['bellshot-bay', 150]] as const) {
  test(`${map}, ${rtt} ms: a knockout from the air pays 30 once, and only the one who scored it is told`, async ({ browser, baseURL }) => {
    const lines = rtt ? await Promise.all([0, 1].map(() => slowLine(Number(new URL(baseURL!).port), rtt / 2, 15))) : [];
    const { all } = await gather(browser, ['Asha', 'Bo'], lines.map((l) => `http://localhost:${l.port}`)), [a, b] = all;
    if (map !== 'depot-07') await a.page.getByRole('button', { name: 'Bellshot Bay' }).click();
    await expect.poll(async () => (await b.room()).map).toBe(map);
    await begin(all);
    const z = map === 'depot-07' ? 31 : -38;
    await a.dev({ do: 'place', member: await a.you(), x: -42, z, yaw: EAST });
    await a.dev({ do: 'place', member: await b.you(), x: 26, z, yaw: EAST });
    await arm(a, a, 'machineGun');
    await a.dev({ do: 'hp', member: await b.you(), hp: 1 });
    await a.page.waitForTimeout(500 + rtt);
    for (const c of all) await listen(c);
    const id = (await a.fighter()).id;
    await a.page.evaluate((me) => {
      const w = window as any;
      w.log = [];
      let n = 0, before = 0;
      kartDev.online.script(() => {
        const t = n++, s = kartDev.online.state(), f = s.fighters.find((o: any) => o.id === me);
        if (f.kos && !before) w.log.push({ air: f.kart.air, y: f.kart.y });
        before = f.kos;
        // Burns some fuel along the ground first, so that there is room for the reward. Shoots only in the air.
        return { throttle: t < 80, boost: t < 80, jump: t >= 80 && t < 84, fire: f.kart.air > 0 && !f.kos };
      });
    }, id);
    await expect.poll(async () => (await a.fighter()).kos, { timeout: 8000 }).toBe(1);
    await expect.poll(async () => (await cards(a)).length).toBeGreaterThan(0);
    await a.page.screenshot({ path: `test-results/air-ko-${map}.png` });
    await a.page.waitForTimeout(2500 + rtt);
    const log = await a.page.evaluate(() => (window as any).log);
    const mine = await cards(a), theirs = await cards(b);
    console.log(map, rtt, JSON.stringify({ log, mine, theirs, fuel: (await a.fighter()).kart.fuel, rival: (await b.fighter(await a.you())).kart.fuel }));
    // The card is the server's word. On a slow line it arrives a moment late, and the kart may be down by then.
    if (!rtt) expect(log[0].air).toBe(1);
    expect(mine).toEqual(['AIRBORNE KO!+30 fuel']);
    expect(theirs).toEqual([]);
    expect((await b.fighter(await a.you())).kos).toBe(1);
    await finish(all, !!rtt);
    for (const l of lines) l.stop();
  });
}

test('four fly at once, one shoots, one loses the line in the air, and a fifth arrives in the middle of it', async ({ browser }) => {
  const { all, code } = await gather(browser, ['Asha', 'Bo', 'Cy', 'Dee']), [a, , c, d] = all;
  await begin(all);
  const spots = [[-40, 34], [-40, 30], [20, -34], [-8, -30]] as const;
  const ids: number[] = [];
  for (const [i, who] of all.entries()) {
    await a.dev({ do: 'place', member: await who.you(), x: spots[i][0], z: spots[i][1], yaw: i < 2 ? EAST : -EAST });
    ids.push((await who.fighter()).id);
  }
  await arm(a, d, 'machineGun');
  await a.page.waitForTimeout(400);
  for (const who of all) { await listen(who); for (const id of ids) await watch(who, id); }
  await Promise.all(all.map((who) => loops(who, who === d)));
  await expect.poll(async () => (await d.fighter()).ammo ?? 0, { timeout: 8000 }).toBeLessThan(40);
  // Everyone sees everyone turn, climb and burn.
  await a.page.waitForTimeout(4500);
  await a.page.screenshot({ path: 'test-results/four-flying.png' });
  for (const who of all) {
    const s = await seen(who);
    for (const id of ids) {
      expect(s[id].roll, `${who.name} sees ${id} roll`).toBeGreaterThan(2);
      expect(s[id].pitch).toBeGreaterThan(0.3);
      expect(s[id].high).toBeGreaterThan(1.5);
      expect(s[id].thrust).toBeGreaterThan(20);
      // Allowance and fuel are the same story on every page.
      expect(Math.abs(s[id].allowance - (await seen(all[ids.indexOf(id)]))[id].allowance)).toBeLessThan(0.1);
    }
  }
  console.log('frames each page drew while four flew', JSON.stringify(await Promise.all(all.map(async (who) => (await seen(who))[ids[0]].frames))));

  // Cy's line goes in the middle of a flight. The seat, the kart and the score are still there.
  const seat = await c.you();
  await c.page.waitForFunction(() => { const s = kartDev.online.state(), m = kartDev.online.room().members.find((o: any) => o.id === kartDev.online.you()); return s.fighters.find((f: any) => f.id === m.fighter).kart.boosting === 4; }, null, { polling: 'raf' });
  await c.page.evaluate(() => kartDev.online.cut());
  const e = await Client.open(browser, 'Eve');
  await e.join(code);
  await e.playing();
  for (const id of ids) await watch(e, id);
  await c.playing();
  expect(await c.you()).toBe(seat);
  await e.page.waitForTimeout(4500);
  const late = await seen(e);
  for (const id of ids) { expect(late[id].roll, `Eve sees ${id} roll`).toBeGreaterThan(1); expect(late[id].thrust).toBeGreaterThan(10); }

  // Everyone down: every page has the same karts at rest, and nobody was paid twice for one landing.
  for (const who of all) await who.hold({ brake: true });
  await a.page.waitForTimeout(2500);
  for (const id of ids) {
    const own = (await all[ids.indexOf(id)].fighter()).kart;
    expect(own).toMatchObject({ air: 0, pitch: 0, roll: 0 });
    for (const who of [...all, e]) {
      const k = (await who.state()).fighters.find((f: any) => f.id === id).kart;
      expect(k).toMatchObject({ air: 0, pitch: 0, roll: 0 });
      // It comes back over 1.5 seconds on the ground.
      expect(Math.abs(k.airThrust - own.airThrust)).toBeLessThan(0.1);
      expect(Math.abs(k.fuel - own.fuel)).toBeLessThan(2);
      expect(Math.hypot(k.x - own.x, k.z - own.z)).toBeLessThan(1);
    }
  }
  for (const [i, who] of all.entries()) {
    const [paid, landings] = [(await cards(who)).filter((s) => s.startsWith('BARREL')).length, await who.page.evaluate((id) => (window as any).seen[id].landings, ids[i])];
    console.log(who.name, JSON.stringify({ paid, landings, cards: await cards(who) }));
    expect(paid).toBeLessThanOrEqual(landings);
  }
  expect((await Promise.all(all.map(cards))).flat().length).toBeGreaterThan(0);
  await finish([...all, e], true);
});

test('a page from the last build is refused and told to refresh', async ({ browser, baseURL }) => {
  // Needs a build of the older version to be served somewhere: KART_OLD=http://localhost:5183.
  const old = process.env.KART_OLD;
  test.skip(!old, 'no older build to compare with');
  const page = await (await browser.newContext()).newPage();
  await page.route((url) => !url.pathname.startsWith('/socket.io'), async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: old + pathname + search }) });
  });
  await page.goto(baseURL!);
  await page.getByRole('button', { name: 'Create room' }).click();
  await page.getByLabel('Your name').fill('Old');
  await page.getByRole('button', { name: 'Create room' }).click();
  const told = page.getByText(/refresh/i).first();
  await expect(told).toBeVisible();
  console.log('an older page is told:', await told.textContent());
});
