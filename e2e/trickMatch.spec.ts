import { expect, test, type Browser } from '@playwright/test';
import { slowLine } from '../tests/net/slowLine';
import { count, film, listen, told } from './meme';
import { arm, begin, Client, comeBack, finish, gather } from './online';
import { rigged } from './rigged';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(90_000);

/** Set to a folder to film both screens. */
const RECORD = process.env.KART_RECORD;
const EAST = Math.PI / 2;
/** An open lane along x on each map. */
const LANE: Record<string, number> = { 'depot-07': 31, 'bellshot-bay': -38 };

async function place(host: Client, who: Client, x: number, z: number, yaw = EAST) {
  await host.dev({ do: 'place', member: await who.you(), x, z, yaw });
  for (const c of [host, who]) await expect.poll(async () => { const { kart } = await c.fighter(await who.you()); return Math.hypot(kart.x - x, kart.z - z); }).toBeLessThan(0.6);
}
const above = (c: Client) => c.page.evaluate(() => document.body.classList.contains('from-above'));
const tricks = async (c: Client) => (await c.state()).tricks;
const steer = (c: Client) => c.page.evaluate(() => kartDev.input().steer as number);
const height = (c: Client) => c.page.evaluate(() => kartDev.state().camera[1] as number);

/** Two in a match, at this round trip. */
async function two(browser: Browser, baseURL: string, map = 'depot-07', rtt = 0, seconds = 300) {
  const lines = rtt ? await Promise.all([0, 1].map(() => slowLine(Number(new URL(baseURL).port), rtt / 2))) : [];
  const { all: [a, b], code } = await gather(browser, ['Ravi', 'Mia'], lines.map((l) => `http://localhost:${l.port}`));
  if (map !== 'depot-07') await a.page.locator(`[data-key="map-${map}"]`).click();
  await expect.poll(async () => (await b.room()).map).toBe(map);
  await begin([a, b], seconds);
  for (const c of [a, b]) await listen(c.page);
  return { a, b, code, end: async (offline = false) => { await finish([a, b], offline); for (const l of lines) l.stop(); } };
}
/** One shot of Control Uday from one to the other, both on the lane. */
async function confuse(host: Client, by: Client, who: Client, z: number, x = -34) {
  await place(host, who, x + 12, z);
  await place(host, by, x, z);
  await arm(host, by, 'controlUday');
  await by.tap();
  await expect.poll(async () => (await who.fighter()).control?.popped, { timeout: 5000 }).toBe(0);
  return (await who.fighter()).control;
}
/** Drives to a place by itself, turning the wheel the other way while that is needed. */
const driveTo = (c: Client, x: number, z: number) => c.page.evaluate(([tx, tz]) => kartDev.online.script((t: number) => {
  const { me } = kartDev.online.state(), { kart } = me, off = Math.atan2(tx - kart.x, tz - kart.z) - kart.yaw, turn = Math.atan2(Math.sin(off), Math.cos(off));
  const way = me.control && t <= me.control.until ? -1 : 1;
  return { throttle: Math.abs(turn) < 1 || Math.hypot(kart.vx, kart.vz) < 5, steer: Math.abs(turn) < 0.04 ? 0 : -Math.sign(turn) * way };
}), [x, z] as const);
/** Where the fakes stand, by the rules that the page itself runs. */
const fakesOf = (c: Client, map: string): Promise<{ index: number; x: number; z: number }[]> => c.page.evaluate(async (id) => {
  const load = (path: string) => import(/* @vite-ignore */ path);
  const [{ decoysOf }, { findMap }] = await Promise.all([load('/src/shared/combat/control.ts'), load('/src/shared/maps.ts')]);
  return decoysOf(findMap(id), kartDev.online.state().me.control);
}, map);

