import { expect, test, type Page } from '@playwright/test';
import { begin, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

/** Notes every one-shot sound, and everything the gauge and the notice said. */
const listen = (page: Page) => page.evaluate(() => {
  const w = window as any;
  w.heard = []; w.said = [];
  const { audio } = kartDev, effect = audio.effect;
  audio.effect = function (key: string, at: any, shape: any) { w.heard.push({ key, rate: shape?.rate ?? 1, far: !!at }); return effect.apply(this, [key, at, shape]); };
  const look = () => {
    const box = [...document.querySelectorAll<HTMLElement>('#hud .drift')].find((e) => e.offsetParent)!;
    const gain = [...document.querySelectorAll<HTMLElement>('#hud .gain.on')].find((e) => e.offsetParent);
    for (const s of [box?.classList.contains('on') && `${box.dataset.mode}${box.dataset.tier ?? 0}`, gain?.textContent]) if (s && !w.said.includes(s)) w.said.push(s);
    requestAnimationFrame(look);
  };
  look();
});
const told = (page: Page) => page.evaluate(() => ({ heard: (window as any).heard, said: (window as any).said }));
/** The first sound of each charge cue in driftSounds.ts: blue, orange and purple. */
const CHARGES = ['ui_select', 'shield_on', 'shield_on'];
const charges = (heard: { key: string }[]) => heard.filter((h) => CHARGES.includes(h.key));
const count = (heard: { key: string }[], key: string) => heard.filter((h) => h.key === key).length;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/live-${name}.png` });

test.describe('practice', () => {
  const problems: string[] = [];
  test.beforeEach(async ({ page }) => {
    problems.length = 0;
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    await page.goto('/?practice&dummies=0&map=bellshot-bay');
    await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
    await listen(page);
  });
  test.afterEach(() => expect(problems).toEqual([]));

  test('real keys: the gauge climbs through three tiers, asks to let go, then shows the free boost', async ({ page }) => {
    await page.evaluate(() => kartDev.place(-40, -38, Math.PI / 2));
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => kartDev.state().speed > 19);
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyD');
    for (const [name, ticks] of [['blue', 50], ['orange', 95], ['purple', 120]] as const) {
      await page.waitForFunction((n) => kartDev.state().drift >= n, ticks, { timeout: 5000 });
      await shot(page, name);
    }
    await page.keyboard.up('KeyD');
    await page.keyboard.up('ShiftLeft');
    await page.waitForFunction(() => kartDev.state().boosting === 2);
    await shot(page, 'release');
    await page.waitForFunction(() => kartDev.state().burst === 0);
    await page.keyboard.up('KeyW');
    const { heard, said } = await told(page);
    expect(said).toEqual(['charge0', 'charge1', 'charge2', 'max3', 'free3']);
    const tiers: any[] = charges(heard);
    expect(tiers.map((h) => h.key)).toEqual(CHARGES);
    expect(tiers[0].rate < tiers[1].rate && tiers[1].rate < tiers[2].rate).toBe(true);
    expect(count(heard, 'grenade_throw')).toBe(1);
    await expect.poll(() => page.evaluate(() => kartDev.flair().motes), { timeout: 8000 }).toBe(0);
    await expect(page.locator('#hud .drift.on')).toHaveCount(0);
  });

  test('pads say what they really gave, go dark, and come back once', async ({ page }) => {
    for (const kind of ['small', 'large']) {
      const pad = await page.evaluate((k) => kartDev.combat().pads.find((p: any) => p.kind === k && p.z < -30), kind);
      await page.evaluate(([x, z]) => {
        kartDev.place(x - 14, z, Math.PI / 2);
        kartDev.script((t: number) => ({ throttle: t < 100, brake: false, steer: 0, handbrake: false, boost: t < 12 }));
      }, [pad.x, pad.z]);
      const spent = 100 - 12 * 25 / 60;
      await page.waitForFunction((id) => kartDev.combat().pads[id].wait > 0, pad.id);
      await page.waitForTimeout(70);
      await shot(page, `pad-${kind}`);
      const { said } = await told(page);
      const notice = said.find((s: string) => s.startsWith(kind === 'small' ? '+' : 'FULL'));
      if (kind === 'small') expect(notice).toBe(`+${Math.round(100 - spent)}`);
      else expect(notice).toBe('FULL BOOST');
    }
    await expect.poll(() => page.evaluate(() => kartDev.combat().pads.filter((p: any) => p.wait).length), { timeout: 14_000 }).toBe(0);
    const { heard } = await told(page);
    expect(count(heard, 'crate_pickup')).toBe(2);
    expect(count(heard, 'crate_back')).toBeLessThanOrEqual(2);
  });
});

test('online: each side sees and hears a drift, its release and a pad once', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await a.page.getByRole('button', { name: 'Bellshot Bay' }).click();
  await expect.poll(async () => (await b.room()).map).toBe('bellshot-bay');
  await begin([a, b]);
  await a.dev({ do: 'place', member: await a.you(), x: -40, z: -38, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: -20, z: -30, yaw: Math.PI / 2 });
  const id = (await a.fighter()).id;
  await expect.poll(async () => Math.abs((await b.state()).fighters.find((f: any) => f.id === id).kart.x + 40)).toBeLessThan(0.3);
  await b.page.waitForTimeout(400);
  await listen(a.page);
  await listen(b.page);
  await a.page.evaluate(() => {
    let from = 0;
    kartDev.online.script((t: number) => { from ||= t; const n = t - from; return { throttle: n < 330, handbrake: n > 80 && n < 215, steer: n > 80 && n < 215 ? 1 : 0 }; });
  });
  await expect.poll(async () => (await a.fighter()).kart.drift, { timeout: 8000, intervals: [40] }).toBeGreaterThan(100);
  await shot(b.page, 'rival');
  await expect.poll(async () => (await a.fighter()).kart.burst, { timeout: 8000, intervals: [30] }).toBeGreaterThan(0);
  await a.page.waitForTimeout(2600);
  await a.hold(null);
  const [mine, theirs] = [await told(a.page), await told(b.page)];
  const tiers = charges(mine.heard).length;
  console.log('online:', JSON.stringify({ tiers, mine: mine.said, rival: theirs.heard.map((h: any) => h.key) }));
  expect(tiers).toBeGreaterThanOrEqual(2);
  expect(count(mine.heard, 'grenade_throw')).toBe(1);
  // The rival's own gauge never shows someone else's drift.
  expect(theirs.said).toEqual([]);
  expect(charges(theirs.heard).length).toBeLessThanOrEqual(tiers);
  expect(count(theirs.heard, 'grenade_throw')).toBeLessThanOrEqual(1);
  expect(charges(theirs.heard).length).toBeGreaterThan(0);
  await finish([a, b]);
});
