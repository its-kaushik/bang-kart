import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

const problems = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
});
test.afterEach(({ page }) => expect(problems.get(page), 'console problems').toEqual([]));

const open = async (page: Page, url = '/') => {
  await page.goto(url);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
};
const state = (page: Page) => page.evaluate(() => kartDev.state());
const place = (page: Page, x: number, z: number, yaw: number) => page.evaluate((p) => kartDev.place(...p), [x, z, yaw]);

/** Steers through waypoints with the same on/off controls a player has. */
const autopilot = (page: Page, points: number[][], slowTurns: boolean) =>
  page.evaluate(([pts, slow]) => new Promise<any>((resolve) => {
    let i = 0;
    const r = { finished: false, ticks: 0, minSpeed: 99, topSpeed: 0, cameraJump: 0 };
    let cam: number[] | null = null;
    kartDev.script((tick: number) => {
      const k = kartDev.state();
      const none = { throttle: false, brake: false, steer: 0, handbrake: false };
      if (i >= pts.length || tick > 1800) {
        if (!r.ticks) { Object.assign(r, { finished: i >= pts.length, ticks: tick }); resolve(r); }
        return none;
      }
      const [x, z] = pts[i];
      if (Math.hypot(x - k.x, z - k.z) < 5) i++;
      let err = Math.atan2(x - k.x, z - k.z) - k.yaw;
      err = Math.atan2(Math.sin(err), Math.cos(err));
      if (tick > 90) r.minSpeed = Math.min(r.minSpeed, k.speed);
      r.topSpeed = Math.max(r.topSpeed, k.speed);
      if (cam) r.cameraJump = Math.max(r.cameraJump, Math.hypot(...k.camera.map((v: number, j: number) => v - cam![j])));
      cam = k.camera;
      const sharp = slow && Math.abs(err) > 0.5 && k.speed > 11;
      return { ...none, throttle: !sharp, brake: sharp, steer: Math.abs(err) < 0.05 ? 0 : err > 0 ? -1 : 1 };
    });
  }), [points, slowTurns] as const);

test('drives a full perimeter lap at speed', async ({ page }) => {
  await open(page);
  const r = await autopilot(page, [[38, 34], [44, 28], [44, -28], [38, -34], [-38, -34], [-44, -28], [-44, 28], [-38, 34], [-26, 34]], false);
  console.log('lap', JSON.stringify(r));
  expect(r.finished).toBe(true);
  expect(r.topSpeed).toBeGreaterThan(21);
  expect(r.minSpeed).toBeGreaterThan(8);
  expect(r.cameraJump).toBeLessThan(2.5);
});

test('weaves through the islands and the centre', async ({ page }) => {
  await open(page);
  await place(page, 0, -31, 0);
  const r = await autopilot(page, [[-2, -14], [-19, -14.5], [-31, -12], [-30.8, 8], [-18, 8], [0, 12], [18, 13.5], [31, 12], [30.8, -8], [18, -8], [0, 0]], true);
  console.log('weave', JSON.stringify(r));
  expect(r.finished).toBe(true);
  expect(r.cameraJump).toBeLessThan(2.5);
});