/** Holds Space with an airstrike, for real. */
async function openAim(host: Client, c: Client) {
  await arm(host, c, 'airstrike');
  await c.hold(null);
  await c.page.bringToFront();
  await c.page.keyboard.down('Space');
  await expect.poll(() => above(c)).toBe(true);
  await expect.poll(async () => (await tricks(c)).at).not.toBeNull();
}
/** Moves the mouse until the target is on this place. */
async function point(c: Client, x: number, z: number) {
  let [px, py] = [640, 330];
  await c.page.mouse.move(px - 40, py);
  const at = async (u: number, v: number) => { await c.page.mouse.move(u, v); await c.page.waitForTimeout(40); return (await tricks(c)).at as { x: number; z: number }; };
  for (let i = 0; i < 3; i++) {
    const o = await at(px, py), r = await at(px + 30, py), d = await at(px, py + 30);
    const [a, b, e, f] = [(r.x - o.x) / 30, (d.x - o.x) / 30, (r.z - o.z) / 30, (d.z - o.z) / 30], det = a * f - b * e, [dx, dz] = [x - o.x, z - o.z];
    [px, py] = [px + (dx * f - dz * b) / det, py + (dz * a - dx * e) / det];
  }
  const now = await at(px, py);
  expect(Math.hypot(now.x - x, now.z - z)).toBeLessThan(0.6);
}
const strikes = async (c: Client) => (await c.state()).strikes.length;

for (const [map, rtt] of [['depot-07', 0], ['bellshot-bay', 150]] as const) test(`${map} at ${rtt} ms: the victim drives into a fake crate, then a real one still works`, async ({ browser, baseURL }) => {
  const { a, b, end } = await two(browser, baseURL!, map, rtt), z = LANE[map];
  const cut = RECORD && !rtt ? [await film(b.page, `${RECORD}/fake`)] : [];
  const control = await confuse(a, a, b, z);
  const fakes = await fakesOf(b, map);
  expect(fakes.length).toBeGreaterThan(0);
  await expect.poll(async () => (await tricks(b)).fakes).toBe(fakes.length);
  await expect.poll(async () => (await tricks(a)).dizzy, 'the rival sees the question mark').toBe(1);
  expect((await tricks(a)).fakes, 'and none of the fakes').toBe(0);
  const fuel = (await b.fighter()).kart.fuel;
  await driveTo(b, fakes[0].x, fakes[0].z);
  await expect.poll(async () => count((await told(b.page)).heard, 'decoy_pop'), { timeout: 6000 }).toBe(1);
  await b.page.screenshot({ path: `test-results/match-fake-${map}.png` });
  const at = await b.state();
  expect(at.tricks.laughs).toBeGreaterThan(0);
  expect(at.me.weapon, 'it gives nothing').toBeNull();
  expect(at.me.kart.fuel).toBeLessThanOrEqual(fuel);
  expect(at.me.hp).toBe(100);
  expect((await tricks(b)).fakes).toBeLessThan(fakes.length);
  // A real one, with the wheel still the wrong way round if there is time.
  const { crate, tick } = await b.page.evaluate(async (id) => {
    const { findMap } = await import(/* @vite-ignore */ '/src/shared/maps.ts' as string), s = kartDev.online.state();
    const list = findMap(id).pickups.map((p: any, i: number) => ({ x: p.x, z: p.z, y: p.y ?? 0, i })).filter((p: any) => !s.pickups[p.i].wait && p.y < 0.5);
    return { crate: list.sort((p: any, q: any) => Math.hypot(p.x - s.me.kart.x, p.z - s.me.kart.z) - Math.hypot(q.x - s.me.kart.x, q.z - s.me.kart.z))[0], tick: s.tick };
  }, map);
  await b.hold(null);
  await place(a, b, crate.x, crate.z);
  await expect.poll(async () => (await b.fighter()).weapon, { timeout: 4000 }).not.toBeNull();
  console.log(`${map} ${rtt} ms: popped ${((control.until - tick) / 60).toFixed(1)} s before the end, real crate ${(await b.state()).tick <= control.until ? 'while reversed' : 'after it'}`);
  await expect(b.page.locator('#hud .flip')).toBeHidden({ timeout: 6000 });
  expect((await tricks(b)).fakes).toBe(0);
  await Promise.all(cut.map((stop) => stop()));
  const [mine, theirs] = [await told(a.page), await told(b.page)];
  expect(count(mine.heard, 'decoy_pop'), 'only the victim is told').toBe(0);
  for (const { heard } of [mine, theirs]) for (const once of ['voice control', 'uday_daze']) expect(count(heard, once), once).toBe(1);
  await end();
});

