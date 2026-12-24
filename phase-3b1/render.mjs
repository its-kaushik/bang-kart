// Run a dev server from the repository root, for example `npx vite --port 5175`, then: KART_URL=http://localhost:5175 node phase-3b1/render.mjs [stills|clip|measure ...]
// Everything here is drawn from tests/boostFixture.ts, not from live play.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = 'phase-3b1/implemented', URL = process.env.KART_URL ?? 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });
const jobs = process.argv.length > 2 ? process.argv.slice(2) : ['stills', 'clip', 'measure'];
const NAMES = { none: 'Stock', afterburner: 'Afterburner', 'live-wire': 'Live Wire', starfall: 'Starfall', 'pixel-rush': 'Pixel Rush', 'ink-splash': 'Ink Splash', 'quack-attack': 'Quack Attack' };
const trails = Object.keys(NAMES);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (viewport, reducedMotion = 'no-preference') => {
  const page = await browser.newPage({ viewport, reducedMotion });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${URL}/phase-3b1/preview.html?capture`);
  await page.waitForFunction(() => window.boost);
  return page;
};
/** Lays screenshots out on one sheet. */
async function sheet(name, cols, w, h, tiles) {
  const page = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(tiles.length / cols) * h } });
  await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)">${tiles.map((t) => `<img width=${w} height=${h} src="data:image/jpeg;base64,${t.toString('base64')}">`).join('')}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 85 });
  await page.close();
  console.log(name);
}
const still = async (page, shot) => {
  const info = await page.evaluate((s) => window.boost.still(s), shot);
  console.log(' ', shot.label, JSON.stringify(info));
  return page.screenshot({ type: 'jpeg', quality: 92 });
};
const all = async (page, shots) => { const out = []; for (const s of shots) out.push(await still(page, s)); return out; };
const wide = { width: 1280, height: 720 };
try {
  if (jobs.includes('stills')) {
    const page = await open(wide);
    await sheet('trails-play', 2, 960, 540, await all(page, trails.map((trail) => ({ trail, label: NAMES[trail] }))));
    await sheet('meter-states', 3, 640, 360, await all(page, [
      { at: .8, label: 'Cruising, full tank' }, { at: 1.12, label: 'Just started' }, { at: 2.2, label: 'Burning' },
      { at: 5.9, label: 'Nearly dry' }, { at: 6.8, label: 'Dry, key still held' }, { at: 9.3, label: 'Refilling' }]));
    await sheet('rivals', 2, 960, 540, await all(page, trails.map((trail) => ({ rival: { trail, ahead: 7, side: -2.4 }, label: `Rival ahead: ${NAMES[trail]}` }))));
    await sheet('rivals-close', 2, 960, 540, await all(page, trails.map((trail) => ({ rival: { trail, ahead: 1.5, side: 2.3 }, label: `Rival alongside: ${NAMES[trail]}` }))));
    await sheet('stock-bodies', 3, 640, 360, await all(page, ['apex', 'viper', 'ruckus', 'phantom', 'checkout', 'bunker'].map((body) => ({ body, label: `Stock jets: ${body}` }))));
    await page.close();
    const still2 = await open(wide, 'reduce');
    await sheet('reduced-motion', 2, 960, 540, await all(still2, [{ at: .8, trail: 'afterburner', label: 'Reduced motion, cruising' }, { at: 1.12, trail: 'afterburner', label: 'Reduced motion, just started' },
      { trail: 'afterburner', label: 'Reduced motion, Afterburner' }, { trail: 'live-wire', label: 'Reduced motion, Live Wire' }]));
    await still2.close();
    const small = await open({ width: 390, height: 844 });
    await sheet('narrow', 2, 390, 844, await all(small, [{ label: 'Narrow' }, { at: 6.8, label: 'Narrow, dry' }]));
    await small.close();
  }
  if (jobs.includes('clip')) {
    const page = await open({ width: 960, height: 540 });
    const dir = mkdtempSync(join(tmpdir(), 'boost-'));
    let n = 0;
    for (const trail of ['none', 'starfall']) for (let first = true, more = true; more; first = false) {
      more = await page.evaluate(([trail, first]) => window.boost.roll({ trail }, 2, first), [trail, first]);
      await page.screenshot({ path: join(dir, `${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 });
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', `${OUT}/boost-fixture.mp4`]);
    rmSync(dir, { recursive: true });
    console.log('clip', n, 'pictures', Math.round(readFileSync(`${OUT}/boost-fixture.mp4`).length / 1024), 'kB');
  }
  if (jobs.includes('measure')) {
    const page = await open({ width: 1920, height: 1080 });
    console.log('measure', JSON.stringify(await page.evaluate(() => window.boost.measure())));
  }
  if (errors.length) throw new Error([...new Set(errors)].join('\n').slice(0, 4000));
} finally {
  await browser.close();
}
