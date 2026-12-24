// Drives the real game. Start a server, then: KART_URL=http://127.0.0.1:5173 node phase-2c4/shoot.mjs [builds|matrix|ui|colours|edge|motion|effects ...]
// `measure` prints frame times and memory, only when named. Run it alone.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = 'phase-2c4/implemented/task-b';
mkdirSync(OUT, { recursive: true });
const jobs = process.argv.slice(2);
const want = (job) => !jobs.length || jobs.includes(job);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (viewport = { width: 1440, height: 810 }, options = {}) => {
  const page = await browser.newPage({ viewport, ...options });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto((process.env.KART_URL ?? 'http://127.0.0.1:5173') + '/?dummies=0');
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await page.evaluate(() => { document.querySelector('#hint-close')?.click(); });
  return page;
};
const slug = (name) => name.toLowerCase().replace(' ', '-');
export const rows = readFileSync('phase-2c4/QA.csv', 'utf8').trim().split('\n').slice(1).map((line) => {
  const [id, driver, body, headgear, wheels, paint] = line.split(',');
  return { id, driver: slug(driver), body: slug(body), headgear: slug(headgear), wheels: slug(wheels), paint: slug(paint) };
});
const enter = (page) => page.evaluate(() => { dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); document.querySelector('#menu-garage').click(); });
const choose = (page, look) => page.evaluate((look) => {
  for (const [slot, id] of Object.entries(look)) if (slot !== 'id') document.querySelector(`button[data-${slot}="${id}"]`).click();
}, look);
const settle = (page, ms = 500) => page.waitForTimeout(ms);
/** Pictures side by side with a label each, drawn in a blank page. */
const sheet = async (name, columns, cells, width, height) => {
  const page = await browser.newPage({ viewport: { width: columns * width, height: Math.ceil(cells.length / columns) * height } });
  await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${columns},${width}px);background:#12182d}
    figure{margin:0;position:relative;height:${height}px}img{width:${width}px;height:${height}px;object-fit:cover;display:block}
    figcaption{position:absolute;left:4px;top:4px;background:#12182de0;color:#fff;font:600 12px system-ui;padding:2px 6px;border-radius:5px}</style>${
    cells.map(({ png, label }) => `<figure><img src="data:image/jpeg;base64,${png.toString('base64')}"><figcaption>${label}</figcaption></figure>`).join('')}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.screenshot({ path: `${OUT}/${name}.${name.startsWith('matrix') ? 'jpg' : 'png'}`, ...(name.startsWith('matrix') ? { type: 'jpeg', quality: 82 } : {}) });
  await page.close();
};
const pair = async (page, look, x, z) => {
  await enter(page);
  await choose(page, look);
  await settle(page, 420);
  const front = await page.screenshot({ type: 'jpeg', quality: 90, clip: { x: 120, y: 80, width: 800, height: 640 } });
  await page.evaluate(() => document.querySelector('.g-try').click());
  await page.evaluate(([x, z]) => kartDev.place(x, z, 0), [x, z]);
  await settle(page, 120);
  const rear = await page.screenshot({ type: 'jpeg', quality: 90, clip: { x: 420, y: 185, width: 600, height: 480 } });
  return { front, rear };
};