test('real keys drive, steer, brake, reverse and reset', async ({ page }) => {
  await open(page);
  await page.keyboard.down('w');
  await expect.poll(async () => (await state(page)).speed).toBeGreaterThan(18);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(250);
  expect((await state(page)).yaw).toBeGreaterThan(Math.PI / 2 + 0.1);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('w');
  await page.keyboard.down('ArrowDown');
  await expect.poll(async () => (await state(page)).speed).toBeLessThan(-7);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('r');
  const k = await state(page);
  expect(k.x).toBeCloseTo(-26, 0);
  expect(Math.abs(k.speed)).toBeLessThan(0.5);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('reverses out of a corner and brushes a wall at speed', async ({ page }) => {
  await open(page);
  await place(page, 44, 34, Math.PI / 4);
  await page.keyboard.down('w');
  await page.waitForTimeout(900);
  await page.keyboard.up('w');
  await page.keyboard.down('s');
  await page.keyboard.down('d');
  await expect.poll(async () => { const k = await state(page); return Math.hypot(k.x - 44, k.z - 34); }).toBeGreaterThan(4);
  await page.keyboard.up('s');
  await page.keyboard.up('d');

  await place(page, -30, 34, Math.PI / 2 - 0.2);
  await page.keyboard.down('w');
  await expect.poll(async () => (await state(page)).z).toBeGreaterThan(38.8);
  await page.waitForTimeout(600);
  expect((await state(page)).speed).toBeGreaterThan(18);
});

test('lets go of keys on blur, tab hiding and menu entry', async ({ page }) => {
  await open(page);
  const throttle = () => page.evaluate(() => kartDev.input().throttle);
  for (const lose of [
    () => page.evaluate(() => { dispatchEvent(new Event('blur')); }),
    () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }),
  ]) {
    await page.keyboard.down('w');
    expect(await throttle()).toBe(true);
    await lose();
    expect(await throttle()).toBe(false);
    await page.keyboard.up('w');
  }
  await page.keyboard.down('w');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  expect(await throttle()).toBe(false);
  const before = await state(page);
  await page.waitForTimeout(200);
  expect((await state(page)).x).toBe(before.x);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('ignores driving keys while typing in a field', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const i = document.createElement('input'); i.id = 'probe'; document.body.append(i); i.focus(); });
  await page.keyboard.type('wasd r');
  expect(await page.inputValue('#probe')).toBe('wasd r');
  await page.keyboard.down('w');
  expect(await page.evaluate(() => kartDev.input().throttle)).toBe(false);
});

test('control hint dismisses, stays dismissed and can be reopened', async ({ page }) => {
  await open(page);
  await expect(page.locator('#hint')).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss controls' }).click();
  await page.reload();
  await expect(page.locator('#debug')).toBeVisible();
  await expect(page.locator('#hint')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Show controls' }).click();
  await expect(page.locator('#hint')).toBeVisible();
});

test('same inputs give the same drive at 30 and 60 rendered FPS', async ({ context }) => {
  const drive = async (url: string) => {
    const page = await context.newPage();
    await open(page, url);
    const from = await page.evaluate(() => ({ f: kartDev.info().frame, t: performance.now() }));
    const end = await page.evaluate(() => new Promise<any>((resolve) => {
      let done = false;
      kartDev.place(-26, 34, Math.PI / 2);
      kartDev.script((tick: number) => {
        if (tick === 360 && !done) { done = true; const { x, z, yaw, vx, vz } = kartDev.state(); resolve({ x, z, yaw, vx, vz }); }
        return { throttle: tick < 300, brake: tick >= 330, steer: tick % 120 < 40 ? 1 : tick % 120 < 70 ? -1 : 0, handbrake: tick % 200 > 170 };
      });
    }));
    const to = await page.evaluate(() => ({ f: kartDev.info().frame, t: performance.now() }));
    await page.close();
    return { end, fps: ((to.f - from.f) * 1000) / (to.t - from.t) };
  };
  const slow = await drive('/?fps=30');
  const fast = await drive('/');
  console.log('fps', slow.fps.toFixed(1), fast.fps.toFixed(1));
  expect(slow.fps).toBeLessThan(35);
  expect(fast.fps).toBeGreaterThan(45);
  expect(slow.end).toEqual(fast.end);
});

test('switches graphics in motion and reuses warmed resources', async ({ page }) => {
  await open(page);
  await page.keyboard.down('w');
  await expect.poll(async () => (await state(page)).speed).toBeGreaterThan(5);
  const moving = await state(page);
  await page.keyboard.press('F1');
  expect(await page.evaluate(() => kartDev.info().cel)).toBe(false);
  await expect(page.locator('#debug')).toContainText('F1 Original');
  await expect.poll(async () => (await state(page)).x).toBeGreaterThan(moving.x);
  await page.keyboard.press('F2');
  await expect(page.locator('#debug')).toContainText('F2 Cel-shaded');
  expect(await page.evaluate(() => kartDev.input().throttle)).toBe(true);
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  const frozen = await state(page);
  const cycle = () => page.evaluate(async () => {
    for (const code of ['F1', 'F2']) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code }));
      await new Promise(requestAnimationFrame);
    }
    const { geometries, textures } = kartDev.info();
    return { geometries, textures };
  });
  const warmed = await cycle();
  for (let i = 0; i < 10; i++) expect(await cycle()).toEqual(warmed);
  expect(await state(page)).toEqual(frozen);
});
