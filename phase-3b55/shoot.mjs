// Pictures of the corrected geometry, in the real game: KART_URL=http://localhost:5188 node phase-3b55/shoot.mjs [name ...]
import { chromium } from '@playwright/test';
const url = process.env.KART_URL ?? 'http://localhost:5188', only = process.argv.slice(2), E = Math.PI / 2;
/** `at` is x, y, z, yaw. `go` is speed across and up at the start. `keys` maps a tick to controls. `until` picks the frame. `eye` looks from the side. */
const shots = [
  { name: 'depot-stack-landing', map: 'depot-07', at: [-26, 6.7, -8.25, E], go: [5, 0], until: 'land', eye: [[-15, 9, 2], [-24, 5, -8]] },
  { name: 'depot-stack-chase', map: 'depot-07', at: [-27, 6.7, -8.25, E], go: [3, 0], until: 55 },
  { name: 'depot-over-stack', map: 'depot-07', at: [-22, 6.5, -17, 0], go: [20, 4], until: 25 },
  { name: 'depot-row-to-stack', map: 'depot-07', at: [-29, 2.6, -21.7, Math.PI], go: [3, 0], keys: (t) => ({ jump: t === 1 || t === 17 }), until: 24, eye: [[-41, 7, -14], [-29, 3.5, -24]] },
  { name: 'depot-under-canopy', map: 'depot-07', at: [46, 3, 2, 0], go: [10, 8], until: 38 },
  { name: 'bay-over-dock', map: 'bellshot-bay', at: [33, 5.4, 14, 0], go: [18, 7], until: 32 },
  { name: 'bay-dock-landing', map: 'bellshot-bay', at: [34.5, 4.4, 20, 0], go: [10, 2], until: 'land', eye: [[25, 7, 13], [35, 2, 27]] },
  { name: 'bay-fort-inside', map: 'bellshot-bay', at: [42, 6.6, -36, 0], go: [9, 3], until: 'land' },
  { name: 'bay-over-fort', map: 'bellshot-bay', at: [41.4, 6.5, -17, Math.PI], go: [20, 6], until: 26 },
  { name: 'bay-over-market', map: 'bellshot-bay', at: [-46, 5.2, 14, 0], go: [18, 8], until: 38 },
  { name: 'bay-lighthouse-crag', map: 'bellshot-bay', at: [-31.5, 5.2, -14, Math.PI], go: [16, 7], until: 34 },
  { name: 'bay-deck-landing', map: 'bellshot-bay', at: [8, 7.4, 4, -E], go: [9, 2], until: 'land' },
  { name: 'bay-underpass', map: 'bellshot-bay', at: [-3, 0, -16, 0], go: [18, 0], keys: (t) => ({ throttle: true, jump: t === 40 }), until: 48 },
].filter((s) => !only.length || only.includes(s.name));
const browser = await chromium.launch({ channel: 'chrome', args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--ignore-gpu-blocklist'] });
const problems = [];
for (const map of new Set(shots.map((s) => s.map))) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  // Holds the picture still while it is taken.
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window);
    let held = [];
    window.requestAnimationFrame = (f) => next((t) => (window.freeze ? held.push(f) : f(t)));
    window.thaw = () => { window.freeze = false; for (const f of held.splice(0)) window.requestAnimationFrame(f); };
  });
  await page.goto(`${url}/?practice&dummies=0&map=${map}`);
  await page.waitForFunction(() => window.kartDev?.info().frame > 20);
  for (const s of shots.filter((o) => o.map === map)) {
    const state = await page.evaluate(({ at: [x, y, z, yaw], go: [across, rise], keys, until, eye }) => new Promise((done) => {
      const dev = window.kartDev, press = keys ? (0, eval)(`(${keys})`) : () => ({});
      // The page has no way to give a kart speed, so this borrows the kart itself as it is put in place.
      const { assign } = Object;
      let kart;
      Object.assign = (to, ...rest) => { if (to && 'airThrust' in to) kart ??= to; return assign(to, ...rest); };
      dev.place(x, z, yaw, y);
      Object.assign = assign;
      if (across || rise) assign(kart, { vx: Math.sin(yaw) * across, vz: Math.cos(yaw) * across, vy: rise, ...(y > 0 && !keys && { air: 1 }) });
      dev.look(...(eye ?? [null]));
      let up = kart.air > 0;
      dev.script((t) => {
        up ||= kart.air > 0;
        if (until === 'land' ? up && !kart.air : t >= until) {
          window.freeze = true;
          done({ y: +kart.y.toFixed(2), x: +kart.x.toFixed(1), z: +kart.z.toFixed(1), air: kart.air });
        }
        return { throttle: false, brake: false, steer: 0, handbrake: false, ...press(t) };
      });
    }), { ...s, keys: s.keys?.toString() });
    await page.screenshot({ path: `phase-3b55/geometry/${s.name}.png` });
    console.log(s.name, JSON.stringify(state));
    await page.evaluate(() => { window.kartDev.script(null); window.thaw(); });
  }
  await page.close();
}
await browser.close();
console.log(problems.length ? problems : 'no console errors');
