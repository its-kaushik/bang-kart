// Run a dev server from the repository root, for example `npx vite --port 5191`, then: KART_URL=http://localhost:5191 node phase-3d1/render.mjs [models|levels|throw|gold|arrow|parcel|pass|blast|misc|clip|measure ...]
// Everything here is drawn from tests/memeFixture.ts, not from live play, and says so in the picture.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = process.env.OUT ?? 'phase-3d1/implemented', URL = process.env.KART_URL ?? 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });
const wide = { width: 1280, height: 720 };
const at = (shot, label, times) => times.map((t) => ({ ...shot, at: t, label: `${label}, ${t} s` }));
const close = [-4.2, 2.1, 2.6];
const SHEETS = {
  models: [3, 640, 360, [
    { hold: 'chappal', eye: [-3.4, 2, 1.2], label: 'Chappal, equipped' }, { hold: 'chappal', eye: [2.6, 1.8, 2.8], label: 'Chappal, from the front' }, { hold: 'chappal', label: 'Chappal, in play' },
    { hold: 'parcel', eye: [-3.4, 2, 1.2], label: 'Parcel, equipped' }, { hold: 'parcel', eye: [2.6, 1.8, 2.8], label: 'Parcel, from the front' }, { hold: 'parcel', label: 'Parcel, in play' }].map((s) => ({ at: .5, ...s }))],
  levels: [3, 640, 360, [0, 1, 2, 3, 4, 5].map((level) => ({ throw: { level, end: level === 5 ? 'gold' : 'catch' }, at: .3, label: `Level ${level}` }))],
  'levels-side': [3, 640, 360, [0, 1, 2, 3, 4, 5].map((level) => ({ throw: { level, end: level === 5 ? 'gold' : 'catch' }, at: .25, eye: [7, 2.4, 6.5], hideHud: true, label: `Level ${level}, from the side` }))],
  throw: [3, 640, 360, [...at({ throw: {} }, 'Throw', [.08, .3, .53, .72, .85, .96]), ...at({ throw: { end: 'miss' } }, 'Missed', [1.04, 1.2, 1.5]), ...at({ throw: { level: 2, end: 'batted' } }, 'Batted', [.52, .65, .9])]],
  gold: [3, 640, 360, [...at({ throw: { level: 4 } }, 'Fifth catch', [.97, 1.2, 1.38, 1.5, 1.8, 2.2]), ...at({ throw: { level: 5, end: 'gold' } }, 'Golden throw', [.3, .55, .8])]],
  arrow: [2, 960, 540, [...at({ throw: { away: true, speed: 14 } }, 'Coming from out of view', [.7, .85]), ...at({ throw: { end: 'miss', fumbled: true } }, 'Pressed too early', [.75, .95])]],
  parcel: [3, 640, 360, [7.4, 5.2, 3.6, 2, 1.1, .3].flatMap((left) => [{ carry: { left: left + 1, time: 99 }, at: 1, label: `Yours, ${left} s left` }]).concat([7.4, 2, .3].map((left) => ({ carry: { left: left + 1, carrier: 2 }, at: 1, label: `A rival's, ${left} s left` })))],
  pass: [3, 640, 360, [...at({ stick: true }, 'Sticks', [.05, .25, .45]), ...at({ pass: { to: 2 } }, 'You pass it', [.08, .2, .34]), ...at({ pass: { to: 1, left: 7 } }, 'You are given it', [.1, .3, .7])]],
  blast: [3, 640, 360, [...at({ carry: { left: 1.5, time: 3, carrier: 2 } }, 'A rival\'s blast at 1.5 s', [1.52, 1.6, 1.72, 1.9, 2.2, 2.6]), ...at({ carry: { left: 1.5, time: 3 } }, 'Your own blast at 1.5 s', [1.53, 1.7, 2.1])]],
  bodies: [3, 640, 360, ['apex', 'viper', 'ruckus', 'phantom', 'checkout', 'bunker'].flatMap((body) => [{ body, carry: { left: 3, time: 99 }, at: 1.2, hideHud: true, label: `${body}, 1.8 s left` }]).concat(['viper', 'bunker', 'checkout'].map((body) => ({ body, hold: 'chappal', eye: close, at: .4, hideHud: true, label: `${body}, chappal` })))],
};
const every = [...Object.keys(SHEETS), 'misc', 'clip', 'measure'], jobs = process.argv.length > 2 ? process.argv.slice(2) : every;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (viewport, reducedMotion = 'no-preference') => {
  const page = await browser.newPage({ viewport, reducedMotion });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${URL}/phase-3d1/preview.html?capture`);
  await page.waitForFunction(() => window.meme, null, { timeout: 60000 }).catch(() => { throw new Error(errors.join('\n') || 'The preview did not start'); });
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
    await page.evaluate((shot) => window.meme.still(shot), s);
    // Lets the short CSS moves of the HUD finish.
    await page.waitForTimeout(320);
    out.push(await page.screenshot({ type: 'jpeg', quality: 92 }));
  }
  return out;
};
try {
  if (jobs.some((j) => j in SHEETS)) {
    const page = await open(wide);
    for (const [name, [cols, w, h, shots]] of Object.entries(SHEETS)) if (jobs.includes(name)) await sheet(name, cols, w, h, await all(page, shots));
    await page.close();
  }
  if (jobs.includes('misc')) {
    const calm = await open(wide, 'reduce');
    await sheet('reduced-motion', 2, 960, 540, await all(calm, [{ throw: { level: 3 }, at: .3, label: 'Reduced motion, throw' }, { throw: { level: 4 }, at: 1.5, label: 'Reduced motion, gold' }, { carry: { left: 1.3 }, at: 1, label: 'Reduced motion, last second' }, { carry: { left: 1, carrier: 2 }, at: 1.15, label: 'Reduced motion, blast' }]));
    await calm.close();
    const small = await open({ width: 390, height: 844 });
    await sheet('narrow', 4, 390, 844, await all(small, [{ throw: {}, at: .85, label: 'Narrow' }, { throw: { level: 4 }, at: 1.5, label: 'Narrow' }, { pass: { to: 1, left: 7 }, at: .5, label: 'Narrow' }, { carry: { left: 1.6 }, at: 1, label: 'Narrow' }]));
    await small.close();
  }
  if (jobs.includes('clip')) {
    const page = await open({ width: 960, height: 540 }), dir = mkdtempSync(join(tmpdir(), 'meme-'));
    let n = 0;
    for (const shot of [
      { throw: {}, label: 'Throw, hit, catch' }, { throw: { level: 4 }, label: 'The fifth catch turns it to gold' }, { throw: { level: 5, end: 'gold' }, label: 'Golden throw' }, { throw: { end: 'miss' }, label: 'Missed: hit by your own slipper' }, { throw: { level: 2, end: 'batted' }, label: 'Sent off by a bat' },
      { stick: true, label: 'Parcel sticks to a rival' }, { pass: { to: 1, left: 5 }, label: 'You are given it' }, { pass: { to: 2, left: 3 }, label: 'You pass it on' }, { carry: { left: 2.6, carrier: 2 }, label: 'Final seconds and blast, a rival\'s' }, { carry: { left: 1.6 }, label: 'Final second and blast, yours' },
    ]) for (let first = true, more = true; more; first = false) {
      more = await page.evaluate(([shot, first]) => window.meme.roll(shot, 2, first), [shot, first]);
      await page.screenshot({ path: join(dir, `${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 });
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', `${OUT}/chappal-parcel-fixture.mp4`]);
    rmSync(dir, { recursive: true });
    console.log('clip', n, 'pictures', Math.round(readFileSync(`${OUT}/chappal-parcel-fixture.mp4`).length / 1024), 'kB');
  }
  if (jobs.includes('measure')) {
    const page = await open({ width: 1920, height: 1080 });
    console.log('measure', JSON.stringify(await page.evaluate(() => window.meme.measure())));
  }
  if (errors.length) throw new Error([...new Set(errors)].join('\n').slice(0, 4000));
} finally {
  await browser.close();
}
