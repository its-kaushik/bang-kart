// Uses the interactive preview the way a person would. Start a dev server, then: KART_URL=http://127.0.0.1:5173 node phase-2c5/check.mjs
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  // Hears what the page sends to the speakers.
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    window.playing = 0;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode) {
        window.ear ??= new AnalyserNode(this.context, { fftSize: 2048 });
        connect.call(this, window.ear);
      }
      return connect.call(this, to, ...rest);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { window.playing++; this.addEventListener('ended', () => window.playing--); return start.apply(this, a); };
  });
  await page.goto((process.env.KART_URL ?? 'http://127.0.0.1:5173') + '/phase-2c5/preview.html');
  await page.waitForFunction(() => window.flair, null, { timeout: 40000 });
  const stats = () => page.evaluate(() => window.flair.kit.stats());
  const peak = () => page.evaluate(async () => {
    let top = 0;
    const wave = new Float32Array(2048);
    for (let i = 0; i < 40; i++) {
      window.ear?.getFloatTimeDomainData(wave);
      top = wave.reduce((a, v) => Math.max(a, Math.abs(v)), top);
      await new Promise((r) => setTimeout(r, 20));
    }
    return top;
  });
  await page.check('#sound');
  for (const id of await page.evaluate(() => window.flair.ids)) {
    await page.click(`[data-id="${id}"]`);
    await page.waitForFunction(() => { const s = window.flair.kit.stats(); return s.motes > 0 || s.shows > 0; });
    const level = await peak();
    assert.ok(level > .01 && level < 1, `${id} sound level ${level}`);
    console.log(id, 'seen and heard, peak', level.toFixed(2));
    if (process.env.SHOT === id) await page.screenshot({ path: process.env.SHOT_TO });
  }
  for (const [select, value] of [['driver', 'goldfish'], ['body', 'bunker'], ['headgear', 'crooked-crown'], ['wheels', 'lava-flow'], ['paint', 'galaxy'], ['camera', 'orbit']]) await page.selectOption('#' + select, value);
  // Rapid switching, then everything at once.
  for (let i = 0; i < 60; i++) await page.evaluate((i) => document.querySelectorAll('[data-id]')[(i * 5) % 12].click(), i);
  await page.click('#stress');
  await page.waitForTimeout(400);
  assert.ok((await stats()).shows >= 8);
  await page.check('#calm');
  await page.waitForTimeout(300);
  await page.click('#clear');
  await page.waitForTimeout(600);
  const { shows, motes, trails, lent } = await stats();
  assert.deepEqual({ shows, motes, trails, lent }, { shows: 0, motes: 0, trails: 0, lent: 0 });
  // One-shots may ring out. Loops must have stopped.
  await page.waitForTimeout(1900);
  assert.equal(await page.evaluate(() => window.playing), 0);
  await page.evaluate(() => { document.querySelector('[data-id="live-wire"]').click(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => window.flair.kit.dispose());
  await page.waitForTimeout(200);
  assert.deepEqual(errors, []);
  console.log('Preview passed: 12 effects, switching, eight at once, reduced motion, clear and dispose. No console errors.');
} finally {
  await browser.close();
}
