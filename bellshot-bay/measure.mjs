// Uncapped frame time in both maps, same view size: node bellshot-bay/measure.mjs
import { chromium } from '@playwright/test';
const url = process.env.KART_URL ?? 'http://localhost:5174';
const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const views = [['depot-07', -40, 34, Math.PI / 2], ['bellshot-bay', 0, -24, 0], ['bellshot-bay', 0, 52, Math.PI / 2], ['bellshot-bay', -75.6, -12.6, 1.16]];
for (const [map, x, z, yaw] of views) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`${url}/?practice&map=${map}`);
  await page.waitForFunction(() => window.kartDev?.mode() === 'practice');
  await page.waitForTimeout(1500);
  const t = await page.evaluate(([x, z, yaw]) => new Promise((done) => {
    window.kartDev.place(x, z, yaw, 0);
    const all = [];
    let last = performance.now();
    const step = (now) => { all.push(now - last); last = now; if (all.length < 1500) requestAnimationFrame(step); else done(all.slice(200).sort((a, b) => a - b)); };
    requestAnimationFrame(step);
  }), [x, z, yaw]);
  const mean = t.reduce((a, b) => a + b) / t.length;
  console.log(map, [x, z].join(','), `mean ${mean.toFixed(2)} ms, 99th ${t[Math.floor(t.length * 0.99)].toFixed(2)} ms`);
  await page.close();
}
await browser.close();
