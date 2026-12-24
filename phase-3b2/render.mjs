// Run a dev server from the repository root, for example `npx vite --port 5175`, then: KART_URL=http://localhost:5175 node phase-3b2/render.mjs [tiers|bodies|release|pads|collect|misc|clip|measure ...]
// Everything here is drawn from tests/driftFixture.ts, not from live play, and says so in the picture.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = process.env.OUT ?? 'phase-3b2/implemented', URL = process.env.KART_URL ?? 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });
const jobs = process.argv.length > 2 ? process.argv.slice(2) : ['tiers', 'bodies', 'release', 'pads', 'collect', 'misc', 'clip', 'measure'];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (viewport, reducedMotion = 'no-preference') => {
  const page = await browser.newPage({ viewport, reducedMotion });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${URL}/phase-3b2/preview.html?capture`);
  await page.waitForFunction(() => window.drift);
  return page;
};
async function sheet(name, cols, w, h, tiles) {
  const page = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(tiles.length / cols) * h } });
  await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)">${tiles.map((t) => `<img width=${w} height=${h} src="data:image/jpeg;base64,${t.toString('base64')}">`).join('')}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 85 });
  await page.close();
  console.log(name);
}
const all = async (page, shots) => {
  const out = [];
  for (const s of shots) {
    console.log(' ', s.label, JSON.stringify(await page.evaluate((shot) => window.drift.still(shot), s)));
    // Lets the short CSS moves of the HUD finish.
    await page.waitForTimeout(320);
    out.push(await page.screenshot({ type: 'jpeg', quality: 92 }));
  }
  return out;
};
const wide = { width: 1280, height: 720 };
const BODIES = ['apex', 'viper', 'ruckus', 'phantom', 'checkout', 'bunker'];
try {
  if (jobs.some((j) => !['clip', 'measure'].includes(j))) {
    const page = await open(wide);
    if (jobs.includes('tiers')) await sheet('drift-tiers', 2, 960, 540, await all(page, [
      { at: .42, label: 'Drift begins' }, { at: 1, label: 'Tier 1, blue' }, { at: 1.7, label: 'Tier 2, orange' }, { at: 2.6, label: 'Tier 3, purple, maximum' }]));
    if (jobs.includes('bodies')) for (const [name, at] of [['blue', .95], ['orange', 1.6], ['purple', 2.5]]) await sheet(`bodies-${name}`, 3, 640, 360, await all(page, BODIES.map((body) => ({ body, at, label: `${body}, ${name}` }))));
    if (jobs.includes('release')) await sheet('release', 3, 640, 360, await all(page, [['blue', .9, 'none'], ['orange', 1.5, 'starfall'], ['purple', 2.1, 'afterburner']].flatMap(([name, release, trail]) =>
      [.08, .22, .42].map((after) => ({ release, at: release + after, trail, label: `${name} release, ${after} s after, trail: ${trail}` })))));
    if (jobs.includes('pads')) await sheet('pads', 2, 960, 540, await all(page, [
      { lane: { x: -17, charge: 1 }, label: 'Small and large pads, ready' }, { lane: { x: -17, charge: .45 }, label: 'Both depleted, 45% of the cooldown' },
      { lane: { x: -17, charge: 1 }, woke: .14, label: 'Both coming back, 0.14 s in' }, { lane: { x: -38, charge: 1 }, label: 'From 30 to 40 m, with a weapon crate' },
      { lane: { x: -30, charge: 1 }, hideHud: true, eye: { from: [-11.2, 2.4, 28], at: [-8, .3, 31] }, label: 'Small pad' }, { lane: { x: -30, charge: 1 }, hideHud: true, eye: { from: [-4.6, 3.2, 26], at: [2, 1.2, 31] }, label: 'Large pad' },
      { lane: { x: -30, charge: .6 }, hideHud: true, eye: { from: [-11.2, 2.4, 28], at: [-8, .3, 31] }, label: 'Small pad, 60% of the cooldown' }, { lane: { x: -30, charge: .3 }, hideHud: true, eye: { from: [-4.6, 3.2, 26], at: [2, 1.2, 31] }, label: 'Large pad, 30% of the cooldown' }]));
    if (jobs.includes('collect')) await sheet('collect', 2, 960, 540, await all(page, [
      { lane: { x: -6, charge: .02, speed: 16 }, taken: .12, gain: .2, fuel: .7, label: 'Small pad taken, 0.12 s after' }, { lane: { x: -3.6, charge: .05, speed: 16 }, taken: .3, gain: .07, fuel: 1, label: 'Small pad, nearly full tank, 0.3 s after' },
      { lane: { x: 4, charge: .01, speed: 16 }, taken: .12, gain: .6, fuel: 1, label: 'Large pad taken, 0.12 s after' }, { lane: { x: 7, charge: .03, speed: 16 }, taken: .3, gain: .6, fuel: 1, label: 'Large pad, 0.3 s after' }]));
    if (jobs.includes('misc')) {
      const crowd = [{ ahead: .35, side: 3, body: 'viper' }, { ahead: .75, side: 0, body: 'bunker' }, { ahead: .6, side: 5, body: 'phantom' }];
      await sheet('rivals', 2, 960, 540, await all(page, [{ at: 1, rivals: crowd, label: 'Four karts drifting at once' }, { at: 1.25, release: 1.21, rivals: crowd.map((r, i) => ({ ...r, trail: ['live-wire', 'starfall', 'pixel-rush'][i] })), label: 'Rivals let go ahead of you' }]));
      const calm = await open(wide, 'reduce');
      await sheet('reduced-motion', 2, 960, 540, await all(calm, [{ at: 1.7, label: 'Reduced motion, orange' }, { at: 2.12, label: 'Reduced motion, purple' }, { at: 2.3, release: 2.1, trail: 'afterburner', label: 'Reduced motion, release' }, { lane: { x: -17, charge: 1 }, label: 'Reduced motion, pads' }]));
      await calm.close();
      const small = await open({ width: 390, height: 844 });
      await sheet('narrow', 3, 390, 844, await all(small, [{ at: 2.12, label: 'Narrow' }, { at: 2.4, release: 2.1, label: 'Narrow, free' }, { lane: { x: 4, charge: .01, speed: 16 }, taken: .12, gain: .6, label: 'Narrow, pad' }]));
      await small.close();
    }
    await page.close();
  }
  if (jobs.includes('clip')) {
    const page = await open({ width: 960, height: 540 });
    const dir = mkdtempSync(join(tmpdir(), 'drift-'));
    let n = 0;
    for (const shot of [{ release: 2.2, trail: 'afterburner', label: 'Purple' }, { release: 1.5, trail: 'starfall', label: 'Orange' }]) for (let first = true, more = true; more; first = false) {
      more = await page.evaluate(([shot, first]) => window.drift.roll(shot, 2, first), [shot, first]);
      await page.screenshot({ path: join(dir, `${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 });
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', `${OUT}/drift-fixture.mp4`]);
    rmSync(dir, { recursive: true });
    console.log('clip', n, 'pictures', Math.round(readFileSync(`${OUT}/drift-fixture.mp4`).length / 1024), 'kB');
  }
  if (jobs.includes('measure')) {
    const page = await open({ width: 1920, height: 1080 });
    console.log('measure', JSON.stringify(await page.evaluate(() => window.drift.measure())));
  }
  if (errors.length) throw new Error([...new Set(errors)].join('\n').slice(0, 4000));
} finally {
  await browser.close();
}
