import { expect, test, type Page } from '@playwright/test';
import { count, listen, told } from './meme';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(60_000);
const EAST = Math.PI / 2;
const world = (page: Page): Promise<any> => page.evaluate(() => kartDev.combat());

async function start(page: Page, map = 'depot-07') {
  await page.goto(`/?practice&map=${map}`);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await listen(page);
}
/** Stands somewhere, aims ahead, and calls it. Returns the strike. */
async function call(page: Page, x: number, z: number, yaw = EAST) {
  await page.evaluate(([px, pz, w]) => { kartDev.place(px, pz, w); kartDev.equip('airstrike'); }, [x, z, yaw]);
  await page.waitForTimeout(80);
  await page.keyboard.down('Space');
  await page.waitForTimeout(500);
  await page.keyboard.up('Space');
  await page.waitForFunction(() => kartDev.combat().strikes.length);
  return (await world(page)).strikes[0];
}
const over = (page: Page) => page.waitForFunction(() => !kartDev.combat().strikes.length, null, { timeout: 7000 });
/** What the bombs did, noted on every frame from now on. */
const watch = (page: Page) => page.evaluate(() => {
  const w = window as any;
  w.turned = new Set(); w.low = 1e9;
  const look = () => { const s = kartDev.combat(); w.low = Math.min(w.low, s.me.hp); for (const p of s.projectiles) if (p.bomb?.turned) w.turned.add(p.bomb.index); requestAnimationFrame(look); };
  look();
});

test('the horn pushes one bomb away, the shield outlasts a run, and a pilot is met in the air', async ({ page }) => {
  await start(page);
  await watch(page);
  // The horn, a car's length before the first bomb.
  let s = await call(page, -30, 31);
  await page.evaluate(([x, z]) => { kartDev.place(x, z, Math.PI / 2); kartDev.equip('horn'); }, [s.x - 19.5, s.z]);
  await page.evaluate(() => {
    let done = false;
    kartDev.script(() => {
      const { projectiles, me } = kartDev.combat(), near = projectiles.some((p: any) => p.bomb && !p.bomb.turned && p.y < 2.8 && Math.hypot(p.x - me.kart.x, p.z - me.kart.z) < 5);
      const fire = near && !done;
      done ||= near;
      return { throttle: false, brake: false, steer: 0, handbrake: false, boost: false, jump: false, fire };
    });
  });
  await over(page);
  await page.evaluate(() => kartDev.script(null));
  expect(await page.evaluate(() => [...(window as any).turned])).toHaveLength(1);
  expect(count((await told(page)).heard, 'strike_boom')).toBe(8);

  // The shield, right under a bomb.
  s = await call(page, -30, 31);
  await page.evaluate(([x, z]) => { kartDev.place(x, z, Math.PI / 2); kartDev.equip('shield'); (window as any).low = 1e9; }, [s.x + 2.5, s.z]);
  await page.waitForTimeout(700);
  const { hp } = (await world(page)).me;
  await page.keyboard.press('Space', { delay: 60 });
  await over(page);
  expect((await world(page)).me).toMatchObject({ hp, alive: true });

  // In the air, over the last mark, where the blast is well above the ground.
  s = await call(page, -30, 31);
  const at = await page.evaluate(([x, z]) => new Promise<{ y: number; tick: number }>((done) => {
    const look = () => {
      const { me, tick, strikes } = kartDev.combat();
      if (!me.alive || !strikes.length) { done({ y: me.kart.y, tick }); return; }
      kartDev.place(x, z, Math.PI / 2, 5);
      requestAnimationFrame(look);
    };
    look();
  }), [s.x - 17.5, s.z] as const);
  expect(at.y).toBeGreaterThan(3.5);
  expect(at.tick - s.at, 'not before the two seconds').toBeGreaterThanOrEqual(120);
  expect((await world(page)).me.alive).toBe(false);
});

test('the deck of the ship keeps a strike off whoever is below', async ({ page }) => {
  await start(page, 'bellshot-bay');
  const s = await call(page, -12, 0);
  await page.evaluate(() => kartDev.place(0, 0, 0, 0));
  await page.waitForTimeout(200);
  const { me } = await world(page);
  expect(me.kart.y).toBeLessThan(1);
  await over(page);
  expect(Math.abs(s.x)).toBeLessThan(6);
  expect((await world(page)).me).toMatchObject({ hp: 100, alive: true });
  expect((await told(page)).said).not.toContain('Airstrike!');
});

test('both can be picked by name in the practice panel, and eight blasts stay within the mix', async ({ page }) => {
  await start(page);
  for (const [name, id] of [['Control Uday, Control', 'controlUday'], ['Airstrike', 'airstrike']]) {
    await page.getByRole('button', { name: new RegExp(`${name}$`) }).click();
    await expect.poll(async () => (await world(page)).me.weapon).toBe(id);
  }
  // Before the limiter, as the mixer sends it, and what one rocket blast makes of the same meter.
  await page.keyboard.press('KeyW');
  await page.waitForFunction(() => kartDev.audio.stats().context === 'running' && !kartDev.audio.stats().making && kartDev.audio.stats().made > 0);
  await page.evaluate(() => {
    const w = window as any, { context, buses } = kartDev.audio, meter = new AnalyserNode(context, { fftSize: 2048 }), wave = new Float32Array(2048);
    buses.master.connect(meter);
    w.peaks = [];
    const look = () => { meter.getFloatTimeDomainData(wave); let [peak, sum] = [0, 0]; for (const v of wave) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } w.peaks.push({ t: performance.now(), peak, rms: Math.sqrt(sum / wave.length) }); requestAnimationFrame(look); };
    look();
  });
  const loud = async (ms: number) => { await page.evaluate(() => { (window as any).peaks.length = 0; }); await page.waitForTimeout(ms); return page.evaluate(() => { const p = (window as any).peaks as { peak: number; rms: number }[], top = p.map((o) => o.peak).sort((a, b) => b - a); return { peak: top[0], over: p.filter((o) => o.peak > 0.708).length / p.length, rms: Math.sqrt(p.reduce((n, o) => n + o.rms ** 2, 0) / p.length) }; }); };
  const show = (what: string, o: { peak: number; over: number; rms: number }) => console.log(`${what}: peak ${(20 * Math.log10(o.peak)).toFixed(1)} dB, mean ${(20 * Math.log10(o.rms)).toFixed(1)} dB, limiter in use ${(o.over * 100).toFixed(0)}% of the time`);
  await page.evaluate(() => kartDev.audio.effect('strike_boom', { x: kartDev.state().x, z: kartDev.state().z }));
  const one = await loud(700);
  const s = await call(page, -30, 31);
  await page.evaluate(([x, z]) => kartDev.place(x, z + 8, Math.PI / 2), [s.x, s.z]);
  await page.waitForFunction((t) => kartDev.combat().tick >= t, s.at + 132);
  const run = await loud(1800);
  show('one blast', one);
  show('eight blasts and the jet', run);
  expect(run.peak).toBeGreaterThan(0.05);
  expect(run.over).toBeLessThan(0.35);
  await over(page);
  // Effects off: silence, but the line would still be spoken.
  await page.evaluate(() => kartDev.audio.settings.change((o: any) => { o.muted.effects = true; o.muted.engine = true; }));
  await call(page, -30, 31);
  await page.waitForTimeout(2300);
  const quiet = await loud(1000);
  expect(quiet.peak).toBeLessThan(0.01);
  expect(count((await told(page)).heard, 'voice strike')).toBe(2);
});
