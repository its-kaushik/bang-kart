// With npm run dev running, invoke from the repository root with node phase-2c3/render.mjs
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 2920 } });
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
    else console.log(msg.text());
  });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto((process.env.KART_URL ?? 'http://127.0.0.1:5173') + '/phase-2c3/review.html?capture');
  for (const view of ['front','rear','straight','side','focus-front','focus-rear','all-front','all-rear']) {
    const clip = await page.evaluate(view => window.renderSheet(view), view);
    await page.screenshot({ path: 'phase-2c3/implemented/' + view + '.png', clip });
  }
  await page.evaluate(() => window.drive());
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
}
