// Start a dev server from the repository root (npm run dev), then: KART_URL=http://127.0.0.1:5173 node phase-2c5/render.mjs [sheet ...]
// `measure` prints draw calls and timings, so run it alone. `memory` prints resource counts. Sheets can be split over several runs at once.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = process.env.OUT ?? 'phase-2c5/implemented';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1980, height: 1800 } });
  const errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto((process.env.KART_URL ?? 'http://127.0.0.1:5173') + '/phase-2c5/preview.html?capture');
  await page.waitForFunction(() => window.flair, null, { timeout: 40000 }).catch((e) => { throw new Error([e.message, ...errors].join('\n')); });
  const named = process.argv.slice(2);
  const sheets = named.length ? named.filter((s) => !['measure', 'memory'].includes(s)) : await page.evaluate(() => window.flair.SHEETS);
  for (const id of sheets) {
    const { width, height } = await page.evaluate((id) => window.flair.drawSheet(id), id);
    // JPEG keeps the whole set small enough to commit.
    await page.locator('#sheet').screenshot({ path: `${OUT}/${id}.jpg`, type: 'jpeg', quality: 84 });
    console.log(id, width, height);
  }
  for (const job of ['measure', 'memory']) if (named.includes(job)) console.log(job, JSON.stringify(await page.evaluate((job) => window.flair[job](), job)));
  if (errors.length) throw new Error([...new Set(errors)].join('\n').slice(0, 5000));
} finally {
  await browser.close();
}
