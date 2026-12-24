// Run a dev server from the repository root, then: KART_URL=http://127.0.0.1:5173 node phase-2c4/render.mjs [sheet ...]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
mkdirSync('phase-2c4/implemented', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1980, height: 3700 } });
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto((process.env.KART_URL ?? 'http://127.0.0.1:5173') + '/phase-2c4/review.html?capture');
  await page.waitForFunction(() => window.SHEETS, null, { timeout: 30000 }).catch(e => { throw new Error([e.message, ...errors].join('\n')); });
  const sheets = process.argv.slice(2);
  for (const id of sheets.length ? sheets.filter(s => s !== 'measure') : await page.evaluate(() => window.SHEETS)) {
    const clip = await page.evaluate(id => window.renderSheet(id), id);
    await page.screenshot({ path: `phase-2c4/implemented/${id}.png`, clip });
    console.log(id, clip.width, clip.height);
  }
  if (!sheets.length || sheets.includes('measure')) console.log(JSON.stringify(await page.evaluate(() => window.measure()), null, 1));
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
}
