import { expect, test, type Browser } from '@playwright/test';
import { slowLine } from '../tests/net/slowLine';
import { count, film, listen, told } from './meme';
import { arm, begin, Client, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(150_000);

/** Set to a folder to film the thrower's and the captive's screens. */
const RECORD = process.env.KART_RECORD;
/** Set to the address of a server that still runs Phase 3D.2. */
const OLD = process.env.KART_OLD_URL;
const EAST = Math.PI / 2;

async function place(host: Client, who: Client, x: number, z: number, yaw = EAST, y = 0) {
  await host.dev({ do: 'place', member: await who.you(), x, z, yaw, y });
  for (const c of [host, who]) await expect.poll(async () => { const { kart } = await c.fighter(await who.you()); return Math.hypot(kart.x - x, kart.z - z); }).toBeLessThan(0.8);
}
async function three(browser: Browser, baseURL: string, map: string, rtt: number) {
  const lines = rtt ? await Promise.all([0, 1, 2].map(() => slowLine(Number(new URL(baseURL).port), rtt / 2))) : [];
  const { all, code } = await gather(browser, ['Ravi', 'Mia', 'Zoya'], lines.map((l) => `http://localhost:${l.port}`));
  if (map !== 'depot-07') await all[0].page.locator(`[data-key="map-${map}"]`).click();
  await expect.poll(async () => (await all[2].room()).map).toBe(map);
  await begin(all, 300);
  for (const c of all) await listen(c.page);
  await expect.poll(async () => (await all[0].state()).fighters.every((f: any) => !f.protection), { timeout: 12_000 }).toBe(true);
  return { all, code, end: async () => { await finish(all, true); for (const l of lines) l.stop(); } };
}
/** Back in the match after a knockout, and open to attack again. */
const back = async (host: Client, who: Client) => {
  await who.respawn();
  await expect.poll(async () => { const f = await host.fighter(await who.you()); return f.alive && !f.protection; }, { timeout: 14_000 }).toBe(true);
};
const towed = (c: Client) => c.state().then((s) => s.tows.length as number);
const heal = async (host: Client, all: Client[]) => { for (const c of all) await host.dev({ do: 'hp', member: await c.you(), hp: 100 }); };
const health = async (seen: Client, of: Client) => Math.round((await seen.fighter(await of.you())).hp);

/** Drives round in a circle and lets go once the swing points at the third kart. Only keys that a person has. */
const swingAt = async (c: Client, steer: number, target: number) => c.page.evaluate(([turn, id]) => {
  let since = 0, fired = 0, first = 0;
  kartDev.online.script((tick: number) => {
    const { me, fighters, tows } = kartDev.online.state(), t = tows.find((o: any) => o.owner === me.id);
    // The hook first, from the same script, so that every swing starts alike.
    first ||= tick + 5;
    if (!t) return { fire: fired ? tick < fired + 4 : !since && tick >= first && tick < first + 4 };
    since ||= tick;
    const b = fighters.find((f: any) => f.id === t.target).kart, o = fighters.find((f: any) => f.id === id).kart, a = me.kart;
    const [x, z] = [b.x - a.x, b.z - a.z], d = Math.hypot(x, z), [tx, tz] = [z / d, -x / d];
    const round = (b.vx - a.vx) * tx + (b.vz - a.vz) * tz, [vx, vz] = [tx * round + a.vx * .4, tz * round + a.vz * .4];
    const [dx, dz] = [o.x - b.x, o.z - b.z], far = Math.hypot(dx, dz);
    if (tick - since > 40 && Math.abs(round) > 9 && far > 6 && far < Math.min(30, 16 + 14 * Math.abs(round) / 18) * .5 && Math.cos(Math.atan2(dx, dz) - Math.atan2(vx, vz)) > .993) fired ||= tick;
    return { throttle: true, steer: turn, fire: !!fired };
  });
}, [steer, target] as const);
/** Holds fire this many ticks, then lets go. Releases first, so the press is fresh. */
const press = (c: Client, ticks: number) => c.page.evaluate((n) => { let i = 0; kartDev.online.script(() => ({ fire: i++ > 0 && i <= n + 1 })); }, ticks);

const RING: Record<string, { a: [number, number, number]; b: [number, number]; c: [number, number]; steer: number; lane: number }> = {
  'depot-07': { a: [-10, 0, EAST], b: [2, 0], c: [-14, 24], steer: 1, lane: 31 },
  'bellshot-bay': { a: [0, -42, -EAST], b: [-12, -42], c: [20, -27], steer: -1, lane: -38 },
};

for (const [map, rtt] of [['depot-07', 0], ['bellshot-bay', 150]] as const) test(`${map} at ${rtt} ms: throw, counterattack, parcel, airstrike and two Maaros`, async ({ browser, baseURL }) => {
  const { all, code, end } = await three(browser, baseURL!, map, rtt), [a, b, c] = all, { a: A, b: B, c: C, steer, lane } = RING[map];
  const ids = await Promise.all(all.map(async (p) => (await p.fighter()).id));
  const stop = RECORD ? await Promise.all([film(a.page, `${RECORD}/${map}-a`), film(b.page, `${RECORD}/${map}-b`)]) : [];

  await test.step('swing and launch into a third player, with a parcel on the captive', async () => {
    // A script is no expert, and a miss is part of the game. How many it took is printed.
    let tries = 0, hit = false;
    while (!hit && tries < 4) {
      tries++;
      await a.hold({});
      await place(a, c, C[0], C[1]);
      await place(a, b, B[0], B[1], A[2]);
      await place(a, a, ...A);
      await arm(a, a, 'tow');
      await expect.poll(async () => (await a.fighter(await b.you())).towRest).toBe(0);
      for (const p of all) await p.page.evaluate(() => { (window as any).heard.length = 0; });
      await swingAt(a, steer, ids[2]);
      await expect.poll(() => towed(b), { timeout: 3000 }).toBe(1);
      await expect(a.page.locator('#hud .brawl .fling')).toBeVisible();
      await expect(b.page.locator('#hud .brawl .towed')).toBeVisible();
      expect((await a.state()).brawl.arrow, 'the arrow is for the thrower').toBe(true);
      expect((await b.state()).brawl.arrow).toBe(false);
      await expect.poll(() => towed(a), { timeout: 6000 }).toBe(0);
      await a.page.waitForTimeout(1000 + rtt);
      hit = count((await told(a.page)).heard, 'tow_crash') > 0;
    }
    console.log(map, 'throws until one hit:', tries);
    expect(hit).toBe(true);
    for (const p of all) await expect.poll(async () => [await health(p, a), await health(p, b), await health(p, c)], { timeout: 3000 }).toEqual([100, 85, 60]);
    for (const p of all) {
      const { heard } = await told(p.page);
      expect(['voice tow', 'tow_fling', 'tow_crash'].map((k) => count(heard, k)), p.name).toEqual([1, 1, 1]);
      expect((await p.state()).tows).toEqual([]);
    }
    await a.hold({});
  });

  await test.step('a live parcel stays on the cable and moves on in the crash', async () => {
    await heal(a, all);
    await place(a, a, -20, lane, EAST);
    await place(a, b, -12, lane, EAST);
    await place(a, c, 2, lane, -EAST);
    await arm(a, a, 'tow');
    await arm(a, c, 'parcel');
    await expect.poll(async () => (await b.fighter()).towRest).toBe(0);
    await c.tap();
    await expect.poll(async () => (await a.state()).parcels[0]?.carrier, { timeout: 4000 }).toBe(ids[1]);
    await place(a, a, -20, lane, EAST);
    await place(a, b, -12, lane, EAST);
    await place(a, c, -5, lane, -EAST);
    await a.tap();
    await expect.poll(() => towed(a), { timeout: 3000 }).toBe(1);
    await a.page.waitForTimeout(500);
    expect((await a.state()).parcels[0].carrier, 'a cable passes nothing').toBe(ids[1]);
    // Hanging straight ahead of a standing thrower: it goes where the nose points.
    await a.tap();
    for (const p of all) await expect.poll(async () => (await p.state()).parcels[0]?.carrier, { timeout: 3000 }).toBe(ids[2]);
    for (const p of all) await expect.poll(() => health(p, c)).toBe(60);
    await expect.poll(async () => (await a.fighter(await c.you())).alive, { timeout: 9000 }).toBe(false);
    await back(a, c);
  });

  await test.step('a captive fills Maaro and turns it on the towing kart', async () => {
    await heal(a, all);
    for (const p of all) await p.hold({});
    await arm(a, a, 'tow');
    await arm(a, b, 'maaro');
    await arm(a, c, 'rocket');
    await place(a, a, -20, lane, EAST);
    await place(a, c, 6, lane, -EAST);
    await place(a, b, -13, lane, -EAST);
    const kos = (await a.fighter(await b.you())).kos;
    await a.tap();
    await expect.poll(() => towed(b), { timeout: 3000 }).toBe(1);
    await b.tap();
    await expect.poll(async () => !!(await b.fighter()).absorb).toBe(true);
    await c.tap();
    await expect.poll(async () => (await b.fighter()).absorb?.charge ?? 0, { timeout: 3000 }).toBeGreaterThan(50);
    await expect(b.page.locator('#hud .brawl .towed')).toBeVisible();
    await press(b, 24);
    // As much as a direct rocket carries is enough for a knockout.
    for (const p of all) await expect.poll(async () => { const f = await p.fighter(await a.you()); return [f.alive, (await p.fighter(await b.you())).kos, (await p.state()).tows.length]; }, { timeout: 4000 }).toEqual([false, kos + 1, 0]);
    expect(count((await told(b.page)).heard, 'voice absorb')).toBe(1);
    await back(a, a);
  });

  await test.step('Maaro takes in an airstrike', async () => {
    await heal(a, all);
    for (const p of all) await p.hold({});
    const aside = map === 'depot-07' ? [-44, 30, lane - 12] : [-30, 30, lane];
    await place(a, a, aside[0], aside[2], EAST);
    await place(a, c, aside[1], aside[2], -EAST);
    await place(a, b, 0, lane, -EAST);
    await arm(a, b, 'maaro');
    await arm(a, c, 'airstrike');
    await c.page.evaluate((z) => {
      let done = false;
      kartDev.online.script(() => {
        const { me } = kartDev.online.state();
        if (done || me.weapon !== 'airstrike') return {};
        if (!me.aim || me.aim.held < 30) return { fire: true };
        done = true;
        return { strike: { token: me.aims, x: 0, z, yaw: me.aim.yaw } };
      });
    }, lane);
    await expect.poll(async () => (await b.state()).strikes.length, { timeout: 5000 }).toBe(1);
    await b.page.waitForTimeout(700);
    await b.tap();
    await expect.poll(async () => !!(await b.fighter()).absorb).toBe(true);
    const curve = await b.page.evaluate(() => new Promise<[number, number][]>((done) => {
      const list: [number, number][] = [];
      const look = () => {
        const { me } = kartDev.online.state();
        if (!me.absorb) return done(list);
        const now: [number, number] = [Math.round(me.absorb.charge), Math.round(me.hp)];
        if (String(list.at(-1)) !== String(now)) list.push(now);
        setTimeout(look, 15);
      };
      look();
    }));
    console.log(map, 'airstrike, banked and health:', curve.map((v) => v.join('/')).join(' '));
    expect(Math.max(...curve.map(([charge]) => charge))).toBeGreaterThan(20);
    for (const [charge, hp] of curve) if (charge < 100) expect(hp, 'nothing gets past while there is room').toBe(100);
    await expect.poll(async () => (await b.state()).strikes.length + (await b.state()).projectiles.length, { timeout: 6000 }).toBe(0);
    if (!(await b.fighter()).alive) await back(a, b);
  });

  await test.step('two Maaros do not feed each other', async () => {
    await expect.poll(async () => (await a.state()).fighters.every((f: any) => f.alive && !f.protection), { timeout: 14_000 }).toBe(true);
    await heal(a, all);
    for (const p of all) await p.hold({});
    await arm(a, a, 'maaro');
    await arm(a, b, 'maaro');
    await arm(a, c, 'rocket');
    await place(a, a, -20, lane, EAST);
    await place(a, b, -14, lane, -EAST);
    await place(a, c, -34, lane, EAST);
    await Promise.all([a.tap(), b.tap()]);
    await expect.poll(async () => { const s = await c.state(); return s.fighters.filter((f: any) => f.absorb).length; }).toBe(2);
    await c.tap();
    await expect.poll(async () => (await a.fighter()).absorb?.charge ?? 0, { timeout: 2500 }).toBeGreaterThan(50);
    // Splash may have reached the other one, so what counts is that its charge does not move now.
    const before = (await b.fighter()).absorb.charge, hp = await health(b, b);
    await press(a, 6);
    await expect.poll(() => health(b, b), { timeout: 2000 }).toBeLessThan(hp);
    const now = await b.fighter();
    expect(now.absorb ? now.absorb.charge : before, 'nothing banked from a Maaro').toBe(before);
    console.log(map, 'burst took', hp - Math.round(now.hp), 'and left the other bank at', before);
    await press(b, 24);
    await expect.poll(async () => (await b.fighter()).weapon, { timeout: 5000 }).toBeNull();
    expect((await a.fighter()).absorb).toBeNull();
  });

  await test.step('joining during a tow, and a lost line while charging', async () => {
    await heal(a, all);
    for (const p of all) await p.hold({});
    await place(a, c, -34, lane, EAST);
    await place(a, a, -20, lane, EAST);
    await place(a, b, -12, lane, EAST);
    await arm(a, a, 'tow');
    await arm(a, b, 'maaro');
    await expect.poll(async () => (await a.fighter(await b.you())).towRest).toBe(0);
    const d = await Client.open(browser, 'Late');
    await d.goto(`/?room=${code}`);
    await d.page.getByLabel('Your name').fill('Late');
    await a.tap();
    await expect.poll(() => towed(a), { timeout: 3000 }).toBe(1);
    await d.page.getByRole('button', { name: 'Join room' }).click();
    await d.playing();
    await listen(d.page);
    const [t] = (await a.state()).tows, [seen] = (await d.state()).tows;
    if (t && seen) expect(seen).toEqual(t);
    console.log(map, 'latecomer saw the tow:', !!seen);
    await expect.poll(() => towed(d), { timeout: 5000 }).toBe(0);
    await b.tap();
    await expect.poll(async () => !!(await b.fighter()).absorb).toBe(true);
    // Cut any sooner, and the server has never heard of the press: then the item is simply still there.
    await expect.poll(async () => !!(await a.fighter(await b.you())).absorb).toBe(true);
    const { id, until } = (await b.fighter()).absorb;
    await b.page.evaluate(() => kartDev.online.cut());
    await b.page.waitForTimeout(300);
    await b.playing();
    expect((await b.fighter()).absorb).toMatchObject({ id, until });
    await expect.poll(async () => (await b.fighter()).weapon, { timeout: 6000 }).toBeNull();
    expect((await told(d.page)).heard.filter((h) => h === 'voice tow')).toEqual([]);
    for (const p of [a, b, d]) { const { brawl } = await p.state(); expect([brawl.links, brawl.banks, brawl.guide, brawl.arrow], p.name).toEqual([0, 0, false, false]); }
    await finish([d], true);
  });
  for (const s of stop) await s();
  await end();
});

test('a wall cuts the cable on Depot 07, and the ship’s deck stops a burst and a blast on Bellshot Bay', async ({ browser, baseURL }) => {
  const depot = await three(browser, baseURL!, 'depot-07', 0), [a, b] = depot.all;
  await place(a, a, -22, -1, Math.PI);
  await place(a, b, -14, -1, Math.PI);
  await place(a, a, -22, -1, EAST);
  await arm(a, a, 'tow');
  await a.tap();
  await expect.poll(() => towed(b), { timeout: 3000 }).toBe(1);
  // To the other side of the containers between them.
  await b.dev({ do: 'place', member: await b.you(), x: -22, z: -13, yaw: 0 });
  await expect.poll(() => towed(b), { timeout: 2000 }).toBe(0);
  for (const p of [a, b]) await expect.poll(async () => count((await told(p.page)).heard, 'tow_snap')).toBe(1);
  expect([await health(a, a), await health(a, b)]).toEqual([100, 100]);
  await depot.end();

  const bay = await three(browser, baseURL!, 'bellshot-bay', 0), [d, e, f] = bay.all;
  for (const ticks of [6, 24]) {
    await heal(d, bay.all);
    for (const p of bay.all) await p.hold({});
    await arm(d, d, 'maaro');
    await arm(d, f, 'rocket');
    await place(d, d, 0, 0, EAST);
    await place(d, e, 3, 0, EAST, 6);
    await place(d, f, -14, 0, EAST);
    await expect.poll(async () => (await d.fighter(await e.you())).kart.air).toBe(0);
    expect((await d.fighter(await e.you())).kart.y, 'up on the deck').toBeGreaterThan(3);
    await d.tap();
    await expect.poll(async () => !!(await d.fighter()).absorb).toBe(true);
    await f.tap();
    await expect.poll(async () => (await d.fighter()).absorb?.charge ?? 0, { timeout: 2500 }).toBeGreaterThan(50);
    await press(d, ticks);
    await expect.poll(async () => (await d.fighter()).weapon, { timeout: 3000 }).toBeNull();
    await d.page.waitForTimeout(200);
    expect(await health(d, e), 'safe behind the planks').toBe(100);
  }
  await bay.end();
});

test('seven bots with nothing but the two items, for half a minute', async ({ browser }) => {
  const { all: [a] } = await gather(browser, ['Ravi']);
  await a.page.getByRole('button', { name: 'Fill with bots' }).click();
  await expect.poll(async () => (await a.room()).members.length).toBe(8);
  await begin([a], 300);
  await listen(a.page);
  const seats = (await a.room()).members, most = { tows: 0, banks: 0, flung: 0 };
  for (let i = 0; i < 150; i++) {
    if (i % 10 === 0) for (const [n, m] of seats.entries()) {
      const f = await a.fighter(m.id);
      if (m.id !== await a.you() && f.alive && !f.weapon) await a.dev({ do: 'equip', member: m.id, weapon: (i / 10 + n) % 2 ? 'tow' : 'maaro' });
    }
    const s = await a.state();
    most.tows = Math.max(most.tows, s.tows.length);
    most.banks = Math.max(most.banks, s.fighters.filter((f: any) => f.absorb).length);
    most.flung = Math.max(most.flung, s.fighters.filter((f: any) => f.flung).length);
    const pulled = s.tows.flatMap((t: any) => [t.owner, t.target]);
    expect(new Set(pulled).size, 'one cable each').toBe(pulled.length);
    await a.page.waitForTimeout(200);
  }
  const { heard } = await told(a.page);
  console.log('bots:', JSON.stringify(most), ['tow_latch', 'tow_fling', 'tow_crash', 'bank_burst', 'bank_blast', 'bank_fizzle'].map((k) => `${k} ${count(heard, k)}`).join(', '));
  expect(Math.min(most.tows, most.banks, most.flung)).toBeGreaterThan(0);
  await finish([a]);
});

test('a page of Phase 3D.2 is told to refresh', async ({ browser }) => {
  test.skip(!OLD, 'needs KART_OLD_URL');
  const c = await Client.open(browser, 'Old');
  // The real old page, talking to the new server.
  await c.page.route((url) => !url.pathname.startsWith('/socket.io'), async (route) => { const u = new URL(route.request().url()); await route.fulfill({ response: await route.fetch({ url: OLD + u.pathname + u.search }) }); });
  await c.goto('/');
  await c.page.getByRole('button', { name: 'Create room' }).click();
  await c.page.getByLabel('Your name').fill('Old');
  await c.page.getByRole('button', { name: 'Create room' }).click();
  await expect(c.page.getByText('The game has been updated. Refresh the page to get the new version.')).toBeVisible();
  // Chrome will not open a socket from a page served this way, and the client falls back to polling.
  await finish([c], true);
});
