// Pictures of the animated cosmetics in the real game. Start `npm run dev`, then: node phase-2c5/shoot.mjs [garage|narrow|trails|eliminations|victories|kos|results ...]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = process.env.OUT ?? 'phase-2c5/implemented/task-b';
mkdirSync(OUT, { recursive: true });
const jobs = process.argv.slice(2);
const want = (job) => !jobs.length || jobs.includes(job);
export const TRAILS = ['afterburner', 'live-wire', 'starfall', 'pixel-rush', 'ink-splash', 'quack-attack'];
export const KOS = ['comic-boom', 'rip', 'alien-abduction', 'chicken-burst', 'black-hole', 'soul-departure'];
export const WINS = ['trophy-flex', 'deal-with-it', 'money-rain', 'gigachad', 'grave-dancing', 'accidental-launch'];
const LOOKS = [
  { driver: 'raccoon', body: 'viper', headgear: 'crooked-crown', wheels: 'jelly-pop', paint: 'galaxy' },
  { driver: 'cyber-ninja', body: 'phantom', headgear: 'glitch-halo', wheels: 'neon-circuit', paint: 'neon-tokyo' },
  { driver: 'goldfish', body: 'checkout', headgear: 'periscope', wheels: 'donut-drift', paint: 'liquid-chrome' },
  { driver: 'monitor-head', body: 'bunker', headgear: 'wind-up', wheels: 'lava-flow', paint: 'carbon-phantom' },
  { driver: 'rookie', body: 'apex', headgear: 'turbo-prop', wheels: 'pole-position', paint: 'comic-chaos' },
  { driver: 'frog', body: 'ruckus', headgear: 'duck-pilot', wheels: 'road-spikes', paint: 'molten-core' },
];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (viewport = { width: 1280, height: 720 }, query = '/?practice') => {
  const page = await browser.newPage({ viewport });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto((process.env.KART_URL ?? 'http://127.0.0.1:5173') + query);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await page.evaluate(() => { document.querySelector('#hint-close')?.click(); });
  return page;
};
const enter = (page) => page.evaluate(() => { dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); document.querySelector('#menu-garage').click(); });
const tab = (page, name) => page.evaluate((n) => document.querySelector(`[data-tab=${n}]`).click(), name);
const pick = (page, slot, id) => page.evaluate(([s, i]) => document.querySelector(`button[data-${s}="${i}"]`).click(), [slot, id]);
const dressed = async (page, look) => { for (const [slot, id] of Object.entries(look)) await pick(page, slot, id); };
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
const age = (page, t) => page.evaluate((t) => kartDev.skip(t - (kartDev.garage().show.now?.age ?? 0)), t);
const jpeg = { type: 'jpeg', quality: 90 };

