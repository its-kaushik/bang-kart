// Start a dev server from the repository root, then: KART_URL=http://127.0.0.1:5288 node phase-2c5/victory/render.mjs [strips|heroes|drivers|bodies|videos|measure|<act id> ...]
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = 'phase-2c5/victory/implemented';
mkdirSync(OUT, { recursive: true });
const wanted = process.argv.slice(2);
const want = name => !wanted.length || wanted.includes(name);
const LOOKS = {
  'trophy-flex': { driver: 'raccoon', body: 'viper', headgear: 'crooked-crown', wheels: 'jelly-pop', paint: 'galaxy' },
  'deal-with-it': { driver: 'frog', body: 'ruckus', headgear: 'duck-pilot', wheels: 'road-spikes', paint: 'molten-core' },
  'money-rain': { driver: 'capybara', body: 'checkout', headgear: 'wind-up', wheels: 'donut-drift', paint: 'liquid-chrome' },
  gigachad: { driver: 'shark', body: 'bunker', wheels: 'lava-flow', paint: 'carbon-phantom' },
  'grave-dancing': { driver: 'skull-rider', body: 'phantom', headgear: 'glitch-halo', wheels: 'neon-circuit', paint: 'neon-tokyo' },
  'accidental-launch': { driver: 'rookie', body: 'apex', headgear: 'turbo-prop', wheels: 'pole-position', paint: 'comic-chaos' },
};
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto((process.env.KART_URL ?? 'http://127.0.0.1:5288') + '/phase-2c5/victory/preview.html?capture');
  await page.waitForFunction(() => window.READY, null, { timeout: 12000 }).catch(e => { throw new Error([e.message, ...errors].join('\n')); });
  await page.evaluate(() => {
    const { kit } = window;
    /** Draws labelled tiles in a grid and returns the finished sheet as a PNG. */
    kit.sheet = (tiles, cols, w, h, zoom = 1) => {
      const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d');
      sheet.width = cols * w; sheet.height = Math.ceil(tiles.length / cols) * h;
      kit.renderer.setPixelRatio(2); kit.renderer.setSize(w, h, false);
      kit.graphics.setInk(1.5);
      for (const [i, tile] of tiles.entries()) {
        const { kart, act } = kit.build(tile.id, tile.look, tile.t);
        kit.frame(w, h, tile.spin ?? 0, tile.zoom ?? zoom);
        kit.renderer.render(kit.scene, kit.camera);
        const x = i % cols * w, y = Math.floor(i / cols) * h;
        ctx.drawImage(kit.renderer.domElement, x + 2, y + 2, w - 4, h - 4);
        ctx.font = '800 17px "Baloo 2"';
        ctx.fillStyle = '#11162b'; ctx.beginPath(); ctx.roundRect(x + 7, y + 6, ctx.measureText(tile.label).width + 20, 27, 9); ctx.fill();
        ctx.fillStyle = '#fff4d9'; ctx.fillText(tile.label, x + 17, y + 25);
        act.release(); kart.release();
      }
      return sheet.toDataURL('image/png');
    };
  });
  const save = async (name, tiles, cols, w, h, zoom) => {
    const url = await page.evaluate(([t, c, w, h, z]) => window.kit.sheet(t, c, w, h, z), [tiles, cols, w, h, zoom]);
    (await import('node:fs')).writeFileSync(`${OUT}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, tiles.length);
  };
  const { acts, drivers, bodies } = await page.evaluate(() => ({
    acts: window.kit.VICTORIES.map(({ id, name, seconds, hero }) => ({ id, name, seconds, hero })), drivers: window.kit.DRIVERS, bodies: window.kit.BODIES.map(({ id, name }) => ({ id, name })) }));
  if (want('heroes')) await save('heroes', acts.map(a => ({ id: a.id, look: LOOKS[a.id], t: a.hero, label: a.name })), 3, 620, 440);
  for (const a of acts) if (want('strips') || wanted.includes(a.id)) {
    await save(a.id, Array.from({ length: 12 }, (_, i) => { const t = (i + .55) / 12 * a.seconds; return { id: a.id, look: LOOKS[a.id], t, label: `${t.toFixed(2)} s` }; }), 4, 480, 340);
  }
  if (want('drivers')) for (const a of acts) await save(`drivers-${a.id}`, drivers.map((d, i) => ({ id: a.id, look: { driver: d.id, body: bodies[i % 6].id }, t: a.hero, label: d.name })), 4, 460, 330, 1.25);
  if (want('bodies')) await save('bodies', bodies.flatMap(b => acts.map(a => ({ id: a.id, look: { ...LOOKS[a.id], body: b.id }, t: a.hero, label: `${b.name} · ${a.name}` }))), 6, 330, 250);
  if (want('videos')) for (const a of acts) {
    const [w, h, fps] = [960, 640, 30];
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(([id, look, w, h]) => {
      const { kit } = window;
      kit.renderer.setPixelRatio(1.5); kit.renderer.setSize(w, h); kit.graphics.setInk(1.2); kit.frame(w, h);
      kit.now = kit.build(id, look);
    }, [a.id, LOOKS[a.id], w, h]);
    const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(fps), '-i', '-', '-i', `public/audio/victory/${a.id}.wav`,
      '-vf', `scale=${w}:${h}`, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', `${OUT}/${a.id}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((resolve, reject) => { ffmpeg.on('error', reject); ffmpeg.on('close', code => (code ? reject(new Error(`ffmpeg ${code}`)) : resolve())); });
    for (let i = 0; i < a.seconds * fps; i++) {
      const jpeg = await page.evaluate(([dt, first]) => {
        const { kit } = window, { kart, act } = kit.now;
        if (!first) { kart.update(kit.state, kit.NO_INPUT, dt, 0); act.update(dt); }
        kit.renderer.render(kit.scene, kit.camera);
        return kit.renderer.domElement.toDataURL('image/jpeg', .95);
      }, [1 / fps, i === 0]);
      ffmpeg.stdin.write(Buffer.from(jpeg.split(',')[1], 'base64'));
    }
    ffmpeg.stdin.end();
    await done;
    await page.evaluate(() => { const { kit } = window; kit.now.act.release(); kit.now.kart.release(); });
    console.log(`${a.id}.mp4`, execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size', '-of', 'csv=p=0', `${OUT}/${a.id}.mp4`]).toString().trim());
  }
  if (want('measure')) console.log(JSON.stringify(await page.evaluate(looks => {
    const { kit } = window, { renderer, scene, camera } = kit;
    renderer.setPixelRatio(1); renderer.setSize(1920, 1080, false); kit.frame(1920, 1080);
    const draw = () => { renderer.render(scene, camera); return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; };
    const cost = {}, memory = [];
    for (const { id, hero, seconds } of kit.VICTORIES) {
      const plain = kit.build('none', looks[id]), a = draw(); plain.kart.release();
      const { kart, act } = kit.build(id, looks[id], hero), b = draw();
      let worst = 0, sum = 0, n = 0;
      for (let t = 0; t < seconds; t += 1 / 60) { const s = performance.now(); act.seek(t); const d = performance.now() - s; worst = Math.max(worst, d); sum += d; n++; }
      cost[id] = { calls: b.calls - a.calls, triangles: b.triangles - a.triangles, scriptMs: +(sum / n).toFixed(3), worstMs: +worst.toFixed(2) };
      act.release(); kart.release();
    }
    const nodes = () => { let n = 0; scene.traverse(() => n++); return n; };
    for (let pass = 0; pass < 5; pass++) {
      for (const [i, { id, seconds }] of kit.VICTORIES.entries()) for (const [j, d] of kit.DRIVERS.entries()) {
        const { kart, act } = kit.build(id, { ...looks[id], driver: d.id, body: kit.BODIES[(i + j) % 6].id });
        for (const w of [.1, .3, .5, .7, .95]) { act.seek(w * seconds); draw(); }
        act.release(); draw(); kart.release();
      }
      memory.push({ ...renderer.info.memory, programs: renderer.info.programs.length, nodes: nodes() });
    }
    return { cost, memory };
  }, LOOKS), null, 1));
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
}
