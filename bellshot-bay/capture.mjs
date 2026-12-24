// Pictures of Bellshot Bay in the real game: node bellshot-bay/capture.mjs [folder] [names...]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [out = 'bellshot-bay/captures', ...only] = process.argv.slice(2);
const url = process.env.KART_URL ?? 'http://localhost:5174';
mkdirSync(out, { recursive: true });
const TOP = 5.88;
const E = Math.PI / 2;
const kart = (x, z, yaw, y = 0, equip = null) => ({ x, z, yaw, y, equip });
const shots = {
  '01-start': { ...kart(-75.6, -12.6, 1.16) },
  '02-climb': { ...kart(-46, 0, E, 1.4), equip: 'rocket' },
  '03-crest': { ...kart(-17, 2, E, TOP) },
  '04-bell-crate': { ...kart(-8, 0, E, TOP), equip: 'bat' },
  '05-under-deck': { ...kart(0, -24, 0), equip: 'grenade' },
  '06-flank': { ...kart(-34, 16, E) },
  '07-open-beach': { ...kart(0, 52, E) },
  '08-deck-edge': { ...kart(2, 5, 0, TOP), equip: 'grenade' },
  '09-overview': { ...kart(0, 52, E), from: [-20, 125, 118], at: [0, 0, 8] },
  '10-ship': { ...kart(-8, 0, E, TOP), from: [-34, 15, 40], at: [2, 5, 0] },
  '11-opening': { ...kart(0, 14, Math.PI), from: [3, 3.2, 34], at: [0, 4, 0] },
  '12-plan': { ...kart(-75.6, -12.6, 1.16), from: [0, 175, 0.1], at: [0, 0, 0] },
};
const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${url}/?practice&map=bellshot-bay`);
await page.waitForFunction(() => window.kartDev?.mode() === 'practice', null, { timeout: 30000 });
await page.waitForTimeout(1500);
for (const [name, s] of Object.entries(shots)) {
  if (only.length && !only.some((n) => name.includes(n))) continue;
  await page.evaluate((s) => {
    const d = window.kartDev;
    d.equip(s.equip);
    d.place(s.x, s.z, s.yaw, s.y);
    d.look(s.from ?? null, s.at);
  }, s);
  await page.waitForTimeout(650);
  await page.screenshot({ path: `${out}/${name}.jpg`, quality: 88, type: 'jpeg' });
}
console.log(await page.evaluate(() => JSON.stringify([window.kartDev.map(), window.kartDev.info()])));
console.log(errors.length ? errors.slice(0, 5).join('\n') : 'no console errors');
await browser.close();
