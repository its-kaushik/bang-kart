import { expect, test } from '@playwright/test';
import { DECOYS as D, STEALTH as S, ticks } from '../src/shared/combat/config';
import { askSplit } from '../src/shared/combat/doubles';
import { liftOf } from '../src/shared/combat/lift';
import { popDouble } from '../src/shared/combat/split';
import { equip } from '../src/shared/combat/world';
import { slowLine } from '../tests/net/slowLine';
import { count, film, listen, told } from './meme';
import { arm, begin, Client, finish, gather } from './online';
import { rigged } from './rigged';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(150_000);
/** Set to a folder to film the first two players' screens. */
const RECORD = process.env.KART_RECORD;
/** A server with the build of the phase before, protocol 14. */
const OLD = process.env.KART_OLD_URL;
const EAST = Math.PI / 2;

/** Open ground along x on each map, and somewhere with a solid in between. */
const PLACE = { 'depot-07': { z: 31, x: -14 }, 'bellshot-bay': { z: -38, x: -4 } } as const;
const PARTS = ['india', 'defences', 'guna', 'fooled', 'parcel', 'hooks', 'copies', 'comings'] as const;

/** Notes every loudness of every lasting sound, all names on screen, and the largest step of any body and of the camera. */
const probe = (c: Client) => c.page.evaluate(() => {
  const w = window as any, { audio } = kartDev, { stream, stopStream } = audio;
  w.gains = {}; w.track = null;
  audio.stream = function (id: string, key: string, shape: any) { w.gains[id] = shape.gain; return stream.call(this, id, key, shape); };
  audio.stopStream = function (id: string) { delete w.gains[id]; return stopStream.call(this, id); };
  let last: any[] = [], cam: number[] | null = null, at = performance.now();
  const look = () => {
    const s = kartDev.online.state(), t = performance.now(), dt = (t - at) / 1000, now = (s?.bodies ?? []) as any[], eye = kartDev.state().camera as number[];
    if (w.track && now.length === last.length && now.length > 1) {
      for (const b of now) {
        // Whoever drives it: the nearest body of the frame before, beyond what its speed explains.
        const step = Math.min(...last.map((o) => Math.hypot(o.x - b.x, o.z - b.z))) - Math.max(b.v, 4) * dt;
        w.track.body = Math.max(w.track.body, step);
      }
      if (cam) w.track.camera = Math.max(w.track.camera, Math.hypot(eye[0] - cam[0], eye[1] - cam[1], eye[2] - cam[2]));
      w.track.frames++;
      for (const b of now) (w.track.veils[b.id] ??= new Set()).add(b.veil);
    }
    if (w.track) for (const box of document.querySelectorAll<HTMLElement>('#hud .stealth .card, #hud .decoys .card, #hud .decoys-over > .card, #hud .decoys-over > .scam, #hud .stealth-heart')) if (!box.hidden) w.track.cards[`${box.className.split(' ')[0]} ${box.querySelector('b,strong')?.textContent?.trim() ?? box.textContent!.trim()}`] ??= Math.round(t - w.track.from);
    [last, cam, at] = [now, eye, t];
    requestAnimationFrame(look);
  };
  look();
});
const track = (c: Client) => c.page.evaluate(() => { (window as any).track = { body: 0, camera: 0, frames: 0, veils: {}, cards: {}, from: performance.now() }; });
const tracked = (c: Client): Promise<{ body: number; camera: number; frames: number; veils: Record<string, string[]>; cards: Record<string, number> }> => c.page.evaluate(() => {
  const { track: t } = window as any;
  (window as any).track = null;
  return { ...t, veils: Object.fromEntries(Object.entries(t.veils).map(([k, v]) => [k, [...(v as Set<string>)]])) };
});
/** How loud this fighter's engine is on that page. */
const engine = (c: Client, id: number): Promise<number> => c.page.evaluate((n) => Object.entries((window as any).gains).filter(([k]) => new RegExp(`^kart${n}\\.(\\d|rattle)$`).test(k)).reduce((sum, [, g]) => sum + (g as number), 0), id);
/** How many name tags with this name are on screen. */
const names = (c: Client, name: string) => c.page.evaluate((n) => [...document.querySelectorAll<HTMLElement>('.m-names > span')].filter((e) => e.textContent === n && e.style.visibility === 'visible').length, name);
/** Real keys. */
const space = (c: Client) => c.page.keyboard.press('Space', { delay: 70 });