test('a lost line, a knockout and a respawn during a confusion', async ({ browser, baseURL }) => {
  const { a, b, end } = await two(browser, baseURL!);
  const control = await confuse(a, a, b, 31);
  await b.page.evaluate(() => kartDev.online.cut());
  await b.page.waitForTimeout(300);
  await b.playing();
  expect((await b.fighter()).control, 'the same effect, and no longer').toMatchObject({ id: control.id, until: control.until });
  await expect.poll(async () => (await tricks(b)).fakes).toBeGreaterThan(0);
  // Out, by a gun.
  await a.dev({ do: 'hp', member: await b.you(), hp: 5 });
  await arm(a, a, 'machineGun');
  await a.hold({ fire: true });
  await expect.poll(async () => (await b.fighter()).alive, { timeout: 5000 }).toBe(false);
  await a.hold({});
  expect((await b.fighter()).control).toBeNull();
  await expect(b.page.locator('#hud .flip')).toBeHidden();
  await expect.poll(async () => (await tricks(b)).fakes).toBe(0);
  await b.hold(null);
  await comeBack(b.page);
  await expect.poll(async () => (await b.fighter()).alive).toBe(true);
  await place(a, b, -20, 31);
  await b.page.keyboard.down('KeyW');
  await b.page.keyboard.down('KeyD');
  await b.page.waitForTimeout(500);
  expect((await b.fighter()).kart.yaw, 'right is right again').toBeLessThan(EAST - 0.1);
  await b.page.keyboard.up('KeyW');
  await b.page.keyboard.up('KeyD');
  const { heard } = await told(b.page);
  for (const once of ['voice control', 'uday_daze']) expect(count(heard, once), once).toBe(1);
  await end(true);
});

