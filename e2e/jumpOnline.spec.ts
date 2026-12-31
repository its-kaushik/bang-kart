import { expect, test } from '@playwright/test';
import { slowLine } from '../tests/net/slowLine';
import { arm, begin, finish, gather, type Client } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(75_000);

const EAST = Math.PI / 2;
const FLIPS = ['none', 'front', 'back', 'left', 'right'];
type Move = [name: string, keys: string];
/** Second presses, with W held from the start in all but the front flip, where it is let go and pressed again. */
const MOVES: Move[] = [['none', 'W'], ['front', 'w'], ['back', 'S'], ['left', 'WA'], ['right', 'WD']];

/** Notes, frame by frame, what one page shows of one kart: each time it leaves the ground, each action, and the height of each flight. */
const watch = (c: Client, fighter: number) => c.page.evaluate((id) => {
  const w = window as any;
  const log = w.flights = [] as { second: string[]; top: number; turned: number; back: number }[];
  let was: any = null;
  const look = () => {
    const k = kartDev.online.state()?.fighters.find((f: any) => f.id === id)?.kart;
    if (k) {
      if (k.air && !was?.air) log.push({ second: [], top: 0, turned: 0, back: 0 });
      const now = log.at(-1);
      if (now && k.air) {
        now.top = Math.max(now.top, k.y);
        if (!k.airActions && was?.airActions) now.second.push(['none', 'front', 'back', 'left', 'right'][k.flip]);
        if (k.flip && was?.flip && k.flipTime < was.flipTime - 3) now.back++;
        now.turned = Math.max(now.turned, k.flipTime);
      }
      was = { ...k };
    }
    requestAnimationFrame(look);
  };
  look();
}, fighter);
const flights = (c: Client): Promise<{ second: string[]; top: number; turned: number; back: number }[]> => c.page.evaluate(() => (window as any).flights);

/** Q, then Q again 18 ticks later, with the keys of one move. Q stays down for a while each time, and must do nothing more. */
const perform = (c: Client, keys: string) => c.page.evaluate((k) => {
  let n = 0;
  kartDev.online.script(() => {
    const t = n++;
    const second = t >= 18 && t < 34;
    return {
      jump: t < 10 || second,
      throttle: k.includes('W') ? t < 34 : k === 'w' && (t < 6 || (t >= 14 && t < 34)),
      brake: second && k === 'S',
      steer: second ? (k.includes('A') ? -1 : k.includes('D') ? 1 : 0) : 0,
    };
  });
}, keys);
const place = async (all: Client[], who: Client, x: number, z: number, yaw: number) => {
  const you = await who.you();
  await all[0].dev({ do: 'place', member: you, x, z, yaw });
  for (const c of all) await expect.poll(async () => { const { kart } = await c.fighter(you); return Math.hypot(kart.x - x, kart.z - z); }).toBeLessThan(0.5);
};

for (const [map, rtt] of [['depot-07', 0], ['bellshot-bay', 0], ['depot-07', 150]] as const) {
  test(`${map}${rtt ? `, ${rtt} ms with jitter` : ''}: a rival sees each move once, at its height and the right way round`, async ({ browser, baseURL }) => {
    const lines = rtt ? await Promise.all([0, 1].map(() => slowLine(Number(new URL(baseURL!).port), rtt / 2, 15))) : [];
    const { all } = await gather(browser, ['Asha', 'Bo'], lines.map((l) => `http://localhost:${l.port}`)), [a, b] = all;
    if (map !== 'depot-07') await a.page.getByRole('button', { name: 'Bellshot Bay' }).click();
    await expect.poll(async () => (await b.room()).map).toBe(map);
    await begin(all);
    const [x, z] = map === 'depot-07' ? [-30, 31] : [-22, -34];
    await place(all, b, x + 14, z + (map === 'depot-07' ? 3 : -8), 0);
    const id = (await a.fighter()).id;
    for (const [i, [, keys]] of MOVES.entries()) {
      await place(all, a, x, z, EAST);
      if (!i) for (const c of all) await watch(c, id);
      await a.page.waitForTimeout(rtt + 300);
      await perform(a, keys);
      for (const c of all) await expect.poll(async () => (await flights(c)).length).toBe(i + 1);
      await a.page.waitForTimeout(1500 + rtt);
      await a.hold({});
    }
    for (const c of all) {
      const seen = await flights(c);
      console.log(map, rtt, c.name, JSON.stringify(seen.map((f) => [f.second.join('+'), f.top.toFixed(2), f.turned])));
      expect(seen.map((f) => f.second)).toEqual(MOVES.map(([name]) => [name]));
      expect(seen[0].top).toBeGreaterThan(2.6);
      for (const [n, f] of seen.entries()) {
        expect(f.back, `${FLIPS[n]} started over`).toBe(0);
        if (n) expect(f.top).toBeGreaterThan(1.6);
        if (n) expect(f.turned).toBeGreaterThan(20);
      }
      for (const who of all) expect((await c.fighter(await who.you())).kart).toMatchObject({ air: 0, y: 0, airActions: 1, flip: 0 });
    }
    await finish(all, !!rtt);
    for (const l of lines) l.stop();
  });
}

