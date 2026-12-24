// Pictures, recordings and measurements of saved looks in the real game.
// Start `npm run dev`, then: node phase-2c6/shoot.mjs [audit|tabs|saving|practice|online|film-garage|film-online|measure ...]
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = process.env.OUT ?? 'phase-2c6/implemented';
mkdirSync(OUT, { recursive: true });
const jobs = process.argv.slice(2);
const want = (job) => !jobs.length || jobs.includes(job);
const URL_ = process.env.KART_URL ?? 'http://localhost:5173';
const PLAIN = { driver: 'rookie', body: 'apex', headgear: 'none', wheels: 'stock', paint: 'original', primary: 'factory', secondary: 'factory', trail: 'none', elimination: 'standard', victory: 'none' };
const LOOKS = [
  { driver: 'frog', body: 'checkout', headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'galaxy', trail: 'starfall', elimination: 'black-hole', victory: 'gigachad' },
  { driver: 'shark', body: 'phantom', headgear: 'glitch-halo', wheels: 'neon-circuit', paint: 'neon-tokyo', trail: 'live-wire', elimination: 'comic-boom', victory: 'money-rain' },
  { driver: 'raccoon', body: 'viper', headgear: 'crooked-crown', wheels: 'jelly-pop', paint: 'liquid-chrome', trail: 'pixel-rush', elimination: 'rip', victory: 'trophy-flex' },
  { driver: 'monitor-head', body: 'bunker', headgear: 'wind-up', wheels: 'lava-flow', paint: 'molten-core', trail: 'afterburner', elimination: 'alien-abduction', victory: 'deal-with-it' },
  { driver: 'banana', body: 'ruckus', headgear: 'periscope', wheels: 'road-spikes', paint: 'comic-chaos', trail: 'quack-attack', elimination: 'chicken-burst', victory: 'grave-dancing' },
  { driver: 'cyber-ninja', body: 'apex', headgear: 'turbo-prop', wheels: 'pole-position', paint: 'carbon-phantom', primary: 'red', trail: 'ink-splash', elimination: 'soul-departure', victory: 'accidental-launch' },
].map((look) => ({ ...PLAIN, ...look }));
const TAB = { driver: 'driver', body: 'kart', headgear: 'style', wheels: 'style', paint: 'style', trail: 'trail', elimination: 'ko', victory: 'victory' };
const AT = { trail: 2.4, elimination: 0.75, victory: 3.6 };
const jpeg = { type: 'jpeg', quality: 88 };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async ({ width = 1280, height = 720, query = '/?practice', look = null } = {}) => {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  // Only when nothing is saved yet, so a reload shows what the game itself kept.
  if (look) await page.addInitScript((l) => { if (!localStorage.getItem('kart-arena.loadout')) localStorage.setItem('kart-arena.loadout', JSON.stringify({ v: 1, look: l })); }, look);
  await page.goto(URL_ + query);
  await ready(page);
  await page.evaluate(() => document.querySelector('#hint-close')?.click());
  return page;
};
const ready = (page) => page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
const enter = (page) => page.evaluate(() => { dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); document.querySelector('#menu-garage').click(); });
const pick = (page, slot, id) => page.evaluate(([s, i]) => document.querySelector(`button[data-${s}="${i}"]`).click(), [slot, id]);
const show = async (page, slot) => {
  await page.locator(`[data-tab=${TAB[slot]}]`).click();
  if (TAB[slot] === 'style') await page.locator(`#g-sub-${slot}`).click();
};
const painted = (page) => page.waitForFunction(() => !kartDev.garage().painting);
const sheet = async (name, columns, cells, width, height) => {
  const page = await browser.newPage({ viewport: { width: columns * width, height: Math.ceil(cells.length / columns) * height } });
  await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${columns},${width}px);background:#12182d}
    figure{margin:0;position:relative;height:${height}px}img{width:${width}px;height:${height}px;object-fit:cover;display:block}
    figcaption{position:absolute;left:4px;top:4px;background:#12182de0;color:#fff;font:600 12px system-ui;padding:2px 6px;border-radius:5px}</style>${
    cells.map(({ png, label }) => `<figure><img src="data:image/jpeg;base64,${png.toString('base64')}"><figcaption>${label}</figcaption></figure>`).join('')}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 84 });
  await page.close();
};
/** Records the page through Chrome's own screencast. Returns what stops it and saves an MP4. */
const film = async (page, name) => {
  const dir = mkdtempSync(join(tmpdir(), 'kart-film-'));
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${frames.length}.jpg`;
    writeFileSync(join(dir, file), Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 2 });
  return async () => {
    await cdp.send('Page.stopScreencast');
    writeFileSync(join(dir, 'list.txt'), frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.at ?? f.at + 0.03) - f.at).toFixed(4)}`).join('\n'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', join(dir, 'list.txt'), '-r', '30', '-c:v', 'libx264', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${OUT}/${name}.mp4`]);
    rmSync(dir, { recursive: true, force: true });
    await page.context().close();
  };
};
const room = async (pages, looksFrom = 0) => {
  const [a, ...rest] = pages;
  await a.getByRole('button', { name: 'Create room' }).click();
  await a.getByLabel('Your name').fill('Ravi');
  await a.getByRole('button', { name: 'Create room' }).click();
  await a.waitForFunction(() => kartDev.online.room());
  for (const [i, p] of rest.entries()) await join_(a, p, ['Mia', 'Zoya'][i + looksFrom]);
};
const join_ = async (a, p, name) => {
  await p.goto(`${URL_}/?room=${await a.evaluate(() => kartDev.online.room().code)}`);
  await p.getByLabel('Your name').fill(name);
  await p.getByRole('button', { name: 'Join room' }).click();
  await p.waitForFunction(() => kartDev.online.room());
};
const place = (a, spots) => a.evaluate((spots) => {
  const { members } = kartDev.online.room();
  spots.forEach(([x, z, yaw], i) => kartDev.online.dev({ do: 'place', member: members[i].id, x, z, yaw }));
}, spots);
const running = (p, tick = 190) => p.waitForFunction((t) => 'kartDev' in window && (kartDev.online.state()?.tick ?? 0) > t && kartDev.online.state().ready, tick, { timeout: 20_000 });

