// Run a dev server from the repository root, for example `npx vite --port 5194`, then: KART_URL=http://localhost:5194 node phase-3d2/render.mjs [models|uday|aim|strike|levels|misc|clip|measure ...]
// Everything here is drawn from tests/trickFixture.ts, not from live play, and says so in the picture.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = process.env.OUT ?? 'phase-3d2/implemented', URL = process.env.KART_URL ?? 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });
const wide = { width: 1280, height: 720 };
const at = (shot, label, times) => times.map((t) => ({ ...shot, at: t, label: `${label}, ${t} s` }));
const SHEETS = {
  models: [3, 640, 360, ['uday', 'radio'].flatMap((scene) => [{ scene, eye: [-3.4, 2, 1.2], label: `${scene}, equipped` }, { scene, eye: [2.6, 1.8, 2.8], label: `${scene}, from the front` }, { scene, label: `${scene}, in play` }]).map((s) => ({ at: .5, ...s }))],
  uday: [3, 640, 360, [...at({ scene: 'hitThem' }, 'You hit a rival', [-.2, -.08, .05, .3, 1.5, 3.2]), ...at({ scene: 'hitMe' }, 'You are hit', [.08, .8, 1.8, 2, 2.4, 3.6])]],
  aim: [2, 960, 540, [...at({ scene: 'aim' }, 'Aiming', [.12, .5, 2.5]), ...at({ scene: 'aimBay' }, 'Aiming over the ship', [1.6])]],
  jet: [3, 640, 360, [...at({ scene: 'strikeFar', eye: [-14, 3, 9], look: 2 }, 'Jet', [1.6, 2, 2.4, 2.9, 3.6]), { scene: 'strikeFar', eye: [-2, 30, -14], look: 2, at: 2.7, label: 'Jet from above' }].map((s) => ({ ...s, hideHud: true }))],
  strike: [3, 640, 360, [...at({ scene: 'strikeMe' }, 'In the lane', [.3, 1.4, 2.1, 2.45, 2.8, 3.2]), ...at({ scene: 'strikeFar' }, 'Your strike', [.4, 1.7, 2.5, 3, 3.8, 4.1])]],
  levels: [2, 960, 540, [...at({ scene: 'strikeDeck' }, 'Along the deck', [1.2, 2.6]), ...at({ scene: 'strikeUnder' }, 'Across the ship', [1.2, 2.6]), ...at({ scene: 'strikeAcross' }, 'Over containers', [1.2]), ...at({ scene: 'batted' }, 'Batted away', [3])]],
};
const every = [...Object.keys(SHEETS), 'misc', 'clip', 'measure'], jobs = process.argv.length > 2 ? process.argv.slice(2) : every;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (viewport, reducedMotion = 'no-preference') => {
  const page = await browser.newPage({ viewport, reducedMotion });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${URL}/phase-3d2/preview.html?capture`);
  await page.waitForFunction(() => window.tricks, null, { timeout: 60000 }).catch(() => { throw new Error(errors.join('\n') || 'The preview did not start'); });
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
    await page.evaluate((shot) => window.tricks.still(shot), s);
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
    await sheet('reduced-motion', 2, 960, 540, await all(calm, [{ scene: 'hitMe', at: .8, label: 'Reduced motion' }, { scene: 'aim', at: 1, label: 'Reduced motion' }, { scene: 'strikeMe', at: 1.4, label: 'Reduced motion' }, { scene: 'strikeFar', at: 2.6, label: 'Reduced motion' }]));
    await calm.close();
    const small = await open({ width: 390, height: 844 });
    await sheet('narrow', 4, 390, 844, await all(small, [{ scene: 'hitMe', at: .8 }, { scene: 'aim', at: 1 }, { scene: 'aimBay', at: 1 }, { scene: 'strikeMe', at: 1.4 }].map((s) => ({ ...s, label: 'Narrow' }))));
    await small.close();
  }
  if (jobs.includes('clip')) {
    const page = await open({ width: 960, height: 540 }), dir = mkdtempSync(join(tmpdir(), 'tricks-'));
    let n = 0;
    for (const shot of [
      { scene: 'hitThem', label: 'You hit a rival' }, { scene: 'hitMe', label: 'You are hit: reversed, with fake crates' }, { scene: 'aim', label: 'Aiming from above' }, { scene: 'strikeFar', label: 'Your strike' }, { scene: 'strikeMe', label: 'In the lane' }, { scene: 'strikeDeck', label: 'Along the deck' }, { scene: 'batted', label: 'Batted away' },
    ]) for (let first = true, more = true; more; first = false) {
      more = await page.evaluate(([shot, first]) => window.tricks.roll(shot, 2, first), [shot, first]);
      await page.screenshot({ path: join(dir, `${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 });
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', `${OUT}/uday-airstrike-fixture.mp4`]);
    rmSync(dir, { recursive: true });
    console.log('clip', n, 'pictures', Math.round(readFileSync(`${OUT}/uday-airstrike-fixture.mp4`).length / 1024), 'kB');
  }
  if (jobs.includes('measure')) {
    const page = await open({ width: 1920, height: 1080 });
    console.log('measure', JSON.stringify(await page.evaluate(() => window.tricks.measure())));
  }
  if (errors.length) throw new Error([...new Set(errors)].join('\n').slice(0, 4000));
} finally {
  await browser.close();
}