test('knocked out in mid-air, both sides agree, and the next life starts on the ground with a jump', async ({ browser }) => {
  const { all } = await gather(browser, ['Asha', 'Bo']), [a, b] = all;
  await begin(all);
  await place(all, a, -14, 31, EAST);
  await place(all, b, -26, 31, EAST);
  const you = await a.you();
  await arm(a, b, 'machineGun');
  await a.dev({ do: 'hp', member: you, hp: 1 });
  await b.page.waitForTimeout(2500);
  // Starts firing only once the kart is seen up, so the hit comes on its way down.
  await b.page.evaluate((id) => kartDev.online.script(() => ({ fire: kartDev.online.state().fighters.find((f: any) => f.id === id).kart.air > 0 })), (await a.fighter()).id);
  await a.page.evaluate(() => { let n = 0; kartDev.online.script(() => { const t = n++; return { jump: t < 6 || (t >= 20 && t < 26), brake: t >= 20 && t < 26 }; }); });
  for (const c of all) await expect.poll(async () => (await c.fighter(you)).alive, { intervals: [30] }).toBe(false);
  const down = await b.fighter(you);
  console.log('knocked out at height', down.kart.y.toFixed(2));
  expect(down.kart.y).toBeGreaterThan(0.05);
  expect(down.kart.flip).toBe(0);
  await b.hold({});
  await a.respawn();
  for (const c of all) await expect.poll(async () => (await c.fighter(you)).alive, { timeout: 8000 }).toBe(true);
  for (const c of all) expect((await c.fighter(you)).kart).toMatchObject({ air: 0, y: 0, airActions: 1, flip: 0 });
  expect((await b.fighter()).kos).toBe(1);
  await perform(a, 'WD');
  await expect.poll(async () => (await b.fighter(you)).kart.flip, { intervals: [30] }).toBe(4);
  await finish(all);
});

test('a line lost in the air lands the kart without another jump, and a late guest sees flips under way', async ({ browser }) => {
  const { all, code } = await gather(browser, ['Asha', 'Bo']), [a, b] = all;
  await begin(all);
  await place(all, a, -20, 31, EAST);
  const you = await a.you(), id = (await a.fighter()).id;
  await a.page.waitForTimeout(400);
  await watch(b, id);
  await a.page.evaluate(() => { kartDev.online.script(() => ({ jump: true, throttle: true })); });
  await expect.poll(async () => (await b.fighter(you)).kart.y, { intervals: [20] }).toBeGreaterThan(0.6);
  await a.page.evaluate(() => kartDev.online.cut());
  await a.page.waitForTimeout(2500);
  await a.playing();
  expect(await a.you()).toBe(you);
  expect((await flights(b)).map((f) => f.second)).toEqual([[]]);
  for (const c of all) expect((await c.fighter(you)).kart).toMatchObject({ air: 0, y: 0, airActions: 1 });

  // Hops and rolls on the spot for as long as it takes someone to arrive.
  await a.page.evaluate(() => { let n = 0; kartDev.online.script(() => { const t = n++ % 90; return { jump: t < 5 || (t >= 18 && t < 24), steer: t >= 18 && t < 24 ? (n % 180 < 90 ? 1 : -1) : 0 }; }); });
  const { Client: Guest } = await import('./online');
  const c = await Guest.open(browser, 'Cy');
  await c.join(code);
  await c.playing();
  await watch(c, id);
  await c.page.waitForTimeout(4000);
  const seen = (await flights(c)).slice(1, -1);
  expect(seen.length).toBeGreaterThan(0);
  for (const f of seen) {
    expect(f.second).toHaveLength(1);
    expect(['left', 'right']).toContain(f.second[0]);
    expect(f.back).toBe(0);
  }
  await finish([...all, c], true);
});