try {
  for (const [job, viewport] of [['garage', { width: 1280, height: 720 }], ['narrow', { width: 390, height: 844 }]]) if (want(job)) {
    const page = await open(viewport);
    await enter(page);
    for (const [t, slot, id, at] of [['trail', 'trail', 'starfall', 2.2], ['ko', 'elimination', 'comic-boom', 1], ['victory', 'victory', 'trophy-flex', 3.3]]) {
      await tab(page, t);
      await painted(page);
      await pick(page, slot, id);
      await age(page, at);
      await page.screenshot({ path: `${OUT}/${job}-${t}.jpg`, ...jpeg });
    }
    await page.close();
  }
  for (const [slot, name, tabName, ids, times, columns] of [
    ['trail', 'trails', 'trail', TRAILS, [2.4, 5.8], 4],
    ['elimination', 'eliminations', 'ko', KOS, [0.2, 0.75, 1.2, 1.7, 2.6], 5],
    ['victory', 'victories', 'victory', WINS, [0.7, 2.4, 3.9, 5.1, 7.4], 5],
  ]) if (want(name)) {
    const page = await open();
    await enter(page);
    const cells = [];
    for (const [i, id] of ids.entries()) {
      await dressed(page, LOOKS[i]);
      await tab(page, tabName);
      await pick(page, slot, id);
      for (const t of times) {
        await page.evaluate((t) => kartDev.skip(t - (kartDev.garage().show.now?.age ?? 0)), t);
        cells.push({ label: `${id} ${t} s`, png: await page.screenshot({ ...jpeg, clip: { x: 60, y: 60, width: 740, height: 600 } }) });
      }
    }
    await sheet(name, columns, cells, 370, 300);
    await page.close();
  }
  if (want('kos')) {
    const page = await open();
    const cells = [];
    for (const [i, id] of ['standard', ...KOS].entries()) {
      await page.evaluate(([id, look]) => {
        kartDev.place(0, 30, Math.PI / 2);
        kartDev.dress(0, { elimination: id });
        kartDev.dress(1, { ...look, elimination: id });
        kartDev.pose(0, 9, 30, 0.6);
      }, [id, LOOKS[i % 6]]);
      await page.waitForTimeout(700);
      await page.evaluate(() => { const c = kartDev.combat(); kartDev.hurt(c.fighters.find((f) => f.id !== c.me.id).id, 500, 9, 30); });
      for (const t of [350, 450]) {
        await page.waitForTimeout(t);
        cells.push({ label: `${id}, a rival`, png: await page.screenshot(jpeg) });
      }
      await page.waitForTimeout(1700);
      await page.evaluate(() => { const c = kartDev.combat(); kartDev.hurt(c.me.id, 500, 0, 0); });
      await page.waitForTimeout(800);
      cells.push({ label: `${id}, you`, png: await page.screenshot(jpeg) });
      await page.waitForFunction(() => kartDev.combat().me.alive);
      await page.waitForTimeout(150);
      cells.push({ label: `${id}, back`, png: await page.screenshot(jpeg) });
    }
    await sheet('gameplay-kos', 4, cells, 480, 270);
    await page.close();
  }
  if (want('results')) {
    const cells = [];
    for (const id of WINS) {
      const looks = [{ ...LOOKS[WINS.indexOf(id)], victory: id }, { driver: 'frog', body: 'bunker', victory: 'none' }];
      const [a, b] = [await open(undefined, '/'), await open({ width: 640, height: 360 }, '/')];
      await a.getByRole('button', { name: 'Create room' }).click();
      await a.getByLabel('Your name').fill('Ravi');
      await a.getByRole('button', { name: 'Create room' }).click();
      await a.waitForFunction(() => kartDev.online.room());
      const code = await a.evaluate(() => kartDev.online.room().code);
      await b.goto(new URL(`/?room=${code}`, b.url()).href);
      await b.getByLabel('Your name').fill('Mia');
      await b.getByRole('button', { name: 'Join room' }).click();
      await a.waitForFunction(() => kartDev.online.room().members.length === 2);
      await a.getByRole('button', { name: 'Change look' }).click();
      await dressed(a, looks[0]);
      await a.locator('.g-try').click();
      await a.evaluate(() => kartDev.online.dev({ do: 'seconds', seconds: 5 }));
      await a.getByRole('button', { name: 'Start match' }).click();
      // The rival takes themselves out, or it would be a draw.
      await a.waitForFunction(() => (kartDev.online.state()?.tick ?? 0) > 190);
      await a.evaluate(() => {
        const room = kartDev.online.room();
        const rival = room.members.find((m) => m.id !== kartDev.online.you()).id;
        kartDev.online.dev({ do: 'place', member: kartDev.online.you(), x: -22, z: 31, yaw: Math.PI / 2 });
        kartDev.online.dev({ do: 'place', member: rival, x: -10, z: 31, yaw: 0 });
        kartDev.online.dev({ do: 'equip', member: kartDev.online.you(), weapon: 'rocket' });
      });
      await a.waitForTimeout(250);
      await a.evaluate(() => { let n = 4; kartDev.online.script(() => ({ fire: n-- > 0 })); });
      await a.waitForFunction(() => (kartDev.online.party().act?.time ?? 0) > 2.6, null, { timeout: 20_000 });
      cells.push({ label: `${id}, results`, png: await a.screenshot(jpeg) });
      await a.close();
      await b.close();
    }
    await sheet('results', 3, cells, 640, 360);
  }
  if (jobs.includes('measure')) {
    const page = await open();
    const run = (looks, boost, ko) => page.evaluate(([looks, boost, ko]) => new Promise((done) => {
      const { fighters } = kartDev.combat();
      fighters.forEach((_, i) => kartDev.dress(i, looks[i % looks.length]));
      kartDev.boost(boost);
      const gaps = [];
      let last = performance.now(), from = last, most = { draws: 0, triangles: 0, motes: 0, shows: 0 }, next = 0;
      const look = (t) => {
        t = performance.now();
        gaps.push(t - last);
        last = t;
        const [i, f] = [kartDev.info(), kartDev.flair()];
        most = { draws: Math.max(most.draws, i.calls), triangles: Math.max(most.triangles, i.triangles), motes: Math.max(most.motes, f.motes), shows: Math.max(most.shows, f.shows) };
        if (ko && t > next) { next = t + 500; for (const { id, kart } of kartDev.combat().fighters) kartDev.hurt(id, 500, kart.x, kart.z); }
        if (t - from < 9000) return requestAnimationFrame(look);
        gaps.sort((a, b) => a - b);
        const at = (q) => +gaps[Math.floor(gaps.length * q)].toFixed(1);
        done({ fps: Math.round(gaps.length / 9), p95: at(.95), p99: at(.99), worst: at(.9999), ...most });
      };
      requestAnimationFrame(look);
    }), [looks, boost, ko]);
    const loud = KOS.map((elimination, i) => ({ elimination, trail: TRAILS[i] }));
    await run(loud, 1, true).then(() => 0);
    console.log('plain driving   ', JSON.stringify(await run([{ elimination: 'standard', trail: 'none' }], null, false)));
    console.log('stock knockouts ', JSON.stringify(await run([{ elimination: 'standard', trail: 'none' }], null, true)));
    console.log('all trails + KOs', JSON.stringify(await run(loud, 1, true)));
    await page.close();
  }
} finally {
  console.log('console problems:', errors.length ? [...new Set(errors)].slice(0, 5) : 'none');
  await browser.close();
}