for (const [map, rtt] of [['depot-07', 0], ['bellshot-bay', 150]] as const) for (const part of PARTS) test(`${map} at ${rtt} ms: ${part}`, async ({ browser }) => {
  const server = await rigged();
  const lines = rtt ? await Promise.all([0, 1, 2].map(() => slowLine(server.port, rtt / 2))) : [];
  const origins = [0, 1, 2].map((i) => (lines[i] ? `http://localhost:${lines[i].port}` : server.url));
  const { all, code } = await gather(browser, ['Ravi', 'Mia', 'Zoya'], origins), [a, b, c] = all, { z, x: X } = PLACE[map];
  if (map !== 'depot-07') await a.page.locator(`[data-key="map-${map}"]`).click();
  await expect.poll(async () => (await c.room()).map).toBe(map);
  await begin(all, 600);
  for (const p of all) { await listen(p.page); await probe(p); }
  const ids = await Promise.all(all.map(async (p) => (await p.fighter()).id));
  const world = () => server.world();
  const real = (i: number) => world().fighters.find((f) => f.id === ids[i])!;
  const put = async (who: Client, x: number, dz = 0, yaw = EAST, y = 0, at: number = z) => {
    await a.dev({ do: 'place', member: await who.you(), x, z: at + dz, yaw, y });
    for (const p of all) await expect.poll(async () => { const { kart } = await p.fighter(await who.you()); return Math.hypot(kart.x - x, kart.z - at - dz); }).toBeLessThan(0.8);
  };
  const fresh = async () => {
    server.crate(null);
    for (const p of all) await p.hold({});
    for (const [i, p] of all.entries()) { if (!real(i).alive) await p.respawn(); equip(real(i), null); }
    await expect.poll(() => [0, 1, 2].every((i) => real(i).alive && !real(i).weapon && !real(i).cloak) && !world().lifts.length && !world().parcels.length && !world().projectiles.length && !world().splits.length && !world().tows.length, { timeout: 15_000 }).toBe(true);
    for (const [i, p] of all.entries()) { real(i).hp = 100; real(i).protection = real(i).burn = 0; await a.dev({ do: 'place', member: await p.you(), x: X + 14 + i * 5, z, yaw: EAST, y: 0 }); }
    server.events.length = 0;
    for (const p of all) await p.page.evaluate(() => { (window as any).heard.length = 0; });
    await a.page.waitForTimeout(150 + rtt);
  };
  /** Every page and the server agree on health, score and items. */
  const agree = async () => {
    const plain = (s: any) => JSON.stringify([s.splits.length, s.parcels.length, ...ids.map((id) => { const f = s.fighters.find((o: any) => o.id === id); return [f.alive, Math.round(f.hp), f.kos, f.deaths, f.weapon, f.ammo, !!f.cloak, f.stack?.copies ?? 0]; })]);
    for (const p of all) await expect.poll(async () => { const [theirs, truth] = [plain(await p.state()), plain(world())]; return theirs === truth ? 'same' : `${p.name} ${theirs} server ${truth}`; }, { timeout: 4000 }).toBe('same');
  };
  const heard = async (p: Client, key: string) => count((await told(p.page)).heard, key);
  const scores = () => [0, 1, 2].map((i) => [real(i).kos, real(i).deaths]);
  const shot = (p: Client, name: string) => p.page.screenshot({ path: `${process.env.KART_SHOTS ?? "test-results"}/illusionMatch-${map}-${name}.png` });
  /** Names are drawn under every card of the combat HUD, whatever their place on screen. */
  const under = async (p: Client) => expect(await p.page.evaluate(() => {
    const [names, hud] = ['match-names', 'hud'].map((id) => document.getElementById(id)!), layer = (e: HTMLElement) => getComputedStyle(e).zIndex;
    return { shown: !names.hidden && getComputedStyle(names).display !== 'none', beside: names.parentElement === hud.parentElement, first: !!(names.compareDocumentPosition(hud) & Node.DOCUMENT_POSITION_FOLLOWING), names: layer(names), hud: layer(hud) };
  })).toEqual({ shown: true, beside: true, first: true, names: 'auto', hud: 'auto' });
  /** The same moment on other common laptops. */
  const laptops = async (p: Client, name: string) => {
    const was = p.page.viewportSize()!;
    for (const [width, height] of [[1366, 768], [1440, 900]]) { await p.page.setViewportSize({ width, height }); await p.page.waitForTimeout(80); await shot(p, `${name}-${width}`); }
    await p.page.setViewportSize(was);
  };
  /** Presses once the server has the item, and waits for what that does. */
  const press = async (p: Client, done: () => unknown, timeout = 3000) => { await p.hold(null); await p.page.bringToFront(); await space(p); await expect.poll(() => !!done(), { timeout, intervals: [15] }).toBe(true); };
  const hide = async (p: Client, i: number) => { await arm(a, p, 'stealth'); await press(p, () => real(i).cloak); return structuredClone(real(i).cloak!); };
  const splitUp = async (p: Client, i: number) => { await arm(a, p, 'decoys'); await press(p, () => world().splits.some((s) => s.owner === ids[i])); return world().splits.find((s) => s.owner === ids[i])!; };
  /** SCRIPTED: moves a double, standing still, for as long as the test wants it there. */
  const pin = (id: number, x: number, dz = 0, yaw = -EAST, y = 0, at: number = z) => {
    const d = world().splits.flatMap((s) => s.doubles).find((o) => o.id === id)!;
    const still = () => Object.assign(d.kart, { x, y, z: at + dz, yaw, vx: 0, vy: 0, vz: 0, yawRate: 0, air: 0, pitch: 0, roll: 0 });
    still();
    const timer = setInterval(still, 4);
    return () => clearInterval(timer);
  };
  /** Where to cut the film. */
  const mark = (what: string) => { if (RECORD) console.log(`CUT ${part} ${what} ${(Date.now() / 1000).toFixed(2)}`); };
  const stops = RECORD && (part === 'defences' || part === 'fooled' || part === 'guna') ? [await film(a.page, `${RECORD}/${map}-${part}-ravi`), await film(b.page, `${RECORD}/${map}-${part}-mia`)] : [];

  if (part === 'india') await test.step('1 to 3: only its driver sees and hears it, and the clues stay', async () => {
    await fresh();
    await put(a, X - 14); await put(b, X, 0, -EAST); await put(c, X + 14, 0, -EAST);
    for (const p of [b, c]) await expect.poll(() => names(p, 'Ravi')).toBe(1);
    await expect.poll(() => engine(b, ids[0])).toBeGreaterThan(0);
    const cloak = await hide(a, 0);
    for (const p of [b, c]) await expect.poll(async () => (await p.state()).bodies.find((o: any) => o.id === ids[0])).toMatchObject({ hidden: true, veil: 'gone' });
    await expect.poll(async () => (await a.state()).bodies.find((o: any) => o.id === ids[0])).toMatchObject({ hidden: false, veil: 'ghost' });
    await a.page.waitForTimeout(450);
    for (const p of [b, c]) {
      expect(await names(p, 'Ravi'), `${p.name} sees no name`).toBe(0);
      expect(await engine(p, ids[0]), `${p.name} hears no engine`).toBe(0);
      await expect(p.page.locator('#hud .stealth .own')).toBeHidden();
      await expect(p.page.locator('#hud .stealth-heart')).toBeHidden();
      expect([await heard(p, 'voice invisible'), await heard(p, 'stealth_vanish')]).toEqual([0, 0]);
      expect(server.of('activate').length).toBe(1);
    }
    expect([await heard(a, 'voice invisible'), await heard(a, 'stealth_vanish')]).toEqual([1, 1]);
    expect(await engine(a, ids[0])).toBeGreaterThan(0);
    for (const [p, n] of [[a, 'owner'], [b, 'rival'], [c, 'observer']] as const) await shot(p, `hidden-${n}`);
    // Nearer: a heart, for whoever is within ten metres, and louder the nearer.
    await put(a, X - 8);
    await expect(b.page.locator('#hud .stealth-heart')).toBeVisible();
    await expect(c.page.locator('#hud .stealth-heart')).toBeHidden();
    const near = () => b.page.evaluate(() => Number(document.querySelector<HTMLElement>('#hud .stealth-heart')!.style.getPropertyValue('--near')));
    await expect.poll(near).toBeGreaterThan(0.02);
    await b.page.waitForTimeout(500);
    const far = await near();
    await put(a, X - 4);
    await b.page.waitForTimeout(500);
    expect(await near()).toBeGreaterThan(far + 0.2);
    expect(await heard(b, 'stealth_heart')).toBeGreaterThan(1);
    expect([await heard(a, 'stealth_heart'), await heard(c, 'stealth_heart')]).toEqual([0, 0]);
    await shot(b, 'heart');
    for (const p of [b, c]) await track(p);
    await expect.poll(() => server.of('stealthEnd').length, { timeout: 9000 }).toBe(1);
    expect(server.of('stealthEnd')[0]).toMatchObject({ reason: 'timeout', tick: cloak.until });
    await b.page.waitForTimeout(300 + rtt);
    for (const p of [b, c]) { const seen = (await tracked(p)).veils[ids[0]]; expect(seen, `${p.name} sees it flicker`).toContain('shade'); expect(seen).toContain('gone'); }
    await expect.poll(async () => (await b.state()).bodies.find((o: any) => o.id === ids[0]).hidden).toBe(false);
    expect([real(0).weapon, real(0).stall, server.of('ko').length]).toEqual([null, 0, 0]);
    await agree();
  });

  if (part === 'india') await test.step('3: sliding, it still leaves tyre marks and smoke for everybody', async () => {
    await fresh();
    await put(a, X - 10, 0, -EAST); await put(b, X - 4, 0, -EAST); await put(c, X + 14, 0, -EAST);
    await hide(a, 0);
    for (const p of [b, c]) await expect.poll(async () => (await p.state()).bodies.find((o: any) => o.id === ids[0]).veil).toBe('gone');
    const before = await Promise.all([b, c].map(async (p) => (await p.state()).marks));
    // SCRIPTED: it starts at speed. The slide is its own driving.
    await a.hold({ throttle: true, steer: 1, handbrake: true });
    real(0).kart.vx = -17;
    await a.page.waitForTimeout(700 + rtt);
    await shot(b, 'clues');
    for (const [i, p] of [b, c].entries()) {
      const s = await p.state();
      console.log(`${map} ${p.name} sees ${s.marks - before[i]} new pieces of tyre mark behind a hidden kart`);
      expect(s.marks - before[i]).toBeGreaterThan(8);
      expect(s.bodies.find((o: any) => o.id === ids[0])).toMatchObject({ hidden: true, veil: 'gone' });
    }
    await a.hold({});
  });

  if (part === 'india') await test.step('5: a miss shows it and cuts the engine for 0.45 s', async () => {
    await fresh();
    await put(a, X - 14); await put(b, X + 20, 0, -EAST); await put(c, X + 24, 0, -EAST);
    await hide(a, 0);
    await a.page.waitForTimeout(300);
    await a.page.keyboard.down('KeyW');
    await press(a, () => real(0).cloak?.dash);
    await expect.poll(() => server.of('dashEnd').length, { intervals: [10] }).toBe(1);
    const [end] = server.of('dashEnd'), [dash] = server.of('dash');
    expect(end).toMatchObject({ outcome: 'miss', target: 0, double: 0 });
    expect(Math.hypot(end.x - dash.x, end.z - dash.z)).toBeGreaterThan(11);
    await expect.poll(() => world().tick, { intervals: [20] }).toBeGreaterThan(end.tick + ticks(S.dash.stall) + 25);
    await a.page.keyboard.up('KeyW');
    const speed = (tick: number) => { const k = server.track.find((s) => s.tick >= tick)!.karts.find((o) => o.id === ids[0])!; return Math.hypot(k.vx, k.vz); };
    const [at, still, on] = [speed(end.tick + 1), speed(end.tick + ticks(S.dash.stall) - 1), speed(end.tick + ticks(S.dash.stall) + 24)];
    console.log(map, 'after a miss', at.toFixed(1), 'm/s, at the end of the stall', still.toFixed(1), 'and 0.4 s later', on.toFixed(1));
    expect(still).toBeLessThanOrEqual(at);
    expect(on).toBeGreaterThan(still);
    expect([real(0).weapon, server.of('damage').length]).toEqual([null, 0]);
    await agree();
  });

  if (part === 'defences') await test.step('4: one dash knocks out a kart at full health, and pays once', async () => {
    await fresh();
    await put(b, X, 0, EAST); await put(a, X - 9); await put(c, X + 6, 8, Math.PI);
    const before = scores();
    await hide(a, 0);
    await a.page.waitForTimeout(700);
    await shot(a, 'aim');
    for (const p of all) await track(p);
    mark('assassination');
    await press(a, () => real(0).cloak?.dash);
    await expect.poll(() => server.of('ko').length, { intervals: [10] }).toBe(1);
    await b.page.waitForTimeout(60 + rtt);
    for (const [p, n] of [[a, 'owner'], [b, 'victim'], [c, 'observer']] as const) await shot(p, `strike-${n}`);
    await a.page.waitForTimeout(900);
    expect(server.of('dashEnd')).toMatchObject([{ outcome: 'hit', target: ids[1] }]);
    expect(server.of('ko').map((e) => [e.attacker, e.target, e.weapon])).toEqual([[ids[0], ids[1], 'stealth']]);
    expect(server.of('damage').map((e) => [e.target, e.amount])).toEqual([[ids[1], 100]]);
    expect(server.of('ram')).toHaveLength(0);
    expect(server.of('boostReward').map((e) => [e.fighter, e.reason])).toEqual([[ids[0], 'ko']]);
    expect(scores()).toEqual([[before[0][0] + 1, before[0][1]], [before[1][0], before[1][1] + 1], before[2]]);
    const [mine] = await Promise.all(all.map(tracked));
    expect(Object.keys(mine.cards)).toContain('end Khallas!');
    await agree();
  });

  if (part === 'defences') await test.step('6: a shield throws it back, Maaro swallows it', async () => {
    await fresh();
    await put(b, X, 0, EAST); await put(a, X - 9); await put(c, X + 6, 8, Math.PI);
    await hide(a, 0);
    await arm(a, b, 'shield'); await press(b, () => real(1).shield);
    await a.page.waitForTimeout(400);
    mark('shield');
    await press(a, () => real(0).cloak?.dash);
    await expect.poll(() => server.of('dashEnd').length, { intervals: [10] }).toBe(1);
    await b.page.waitForTimeout(80 + rtt);
    await shot(a, 'shield-owner'); await shot(b, 'shield-rival');
    const [end] = server.of('dashEnd');
    expect(end).toMatchObject({ outcome: 'shield', target: ids[1] });
    const back = server.track.find((s) => s.tick > end.tick + 2)!.karts.find((k) => k.id === ids[0])!;
    expect(back.vx, 'thrown backwards').toBeLessThan(-5);
    expect([real(1).hp, server.of('damage').length, server.of('blocked').length, server.of('ko').length, real(0).stall]).toEqual([100, 0, 1, 0, 0]);
    await expect.poll(() => heard(b, 'stealth_clang')).toBe(1);

    await fresh();
    await put(b, X, 0, EAST); await put(a, X - 9); await put(c, X + 6, 8, Math.PI);
    await hide(a, 0);
    await arm(a, b, 'maaro'); await press(b, () => real(1).absorb);
    await a.page.waitForTimeout(300);
    await press(a, () => real(0).cloak?.dash);
    await expect.poll(() => server.of('dashEnd').length, { intervals: [10] }).toBe(1);
    expect(server.of('absorb').map((e) => [e.target, e.attacker])).toEqual([[ids[1], ids[0]]]);
    expect([real(1).hp, real(1).absorb?.charge, server.of('ko').length]).toEqual([100, 100, 0]);
    await agree();
  });

  if (part === 'defences') await test.step('7: a live parcel gives its hidden carrier away, and goes off', async () => {
    await fresh();
    await put(a, X); await put(c, X - 12); await put(b, X + 14, 6, -EAST);
    await arm(a, c, 'parcel'); await press(c, () => world().parcels[0]?.carrier === ids[0]);
    const { id, due } = world().parcels[0];
    await hide(a, 0);
    for (const p of [b, c]) {
      await expect.poll(async () => (await p.state()).bodies.find((o: any) => o.id === ids[0]).hidden).toBe(true);
      expect((await p.state()).parcels).toMatchObject([{ id, due, carrier: ids[0] }]);
      await expect(p.page.locator('#hud .meme')).toBeAttached();
    }
    await b.page.waitForTimeout(500);
    await shot(b, 'parcel-hidden');
    const before = scores();
    await expect.poll(() => real(0).alive, { timeout: 9000 }).toBe(false);
    expect(server.of('ko').map((e) => [e.attacker, e.target, e.weapon])).toEqual([[ids[2], ids[0], 'parcel']]);
    expect(server.of('stealthEnd')).toMatchObject([{ reason: 'ko' }]);
    expect(server.of('explosion').filter((e) => e.weapon === 'parcel')).toHaveLength(1);
    expect(scores()).toEqual([[before[0][0], before[0][1] + 1], before[1], [before[2][0] + 1, before[2][1]]]);
    await agree();
  });

  if (part === 'defences') await test.step('8: an Utha shows it for as long as it hangs there, and its clock runs on', async () => {
    await fresh();
    await put(a, X); await put(b, X + 6, 0, -EAST); await put(c, X - 30);
    await arm(a, b, 'utha');
    const { until } = await hide(a, 0);
    await expect.poll(async () => (await b.state()).bodies.find((o: any) => o.id === ids[0]).hidden).toBe(true);
    await press(b, () => liftOf(world(), real(0)));
    const lift = structuredClone(world().lifts[0]);
    for (const p of [b, c]) await expect.poll(async () => (await p.state()).bodies.find((o: any) => o.id === ids[0])).toMatchObject({ hidden: false, veil: 'plain' });
    await expect.poll(() => names(b, 'Ravi')).toBe(1);
    await b.page.waitForTimeout(500);
    await shot(b, 'lifted');
    await under(b);
    await laptops(b, 'lifted');
    expect(real(0).cloak?.until).toBe(until);
    await expect.poll(() => world().tick, { timeout: 6000, intervals: [30] }).toBeGreaterThan(lift.until + 6);
    expect(until - lift.until, 'time left to hide again').toBeGreaterThan(60);
    for (const p of [b, c]) await expect.poll(async () => (await p.state()).bodies.find((o: any) => o.id === ids[0]).hidden, { timeout: 1500 }).toBe(true);
    await expect.poll(() => server.of('stealthEnd').length, { timeout: 6000 }).toBe(1);
    expect(server.of('stealthEnd')[0]).toMatchObject({ reason: 'timeout', tick: until });
    expect([await heard(a, 'voice invisible'), await heard(b, 'voice invisible')]).toEqual([1, 0]);
    await agree();
  });

  if (part === 'guna') await test.step('9: three doubles in the same clothes, with the same health, going their own ways', async () => {
    await fresh();
    await put(a, X - 6); await put(b, X + 14, 0, -EAST); await put(c, X - 20);
    const member = (await a.room()).members.find((m: any) => m.fighter === ids[0]);
    real(0).hp = 64;
    mark('split');
    const s = await splitUp(a, 0);
    for (const p of all) await expect.poll(async () => (await p.state()).bodies.length).toBe(6);
    const mine = (await b.state()).bodies.filter((o: any) => o.id === ids[0] || o.id < 0);
    expect(mine.map((o: any) => Math.round(o.hp))).toEqual([64, 64, 64, 64]);
    for (const o of mine) expect(o.wears).toEqual(mine[0].wears);
    expect(mine[0].wears).toMatchObject(member.look);
    await expect.poll(() => names(b, 'Ravi')).toBeGreaterThanOrEqual(3);
    await expect.poll(() => names(b, 'Ravi'), { timeout: 2500 }).toBe(4).catch(() => undefined);
    expect(await names(a, 'Ravi')).toBe(0);
    await shot(b, 'split-rival'); await shot(a, 'split-owner');
    await a.hold({ throttle: true });
    const path = s.doubles.map(() => 0), last = s.doubles.map((d) => ({ ...d.kart }));
    for (let n = 0; n < 20; n++) { await a.page.waitForTimeout(100); s.doubles.forEach((d, i) => { path[i] += Math.hypot(d.kart.x - last[i].x, d.kart.z - last[i].z); last[i] = { ...d.kart }; }); }
    console.log(map, 'doubles drove', path.map((n) => n.toFixed(0)).join(', '), 'm in two seconds');
    for (const n of path) expect(n).toBeGreaterThan(5);
    expect(new Set(s.doubles.map((d) => d.role)).size).toBe(3);
    for (const p of all) expect(await heard(p, 'voice decoy'), p.name).toBe(1);
    await a.hold({});
    const { until } = s;
    await expect.poll(() => server.of('splitEnd').length, { timeout: 8000 }).toBe(1);
    expect(server.of('splitEnd')[0]).toMatchObject({ reason: 'timeout', tick: until });
    for (const p of all) await expect.poll(async () => (await p.state()).bodies.length).toBe(3);
    expect([real(0).weapon, real(0).hp]).toEqual([null, 64]);
    await agree();
  });

  if (part === 'guna') await test.step('10: a swap at speed: no body jumps, the camera glides, and nobody else hears of it', async () => {
    await fresh();
    await put(b, X + 20, 0, -EAST); await put(c, X - 26); await put(a, X - 18);
    await arm(a, a, 'decoys');
    await a.hold(null);
    await a.page.bringToFront();
    await a.page.keyboard.down('KeyW');
    await expect.poll(() => Math.hypot(real(0).kart.vx, real(0).kart.vz), { timeout: 4000 }).toBeGreaterThan(12);
    await space(a);
    await expect.poll(() => world().splits.length, { intervals: [15] }).toBe(1);
    for (const p of all) await expect.poll(async () => (await p.state()).bodies.length).toBe(6);
    const quiet = { camera: 0 };
    await track(a); await a.page.waitForTimeout(350); quiet.camera = (await tracked(a)).camera;
    for (const p of all) await track(p);
    const kart = { ...real(0).kart };
    mark('swap');
    await expect.poll(async () => { await space(a); return server.of('swap').length; }, { timeout: 5000, intervals: [120] }).toBe(1);
    const [swap] = server.of('swap'), speed = Math.hypot(real(0).kart.vx, real(0).kart.vz);
    await shot(a, 'swap-owner'); await shot(b, 'swap-rival');
    await a.page.waitForTimeout(500);
    await a.page.keyboard.up('KeyW');
    const seen = await Promise.all(all.map(tracked));
    const moved = Math.hypot(swap.x - kart.x, swap.z - kart.z);
    console.log(map, `swap over ${moved.toFixed(1)} m at ${speed.toFixed(0)} m/s. Largest jump of a body:`, seen.map((s, i) => `${all[i].name} ${s.body.toFixed(2)}`).join(', '), `m. Camera of the driver: ${seen[0].camera.toFixed(2)} m a frame, ${quiet.camera.toFixed(2)} before`);
    for (const [i, s] of seen.entries()) expect(s.body, all[i].name).toBeLessThan(1);
    // On the server the same press can be refused first. Once it is through, it is only for the driver.
    for (const p of [b, c]) { expect((await told(p.page)).heard.filter((h) => /decoy_(swap|no)/.test(h))).toEqual([]); await expect(p.page.locator('#hud .decoys .own')).toBeHidden(); }
    expect(await heard(a, 'decoy_swap')).toBe(1);
    expect(await names(a, 'Ravi')).toBe(0);
    expect(world().splits[0].swapped).toBe(true);
    // And only once.
    await space(a); await a.page.waitForTimeout(250 + rtt);
    expect(server.of('swap')).toHaveLength(1);
    await agree();
  });

  if (part === 'fooled') for (const by of ['rocket', 'stealth'] as const) await test.step(`${by === 'rocket' ? 11 : 12}: ${by === 'rocket' ? 'a rocket' : 'the only dash'} is wasted on a double: a mock knockout, then SCAM HO GAYA`, async () => {
    await fresh();
    await put(a, X - 14, 6); await put(b, X - 6); await put(c, X - 20);
    if (by === 'stealth') await hide(b, 1); else await arm(a, b, 'rocket');
    const s = await splitUp(a, 0), d = s.doubles[0];
    if (by === 'rocket') d.hp = 30;
    const free = pin(d.id, X + 3);
    const [before, fuel] = [scores(), real(1).kart.fuel];
    await expect.poll(async () => { const o = (await b.state()).bodies.find((p: any) => p.id === -d.id); return o ? Math.hypot(o.x - X - 3, o.z - z) : 99; }).toBeLessThan(1);
    await b.page.waitForTimeout(500);
    for (const p of all) await track(p);
    mark(by);
    await press(b, () => (by === 'stealth' ? real(1).cloak?.dash : !real(1).ammo));
    await expect(b.page.locator('#hud .decoys-over .mock')).toBeVisible();
    await shot(b, `mock-${by}`);
    await expect(b.page.locator('#hud .decoys-over .mock')).toHaveText('You knocked out Ravi');
    await expect(b.page.locator('#hud .decoys-over .scam')).toBeVisible({ timeout: 1500 });
    await expect(b.page.locator('#hud .decoys-over .mock')).toBeHidden();
    await expect(b.page.locator('#hud .decoys-over .scam')).toContainText('SCAM HO GAYA');
    await shot(b, `scam-${by}`);
    free();
    await a.page.waitForTimeout(300);
    const [own, mine, other] = await Promise.all(all.map(tracked)), at = (n: string) => Object.entries(mine.cards).find(([k]) => k.startsWith(n))?.[1] ?? NaN;
    console.log(map, by, 'badge to reveal', at('scam') - at('mock'), 'ms');
    expect(at('scam') - at('mock')).toBeGreaterThan(300);
    expect(at('scam') - at('mock')).toBeLessThan(700);
    for (const t of [own, other]) expect(Object.keys(t.cards).filter((k) => /^(mock|scam)/.test(k))).toEqual([]);
    expect(server.of('doublePop')).toMatchObject([{ double: d.id, attacker: ids[1], reason: by === 'stealth' ? 'dash' : 'hit' }]);
    expect(server.of('mockKo')).toHaveLength(1);
    for (const type of ['ko', 'damage', 'boostReward'] as const) expect(server.of(type), type).toHaveLength(0);
    if (by === 'stealth') expect(server.of('dashEnd')).toMatchObject([{ outcome: 'clone', double: d.id, target: 0 }]);
    expect(scores()).toEqual(before);
    expect(real(1).kart.fuel).toBeGreaterThanOrEqual(fuel - 0.01);
    expect([real(0).alive, real(0).hp, real(1).weapon, real(1).cloak, real(1).stall]).toEqual([true, 100, null, null, 0]);
    await expect(b.page.locator('.m-feed li')).toHaveCount(0);
    expect([await heard(b, 'decoy_scam'), await heard(a, 'decoy_scam'), await heard(c, 'decoy_scam')]).toEqual([1, 0, 0]);
    await agree();
  });

  if (part === 'parcel') await test.step('13: four parcels with one clock, a swap that passes nothing, one pass and one explosion', async () => {
    await fresh();
    await put(a, X); await put(c, X - 12); await put(b, X + 22, 0, -EAST);
    await arm(a, c, 'parcel'); await press(c, () => world().parcels[0]?.carrier === ids[0]);
    const { id, due } = world().parcels[0];
    await c.hold({});
    // Out of the way, so that no real kart is near.
    await a.dev({ do: 'place', member: await c.you(), x: X - 26, z, yaw: EAST, y: 0 });
    const s = await splitUp(a, 0);
    for (const p of all) {
      await expect.poll(async () => (await p.state()).bodies.length).toBe(6);
      expect((await p.state()).parcels).toMatchObject([{ id, due, carrier: ids[0] }]);
    }
    await b.page.waitForTimeout(300);
    await shot(b, 'parcels-rival');
    await expect.poll(async () => { await space(a); return server.of('swap').length; }, { timeout: 3500, intervals: [150] }).toBe(1);
    expect(world().parcels).toMatchObject([{ id, due, carrier: ids[0] }]);
    expect(server.of('parcelPass')).toHaveLength(0);
    expect(s.swapped).toBe(true);
    await shot(b, 'parcels-swapped');
    // Then the real kart drives into Mia. Only that passes it.
    await a.dev({ do: 'place', member: await b.you(), x: X + 8, z, yaw: -EAST, y: 0 });
    await a.dev({ do: 'place', member: await a.you(), x: X, z, yaw: EAST, y: 0 });
    await a.hold({ throttle: true });
    await expect.poll(() => world().parcels[0]?.carrier, { timeout: 3500, intervals: [15] }).toBe(ids[1]);
    await a.hold({ brake: true }); await a.page.waitForTimeout(350); await a.hold({});
    expect(world().parcels).toMatchObject([{ id, due }]);
    const before = scores(), blasts = () => server.of('explosion').filter((e) => e.weapon === 'parcel');
    await a.dev({ do: 'place', member: await a.you(), x: X - 26, z: z + 6, yaw: EAST, y: 0 });
    await expect.poll(() => blasts().length, { timeout: 9000 }).toBe(1);
    await a.page.waitForTimeout(700);
    expect(blasts()).toHaveLength(1);
    expect(Math.abs(blasts()[0].tick - due)).toBeLessThanOrEqual(1);
    expect(server.of('ko').map((e) => [e.attacker, e.target])).toEqual([[ids[0], ids[1]]]);
    expect(scores()[0][0]).toBe(before[0][0] + 1);
    for (const p of all) expect(await heard(p, 'parcel_boom'), p.name).toBeLessThanOrEqual(1);
    await agree();
  });

  if (part === 'hooks') await test.step('14: a tow hook reels in a double, and it comes apart', async () => {
    await fresh();
    await put(a, X - 16, 7); await put(b, X - 6); await put(c, X - 24);
    await arm(a, b, 'tow');
    const s = await splitUp(a, 0), d = s.doubles[0], free = pin(d.id, X + 6), before = scores();
    await b.page.waitForTimeout(300 + rtt);
    await press(b, () => d.tow);
    free();
    const start = d.kart.x;
    for (const p of all) await expect.poll(async () => (await p.state()).splits[0]?.doubles.some((o: any) => o.tow), { intervals: [20] }).toBe(true);
    await b.page.waitForTimeout(250);
    await shot(b, 'tow');
    await expect.poll(() => server.of('doublePop').length, { timeout: 3000, intervals: [20] }).toBe(1);
    console.log(map, 'the hooked double came', (start - d.kart.x).toFixed(1), 'm nearer');
    expect(server.of('mockTow')).toHaveLength(1);
    expect(server.of('doublePop')[0]).toMatchObject({ double: d.id, reason: 'tow', attacker: ids[1] });
    for (const type of ['towLatch', 'towFling', 'damage', 'ko', 'boostReward'] as const) expect(server.of(type), type).toHaveLength(0);
    expect([real(1).weapon, real(0).hp, real(0).alive, scores()]).toEqual([null, 100, true, before]);
    await agree();
  });

  if (part === 'hooks') await test.step('15: a double fires at a Ruko: confetti, and nothing in the queue', async () => {
    await fresh();
    await put(a, X - 16, 7); await put(b, X - 8); await put(c, X - 24);
    await arm(a, b, 'ruko'); await press(b, () => real(1).ruko);
    const s = await splitUp(a, 0), d = s.doubles[0], free = pin(d.id, X + 6);
    Object.assign(d, { weapon: 'rocket' });
    Object.assign(d.mind!, { fireAt: 0, shots: 0 });
    await expect.poll(() => server.of('fakeFire').length, { timeout: 3000, intervals: [15] }).toBeGreaterThan(0);
    await expect.poll(() => server.of('fakeEnd').some((e) => e.reason === 'ruko'), { timeout: 2000, intervals: [15] }).toBe(true);
    await shot(b, 'ruko');
    free();
    expect(server.of('rukoCatch')).toHaveLength(0);
    expect(real(1).ruko === null || JSON.stringify(real(1).ruko).includes('"queue":[]') || !(real(1).ruko as any).shots?.length).toBe(true);
    expect([real(1).hp, server.of('damage').length]).toEqual([100, 0]);
    await agree();
  });

  if (part === 'hooks') await test.step('16: swaps through solid ground, onto somebody, on a cable or to a double that is gone', async () => {
    const refused = async (reason: string, token?: number, target?: number) => {
      const n = server.of('swapDenied').length;
      if (token === undefined) {
        // Before anybody presses: the double is struck through, and the card says why.
        await expect(a.page.locator('#hud .decoys .own')).toHaveAttribute('data-ask', 'no');
        await expect(a.page.locator('#hud .decoys .own strong')).toHaveText(/^No\. [123] blocked$/);
        await expect(a.page.locator('#hud .decoys-over .mark.picked.no')).toHaveCount(1);
        await shot(a, `before-${reason}`);
        await a.hold(null); await a.page.bringToFront(); await space(a); }
      else await a.page.evaluate(([t, g]) => { let k = 0; kartDev.online.script(() => (k++ ? {} : { swap: { token: t, target: g } })); }, [token, target!]);
      await expect.poll(() => server.of('swapDenied').length, { timeout: 2000, intervals: [15] }).toBeGreaterThan(n);
      expect(server.of('swapDenied').at(-1)).toMatchObject({ reason, fighter: ids[0] });
      expect(world().splits[0].swapped).toBe(false);
      await expect(a.page.locator('#hud .decoys .own')).toHaveAttribute('data-ask', 'no');
      expect(server.of('swap')).toHaveLength(0);
    };
    await fresh();
    if (map === 'bellshot-bay') {
      const { top } = world().arena.relief!.deck;
      await put(a, -4, 0, EAST, 0, 0);
      await put(b, X + 14, 0, -EAST); await put(c, X - 24);
      const s = await splitUp(a, 0), frees = s.doubles.map((d, i) => pin(d.id, 4 + i * 3, 0, EAST, top, 0));
      await a.page.waitForTimeout(350 + rtt);
      await refused('sealed');
      await shot(a, 'sealed-deck');
      frees.forEach((f) => f());
    } else {
      // The stack of containers in the yard stands between the two.
      await put(a, -22, 0, 0, 0, -11.5);
      await put(b, X + 14, 0, -EAST); await put(c, X - 24);
      const s = await splitUp(a, 0), frees = s.doubles.map((d, i) => pin(d.id, -22 + i * 0.4, 0, 0, 0, -0.5));
      await a.page.waitForTimeout(350 + rtt);
      await refused('sealed');
      await shot(a, 'sealed-wall');
      frees.forEach((f) => f());
    }
    await fresh();
    await put(a, X - 8); await put(b, X + 8, 0, -EAST); await put(c, X - 20);
    const s = await splitUp(a, 0), [d1, d2, d3] = s.doubles, frees = [pin(d1.id, X + 6), pin(d2.id, X - 30, 4), pin(d3.id, X - 30, -4)];
    await a.page.waitForTimeout(350 + rtt);
    await refused('occupied');
    await shot(a, 'occupied');
    // Gone: the order names one that has just been popped.
    popDouble(world(), d1, ids[1], 'rocket', 'hit');
    await refused('gone', s.id, d1.id);
    // On a cable.
    await arm(a, c, 'tow');
    await press(c, () => world().tows.length);
    await refused('tethered', s.id, d2.id);
    await shot(a, 'tethered');
    await under(a);
    await laptops(a, 'tethered');
    expect(world().splits[0]?.swapped).toBe(false);
    frees.forEach((f) => f());
  });

  if (part === 'copies') for (const item of ['stealth', 'decoys'] as const) await test.step(`17: two copies of ${item} are two uses, one after the other, with one line`, async () => {
    await fresh();
    await put(b, X + 30, 0, -EAST); await put(c, X + 36, 0, -EAST);
    await arm(a, a, 'paisa'); await press(a, () => real(0).stack?.stage === 'armed');
    const box = world().pickups[0];
    server.crate(0, item);
    await a.hold({});
    await a.dev({ do: 'place', member: await a.you(), x: box.x, z: box.z, yaw: EAST, y: box.y });
    await expect.poll(() => real(0).stack?.stage).toBe('offer');
    server.crate(null);
    await a.page.waitForTimeout(150 + rtt);
    await press(a, () => real(0).stack?.stage === 'kept');
    await put(a, X - 14);
    await a.page.waitForTimeout(200 + rtt);
    const of = () => server.of('fire').filter((e) => e.weapon === item), ended = () => server.of(item === 'stealth' ? 'stealthEnd' : 'splitEnd') as { tick: number }[];
    const overlap = { most: 0 }, watch = setInterval(() => { overlap.most = Math.max(overlap.most, item === 'stealth' ? world().fighters.filter((f) => f.cloak).length : world().splits.length); }, 5);
    for (const round of [1, 2]) {
      await press(a, () => of().length === round);
      await a.page.waitForTimeout(500 + rtt);
      if (item === 'stealth') await press(a, () => real(0).cloak?.dash);
      else for (const d of world().splits[0].doubles) world().wasted.push({ double: d.id, attacker: ids[1], weapon: 'rocket', amount: 200, x: d.kart.x, z: d.kart.z });
      await expect.poll(() => ended().length, { timeout: 4000, intervals: [15] }).toBe(round);
      if (round === 1) {
        // Mashing in the pause starts nothing by itself.
        await space(a); await a.page.waitForTimeout(100);
        expect(of()).toHaveLength(1);
        expect(real(0)).toMatchObject({ weapon: item, ammo: 1 });
        await a.page.waitForTimeout(700 + rtt);
        await a.dev({ do: 'place', member: await a.you(), x: X - 14, z, yaw: EAST, y: 0 });
        expect(of()).toHaveLength(1);
      }
    }
    clearInterval(watch);
    expect(of()[1].tick - ended()[0].tick).toBeGreaterThanOrEqual(ticks(item === 'stealth' ? S.rest : D.rest));
    expect([overlap.most, real(0).weapon, real(0).stack]).toEqual([1, null, null]);
    expect(await heard(a, item === 'stealth' ? 'voice invisible' : 'voice decoy')).toBe(1);
    expect(await heard(b, item === 'stealth' ? 'voice invisible' : 'voice decoy')).toBeLessThanOrEqual(item === 'stealth' ? 0 : 1);
    if (item === 'stealth') expect(server.of('copyNext').length).toBeLessThanOrEqual(1);
    await agree();
  });

  if (part === 'comings') await test.step('18: a latecomer and a lost line find the same illusions with the same end, and hear nothing again', async () => {
    await fresh();
    await put(a, X); await put(b, X + 14, 0, -EAST); await put(c, X - 14);
    const d = await Client.open(browser, 'Late');
    await d.goto(`${origins[0]}/?room=${code}`);
    await d.page.getByLabel('Your name').fill('Late');
    await listen(d.page);
    const cloak = await hide(b, 1), s = await splitUp(a, 0), { until, id } = s;
    await a.page.evaluate(() => kartDev.online.cut());
    await b.page.evaluate(() => kartDev.online.cut());
    await d.page.getByRole('button', { name: 'Join room' }).click();
    await d.page.waitForFunction(() => { const o = kartDev.online.state(); return o?.ready && o.splits.length === 1 && o.stealth.hidden === 1 && o.decoys.doubles === 3; }, null, { timeout: 5000 });
    const late = await d.state();
    expect(late.splits[0]).toMatchObject({ id, until, owner: ids[0], swapped: false });
    expect(late.fighters.find((f: any) => f.id === ids[1]).cloak).toMatchObject({ until: cloak.until });
    await d.page.screenshot({ path: `test-results/illusionMatch-${map}-late.png` });
    for (const p of [a, b]) await p.page.waitForFunction((n) => { const o = kartDev.online.state(); return o?.ready && !o.stats.stalled && o.splits[0]?.id === n && kartDev.online.room()?.members.every((m: any) => m.connected); }, id, { timeout: 5000 });
    expect((await a.state()).splits[0]).toMatchObject({ until, swapped: false });
    expect((await b.fighter()).cloak).toMatchObject({ until: cloak.until });
    await expect.poll(() => server.of('splitEnd').length + server.of('stealthEnd').length, { timeout: 10_000 }).toBe(2);
    expect([server.of('splitEnd')[0].tick, server.of('stealthEnd')[0].tick]).toEqual([until, cloak.until]);
    expect([server.of('split').length, (await told(d.page)).heard.filter((h) => /^voice (invisible|decoy)/.test(h)).length]).toEqual([1, 0]);
    expect([await heard(a, 'voice decoy'), await heard(b, 'voice invisible')].every((n) => n <= 1)).toBe(true);
    for (const p of [...all, d]) await expect.poll(async () => { const o = await p.state(); return [o.stealth.hidden, o.decoys.doubles, o.bodies.length]; }).toEqual([0, 0, 4]);
    await finish([d], true);
  });

  if (part === 'comings') await test.step('18: a knockout ends both, and coming back is clean', async () => {
    await fresh();
    await put(a, X); await put(b, X + 14, 0, -EAST); await put(c, X - 14);
    await hide(b, 1); await splitUp(a, 0);
    await a.page.waitForTimeout(300 + rtt);
    for (const i of [0, 1]) world().pending.push({ target: ids[i], attacker: ids[2], weapon: 'rocket', amount: 500, x: X, z, burn: false } as never);
    await expect.poll(() => [real(0).alive, real(1).alive], { intervals: [15] }).toEqual([false, false]);
    expect([server.of('splitEnd')[0], server.of('stealthEnd')[0]]).toMatchObject([{ reason: 'ko' }, { reason: 'ko' }]);
    for (const p of all) await expect.poll(async () => { const o = await p.state(); return [o.stealth.hidden, o.decoys.doubles]; }).toEqual([0, 0]);
    for (const p of [a, b]) await p.respawn();
    await expect.poll(() => [real(0).alive, real(1).alive]).toEqual([true, true]);
    for (const p of all) await expect.poll(async () => (await p.state()).bodies.filter((o: any) => o.hidden || o.veil).length).toBe(0);
    expect([real(0).weapon, real(1).cloak, world().splits.length]).toEqual([null, null, 0]);
    await agree();
  });

  if (part === 'comings') await test.step('18: the match ends during both, and the next one starts clean', async () => {
    await fresh();
    await put(a, X); await put(b, X + 14, 0, -EAST); await put(c, X - 14);
    await hide(b, 1); await splitUp(a, 0);
    await a.dev({ do: 'seconds', seconds: (world().tick - 180) / 60 + 1.5 });
    await expect(a.page.getByRole('button', { name: 'Rematch' })).toBeEnabled({ timeout: 20_000 });
    for (const p of all) await p.hold({});
    await a.dev({ do: 'seconds', seconds: 120 });
    await a.page.getByRole('button', { name: 'Rematch' }).click();
    await expect.poll(() => (world() as ReturnType<typeof world> | null)?.tick ?? Infinity, { timeout: 15_000 }).toBeLessThan(170);
    await Promise.all(all.map((p) => p.playing()));
    expect([world().splits.length, world().fakes.length, world().fighters.some((f) => f.cloak || f.stall)]).toEqual([0, 0, false]);
    for (const p of all) {
      const o = await p.state();
      expect([o.stealth.hidden, o.decoys.doubles, o.decoys.hoaxes, o.bodies.length, o.bodies.some((n: any) => n.hidden || n.veil)]).toEqual([0, 0, 0, world().fighters.length, false]);
      for (const card of ['.stealth .own', '.decoys .own', '.decoys-over .scam', '.stealth-heart']) await expect(p.page.locator(`#hud ${card}`)).toBeHidden();
    }
  });

  for (const stop of stops) await stop();
  await finish(all, true);
  for (const l of lines) l.stop();
  await server.stop();
});

