// Takes the menu's map pictures from the running game: node bellshot-bay/mapCards.mjs
import { chromium } from '@playwright/test';
const url = process.env.KART_URL ?? 'http://localhost:5174';
const views = {
  'depot-07': { from: [-34, 19, 44], at: [2, 0, 2] },
  'bellshot-bay': { from: [-33, 14, 40], at: [0, 5.5, 0] },
};
const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 300 }, deviceScaleFactor: 1 });
for (const [map, { from, at }] of Object.entries(views)) {
  await page.goto(`${url}/?practice&map=${map}&dummies=0`);
  await page.waitForFunction(() => window.kartDev?.mode() === 'practice');
  await page.addStyleTag({ content: 'body > :not(#view) { display: none !important; }' });
  await page.evaluate(([f, a]) => window.kartDev.look(f, a), [from, at]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `src/client/screens/maps/${map}.jpg`, type: 'jpeg', quality: 82 });
}
await browser.close();