test('online, no way out of aiming calls a strike, and each gives back the camera and the arrows', async ({ browser, baseURL }) => {
  const { a, b, end } = await two(browser, baseURL!);
  const settled = async (weapon: string | null = 'airstrike') => {
    await expect.poll(() => above(a)).toBe(false);
    await expect.poll(() => height(a)).toBeLessThan(9);
    await a.page.waitForTimeout(150);
    expect((await a.fighter()).weapon).toBe(weapon);
    expect([await strikes(a), await strikes(b)]).toEqual([0, 0]);
    await expect(a.page.locator('#hud .aiming')).toBeHidden();
    await a.page.keyboard.down('ArrowLeft');
    expect(await steer(a)).toBe(-1);
    await a.page.keyboard.up('ArrowLeft');
  };
  await place(a, b, 30, 31);
  await place(a, a, -30, 31);
  // Slow taps, let go this many ms after the view opened. Timed in the page, since asking it takes longer than that.
  for (const wait of [0, 60, 110]) {
    await arm(a, a, 'airstrike');
    await a.hold(null);
    const open = await a.page.evaluate((ms) => new Promise<number>((done) => {
      const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', bubbles: true }));
      let from = 0;
      const look = (now: number) => {
        if (!from && document.body.classList.contains('from-above')) from = now;
        if (from && now - from >= ms) { key('keyup'); done(now - from); } else requestAnimationFrame(look);
      };
      key('keydown');
      requestAnimationFrame(look);
    }), wait);
    console.log(`let go ${open.toFixed(0)} ms after opening`);
    expect(open).toBeLessThan(150);
    await settled();
  }
  // Driving goes on under the view from above, and swapped steering does not touch the target.
  await openAim(a, a);
  const from = (await a.fighter()).kart.x;
  await a.page.keyboard.down('KeyW');
  await a.page.waitForTimeout(700);
  expect((await a.fighter()).kart.x).toBeGreaterThan(from + 1);
  await a.page.keyboard.up('KeyW');
  await a.page.keyboard.press('Escape');
  await settled();
  await a.page.keyboard.up('Space');
  // The line drops.
  await openAim(a, a);
  await a.page.evaluate(() => kartDev.online.cut());
  await a.page.waitForTimeout(400);
  await a.playing();
  await a.page.keyboard.up('Space');
  await settled();
  // Hit by Control Uday: the target still goes where the hand does.
  await place(a, a, -20, 31);
  await place(a, b, -32, 31);
  await arm(a, b, 'controlUday');
  await openAim(a, a);
  await b.tap();
  await expect.poll(async () => !!(await a.fighter()).control, { timeout: 4000 }).toBe(true);
  expect(await above(a), 'still aiming').toBe(true);
  const { at } = await tricks(a);
  await a.page.keyboard.down('ArrowRight');
  await a.page.waitForTimeout(300);
  await a.page.keyboard.up('ArrowRight');
  // The map lies with north up or down, so right is one way along x or the other. It is the same way without the effect.
  const moved = (await tricks(a)).at.x - at.x;
  await a.page.keyboard.press('Escape');
  await a.page.keyboard.up('Space');
  await expect.poll(async () => (await a.fighter()).control, { timeout: 8000 }).toBeNull();
  await openAim(a, a);
  const again = (await tricks(a)).at;
  await a.page.keyboard.down('ArrowRight');
  await a.page.waitForTimeout(300);
  await a.page.keyboard.up('ArrowRight');
  expect(Math.sign((await tricks(a)).at.x - again.x)).toBe(Math.sign(moved));
  await a.page.keyboard.press('Escape');
  await a.page.keyboard.up('Space');
  await settled();
  // Knocked out, then back on Space.
  await place(a, a, -20, 31);
  await place(a, b, -32, 31);
  await a.dev({ do: 'hp', member: await a.you(), hp: 5 });
  await arm(a, b, 'machineGun');
  await openAim(a, a);
  await b.hold({ fire: true });
  await expect.poll(async () => (await a.fighter()).alive, { timeout: 5000 }).toBe(false);
  await b.hold({});
  await a.page.keyboard.up('Space');
  await settled(null);
  await comeBack(a.page);
  await expect.poll(async () => (await a.fighter()).alive).toBe(true);
  await settled(null);
  // The match ends, and the next one starts.
  await openAim(a, a);
  await a.dev({ do: 'seconds', seconds: Math.ceil(((await a.state()).tick - 180) / 60) + 1 });
  await expect(a.page.getByRole('button', { name: 'Rematch' })).toBeEnabled({ timeout: 15_000 });
  await a.page.keyboard.up('Space');
  expect(await above(a)).toBe(false);
  await a.dev({ do: 'seconds', seconds: 60 });
  await a.page.getByRole('button', { name: 'Rematch' }).click();
  await a.page.waitForFunction(() => (kartDev.online.state()?.tick ?? 999) < 170, null, { timeout: 8000 });
  await a.playing();
  await settled(null);
  const { heard } = await told(a.page);
  expect(count(heard, 'voice strike') + count(heard, 'strike_ok') + count(heard, 'strike_boom')).toBe(0);
  await end(true);
});