test('2: in practice a rival who hides tells nobody, and neither does a secret swap', async ({ page }) => {
  await page.goto(`${process.env.KART_URL ?? ''}/?practice`);
  await page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 5);
  await listen(page);
  const seen = await page.evaluate(() => new Promise<any>((done) => {
    const { world, dummies, player } = kartDev.practice.s, [d, e] = dummies, events: string[] = [], captions: string[] = [];
    const give = (f: any, weapon: string) => Object.assign(f, { weapon, ammo: 1, uses: f.uses + 1, announced: false, cooldown: 0, protection: 0 });
    Object.assign(player.kart, { x: d.fighter.kart.x + 6, z: d.fighter.kart.z, y: d.fighter.kart.y });
    give(d.fighter, 'stealth'); give(e.fighter, 'decoys');
    d.order = { weapon: 'stealth', wait: 1, at: null }; e.order = { weapon: 'decoys', wait: 1, at: null };
    const from = performance.now(), { practice } = kartDev, steer = practice.steer; let swapped = false, most = { hidden: 0, doubles: 0 };
    // SCRIPTED: a dummy never swaps by itself.
    practice.steer = (o: any) => { const input = steer.call(practice, o), s = world.splits[0]; return o === e && s && !s.swapped && performance.now() - from > 800 ? { ...input, swap: { token: s.id, target: s.doubles[0].id } } : input; };
    const look = () => {
      for (const v of world.events) events.push(v.type + (v.weapon ? ` ${v.weapon}` : ''));
      const c = document.querySelector('#practice-cues')?.textContent; if (c && captions.at(-1) !== c) captions.push(c);
      const s = world.splits[0], i = kartDev.illusions();
      most = { hidden: Math.max(most.hidden, i.stealth.hidden), doubles: Math.max(most.doubles, i.decoys.doubles) };
      if (s?.swapped) swapped = true;
      if (performance.now() - from < 2500) requestAnimationFrame(look); else { practice.steer = steer; done({ events, captions, most, swapped, heard: (window as any).heard }); }
    };
    look();
  }));
  console.log('practice: heard', JSON.stringify([...new Set(seen.heard)]), 'captions', JSON.stringify(seen.captions));
  expect(seen.most).toEqual({ hidden: 1, doubles: 3 });
  expect(seen.swapped, 'the rival did swap').toBe(true);
  expect(seen.events.filter((e: string) => /(activate|fire|copyNext) stealth|^swap/.test(e))).toEqual([]);
  expect(seen.heard.filter((h: string) => /voice invisible|stealth_vanish|decoy_swap/.test(h))).toEqual([]);
  expect(seen.captions.join()).not.toMatch(/jaana/i);
  // The player's own is still announced, with its caption.
  await page.evaluate(() => { const { player } = kartDev.practice.s; kartDev.equip(null); player.protection = 0; kartDev.equip('stealth'); (window as any).heard.length = 0; });
  await page.keyboard.press('Space', { delay: 70 });
  await expect.poll(async () => (await told(page)).heard.filter((h) => h === 'voice invisible').length).toBe(1);
  await expect(page.locator('#practice-cues')).toContainText(/jaana/i);
});

