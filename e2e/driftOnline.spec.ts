import { expect, test, type Page } from '@playwright/test';
import { Player } from '../tests/net/harness';
import { slowLine } from '../tests/net/slowLine';
import { DEFAULT_LOOK, type Look } from '../src/shared/net/looks';
import { begin, Client, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.setTimeout(90_000);

/** Clear lines on both maps: where a drift starts and which way it turns, somewhere to watch it from, and two fair ways to a large pad. */
const PLACES = {
  'depot-07': { drift: [-12, -12, -1], watch: [6, -8], pad: 0, from: Math.PI / 2 },
  'bellshot-bay': { drift: [-40, -38, 1], watch: [-12, -36], pad: 2, from: Math.PI / 4 },
} as const;
type MapId = keyof typeof PLACES;
/** Eight clear starts: x, z, quarter turns of heading, and which way to drift. */
const STARTS: Record<MapId, readonly (readonly [number, number, number, number])[]> = {
  'depot-07': [[-12, -12, 1, -1], [-40, 12, 1, -1], [-16, 28, 2, -1], [0, 24, 2, -1], [10, 0, 3, -1], [14, -34, 0, 1], [34, -36, 0, -1], [26, -14, 3, -1]],
  'bellshot-bay': [[-44, -50, 1, 1], [-80, -50, 1, -1], [-56, 38, 1, 1], [-80, 50, 1, 1], [44, 50, 3, 1], [80, 50, 3, -1], [56, -38, 3, 1], [80, -50, 3, 1]],
};
/** Which moment a borrowed sound stands for. Pitch tells the tiers apart, within the slight variation each cue has. */
const CUES: [string, string, number][] = [['blue', 'ui_select', 1], ['orange', 'shield_on', 1.62], ['purple', 'shield_on', 2.05], ['go1', 'grenade_throw', 1.15], ['go2', 'grenade_throw', 1], ['go3', 'grenade_throw', 0.82]];

/** Notes every one-shot sound with when it was asked for, and each time a kart's trail starts to sound. */
const listen = (page: Page) => page.evaluate(() => {
  const w = window as any;
  w.log = []; w.trails = [];
  if (w.listening) return;
  w.listening = true;
  const { audio } = kartDev, effect = audio.effect, live = new Set<string>();
  audio.effect = function (key: string, at: any, shape: any) {
    // Whose it was, by where it came from. A grenade really thrown has the same sound as a release, but no range of its own.
    const s = at && kartDev.online.state(), gap = (f: any) => Math.hypot(f.kart.x - at.x, f.kart.z - at.z);
    const by = s ? s.fighters.filter((f: any) => f.id !== s.me.id).sort((a: any, b: any) => gap(a) - gap(b))[0]?.id : null;
    w.log.push({ key, rate: shape?.rate ?? 1, far: !!at, t: performance.now(), by, thrown: key === 'grenade_throw' && shape?.range === undefined });
    return effect.apply(this, [key, at, shape]);
  };
  const look = () => {
    for (const [id, s] of audio.streams) if (id.endsWith('.trail') && !live.has(id)) { live.add(id); w.trails.push([id, s.key]); }
    for (const id of live) if (!audio.streams.has(id)) live.delete(id);
    requestAnimationFrame(look);
  };
  look();
});
const log = (page: Page): Promise<{ key: string; rate: number; far: boolean; t: number; by: number | null; thrown: boolean }[]> => page.evaluate(() => (window as any).log);
const moments = async (page: Page, far: boolean, by?: number) => (await log(page)).filter((h) => h.far === far && !h.thrown && (by === undefined || h.by === by))
  .map((h) => CUES.find(([, key, rate]) => key === h.key && Math.abs(h.rate - rate) < 0.05)?.[0]).filter(Boolean);
const wear = (page: Page, look: Partial<Look>) => page.addInitScript((l) => localStorage.setItem('kart-arena.loadout', JSON.stringify({ v: 1, look: l })), { ...DEFAULT_LOOK, ...look });
const seen = async (c: Client, id: number) => (await c.state()).fighters.find((f: any) => f.id === id);
const put = async (host: Client, who: Client, x: number, z: number, yaw: number, all: Client[]) => {
  const member = await who.you();
  await host.dev({ do: 'place', member, x, z, yaw });
  for (const c of all) await expect.poll(async () => { const { kart: k } = await c.fighter(member); return Math.hypot(k.x - x, k.z - z); }, { timeout: 8000 }).toBeLessThan(0.4);
};
/** Up to speed, a slide of `ticks`, then straight on. */
const drift = (page: Page, side: number, ticks = 135) => page.evaluate(([s, n]) => {
  let from = 0;
  kartDev.online.script((t: number) => { from ||= t; const at = t - from, slide = at > 80 && at < 80 + n; return { throttle: at < 330, handbrake: slide, steer: slide ? s : 0 }; });
}, [side, ticks]);
const pick = async (map: MapId, all: Client[]) => {
  if (map === 'bellshot-bay') await all[0].page.getByRole('button', { name: 'Bellshot Bay' }).click();
  for (const c of all) await expect.poll(async () => (await c.room()).map).toBe(map);
};

for (const map of ['depot-07', 'bellshot-bay'] as const) for (const rtt of [0, 100, 200]) {
  test(`${map} at ${rtt} ms: a rival's drift, its release and a contested pad`, async ({ browser, baseURL }) => {
    const { drift: [x, z, side], watch, pad, from } = PLACES[map];
    const port = Number(new URL(baseURL!).port);
    const lines = rtt ? await Promise.all([0, 1].map(() => slowLine(port, rtt / 2))) : [];
    const [a, b] = [await Client.open(browser, 'Ravi'), await Client.open(browser, 'Mia')];
    await wear(a.page, { trail: 'starfall' });
    const at = lines.map((l) => `http://localhost:${l.port}`);
    const code = await a.create(`${at[0] ?? ''}/`);
    await b.join(code, at[1] ?? '');
    await pick(map, [a, b]);
    await begin([a, b], 300);
    const id = (await a.fighter()).id;

    await put(a, a, x, z, Math.PI / 2, [a, b]);
    await put(a, b, watch[0], watch[1], 0, [a, b]);
    await b.page.waitForTimeout(rtt + 400);
    for (const c of [a, b]) await listen(c.page);
    await drift(a.page, side);
    // The gauge is only ever about your own kart.
    await expect.poll(async () => (await seen(b, id)).kart.drift, { timeout: 8000, intervals: [30] }).toBeGreaterThan(110);
    await b.page.screenshot({ path: `test-results/online-${map}-${rtt}-rival-charge.png` });
    await a.page.screenshot({ path: `test-results/online-${map}-${rtt}-driver-charge.png` });
    await expect(b.page.locator('#hud .drift.on')).toHaveCount(0);
    await expect.poll(async () => (await seen(b, id)).kart.boosting, { timeout: 4000, intervals: [20] }).toBe(2);
    await b.page.waitForTimeout(150);
    await b.page.screenshot({ path: `test-results/online-${map}-${rtt}-rival-release.png` });
    await expect.poll(async () => (await seen(b, id)).kart.burst, { timeout: 5000 }).toBe(0);
    await a.page.waitForTimeout(rtt + 300);
    await a.hold(null);
    const all = ['blue', 'orange', 'purple', 'go3'];
    expect(await moments(a.page, false)).toEqual(all);
    expect(await moments(b.page, true)).toEqual(all);
    for (const c of [a, b]) expect(await c.page.evaluate(() => (window as any).trails)).toEqual([[`kart${id}.trail`, 'starfall']]);

    // Both at the same large pad from the same distance, burning fuel on the way.
    const p = (await a.state()).pads[pad];
    await put(a, a, p.x - Math.sin(from) * 16, p.z - Math.cos(from) * 16, from, [a, b]);
    await put(a, b, p.x + Math.sin(from) * 16, p.z + Math.cos(from) * 16, from + Math.PI, [a, b]);
    await a.page.waitForTimeout(rtt + 400);
    for (const c of [a, b]) await listen(c.page);
    const start = Math.max(...await Promise.all([a, b].map(async (c) => (await c.state()).tick))) + 60;
    for (const c of [a, b]) await c.page.evaluate((s) => kartDev.online.script((t: number) => ({ throttle: t >= s && t < s + 75, boost: t >= s && t < s + 75, brake: t >= s + 75 && t < s + 110 })), start);
    for (const c of [a, b]) await expect.poll(async () => (await c.state()).pads[pad].wait, { timeout: 6000, intervals: [30] }).toBeGreaterThan(0);
    await b.page.screenshot({ path: `test-results/online-${map}-${rtt}-pad-spent.png` });
    await a.page.waitForTimeout(rtt + 700);
    const tanks = await Promise.all([a, b].map(async (c) => (await c.state()).fighters.map((f: any) => f.kart.fuel).sort((m: number, n: number) => m - n)));
    const waits = await Promise.all([a, b].map(async (c) => { const s = await c.state(); return s.tick + s.pads[pad].wait; }));
    // A large pad's own pitch, since a weapon crate on the way sounds the same otherwise.
    const pickups = await Promise.all([a, b].map(async (c) => (await log(c.page)).filter((h) => h.key === 'crate_pickup' && Math.abs(h.rate - 1.05) < 0.02).length));
    console.log(`${map} ${rtt} ms pad race:`, JSON.stringify({ tanks: tanks.map((t) => t.map((f: number) => +f.toFixed(1))), returnsAt: waits, pickups }));
    // One tank filled, the same one everywhere, and one shared moment for its return.
    for (const t of tanks) { expect(t[0]).toBeLessThan(90); expect(t[1]).toBeGreaterThan(90); }
    expect(Math.abs(tanks[0][0] - tanks[1][0])).toBeLessThan(3);
    expect(Math.abs(waits[0] - waits[1])).toBeLessThanOrEqual(2);
    // Whoever only thought they had it hears their own guess and then the real winner. Nobody hears more.
    expect(Math.min(...pickups)).toBe(1);
    expect(Math.max(...pickups)).toBeLessThanOrEqual(2);
    for (const c of [a, b]) await expect.poll(async () => (await c.state()).pads[pad].wait, { timeout: 12_000 }).toBe(0);
    await a.page.waitForTimeout(rtt + 200);
    for (const c of [a, b]) expect((await log(c.page)).filter((h) => h.key === 'crate_back' && Math.abs(h.rate - 0.85) < 0.03)).toHaveLength(1);
    await finish([a, b]);
    for (const l of lines) l.stop();
  });
}

test('joining late and coming back mid-drift: fuel and pads are right, no charge is kept, and nothing old is heard', async ({ browser }) => {
  const { all: [a, b], code } = await gather(browser, ['Ravi', 'Mia']);
  await pick('bellshot-bay', [a, b]);
  await begin([a, b], 300);
  // Open sand with room to keep sliding, and somewhere in earshot to watch from.
  const [x, z, side] = [-44, -50, 1];
  const id = (await a.fighter()).id;
  await put(a, b, -32, -44, 0, [a, b]);
  /** Burns some fuel getting up to speed, then slides and stays in it. */
  const slide = async () => {
    await put(a, a, x, z, Math.PI / 2, [a, b]);
    await a.page.evaluate((s) => {
      let from = 0;
      kartDev.online.script((t: number) => { from ||= t; const n = t - from; return { throttle: true, boost: n < 40, handbrake: n > 80, steer: n > 80 ? s : 0 }; });
    }, side);
    await expect.poll(async () => (await a.state()).me.kart.drift, { timeout: 8000, intervals: [20] }).toBeGreaterThan(40);
  };

  // A spent pad for the newcomer to find.
  const pad = (await a.state()).pads.find((p: any) => p.kind === 'large' && p.z < -40);
  await put(a, a, pad.x - 16 * Math.SQRT1_2, pad.z - 16 * Math.SQRT1_2, Math.PI / 4, [a, b]);
  await a.hold({ throttle: true, boost: true });
  await expect.poll(async () => (await a.state()).pads[pad.id].wait, { timeout: 5000, intervals: [30] }).toBeGreaterThan(0);
  await a.hold(null);
  const c = await Client.open(browser, 'Zoya');
  await c.goto(`/?room=${code}`);
  await listen(c.page);
  await c.page.getByLabel('Your name').fill('Zoya');
  await slide();
  await c.page.getByRole('button', { name: 'Join room' }).click();
  await c.playing();
  const [host, late] = [await a.state(), await c.state()];
  expect(host.pads[pad.id].wait).toBeGreaterThan(0);
  expect(late.pads.map((p: any) => p.wait > 0)).toEqual(host.pads.map((p: any) => p.wait > 0));
  expect(Math.abs(late.fighters.find((f: any) => f.id === id).kart.fuel - host.me.kart.fuel)).toBeLessThan(3);
  await a.hold(null);
  await expect.poll(async () => (await seen(c, id)).kart.burst, { timeout: 5000 }).toBe(0);
  // At most what happened after they arrived: never a tier twice.
  const caught = await moments(c.page, true);
  expect(new Set(caught).size).toBe(caught.length);

  for (const way of ['dropped line', 'refresh'] as const) {
    await listen(b.page);
    await slide();
    const { fuel } = (await a.state()).me.kart;
    expect(fuel).toBeLessThan(90);
    if (way === 'refresh') { await a.page.goto('about:blank'); await a.page.waitForTimeout(600); await a.goto(`/?room=${code}`); }
    else await a.page.evaluate(() => { kartDev.online.script(null); kartDev.online.cut(); });
    await expect.poll(async () => (await b.fighter(await a.you().catch(() => 0) || undefined))?.kart.drift ?? 0, { timeout: 6000 }).toBe(0);
    await a.playing(5);
    await a.page.waitForTimeout(500);
    const [mine, theirs] = [(await a.state()).me.kart, (await seen(b, id)).kart];
    console.log(way, JSON.stringify({ before: +fuel.toFixed(1), mine: +mine.fuel.toFixed(1), theirs: +theirs.fuel.toFixed(1) }));
    expect(Math.abs(mine.fuel - theirs.fuel)).toBeLessThan(1);
    // Fuel may only have crept back at its usual 5 a second, never been refilled.
    expect(mine.fuel).toBeLessThan(fuel + 12);
    expect(mine.fuel).toBeGreaterThan(fuel - 1);
    expect(mine).toMatchObject({ drift: 0, burst: 0, boosting: 0 });
    expect((await moments(b.page, true)).filter((m) => m!.startsWith('go')), way).toEqual([]);
  }

  // And the next drift works as usual on every screen.
  await put(a, a, x, z, Math.PI / 2, [a, b, c]);
  await a.page.waitForTimeout(400);
  for (const p of [a, b]) await listen(p.page);
  await drift(a.page, side);
  await expect.poll(async () => (await seen(b, id)).kart.boosting, { timeout: 8000, intervals: [30] }).toBe(2);
  await a.page.waitForTimeout(400);
  expect(await moments(a.page, false)).toEqual(['blue', 'orange', 'purple', 'go3']);
  expect(await moments(b.page, true)).toEqual(['blue', 'orange', 'purple', 'go3']);
  await a.hold(null);
  await finish([a, b, c], true);
});

for (const map of ['depot-07', 'bellshot-bay'] as const) test(`eight karts drift and fight on ${map}: every rival's cues match what they did`, async ({ browser, baseURL }) => {
  const c = await Client.open(browser, 'Ravi');
  const code = await c.create();
  await pick(map, [c]);
  const bots = Array.from({ length: 7 }, () => new Player(Number(new URL(baseURL!).port)));
  const trails = ['afterburner', 'live-wire', 'starfall', 'pixel-rush', 'ink-splash', 'quack-attack', 'none'];
  for (const [i, b] of bots.entries()) expect((await b.join(code, `Bot ${i + 1}`, { ...DEFAULT_LOOK, trail: trails[i] } as Look)).ok).toBe(true);
  await begin([c]);
  await listen(c.page);
  // Each starts on a line with room for a whole drift, and every round starts again from there.
  const starts = STARTS[map], members = [await c.you(), ...bots.map((b) => b.welcome.you)];
  const run = ([, , , side]: readonly number[], n: number) => { const slide = n > 80 && n < 215; return { throttle: true, handbrake: slide, steer: slide ? side : 0, fire: n > 80 && n % 50 < 5 }; };
  const before = (await c.state()).stats;
  // No grenades: a drift's release borrows the sound of throwing one.
  for (const weapon of ['rocket', 'machineGun', 'landmine', 'bat']) {
    for (const b of bots) b.drive = () => ({});
    await c.hold({});
    for (const [i, member] of members.entries()) {
      const [x, z, turn] = starts[i];
      await c.dev({ do: 'place', member, x, z, yaw: turn * Math.PI / 2 });
      await c.dev({ do: 'equip', member, weapon });
    }
    await c.page.waitForTimeout(300);
    const from = (await c.state()).tick;
    for (const [i, b] of bots.entries()) b.drive = (t) => run(starts[i + 1], t - from);
    await c.page.evaluate(([s, f]) => kartDev.online.script((t: number) => { const n = t - f, slide = n > 80 && n < 215; return { throttle: true, handbrake: slide, steer: slide ? s : 0, fire: n > 80 && n % 50 < 5 }; }), [starts[0][3], from] as const);
    await c.page.waitForTimeout(3300);
    if (weapon === 'machineGun') await c.page.screenshot({ path: `test-results/online-${map}-eight.png` });
    await c.page.waitForTimeout(700);
  }
  await c.hold(null);
  for (const b of bots) b.drive = () => ({});
  await c.page.waitForTimeout(500);
  const { stats, fighters, tick, pads } = await c.state();
  const paid = bots.map((b) => b.events.filter((e) => e.type === 'driftBoost' && e.fighter === b.me.id).length);
  const heard = await moments(c.page, true);
  console.log(map, JSON.stringify({ paid, releasesHeard: heard.filter((m) => m!.startsWith('go')).length, corrections: stats.corrections - before.corrections, resyncs: stats.resyncs - before.resyncs, largest: stats.largest, kos: fighters.reduce((n: number, f: any) => n + f.kos, 0) }));
  expect(paid.reduce((a, b) => a + b)).toBeGreaterThan(4);
  // Asked for once each, rival by rival. How far they carry is up to the speakers. Karts knocked out on the way may find a
  // grenade in a crate, and throwing that is not a release.
  const released = await Promise.all(bots.map(async (b) => (await moments(c.page, true, b.me.id)).filter((m) => m!.startsWith('go')).length));
  expect(released).toEqual(paid);
  expect(stats.resyncs - before.resyncs).toBe(0);
  for (const b of bots) {
    for (const p of pads) expect(Math.abs(b.world.tick + b.world.pads[p.id].wait - tick - p.wait) < 40 || !p.wait || !b.world.pads[p.id].wait).toBe(true);
    b.stop();
  }
  await finish([c]);
});