try {
  if (want('audit')) {
    const page = await open();
    await enter(page);
    const all = await page.evaluate(() => ['driver', 'body', 'headgear', 'wheels', 'paint', 'trail', 'elimination', 'victory']
      .flatMap((slot) => [...document.querySelectorAll(`.g-grid button[data-${slot}]`)].map((b) => [slot, b.dataset[slot]])));
    const cells = [];
    for (const [slot, id] of all) {
      await page.evaluate((look) => { for (const [s, i] of Object.entries(look)) document.querySelector(`button[data-${s}="${i}"]`).click(); }, PLAIN);
      await show(page, slot);
      await pick(page, slot, id);
      await page.evaluate((t) => kartDev.skip(t), id === 'accidental-launch' ? 1.6 : AT[slot] ?? 1.5);
      cells.push({ label: `${slot}: ${id}`, png: await page.screenshot({ ...jpeg, clip: { x: 60, y: 60, width: 740, height: 600 } }) });
    }
    console.log('assets pictured:', cells.length);
    await sheet('audit', 9, cells, 296, 240);
    await page.context().close();
  }
  if (want('tabs')) for (const [name, width, height, columns, w, h] of [['tabs-desktop', 1280, 720, 4, 640, 360], ['tabs-mobile', 390, 844, 8, 293, 633]]) {
    const page = await open({ width, height, look: LOOKS[0] });
    await enter(page);
    const cells = [];
    for (const slot of Object.keys(TAB)) {
      await show(page, slot);
      await painted(page);
      await page.evaluate((t) => kartDev.skip(t), AT[slot] ?? 1);
      cells.push({ label: slot, png: await page.screenshot(jpeg) });
    }
    await sheet(name, columns, cells, w, h);
    await page.context().close();
  }
  if (want('saving')) for (const [name, width, height, columns, w, h] of [['saving-desktop', 1280, 720, 2, 960, 540], ['saving-mobile', 390, 844, 4, 390, 844]]) {
    const page = await open({ width, height });
    const cells = [];
    const shot = async (label) => cells.push({ label, png: await page.screenshot(jpeg) });
    await enter(page);
    await show(page, 'body');
    await painted(page);
    await page.evaluate(() => kartDev.skip(1));
    await pick(page, 'driver', 'frog');
    await pick(page, 'body', 'viper');
    await page.waitForTimeout(200);
    await shot('Viper previewed, Apex equipped');
    await page.locator('.g-equip').click();
    await page.waitForTimeout(400);
    await shot('Equipped and saved');
    await page.reload();
    await ready(page);
    await enter(page);
    await painted(page);
    await page.evaluate(() => kartDev.skip(1));
    await shot('After a refresh');
    await page.locator('.g-default').click();
    await page.waitForTimeout(200);
    await shot('Reset asks first');
    await sheet(name, columns, cells, w, h);
    await page.context().close();
  }
  if (want('practice')) {
    const cells = [];
    for (const look of LOOKS) {
      // Straight from the saved look, with no Garage visit.
      const page = await open({ look });
      await page.evaluate(() => { kartDev.place(-20, 31, Math.PI / 2); kartDev.script((t) => ({ throttle: true, brake: false, handbrake: false, steer: t > 45 && t < 75 ? 1 : 0 })); });
      await page.waitForFunction(() => kartDev.state().ticks > 62);
      cells.push({ label: `${look.driver}, ${look.body}: driving`, png: await page.screenshot(jpeg) });
      await page.evaluate(() => kartDev.script(null));
      await page.waitForFunction(() => kartDev.combat().me.protection === 0);
      await page.evaluate(() => { const { me } = kartDev.combat(); kartDev.hurt(me.id, 500, me.kart.x, me.kart.z); });
      await page.waitForTimeout(750);
      cells.push({ label: look.elimination, png: await page.screenshot(jpeg) });
      // The kart blinks while it is protected.
      await page.waitForFunction(() => kartDev.combat().me.alive && kartDev.combat().me.protection === 0);
      await page.waitForTimeout(100);
      cells.push({ label: 'respawned', png: await page.screenshot(jpeg) });
      await page.context().close();
    }
    await sheet('practice', 3, cells, 560, 315);
  }
  if (want('online')) {
    const [a, b, c] = [await open({ query: '/', look: LOOKS[0] }), await open({ query: '/', look: LOOKS[1] }), await open({ query: '/', look: LOOKS[4] })];
    const cells = [];
    const shot = async (label, p) => cells.push({ label, png: await p.screenshot(jpeg) });
    await room([a, b]);
    await a.waitForFunction(() => kartDev.online.room().members.length === 2);
    await a.waitForTimeout(500);
    await shot('Lobby, seen by Ravi', a);
    await a.evaluate(() => kartDev.online.dev({ do: 'seconds', seconds: 45 }));
    await a.getByRole('button', { name: 'Start match' }).click();
    await running(a);
    await join_(a, c, 'Late');
    await running(c);
    const line = async () => {
      await place(a, [[-14, 31, Math.PI / 2], [-6, 28.5, -Math.PI / 2 - 0.5], [-6, 33.5, -Math.PI / 2 + 0.5]]);
      await a.waitForTimeout(700);
    };
    await line();
    await shot('Match, seen by Ravi. Late has just joined', a);
    await place(a, [[-6, 28.5, 0.6], [-14, 31, 0.6], [-10, 25, 0.9]]);
    await c.waitForTimeout(700);
    await shot('The same match, seen by Late', c);
    await b.reload();
    await running(b);
    await line();
    await shot('After Mia refreshed the page', a);
    await a.evaluate(() => { const m = kartDev.online.room().members; kartDev.online.dev({ do: 'hp', member: m[1].id, hp: 1 }); kartDev.online.dev({ do: 'equip', member: kartDev.online.you(), weapon: 'rocket' }); });
    await place(a, [[-18, 31, Math.PI / 2], [-6, 31, -Math.PI / 2 - 0.4], [6, 34, -Math.PI / 2]]);
    await a.waitForTimeout(400);
    await a.evaluate(() => { let n = 4; kartDev.online.script(() => ({ fire: n-- > 0 })); });
    await a.waitForFunction(() => kartDev.online.state().flair.shows > 0, null, { timeout: 8000 });
    // Once the rocket's own blast has cleared.
    await a.waitForTimeout(800);
    await shot("Mia's knockout effect, seen by Ravi", a);
    await a.waitForFunction(() => (kartDev.online.party().act?.time ?? 0) > 3, null, { timeout: 60_000 });
    await shot("Ravi's victory, seen by Ravi", a);
    await sheet('online', 2, cells, 800, 450);
    for (const p of [a, b, c]) await p.context().close();
  }
  if (want('film-garage')) {
    const page = await open();
    const cut = await film(page, 'garage-to-practice');
    const rest = (ms) => page.waitForTimeout(ms);
    await page.keyboard.press('Escape');
    await rest(500);
    await page.locator('#menu-garage').click();
    await painted(page);
    await rest(700);
    for (const slot of Object.keys(TAB)) {
      await show(page, slot);
      await painted(page);
      await rest(350);
      await page.locator(`button[data-${slot}="${LOOKS[0][slot]}"]`).click();
      await rest({ trail: 3200, elimination: 3000, victory: 6500 }[slot] ?? 1000);
    }
    await page.locator('.g-equip').click();
    await rest(1800);
    await page.locator('.g-try').click();
    await page.evaluate(() => kartDev.script((t) => ({ throttle: t < 200, brake: false, handbrake: t > 90 && t < 130, steer: t > 60 && t < 130 ? 1 : 0 })));
    await rest(3800);
    await page.evaluate(() => { kartDev.script(null); const { me } = kartDev.combat(); kartDev.hurt(me.id, 500, me.kart.x, me.kart.z); });
    await rest(3800);
    await page.reload();
    await ready(page);
    await rest(1500);
    await page.keyboard.press('Escape');
    await page.locator('#menu-garage').click();
    await rest(1800);
    await page.locator('.g-default').click();
    await rest(1300);
    await page.locator('.g-yes').click();
    await rest(2000);
    await cut();
  }
  if (want('film-online')) {
    const page = await open({ query: '/', look: LOOKS[2] });
    const rest = (ms) => page.waitForTimeout(ms);
    const cut = await film(page, 'online-match');
    const rival = await open({ query: '/', look: LOOKS[1], width: 640, height: 360 });
    await room([page, rival]);
    await rest(1800);
    await page.evaluate(() => kartDev.online.dev({ do: 'seconds', seconds: 9 }));
    await page.getByRole('button', { name: 'Start match' }).click();
    await running(page);
    await place(page, [[-22, 31, Math.PI / 2], [-8, 31, -Math.PI / 2 - 0.4]]);
    await page.evaluate(() => kartDev.online.dev({ do: 'equip', member: kartDev.online.you(), weapon: 'rocket' }));
    await rest(900);
    await page.evaluate(() => { let n = 4; kartDev.online.script(() => ({ fire: n-- > 0 })); });
    await rest(2600);
    await page.evaluate(() => kartDev.online.script(() => ({ throttle: true })));
    await page.waitForFunction(() => kartDev.online.party().act, null, { timeout: 20_000 });
    await rest(8000);
    await rival.context().close();
    await cut();
  }
  if (jobs.includes('measure')) {
    const run = async (look) => {
      const page = await open({ look });
      const drive = () => page.evaluate(() => new Promise((done) => {
        kartDev.place(-30, 31, Math.PI / 2);
        kartDev.script((t) => ({ throttle: true, brake: false, handbrake: false, steer: t % 90 < 30 ? 1 : 0 }));
        const gaps = [];
        let last = performance.now();
        const from = last;
        let draws = 0;
        const step = () => {
          const t = performance.now();
          gaps.push(t - last);
          last = t;
          draws = Math.max(draws, kartDev.info().calls);
          if (t - from < 8000) return requestAnimationFrame(step);
          gaps.sort((a, b) => a - b);
          const at = (q) => +gaps[Math.floor(gaps.length * q)].toFixed(1);
          done({ fps: Math.round(gaps.length / 8), p95: at(.95), p99: at(.99), draws });
        };
        requestAnimationFrame(step);
      }));
      await drive();
      const out = await drive();
      await page.context().close();
      return out;
    };
    console.log('default look ', JSON.stringify(await run(PLAIN)));
    for (const look of LOOKS.slice(0, 3)) console.log(look.body.padEnd(13), JSON.stringify(await run(look)));
    // Heap and GPU objects over repeated Garage trips with a full change of look each time.
    const page = await open();
    const cdp = await page.context().newCDPSession(page);
    const trips = async (n) => {
      for (let i = 0; i < n; i++) {
        await enter(page);
        await page.evaluate((look) => { for (const [s, v] of Object.entries(look)) document.querySelector(`button[data-${s}="${v}"]`).click(); }, LOOKS[i % 6]);
        await painted(page);
        await page.evaluate(() => document.querySelector('.g-try').click());
        await page.waitForTimeout(60);
      }
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      return { heapMb: +(usedSize / 1048576).toFixed(1), ...await page.evaluate(() => { const { geometries, textures, programs, built } = kartDev.info(); return { geometries, textures, programs, built }; }) };
    };
    for (let batch = 1; batch <= 4; batch++) console.log(`after ${batch * 18} trips`, JSON.stringify(await trips(18)));
    await page.context().close();
  }
} finally {
  console.log('console problems:', errors.length ? [...new Set(errors)].slice(0, 5) : 'none');
  await browser.close();
}