for (const way of ['Create', 'Join'] as const) test(`19: a real page of protocol 14 is told to refresh on ${way}`, async ({ browser }) => {
  test.skip(!OLD, 'needs KART_OLD_URL');
  const server = await rigged(), c = await Client.open(browser, 'Old'), host = await Client.open(browser, 'New');
  const room = await host.create(`${server.url}/`);
  await c.page.route((url) => !url.pathname.startsWith('/socket.io'), async (route) => { const u = new URL(route.request().url()); await route.fulfill({ response: await route.fetch({ url: OLD + u.pathname + u.search }) }); });
  await c.goto(way === 'Create' ? `${server.url}/` : `${server.url}/?room=${room}`);
  if (way === 'Create') await c.page.getByRole('button', { name: 'Create room' }).click();
  await c.page.getByLabel('Your name').fill('Old');
  await c.page.getByRole('button', { name: `${way} room` }).click();
  await expect(c.page.getByText('The game has been updated. Refresh the page to get the new version.')).toBeVisible();
  expect((await host.room()).members).toHaveLength(1);
  await finish([c, host], true);
  await server.stop();
});

test('eight real fighters, then the same with 24 doubles all the time', async ({ browser }) => {
  const server = await rigged(), a = await Client.open(browser, 'Ravi');
  await a.create(server.url);
  await a.page.getByRole('button', { name: 'Fill with bots' }).click();
  await expect(a.page.locator('.s-members .s-bot')).toHaveCount(7);
  await begin([a], 600);
  await a.page.evaluate(() => kartDev.online.script((t: number) => ({ throttle: true, steer: [0, 1, 0, -1][Math.floor(t / 40) % 4] })));
  // Nobody holds anything, or everybody has doubles out. Nothing else differs.
  let cast = false;
  const supply = setInterval(() => {
    const w = server.world();
    server.crate(null);
    for (const f of w.fighters) {
      f.hp = 100;
      if (cast ? f.weapon !== 'decoys' : f.weapon) equip(f, cast ? 'decoys' : null);
      if (cast && f.alive && f.ammo && !w.splits.some((s) => s.owner === f.id)) { f.cooldown = 0; askSplit(f); }
    }
  }, 50);
  const measure = async (on: boolean) => {
    cast = on;
    await a.page.waitForTimeout(1500);
    const page = await a.page.evaluate((ms) => new Promise<any>((done) => {
      const gaps: number[] = [], from = performance.now(), { traffic } = kartDev.online, t0 = traffic(); let last = from, draws = 0, tris = 0, doubles = 0, n = 0;
      const look = () => {
        const t = performance.now(); gaps.push(t - last); last = t;
        const i = kartDev.info(); draws += i.calls; tris += i.triangles;
        if (++n % 10 === 0) doubles += kartDev.online.state().decoys.doubles;
        if (t - from < ms) return requestAnimationFrame(look);
        const s = (t - from) / 1000, t1 = traffic(); gaps.sort((p, q) => p - q);
        const slow = gaps.slice(Math.floor(gaps.length * 0.95));
        done({ fps: +(gaps.length / s).toFixed(1), frame: +(gaps.reduce((p, q) => p + q) / gaps.length).toFixed(2), slowest5: +(slow.reduce((p, q) => p + q) / slow.length).toFixed(2), draws: Math.round(draws / n), triangles: Math.round(tris / n), doubles: +(doubles / Math.floor(n / 10)).toFixed(1), kBs: +((t1.in - t0.in) / 1024 / s).toFixed(1), snapshot: Math.round((t1.in - t0.in) / (t1.snapshots - t0.snapshots)) });
      };
      requestAnimationFrame(look);
    }), 8000);
    return { ...page, tickMs: server.stats().tickMs };
  };
  const memory = async () => { await a.page.evaluate(() => (window as any).gc?.()); return a.page.evaluate(() => { const { geometries, textures, programs, built } = kartDev.info(); return { geometries, textures, programs, built, views: kartDev.online.state().decoys.built, heapMb: Math.round((performance as any).memory.usedJSHeapSize / 1048576) }; }); };
  const rows: any[] = [];
  for (const on of [false, true, false, true]) { rows.push(await measure(on)); if (on) await a.page.screenshot({ path: 'test-results/illusionMatch-eight.png' }); }
  cast = false;
  await expect.poll(async () => (await a.state()).decoys.doubles).toBe(0);
  const first = await memory();
  // Six more rounds of 24, cut short, so that every one of them is made and taken away again.
  for (let i = 0; i < 6; i++) { cast = true; await expect.poll(() => server.world().splits.length, { timeout: 4000 }).toBe(8); await a.page.waitForTimeout(500); cast = false; await expect.poll(async () => (await a.state()).decoys.doubles, { timeout: 4000 }).toBe(0); }
  await a.page.waitForTimeout(1200);
  const last = await memory();
  clearInterval(supply);
  for (const r of rows) console.log('REAL MATCH, 1 page and 7 bots', JSON.stringify(r));
  console.log('after 2 rounds', JSON.stringify(first), 'after 6 more', JSON.stringify(last));
  // Some headless sessions are held at 30 Hz, whatever is drawn. Only with KART_UNCAPPED=1 is this what a frame costs.
  for (const i of [1, 3]) {
    expect(rows[i].doubles).toBeGreaterThan(20);
    if (process.env.KART_UNCAPPED === '1') expect(rows[i].frame).toBeLessThan(1000 / 60);
    else expect(rows[i].fps).toBeGreaterThan(rows[i - 1].fps * 0.9);
    expect(rows[i].tickMs.p99).toBeLessThan(8);
  }
  expect(last.views).toBe(first.views);
  expect(last.built).toBeLessThanOrEqual(first.built + 2);
  const { bodies } = await a.state();
  expect(bodies).toHaveLength(8);
  await finish([a], true);
  await server.stop();
});