test('two strikes and two confusions at once, someone joining and someone reconnecting in the middle, with bots', async ({ browser }) => {
  const rig = await rigged();
  const { all: [a, b], code } = await gather(browser, ['Ravi', 'Mia'], [rig.url, rig.url]);
  await a.page.getByRole('button', { name: 'Fill with bots' }).click();
  await expect.poll(async () => (await a.room()).members.length).toBe(8);
  await begin([a, b], 300);
  // Bots with nothing to pick up, or one of them may well fire a confusion or call a strike of its own in the middle.
  rig.crate(null);
  for (const m of (await a.room()).members) if (m.bot) await a.dev({ do: 'equip', member: m.id, weapon: null });
  for (const c of [a, b]) await listen(c.page);
  // Bots wander, so both shoot from close by.
  await place(a, a, -6, 31);
  await place(a, b, 0, 31, -EAST);
  await Promise.all([arm(a, a, 'controlUday'), arm(a, b, 'controlUday')]);
  await Promise.all([a.tap(), b.tap()]);
  await expect.poll(async () => [a, b].length === (await Promise.all([a, b].map((c) => c.fighter()))).filter((f) => f.control).length, { timeout: 4000 }).toBe(true);
  for (const c of [a, b]) {
    const s = await c.state();
    expect(s.tricks.dizzy, 'the other one, not oneself').toBe(1);
    expect(s.tricks.fakes).toBeLessThanOrEqual(2);
  }
  await Promise.all([arm(a, a, 'airstrike'), arm(a, b, 'airstrike')]);
  const callAt = (c: Client, x: number, z: number) => c.page.evaluate(([tx, tz]) => {
    let n = 0, done = false;
    kartDev.online.script(() => {
      const s = kartDev.online.state();
      if (done || s.me.weapon !== 'airstrike') return {};
      if (!s.me.aim || s.me.aim.held < 30 || n++ < 1) return { fire: true };
      done = true;
      return { strike: { token: s.me.aims, x: tx, z: tz, yaw: s.me.aim.yaw } };
    });
  }, [x, z] as const);
  await Promise.all([callAt(a, 10, 31), callAt(b, -10, -31)]);
  await expect.poll(() => strikes(a), { timeout: 5000 }).toBe(2);
  const both = (await a.state()).strikes;
  const c = await Client.open(browser, 'Zoya');
  const joining = c.join(code, rig.url).then(() => c.playing()).then(() => listen(c.page));
  await b.page.evaluate(() => kartDev.online.cut());
  await joining;
  await b.playing();
  const late = await c.state();
  if (late.strikes.length) expect(both).toEqual(expect.arrayContaining(late.strikes));
  expect(late.tricks.fakes, 'nobody shows the newcomer a fake').toBe(0);
  for (const p of [a, b, c]) await expect.poll(async () => (await strikes(p)) + (await p.state()).projectiles.filter((o: any) => o.bomb).length, { timeout: 9000 }).toBe(0);
  await a.page.waitForTimeout(400);
  const [one, two, three] = await Promise.all([a, b, c].map((p) => told(p.page)));
  console.log('blasts heard:', [one, two, three].map(({ heard }) => count(heard, 'strike_boom')), 'newcomer saw', late.strikes.length, 'strikes');
  expect(count(one.heard, 'strike_boom')).toBe(16);
  expect(count(two.heard, 'strike_boom')).toBeLessThanOrEqual(16);
  expect(count(two.heard, 'voice strike')).toBeLessThanOrEqual(2);
  expect(count(three.heard, 'voice strike') + count(three.heard, 'voice control')).toBe(0);
  const score = async (p: Client) => (await p.state()).fighters.map((f: any) => [f.id, f.kos, f.deaths]).sort((p: number[], q: number[]) => p[0] - q[0]);
  await expect.poll(async () => JSON.stringify(await score(b)) === JSON.stringify(await score(a)) && JSON.stringify(await score(c)) === JSON.stringify(await score(a))).toBe(true);
  await finish([a, b, c], true);
  await rig.stop();
});