try {
  if (want('builds')) {
    const page = await open();
    const fronts = [], rears = [];
    for (const look of rows.filter((r) => r.id[0] === 'R')) {
      const { front, rear } = await pair(page, look, 0, 30);
      const label = `${look.id} ${look.driver}, ${look.body}, ${look.headgear}, ${look.wheels}, ${look.paint}`;
      fronts.push({ png: front, label: 'Garage · ' + label });
      rears.push({ png: rear, label: 'Practice · ' + label });
    }
    await sheet('builds', 3, [...fronts.slice(0, 3), ...rears.slice(0, 3), ...fronts.slice(3), ...rears.slice(3)], 600, 480);
    await page.close();
  }
  if (want('matrix')) {
    const page = await open();
    const cells = [];
    for (const look of rows.filter((r) => r.id[0] === 'P')) {
      const { front, rear } = await pair(page, look, 0, 30);
      const label = `${look.id} ${look.headgear}, ${look.wheels}, ${look.paint}`;
      cells.push({ png: front, label }, { png: rear, label: look.id });
    }
    for (let i = 0; i < 4; i++) await sheet(`matrix-${i + 1}`, 6, cells.slice(i * 42, i * 42 + 42), 330, 264);
    await page.close();
  }
  if (want('ui')) {
    for (const [name, viewport] of [['', { width: 1440, height: 810 }], ['-narrow', { width: 390, height: 844 }]]) {
      const page = await open(viewport);
      await enter(page);
      await choose(page, { driver: 'frog', body: 'checkout', headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'galaxy' });
      await page.evaluate(() => document.querySelector('#g-tab-style').click());
      for (const sub of ['headgear', 'wheels', 'paint']) {
        await page.evaluate((s) => document.querySelector(`#g-sub-${s}`).click(), sub);
        await page.waitForFunction(() => !kartDev.garage().painting);
        await settle(page, 300);
        await page.screenshot({ path: `${OUT}/style-${sub}${name}.png` });
      }
      await choose(page, { body: 'viper', paint: 'neon-tokyo', primary: 'teal', secondary: 'yellow' });
      await page.waitForFunction(() => !kartDev.garage().painting);
      await page.evaluate(() => { document.querySelector('.g-scroll').scrollTop = 999; });
      await settle(page, 300);
      await page.screenshot({ path: `${OUT}/style-colours${name}.png` });
      await page.close();
    }
  }
  if (want('colours')) {
    const page = await open();
    const cells = [];
    await enter(page);
    for (const body of ['apex', 'viper', 'ruckus', 'phantom', 'checkout', 'bunker']) for (const [primary, secondary] of [['factory', 'factory'], ['blue', 'yellow'], ['white', 'red'], ['black', 'pink']]) {
      await choose(page, { body, paint: 'original', primary, secondary });
      await settle(page, 200);
      cells.push({ png: await page.screenshot({ type: 'jpeg', quality: 90, clip: { x: 120, y: 80, width: 800, height: 640 } }), label: `${body}, original, ${primary} + ${secondary}` });
    }
    await sheet('colours-original', 4, cells.splice(0), 480, 384);
    for (const paint of ['carbon-phantom', 'liquid-chrome', 'neon-tokyo', 'molten-core', 'galaxy', 'comic-chaos']) for (const [primary, secondary] of [['factory', 'factory'], ['green', 'orange'], ['white', 'red'], ['black', 'teal']]) {
      await choose(page, { body: 'viper', paint, primary, secondary });
      await settle(page, 200);
      cells.push({ png: await page.screenshot({ type: 'jpeg', quality: 90, clip: { x: 120, y: 80, width: 800, height: 640 } }), label: `${paint}, ${primary} + ${secondary}` });
    }
    await sheet('colours-finishes', 4, cells, 480, 384);
    await page.close();
  }
  const clip = { x: 120, y: 80, width: 800, height: 640 };
  if (want('edge')) {
    // The pairs the brief names, seen from four sides while their idle moves run.
    const page = await open();
    const cells = [];
    await enter(page);
    for (const [driver, headgear, body] of [['alien', 'turbo-prop', 'apex'], ['banana', 'turbo-prop', 'viper'], ['capybara', 'crooked-crown', 'ruckus'],
      ['goldfish', 'periscope', 'checkout'], ['frog', 'duck-pilot', 'bunker'], ['skull-rider', 'glitch-halo', 'phantom']]) {
      await choose(page, { driver, headgear, body });
      for (let side = 0; side < 4; side++) {
        await settle(page, 250);
        cells.push({ png: await page.screenshot({ type: 'jpeg', quality: 90, clip }), label: `${driver}, ${headgear}, ${body}` });
        await page.evaluate(() => document.querySelector('#g-stage').focus());
        for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowRight'); await settle(page, 190); }
      }
    }
    await sheet('edge', 4, cells, 480, 384);
    await page.close();
  }
  if (want('motion')) {
    const page = await open();
    const cells = [];
    await enter(page);
    for (const paint of ['carbon-phantom', 'liquid-chrome', 'neon-tokyo', 'molten-core', 'galaxy', 'comic-chaos']) {
      await choose(page, { body: 'viper', paint });
      for (let i = 0; i < 4; i++) {
        await settle(page, 700);
        cells.push({ png: await page.screenshot({ type: 'jpeg', quality: 90, clip }), label: `${paint}, frame ${i + 1}` });
      }
    }
    await sheet('motion', 4, cells, 480, 384);
    await page.close();
  }
  if (want('effects')) {
    const page = await open();
    const cells = [];
    const view = { x: 360, y: 150, width: 720, height: 576 };
    for (const look of rows.slice(0, 6)) {
      await enter(page);
      await choose(page, look);
      await page.evaluate(() => { document.querySelector('.g-try').click(); kartDev.place(0, 30, 0); });
      const shot = async (label) => cells.push({ png: await page.screenshot({ type: 'jpeg', quality: 90, clip: view }), label: `${look.id} ${label}` });
      await page.waitForFunction(() => kartDev.combat().me.protection === 0);
      await page.evaluate(() => kartDev.equip('machineGun'));
      await settle(page, 450);
      await shot('armed');
      await page.evaluate(() => { kartDev.equip('shield'); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); });
      await settle(page, 350);
      await page.evaluate(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })));
      await shot('shield');
      await page.evaluate(() => {
        kartDev.place(-14, 26, Math.PI / 2);
        kartDev.script((t) => ({ throttle: true, brake: false, steer: t > 45 ? 1 : 0, handbrake: t > 50 }));
      });
      await settle(page, 1350);
      await shot('drift');
      await page.evaluate(() => { kartDev.script(null); kartDev.place(0, 30, 0); });
      await page.waitForFunction(() => kartDev.combat().me.shield === 0 && kartDev.combat().me.protection === 0);
      await page.evaluate(() => { const { me } = kartDev.combat(); kartDev.hurt(me.id, 500, me.kart.x, me.kart.z); });
      await settle(page, 420);
      await shot('knockout');
      await page.waitForFunction(() => kartDev.combat().me.alive, null, { timeout: 9000 });
    }
    await sheet('effects', 4, cells, 480, 384);
    await page.close();
  }
  if (jobs.includes('measure')) {
    // Uncapped frame times, default against dressed, alternating so warm-up and heat fall on both alike.
    const fast = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
    const page = await fast.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto((process.env.KART_URL ?? 'http://127.0.0.1:5173') + '/?dummies=0');
    await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
    const plain = { driver: 'rookie', headgear: 'none', wheels: 'stock', paint: 'original' };
    const run = async (look) => {
      await enter(page);
      await choose(page, look);
      return page.evaluate(() => new Promise((done) => {
        document.querySelector('.g-try').click();
        kartDev.place(0, 30, Math.PI / 2);
        kartDev.script((t) => ({ throttle: true, brake: false, steer: t % 200 < 100 ? .6 : -.6, handbrake: false }));
        const times = [];
        let last = performance.now();
        const start = last;
        const tick = (now) => {
          times.push(now - last);
          last = now;
          if (now - start < 2500) return requestAnimationFrame(tick);
          kartDev.script(null);
          times.sort((a, b) => a - b);
          const { calls, triangles, geometries, textures, programs } = kartDev.info();
          done({ mean: +(times.reduce((a, b) => a + b) / times.length).toFixed(2), p99: +times[Math.floor(times.length * .99)].toFixed(2), calls, triangles, geometries, textures, programs });
        };
        requestAnimationFrame(tick);
      }));
    };
    const heap = async () => {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('HeapProfiler.collectGarbage');
      return +((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6).toFixed(1);
    };
    for (const look of rows.slice(0, 6)) await run(look);
    for (const { id, ...look } of rows.slice(0, 6)) {
      const [a, b, c, d] = [await run({ ...plain, body: look.body }), await run(look), await run({ ...plain, body: look.body }), await run(look)];
      console.log(id, look.body, 'plain', JSON.stringify([a.mean, c.mean, a.p99, c.p99, a.calls]), 'dressed', JSON.stringify([b.mean, d.mean, b.p99, d.p99, b.calls]));
    }
    await enter(page);
    await page.evaluate(() => document.querySelector('#g-tab-style').click());
    const churn = (rounds) => page.evaluate(async (rounds) => {
      const slots = ['headgear', 'wheels', 'paint', 'primary', 'secondary', 'body', 'driver'].map((s) => [...document.querySelectorAll(`button[data-${s}]`)]);
      let worst = 0;
      for (let i = 0; i < rounds; i++) {
        const t = performance.now();
        for (const [k, all] of slots.entries()) all[(i * (k + 1) + k) % all.length].click();
        worst = Math.max(worst, performance.now() - t);
        await new Promise(requestAnimationFrame);
      }
      for (const all of slots) all[1].click();
      for (const s of ['headgear', 'wheels', 'paint']) { document.querySelector(`#g-sub-${s}`).click(); while (kartDev.garage().painting) await new Promise(requestAnimationFrame); }
      const { geometries, textures, programs, built } = kartDev.info();
      return { worst: +worst.toFixed(1), geometries, textures, programs, built };
    }, rounds);
    for (let i = 0; i < 5; i++) console.log('after', (i + 1) * 840, 'rounds of 7 changes', JSON.stringify({ ...await churn(840), heapMB: await heap() }));
    await fast.close();
  }
  if (errors.length) throw new Error([...new Set(errors)].join('\n').slice(0, 4000));
} finally {
  await browser.close();
}
