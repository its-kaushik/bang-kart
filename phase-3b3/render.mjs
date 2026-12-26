// Run a dev server from the repository root, for example `npx vite --port 5175`, then: KART_URL=http://localhost:5175 node phase-3b3/render.mjs [rams|bodies|rivals|trails|heat|heat-bodies|hud|misc|clip|measure ...]
// Everything here is drawn from tests/ramFixture.ts, not from live play, and says so in the picture.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = process.env.OUT ?? 'phase-3b3/implemented', URL = process.env.KART_URL ?? 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });
const every = ['rams', 'bodies', 'rivals', 'trails', 'heat', 'heat-bodies', 'hud', 'misc', 'clip', 'measure'];
const jobs = process.argv.length > 2 ? process.argv.slice(2) : every;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (viewport, reducedMotion = 'no-preference') => {
  const page = await browser.newPage({ viewport, reducedMotion });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${URL}/phase-3b3/preview.html?capture`);
  await page.waitForFunction(() => window.ram);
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
    console.log(' ', s.label, JSON.stringify(await page.evaluate((shot) => window.ram.still(shot), s)));
    // Lets the short CSS moves of the HUD finish.
    await page.waitForTimeout(s.wait ?? 320);
    out.push(await page.screenshot({ type: 'jpeg', quality: 92 }));
  }
  return out;
};
const wide = { width: 1280, height: 720 };
const BODIES = ['apex', 'viper', 'ruckus', 'phantom', 'checkout', 'bunker'];
const TRAILS = ['afterburner', 'live-wire', 'starfall', 'pixel-rush', 'ink-splash', 'quack-attack'];
const times = (shot, label, ats) => ats.map((at) => ({ ...shot, at, label: `${label}, ${at} s after` }));
try {
  if (jobs.some((j) => !['clip', 'measure'].includes(j))) {
    const page = await open(wide);
    if (jobs.includes('rams')) await sheet('rams', 3, 640, 360, await all(page, [
      ...times({ ram: 'bump' }, 'Ordinary bump', [.05, .13, .3]), ...times({ ram: 'side' }, 'Boosted ram', [.05, .13, .3]),
      ...times({ ram: 'mutual', trail: 'live-wire' }, 'Both boosting', [.05, .13, .3]), ...times({ ram: 'over' }, 'Overboost ram', [.05, .13, .3])]));
    if (jobs.includes('bodies')) await sheet('ram-bodies', 3, 640, 360, await all(page, BODIES.map((rivalBody) => ({ ram: 'side', rivalBody, at: .12, eye: [4.5, 2.2, -5], hideHud: true, label: `${rivalBody} is hit, 0.12 s after` }))));
    if (jobs.includes('rivals')) await sheet('rivals', 2, 960, 540, await all(page, [
      { ram: 'side', asTarget: true, at: .08, label: 'You are hit' }, { ram: 'mutual', watch: 14, at: .08, label: 'Two rivals, 14 m away' }, { ram: 'over', watch: 26, at: .08, label: 'Two rivals, 26 m away' }, { ram: 'over', watch: 14, at: -.1, label: 'A rival in overboost, 14 m away' }]));
    if (jobs.includes('trails')) await sheet('heat-trails', 3, 640, 360, await all(page, TRAILS.map((trail) => ({ heat: true, trail, at: 1.7, hideHud: true, label: `${trail}, 85% heat` }))));
    if (jobs.includes('heat')) await sheet('heat', 3, 640, 360, await all(page, [
      ...[.4, 1.1, 1.8].map((at) => ({ heat: true, at, label: `Overboost, ${Math.round(at * 50)}% heat` })), ...[2.05, 2.4, 3.6].map((at) => ({ heat: true, at, label: `Overheated, ${(at - 2).toFixed(2)} s in` })),
      { heat: true, at: 4.6, presses: [4.5], label: 'E pressed while locked' }, { heat: true, at: 7.1, label: 'Boost ready' }, { heat: true, at: 1.5, release: 1.3, label: 'Let go in time' }]));
    if (jobs.includes('heat-bodies')) for (const [name, at] of [['overboost', 1.8], ['overheat', 2.05], ['steam', 2.4]]) await sheet(`bodies-${name}`, 3, 640, 360, await all(page, BODIES.map((body) => ({ heat: true, body, at, eye: [-3.6, 1.9, -2.9], hideHud: true, label: `${body}, ${name}` }))));
    if (jobs.includes('hud')) await sheet('rewards', 2, 960, 540, await all(page, [
      { rewards: [{ at: .9, reason: 'ko', share: .3 }], fuel: .8, at: 1, label: '+30 KO' }, { rewards: [{ at: .7, reason: 'ko', share: .3 }, { at: .9, reason: 'deflect', share: .2 }], fuel: .7, at: 1, label: 'Two rewards' },
      { rewards: [{ at: .4, reason: 'ram', share: .15 }, { at: .9, reason: 'ram', share: .06 }], fuel: 1, at: 1, label: 'Two rams, the second capped at 6' }, { hp: 20, quick: true, at: 1, label: 'Low health, faster fuel' }]));
    if (jobs.includes('misc')) {
      const calm = await open(wide, 'reduce');
      await sheet('reduced-motion', 2, 960, 540, await all(calm, [{ ram: 'side', at: .08, label: 'Reduced motion, ram' }, { heat: true, at: 1.7, label: 'Reduced motion, overboost' }, { heat: true, at: 2.3, label: 'Reduced motion, overheated' }, { rewards: [{ at: .9, reason: 'ko', share: .3 }], at: 1, label: 'Reduced motion, reward' }]));
      await calm.close();
      const small = await open({ width: 390, height: 844 });
      await sheet('narrow', 4, 390, 844, await all(small, [{ ram: 'side', at: .08, label: 'Narrow' }, { heat: true, at: 1.7, label: 'Narrow' }, { heat: true, at: 2.4, label: 'Narrow' }, { rewards: [{ at: .7, reason: 'ko', share: .3 }, { at: .9, reason: 'deflect', share: .2 }], at: 1, label: 'Narrow' }]));
      await small.close();
    }
    await page.close();
  }
  if (jobs.includes('clip')) {
    const page = await open({ width: 960, height: 540 });
    const dir = mkdtempSync(join(tmpdir(), 'ram-'));
    let n = 0;
    for (const shot of [{ ram: 'side', trail: 'afterburner', rewards: [{ at: .15, reason: 'ram', share: .15 }], label: 'Boosted ram' }, { ram: 'mutual', label: 'Both boosting' }, { heat: true, trail: 'starfall', presses: [4.5], label: 'Overheat' }]) for (let first = true, more = true; more; first = false) {
      more = await page.evaluate(([shot, first]) => window.ram.roll(shot, 2, first), [shot, first]);
      await page.screenshot({ path: join(dir, `${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 });
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', `${OUT}/ram-heat-fixture.mp4`]);
    rmSync(dir, { recursive: true });
    console.log('clip', n, 'pictures', Math.round(readFileSync(`${OUT}/ram-heat-fixture.mp4`).length / 1024), 'kB');
  }
  if (jobs.includes('measure')) {
    const page = await open({ width: 1920, height: 1080 });
    console.log('measure', JSON.stringify(await page.evaluate(() => window.ram.measure())));
  }
  if (errors.length) throw new Error([...new Set(errors)].join('\n').slice(0, 4000));
} finally {
  await browser.close();
}