test('a parcel ticks on through aiming and takes its carrier, and a confused thrower still catches the chappal', async ({ browser, baseURL }) => {
  const { a, b, end } = await two(browser, baseURL!);
  // Confused with a chappal in hand.
  await place(a, a, -20, 31);
  await place(a, b, -32, 31);
  await Promise.all([arm(a, a, 'chappal'), arm(a, b, 'controlUday')]);
  await b.tap();
  await expect.poll(async () => !!(await a.fighter()).control, { timeout: 4000 }).toBe(true);
  expect((await a.fighter()).weapon).toBe('chappal');
  await a.page.evaluate(() => {
    let was = false;
    kartDev.online.script(() => {
      const { me } = kartDev.online.state(), open = !!document.querySelector('#hud .catch.open:not([hidden])');
      const fire = !was && me.weapon === 'chappal' && !me.catches && (me.ammo ? !me.cooldown : open);
      was = fire;
      return { fire };
    });
  });
  await expect.poll(async () => (await a.fighter()).catches, { timeout: 5000 }).toBe(1);
  await a.hold(null);
  // A parcel on the one who aims.
  await place(a, a, -20, 31);
  await place(a, b, -32, 31);
  await arm(a, b, 'parcel');
  await b.tap();
  await expect.poll(async () => (await a.state()).parcels[0]?.carrier, { timeout: 5000 }).toBe((await a.fighter()).id);
  const { due } = (await a.state()).parcels[0];
  await a.page.waitForFunction((d) => d - kartDev.online.state().tick < 200, due, { timeout: 8000 });
  await openAim(a, a);
  await a.page.waitForTimeout(500);
  expect((await a.state()).parcels[0].due).toBe(due);
  await a.page.screenshot({ path: 'test-results/match-aim-parcel.png' });
  await expect.poll(async () => (await a.fighter()).alive, { timeout: 5000 }).toBe(false);
  await expect.poll(() => above(a)).toBe(false);
  await a.page.keyboard.up('Space');
  await a.page.waitForTimeout(300);
  for (const c of [a, b]) {
    expect(await strikes(c)).toBe(0);
    expect((await c.fighter(await b.you())).kos).toBe(1);
  }
  expect(count((await told(a.page)).heard, 'voice strike')).toBe(0);
  await end();
});

test('a strike aimed by mouse, one bomb batted back at whoever called it', async ({ browser, baseURL }) => {
  const { a, b, end } = await two(browser, baseURL!), z = 30, angle = EAST + 0.6;
  await place(a, b, -19.5, z, angle);
  await place(a, a, -19.5 + Math.sin(angle) * 11, z + Math.cos(angle) * 11, EAST);
  await a.dev({ do: 'hp', member: await a.you(), hp: 30 });
  await arm(a, b, 'bat');
  const cut = RECORD ? await Promise.all([a, b].map((c) => film(c.page, `${RECORD}/strike-${c.name}`))) : [];
  await openAim(a, a);
  await point(a, 0, z);
  await a.page.screenshot({ path: 'test-results/match-aim.png' });
  await b.page.evaluate(() => {
    let swung = 0;
    kartDev.online.script(() => {
      const s = kartDev.online.state(), k = s.me.kart;
      const near = s.projectiles.some((p: any) => p.bomb && !p.bomb.turned && p.y < 7.5 && Math.hypot(p.x - k.x, p.z - k.z) < 3.4);
      if (near && !swung) swung = s.tick;
      return { fire: !!swung && s.tick < swung + 3 };
    });
  });
  await a.page.keyboard.up('Space');
  await expect.poll(() => strikes(b)).toBe(1);
  await expect.poll(async () => (await a.fighter()).alive, { timeout: 6000 }).toBe(false);
  for (const c of [a, b]) {
    await expect.poll(async () => (await c.fighter(await b.you())).kos).toBe(1);
    expect(await c.fighter(await b.you())).toMatchObject({ alive: true, deaths: 0, kos: 1 });
    expect(await c.fighter(await a.you())).toMatchObject({ deaths: 1, kos: 0 });
  }
  await expect.poll(() => strikes(a), { timeout: 5000 }).toBe(0);
  await a.page.waitForTimeout(cut.length ? 1500 : 200);
  await Promise.all(cut.map((stop) => stop()));
  for (const c of [a, b]) {
    const { heard } = await told(c.page);
    for (const [key, n] of [['voice strike', 1], ['strike_jet', 1], ['strike_boom', 8]] as const) expect(count(heard, key), key).toBe(n);
  }
  await end();
});
