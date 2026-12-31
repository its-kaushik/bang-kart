import { expect, test } from '@playwright/test';
import { UTHA as U, ticks } from '../src/shared/combat/config';
import { liftOf, ownLift } from '../src/shared/combat/lift';
import { RELIEF } from '../src/shared/relief';
import { slowLine } from '../tests/net/slowLine';
import { count, film, listen, told } from './meme';
import { arm, begin, Client, finish, gather } from './online';
import { rigged } from './rigged';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(150_000);
/** Set to a folder to film the first two players' screens. */
const RECORD = process.env.KART_RECORD;
const EAST = Math.PI / 2, [LOW, FULL] = [RELIEF.gravity * U.gravity, RELIEF.gravity];

/**
 * A player's keys, by the clock of the first lift. `cast` presses once to call it. After that, `fire` and `jump` are ticks since the lift was called.
 * `onto` slams by itself so as to land at that x. Everything goes through the same controls as the keyboard.
 */
interface Keys { cast?: boolean; fire?: number[]; jump?: number[]; onto?: number; near?: number; hold?: object }
const play = (c: Client, keys: Keys) => c.page.evaluate((k) => {
  let [n, called, slammed] = [0, 0, 0];
  kartDev.online.script((tick: number) => {
    const s = kartDev.online.state(), l = s.lifts[0], { kart } = s.me, base = k.hold ?? {};
    if (!l && !called) return { ...base, fire: !!k.cast && (k.near === undefined || k.near - kart.x < 14) && n++ < 4 };
    called ||= l.at;
    const t = tick - called, down = (list?: number[]) => !!list?.some((at) => t >= at && t < at + 4);
    const v = Math.min(14, Math.abs(kart.vx)) * Math.sign(kart.vx);
    if (k.onto !== undefined && kart.y > 1 && t > 10 && !slammed && kart.x + v * (.35 + kart.y / 30) >= k.onto - .3) slammed = tick;
    return { ...base, fire: down(k.fire) || (slammed > 0 && tick < slammed + 4), jump: down(k.jump) };
  });
}, keys);
/** Notes frame by frame when each page has a lift, and how many marks it draws. */
const record = (c: Client) => c.page.evaluate(() => {
  const w = window as any, mine = w.rec = [] as any[];
  const look = () => { if (w.rec !== mine) return; const s = kartDev.online.state(); if (s) mine.push({ at: Date.now(), tick: s.tick, lifts: s.lifts.length, slam: !!s.lifts[0]?.slam, utha: s.utha, danger: s.dangers[0] ?? null }); requestAnimationFrame(look); };
  look();
});

const PLACE = { 'depot-07': { z: 31, x: -14, run: -44 }, 'bellshot-bay': { z: -38, x: -4, run: -34 } } as const;
const PARTS = ['strikes', 'defences', 'copies', 'levels', 'comings'] as const;

for (const [map, rtt] of [['depot-07', 0], ['bellshot-bay', 150]] as const) for (const part of PARTS) test(`${map} at ${rtt} ms: ${part}`, async ({ browser }) => {
  const server = await rigged();
  const lines = rtt ? await Promise.all([0, 1, 2].map(() => slowLine(server.port, rtt / 2))) : [];
  const origins = [0, 1, 2].map((i) => (lines[i] ? `http://localhost:${lines[i].port}` : server.url));
  const { all, code } = await gather(browser, ['Ravi', 'Mia', 'Zoya'], origins), [a, b, c] = all, { z, x: X, run: RUN } = PLACE[map];
  if (map !== 'depot-07') await a.page.locator(`[data-key="map-${map}"]`).click();
  await expect.poll(async () => (await c.room()).map).toBe(map);
  await begin(all, 600);
  for (const p of all) await listen(p.page);
  const ids = await Promise.all(all.map(async (p) => (await p.fighter()).id));
  const real = (i: number) => server.world().fighters.find((f) => f.id === ids[i])!;
  const put = async (who: Client, x: number, dz = 0, yaw = EAST, y = 0, at: number = z) => {
    await a.dev({ do: 'place', member: await who.you(), x, z: at + dz, yaw, y });
    for (const p of all) await expect.poll(async () => { const { kart } = await p.fighter(await who.you()); return Math.hypot(kart.x - x, kart.z - at - dz); }).toBeLessThan(0.8);
  };
  const fresh = async () => {
    server.draw(null); server.crate(null);
    for (const p of all) await p.hold({});
    for (const [i, p] of all.entries()) { if (!real(i).alive) await p.respawn(); await a.dev({ do: 'equip', member: await p.you(), weapon: null }); }
    await expect.poll(() => [0, 1, 2].every((i) => real(i).alive && !real(i).weapon) && !server.world().lifts.length && !server.world().parcels.length && !server.world().projectiles.length, { timeout: 15_000 }).toBe(true);
    for (const [i, p] of all.entries()) { await a.dev({ do: 'hp', member: await p.you(), hp: 100 }); real(i).protection = 0; }
    // Apart until they are put somewhere, or one pushes the next.
    for (const [i, p] of all.entries()) await a.dev({ do: 'place', member: await p.you(), x: X + 14 + i * 5, z, yaw: EAST, y: 0 });
    server.events.length = 0;
    for (const p of all) await p.page.evaluate(() => { (window as any).heard.length = 0; });
    await a.page.waitForTimeout(150 + rtt);
  };
  const agree = async () => {
    const plain = (s: any) => [s.lifts.length, ...ids.map((id) => { const f = s.fighters.find((o: any) => o.id === id); return [f.alive, Math.round(f.hp), f.kos, f.deaths, f.weapon, f.ammo, f.stack?.copies ?? 0]; })];
    // Both sides are read each time, as a shield or a charge runs on meanwhile.
    for (const p of all) await expect.poll(async () => { const [theirs, truth] = [plain(await p.state()), plain(server.world())].map((v) => JSON.stringify(v).replace(/("shield"),\d+/g, '$1')); return theirs === truth ? 'same' : `${p.name} ${theirs} server ${truth}`; }, { timeout: 4000 }).toBe('same');
  };
  /** What pulled this kart down while it was in the air between two ticks, as the server had it. Impulses are left out. */
  const pulls = (i: number, from: number, to: number) => {
    const found = new Set<number>(), list = server.track.filter((s) => s.tick >= from && s.tick <= to).map((s) => ({ tick: s.tick, ...s.karts.find((k) => k.id === ids[i])! }));
    for (const [n, k] of list.entries()) { const p = list[n - 1]; if (p?.air && k.air && k.alive && p.alive && k.vy < p.vy && k.vy > -27) found.add(Math.round(((p.vy - k.vy) * 60) / (k.tick - p.tick) * 10) / 10); }
    return [...found].sort((m, n) => m - n);
  };
  /** Nothing is left on any screen, and every lasting sound has stopped. */
  const clean = async () => {
    for (const p of all) await expect.poll(async () => { const { utha: { auras, crowns, beams, beacons, zones, surges, comets, aim }, lifts } = await p.state(); return [auras, crowns, beams, beacons, zones, surges, comets, aim, lifts.length]; }, { timeout: 5000 }).toEqual([0, 0, 0, 0, 0, 0, 0, false, 0]);
    for (const p of all) for (const card of ['cast', 'ride', 'flee']) await expect(p.page.locator(`#hud .utha .${card}`)).toBeHidden();
  };
  const voices = async () => Promise.all(all.map(async (p) => count((await told(p.page)).heard, 'voice lift')));
  const heard = async (p: Client, key: string) => count((await told(p.page)).heard, key);
  const reaches = (tick: number) => expect.poll(() => server.world().tick, { timeout: 8000, intervals: [30] }).toBeGreaterThanOrEqual(tick);
  const ended = () => expect.poll(() => server.of('liftEnd').length, { timeout: 7000, intervals: [30] }).toBeGreaterThan(0);
  /** What a slam that landed there should cost a kart that stood here. */
  const due = (hit: { x: number; y: number; z: number }, k: { x: number; y: number; z: number }) => { const d = Math.hypot(hit.x - k.x, hit.y - k.y, hit.z - k.z); return d <= U.slam.near ? U.slam.inner : d <= U.slam.far ? U.slam.outer : 0; };
  const kartAt = (i: number, tick: number) => server.track.filter((s) => s.tick <= tick).at(-1)!.karts.find((k) => k.id === ids[i])!;
  /** What each page drew of a warning, against where the server had it come down. Metres, and one line for each player. */
  const drawn = async (lock: { x: number; z: number }, hit: { x: number; y: number; z: number }) => {
    const found: { name: string; before: number; last: number; extra: number; level: number }[] = [];
    for (const p of all) {
      const seen = await p.page.evaluate(() => (window as any).rec.map((r: any) => r.danger).filter(Boolean) as { x: number; y: number; z: number }[]);
      expect(seen.length, `${p.name} saw it`).toBeGreaterThan(5);
      const off = (s: { x: number; z: number }, t: { x: number; z: number }) => Math.hypot(s.x - t.x, s.z - t.z), last = seen.at(-1)!;
      // How much further it went than straight from the first place to the last: trembling would add up here.
      const path = seen.slice(1).reduce((sum, s, i) => sum + off(s, seen[i]), 0);
      found.push({ name: p.name, before: off(lock, hit), last: off(last, hit), extra: path - off(seen[0], last), level: Math.abs(last.y - hit.y) });
      await p.page.evaluate(() => { (window as any).rec = null; });
    }
    return found;
  };
  const say = (list: Awaited<ReturnType<typeof drawn>>) => list.map((d) => `${d.name}: ring ${d.last.toFixed(2)} m off, mark ${d.before.toFixed(2)}, extra way ${d.extra.toFixed(2)}`).join(' | ');
  const stops = RECORD && part === 'strikes' ? [await film(a.page, `${RECORD}/${map}-caster`), await film(b.page, `${RECORD}/${map}-rival`)] : [];

  if (part === 'strikes') await test.step('1 and 3: two are lifted, all land, jump again in low gravity, and the slam pays by distance', async () => {
    await fresh();
    await put(a, X); await put(b, X + 3); await put(c, X - 6.5);
    for (const p of all) await record(p);
    await arm(a, a, 'utha');
    await play(b, { jump: [118] });
    await play(a, { cast: true, jump: [150], fire: [195] });
    await expect.poll(() => server.world().lifts.length, { intervals: [20] }).toBe(1);
    const { at, until, members } = structuredClone(server.world().lifts[0]);
    expect(members.slice().sort()).toEqual(ids.slice().sort());
    for (const p of all) await expect.poll(async () => (await p.state()).lifts[0]?.members.length).toBe(3);
    await a.page.screenshot({ path: `test-results/uthaMatch-${map}-lifted.png` });
    await expect(b.page.locator('#hud .utha .ride')).toBeVisible();
    await expect(a.page.locator('#hud .utha .ride')).toBeHidden();
    await ended();
    const [lock] = server.of('slamLock'), [hit] = server.of('slamImpact');
    // Down on the ground in between, and up again: low gravity all the while, and higher than the 1.5 m of an ordinary jump.
    const ground = server.track.filter((s) => s.tick > at + 60 && s.tick < at + 150).map((s) => s.karts.find((k) => k.id === ids[0])!);
    expect(ground.some((k) => !k.air), 'landed before the second jump').toBe(true);
    expect(pulls(0, at + 1, lock.tick)).toEqual([LOW]);
    expect(pulls(1, at + 1, hit.tick - 1)).toEqual([LOW]);
    const high = Math.max(...server.track.filter((s) => s.tick > at + 118 && s.tick < hit.tick).map((s) => s.karts.find((k) => k.id === ids[1])!.y));
    expect(high).toBeGreaterThan(2.5);
    expect(hit.tick).toBeLessThan(until + 60);
    const paid = server.of('damage').filter((e) => e.weapon === 'utha').map((e) => [e.target, e.amount]);
    const expected = [1, 2].map((i) => [ids[i], due(hit, kartAt(i, hit.tick))]).filter(([, n]) => n);
    console.log(map, 'slam paid', paid, 'off the mark by', Math.hypot(hit.x - lock.x, hit.z - lock.z).toFixed(2), 'm, second jump reached', high.toFixed(2), 'm');
    expect(paid.sort()).toEqual(expected.sort());
    expect(paid.length).toBeGreaterThan(0);
    await a.page.screenshot({ path: `test-results/uthaMatch-${map}-landed.png` });
    // Nobody touched it, so the ring never moved.
    const still = await drawn(lock, hit);
    console.log(map, 'undisturbed', say(still));
    for (const d of still) { expect(d.last, d.name).toBeLessThan(0.1); expect(d.extra, d.name).toBeLessThan(0.05); }
    // Pushed outwards.
    const after = server.track.find((s) => s.tick > hit.tick)!.karts.find((k) => k.id === ids[2])!;
    expect(after.vx * (after.x - hit.x) + after.vz * (after.z - hit.z)).toBeGreaterThan(0);
    await agree(); await clean();
    expect(await voices()).toEqual([1, 1, 1]);
  });

  if (part === 'strikes') await test.step('1: coming down on somebody is a knockout, credited once', async () => {
    await fresh();
    await put(a, RUN); await put(b, X); await put(c, X, 5);
    await arm(a, a, 'utha');
    const [kos, deaths] = [real(0).kos, real(1).deaths];
    await play(a, { cast: true, near: X, onto: X, hold: { throttle: true } });
    await expect.poll(() => server.of('slamImpact').length, { timeout: 9000, intervals: [30] }).toBe(1);
    const [hit] = server.of('slamImpact');
    await a.page.screenshot({ path: `test-results/uthaMatch-${map}-direct.png` });
    expect(hit.target).toBe(ids[1]);
    expect(server.of('ko').map((e) => [e.attacker, e.target, e.weapon])).toEqual([[ids[0], ids[1], 'utha']]);
    expect(server.of('damage').filter((e) => e.target === ids[1])).toHaveLength(1);
    expect([real(0).kos - kos, real(1).deaths - deaths]).toEqual([1, 1]);
    expect(server.of('damage').filter((e) => e.target === ids[2]).map((e) => e.amount)).toEqual([due(hit, kartAt(2, hit.tick))].filter(Boolean));
    expect(server.of('ram')).toHaveLength(0);
    await a.hold({});
    await agree(); await clean();
  });

  if (part === 'strikes') await test.step('2: a rocket at the caster during the warning drops everybody at once', async () => {
    await fresh();
    await put(a, X); await put(b, X + 11, 0, -EAST); await put(c, X, 5);
    await arm(a, a, 'utha'); await arm(a, b, 'rocket');
    const kos = real(1).kos;
    for (const p of all) await record(p);
    await play(b, { fire: [38] });
    await play(a, { cast: true, fire: [36] });
    await expect.poll(() => server.of('slamLock').length, { timeout: 4000, intervals: [10] }).toBe(1);
    await ended();
    const [lock] = server.of('slamLock'), [end] = server.of('liftEnd');
    await c.page.screenshot({ path: `test-results/uthaMatch-${map}-cancelled.png` });
    expect(end).toMatchObject({ reason: 'ko', use: lock.use });
    expect(end.tick - lock.tick, 'within the warning').toBeLessThanOrEqual(ticks(U.slam.warning));
    expect(server.of('slamCancel')).toMatchObject([{ reason: 'ko' }]);
    expect(server.of('ko').map((e) => [e.attacker, e.target, e.weapon])).toEqual([[ids[1], ids[0], 'rocket']]);
    await a.page.waitForTimeout(1200);
    expect(server.of('slamImpact')).toHaveLength(0);
    expect(server.of('damage').filter((e) => e.weapon === 'utha')).toHaveLength(0);
    for (const i of [1, 2]) expect([pulls(i, lock.tick, end.tick - 1), pulls(i, end.tick + 1, end.tick + 60)], all[i].name).toEqual([[LOW], [FULL]]);
    expect(real(1).kos - kos).toBe(1);
    const ends = server.track.find((s) => s.tick >= end.tick)!.at;
    for (const p of all) {
      const rec = await p.page.evaluate(() => (window as any).rec as any[]);
      const first = rec.find((r) => r.at >= ends - 200 && !r.lifts && rec.some((q) => q.at < r.at && q.lifts))!;
      console.log(map, p.name, 'has no lift', first.at - ends, 'ms after the server');
      expect(first.at - ends).toBeLessThan(rtt / 2 + 150);
      expect(Math.max(...rec.map((r) => r.utha.cracks), ...rec.map((r) => r.utha.surges)), 'no crater and no shockwave').toBe(0);
      expect([await heard(p, 'utha_slam'), await heard(p, 'utha_cancel'), await heard(p, 'voice lift')], p.name).toEqual([0, 1, 1]);
      await p.page.evaluate(() => { (window as any).rec = null; });
    }
    await agree(); await clean();
  });

  if (part === 'strikes') await test.step('4: a horn during the warning moves the slam, and the harm goes with the kart', async () => {
    for (const [when, press] of [['early', 37], ['late', 48], ['diving', 58]] as const) {
      await fresh();
      await put(a, X); await put(b, X + 6); await put(c, X - 4, 0, EAST);
      await arm(a, a, 'utha'); await arm(a, c, 'horn');
      for (const p of all) await record(p);
      await play(c, { fire: [press] });
      await play(a, { cast: true, fire: [36] });
      await expect.poll(() => server.of('slamLock').length, { timeout: 4000, intervals: [10] }).toBe(1);
      await ended();
      await a.page.screenshot({ path: `test-results/uthaMatch-${map}-horn-${when}.png` });
      const [lock] = server.of('slamLock'), [hit] = server.of('slamImpact'), push = server.of('hornPush').find((e) => e.target === 'kart');
      const off = Math.hypot(hit.x - lock.x, hit.z - lock.z), honk = server.of('fire').find((e) => e.weapon === 'horn')!;
      const paid = server.of('damage').filter((e) => e.weapon === 'utha').map((e) => [e.target, e.amount]).sort();
      const real_ = [1, 2].map((i) => [ids[i], due(hit, kartAt(i, hit.tick))]).filter(([, n]) => n).sort();
      const marked = [1, 2].map((i) => [ids[i], due(lock, kartAt(i, hit.tick))]).filter(([, n]) => n).sort();
      console.log(map, when, `horn ${honk.tick - lock.tick} ticks into the warning: landed ${off.toFixed(2)} m off its mark, paid`, JSON.stringify(paid), 'by the mark it would be', JSON.stringify(marked));
      expect(push).toBeDefined();
      expect(paid).toEqual(real_);
      expect(off).toBeLessThan(4.5);
      if (when === 'early') expect(off).toBeGreaterThan(0.5);
      expect(server.of('slamImpact')).toHaveLength(1);
      await a.page.waitForTimeout(rtt);
      const rings = await drawn(lock, hit);
      console.log(map, when, say(rings));
      // Pushed as the dive begins it lands a tenth of a second later. News of that can come too late, but the ring is never worse than the mark.
      for (const d of rings) { expect(d.last, d.name).toBeLessThan(when === 'diving' ? d.before + 0.05 : 0.5); expect(d.level, d.name).toBeLessThan(0.1); }
      await agree();
    }
    await clean();
  });

  if (part === 'defences') await test.step('5 and 6: a shield stops the harm but neither lift nor shove, and Maaro banks it', async () => {
    await fresh();
    await put(a, X); await put(b, X + 3); await put(c, X - 3);
    await arm(a, a, 'utha'); await arm(a, b, 'shield'); await arm(a, c, 'maaro');
    await b.tap(); await c.tap();
    await expect.poll(() => real(1).shield > 0 && !!real(2).absorb).toBe(true);
    await play(a, { cast: true, fire: [36] });
    await expect.poll(() => server.world().lifts[0]?.members.length, { intervals: [20] }).toBe(3);
    await ended();
    const [hit] = server.of('slamImpact');
    await b.page.screenshot({ path: `test-results/uthaMatch-${map}-shield.png` });
    expect([real(1).hp, real(2).hp, real(1).alive]).toEqual([100, 100, true]);
    expect(server.of('damage')).toHaveLength(0);
    expect(server.of('blocked').map((e) => e.target)).toEqual([ids[1]]);
    expect(real(2).absorb!.charge).toBe(due(hit, kartAt(2, hit.tick)));
    expect(real(2).absorb!.charge).toBeGreaterThan(0);
    const [before, after] = [server.track.filter((s) => s.tick < hit.tick).at(-1)!, server.track.find((s) => s.tick > hit.tick)!].map((s) => s.karts.find((k) => k.id === ids[1])!);
    expect(after.vx - before.vx).toBeGreaterThan(4);
    await agree(); await clean();
  });

  if (part === 'defences') await test.step('7: a live parcel goes up with its carrier, and keeps its owner and its end', async () => {
    await fresh();
    await put(a, X - 7); await put(c, X + 12, 0, -EAST); await put(b, X + 2);
    await arm(a, c, 'parcel'); await arm(a, a, 'utha');
    await c.tap();
    await expect.poll(() => server.world().parcels[0]?.carrier, { timeout: 4000 }).toBe(ids[1]);
    const { id, due: end, passer } = server.world().parcels[0];
    await c.hold({});
    await play(a, { cast: true });
    await expect.poll(() => server.world().lifts[0]?.members.includes(ids[1]), { intervals: [20] }).toBe(true);
    await reaches(server.world().lifts[0].at + 45);
    expect(real(1).kart.y).toBeGreaterThan(1.5);
    await b.page.screenshot({ path: `test-results/uthaMatch-${map}-parcel.png` });
    expect(server.world().parcels).toMatchObject([{ id, due: end, carrier: ids[1], passer }]);
    for (const p of all) expect((await p.state()).parcels).toMatchObject([{ id, due: end, carrier: ids[1] }]);
    await ended();
    expect(server.world().parcels).toMatchObject([{ id, due: end, carrier: ids[1], passer }]);
    await expect.poll(() => real(1).alive, { timeout: 9000 }).toBe(false);
    expect(server.of('ko').map((e) => [e.attacker, e.target, e.weapon])).toEqual([[ids[2], ids[1], 'parcel']]);
    expect(Math.abs(server.of('ko')[0].tick - end)).toBeLessThanOrEqual(1);
    await agree(); await clean();
    for (const p of all) expect([await heard(p, 'voice parcel'), await heard(p, 'parcel_boom')], p.name).toEqual([1, 1]);
  });

  if (part === 'copies') await test.step('8: two lifts that overlap share nobody, never add up, and end on time', async () => {
    await fresh();
    await put(a, X); await put(b, X + 9); await put(c, X + 18);
    for (const p of all) await arm(a, p, 'utha');
    await play(b, { fire: [20, 34, 60, 252] });
    await play(c, { fire: [50] });
    await play(a, { cast: true });
    await expect.poll(() => server.world().lifts.length, { timeout: 4000, intervals: [20] }).toBe(2);
    const [first, second] = structuredClone(server.world().lifts);
    expect([first.members, second.members]).toEqual([[ids[0], ids[1]], [ids[2]]]);
    expect(real(1)).toMatchObject({ weapon: 'utha', ammo: 1 });
    await reaches(first.at + 90);
    await b.page.screenshot({ path: `test-results/uthaMatch-${map}-overlap.png` });
    // Free again, Mia calls hers. Zoya is still taken.
    await expect.poll(() => server.of('lift').length, { timeout: 6000, intervals: [30] }).toBe(3);
    const third = server.of('lift')[2];
    expect([third.fighter, third.members.includes(ids[2]) && third.tick < second.until]).toEqual([ids[1], false]);
    await expect.poll(() => server.of('liftEnd').length, { timeout: 8000 }).toBe(3);
    for (const l of server.of('lift')) expect(server.of('liftEnd').find((e) => e.use === l.use)).toMatchObject({ reason: 'timeout', tick: l.until });
    for (const i of [0, 1, 2]) for (const g of pulls(i, first.at, server.world().tick)) expect([LOW, FULL]).toContain(g);
    // Ordinary again, on the server and on every page.
    const at = server.world().tick;
    for (const p of all) await p.page.evaluate(() => { let n = 0; kartDev.online.script(() => ({ jump: n++ < 4 })); });
    await reaches(at + 70);
    for (const i of [0, 1, 2]) expect(pulls(i, at + 1, server.world().tick), all[i].name).toEqual([FULL]);
    await agree(); await clean();
  });

  if (part === 'copies') await test.step('10: two copies from a crate are two whole uses, one after the other', async () => {
    await fresh();
    await put(b, X + 30); await put(c, X + 36);
    await arm(a, a, 'paisa'); await a.tap();
    await expect.poll(() => real(0).stack?.stage).toBe('armed');
    const box = server.world().pickups[0];
    server.crate(0, 'utha');
    await a.dev({ do: 'place', member: await a.you(), x: box.x, z: box.z, yaw: EAST, y: box.y });
    await expect.poll(() => real(0).stack?.stage).toBe('offer');
    server.crate(null);
    await a.hold({}); await a.page.waitForTimeout(150 + rtt);
    await a.tap();
    await expect.poll(() => real(0).stack?.stage).toBe('kept');
    expect(server.of('lift')).toHaveLength(0);
    await put(a, X);
    await a.page.waitForTimeout(200 + rtt);
    const most = { lifts: 0 }, watch = setInterval(() => { most.lifts = Math.max(most.lifts, server.world().lifts.length); }, 10);
    // Mashed all the way through: slam, then presses during the dive and the pause.
    await play(a, { cast: true, fire: [36, 44, 52, 58] });
    await expect.poll(() => server.of('slamImpact').length, { timeout: 5000, intervals: [30] }).toBe(1);
    await expect.poll(() => real(0).ammo).toBe(1);
    expect(real(0).stack).toMatchObject({ copies: 1 });
    await a.page.waitForTimeout(250);
    expect(server.of('lift'), 'no second one by itself').toHaveLength(1);
    await a.page.waitForTimeout(500);
    // On the ground a press is refused, and starts nothing.
    await play(a, { cast: true, fire: [130] });
    await expect.poll(() => server.of('liftEnd').length, { timeout: 7000 }).toBe(2);
    clearInterval(watch);
    expect([server.of('lift').length, server.of('slamDenied').length, most.lifts]).toEqual([2, 1, 1]);
    const [end, next] = [server.of('liftEnd')[0], server.of('lift')[1]];
    expect(next.tick - end.tick).toBeGreaterThanOrEqual(ticks(U.rest));
    await expect.poll(() => real(0).weapon).toBeNull();
    await a.hold({}); await a.page.waitForTimeout(200); await a.tap(); await a.page.waitForTimeout(400 + rtt);
    expect(server.of('lift')).toHaveLength(2);
    expect(await heard(a, 'voice lift')).toBe(1);
    await agree(); await clean();
  });

  if (part === 'levels' && map === 'bellshot-bay') await test.step('9: the deck keeps two levels apart, from both sides', async () => {
    const { top, soffit } = server.world().arena.relief!.deck;
    for (const above of [true, false]) {
      await fresh();
      await put(a, 0, 0, EAST, above ? top : 0, 0); await put(b, 1.5, 1, EAST, above ? 0 : top, 0); await put(c, -5, 0, EAST, above ? top : 0, 0);
      await arm(a, a, 'utha');
      await play(a, { cast: true, fire: [36] });
      await expect.poll(() => server.world().lifts.length, { intervals: [20] }).toBe(1);
      const { members, at } = server.world().lifts[0];
      expect(members, 'only the same level').toEqual([ids[0], ids[2]]);
      await expect.poll(() => server.of('slamLock').length, { intervals: [10] }).toBe(1);
      await a.page.screenshot({ path: `test-results/uthaMatch-${map}-${above ? 'deck' : 'under'}.png` });
      await ended();
      const [hit] = server.of('slamImpact'), high = Math.max(...server.track.filter((s) => s.tick >= at && s.tick < hit.tick).map((s) => s.karts.find((k) => k.id === ids[0])!.y));
      expect(hit.y).toBeCloseTo(above ? top : 0, 1);
      if (!above) expect(high).toBeLessThanOrEqual(soffit - RELIEF.clearance + 0.01);
      expect(server.of('damage').map((e) => [e.target, e.amount])).toEqual([[ids[2], due(hit, kartAt(2, hit.tick))]]);
      expect([real(1).hp, Math.abs(real(1).kart.vx) < 0.5]).toEqual([100, true]);
      console.log(map, above ? 'on the deck' : 'in the underpass', 'rose to', high.toFixed(2), 'landed at', hit.y.toFixed(2));
      await agree(); await clean();
    }
  });

  if (part === 'levels' && map === 'bellshot-bay') await test.step('9: under the lowest rib there is no room, and nothing is spent', async () => {
    await fresh();
    const { flat } = server.world().arena.relief!.deck;
    await put(b, 0, 30, EAST, 0, 0); await put(c, 6, 30, EAST, 0, 0);
    await put(a, flat - 0.9, 0, -EAST, 0, 0);
    await arm(a, a, 'utha');
    await play(a, { cast: true, fire: [30] });
    await expect.poll(() => server.of('slamDenied').length, { timeout: 4000, intervals: [20] }).toBe(1);
    await expect(a.page.locator('#hud .utha .cast')).toHaveAttribute('data-ask', 'low');
    await a.page.screenshot({ path: `test-results/uthaMatch-${map}-rib.png` });
    expect(server.world().lifts).toMatchObject([{ slam: null }]);
    expect(real(0).kart.y).toBeLessThan(0.3);
    await ended();
    expect([server.of('liftEnd')[0].reason, server.of('slamImpact').length]).toEqual(['timeout', 0]);
    await agree(); await clean();
  });

  if (part === 'levels' && map === 'depot-07') await test.step('9: containers are cover, and a roof is a place to land', async () => {
    await fresh();
    // On the lower container of a pair. Behind it stands the taller one, and Mia behind that.
    const roof = 2.6;
    await put(a, -22, 0, EAST, roof, -5.75); await put(b, -22, 0, EAST, 0, -11.5); await put(c, -22, 0, EAST, 0, -1);
    expect(real(0).kart.y).toBeCloseTo(roof, 1);
    await arm(a, a, 'utha');
    await play(a, { cast: true, fire: [36] });
    await expect.poll(() => server.world().lifts.length, { intervals: [20] }).toBe(1);
    const members = server.world().lifts[0].members.slice();
    await expect.poll(() => server.of('slamLock').length, { intervals: [10] }).toBe(1);
    await a.page.screenshot({ path: `test-results/uthaMatch-${map}-roof.png` });
    await ended();
    const [hit] = server.of('slamImpact');
    expect(hit.y).toBeCloseTo(roof, 1);
    expect(members).not.toContain(ids[1]);
    expect(real(1).hp, 'behind the stack').toBe(100);
    const { exposed } = await import('../src/shared/combat/sweep');
    const seen = exposed(server.world().arena, hit.x, hit.y + 0.7, hit.z, { ...real(2), kart: { ...real(2).kart, ...kartAt(2, hit.tick) } } as any);
    console.log(map, 'roof slam at', hit.y.toFixed(2), 'lifted', members.length, 'paid', JSON.stringify(server.of('damage').map((e) => e.amount)), 'other side in the open:', seen);
    expect(server.of('damage').map((e) => [e.target, e.amount])).toEqual(seen ? [[ids[2], due(hit, kartAt(2, hit.tick))]] : []);
    await agree(); await clean();
  });

  if (part === 'comings') await test.step('11: a latecomer sees it without the announcement, and a lost line changes nothing', async () => {
    await fresh();
    await put(a, X); await put(b, X + 5); await put(c, X - 5);
    const d = await Client.open(browser, 'Late');
    await d.goto(`${origins[0]}/?room=${code}`);
    await d.page.getByLabel('Your name').fill('Late');
    await listen(d.page);
    await arm(a, a, 'utha');
    await play(a, { cast: true });
    await expect.poll(() => server.world().lifts.length, { intervals: [20] }).toBe(1);
    const truth = structuredClone(server.world().lifts[0]);
    await d.page.getByRole('button', { name: 'Join room' }).click();
    await b.page.evaluate(() => kartDev.online.cut());
    await d.page.waitForFunction(() => kartDev.online.state()?.lifts.length === 1 && kartDev.online.state().utha.auras > 0, null, { timeout: 3500 });
    const late = (await d.state());
    expect(late.lifts[0]).toMatchObject({ id: truth.id, until: truth.until, owner: ids[0] });
    await d.page.screenshot({ path: `test-results/uthaMatch-${map}-late.png` });
    await b.page.waitForFunction((t) => { const s = kartDev.online.state(); return s?.ready && s.tick > t && s.lifts.length === 1; }, truth.at + 60, { timeout: 4000 });
    expect((await b.state()).lifts[0]).toMatchObject({ id: truth.id, until: truth.until });
    expect(liftOf(server.world(), real(1))?.id).toBe(truth.id);
    await ended();
    expect([server.of('lift').length, server.of('liftEnd')[0].tick]).toEqual([1, truth.until]);
    expect(await heard(d, 'voice lift')).toBe(0);
    expect(await heard(b, 'voice lift')).toBeLessThanOrEqual(1);
    await clean();
    await finish([d], true);
  });

  if (part === 'comings') await test.step('11: the caster loses the line in the warning, and the slam still lands', async () => {
    await fresh();
    await put(a, X); await put(b, X + 3); await put(c, X - 6);
    await arm(a, a, 'utha');
    await play(a, { cast: true, fire: [36] });
    await expect.poll(() => server.of('slamLock').length, { timeout: 4000, intervals: [10] }).toBe(1);
    await a.page.evaluate(() => kartDev.online.cut());
    await ended();
    expect([server.of('slamImpact').length, server.of('slamCancel').length]).toEqual([1, 0]);
    await a.playing();
    await a.page.waitForTimeout(500);
    expect(server.of('lift')).toHaveLength(1);
    await agree(); await clean();
  });

  if (part === 'comings') await test.step('11: knocked out and back while it goes on: in ordinary gravity', async () => {
    await fresh();
    await put(a, X); await put(b, X + 5); await put(c, X - 5);
    await arm(a, a, 'utha');
    await play(a, { cast: true });
    await expect.poll(() => server.world().lifts[0]?.members.length, { intervals: [20] }).toBe(3);
    const { until, at } = server.world().lifts[0];
    server.world().pending.push({ target: ids[1], attacker: ids[2], weapon: 'rocket', amount: 500, x: X, z, burn: false } as never);
    await expect.poll(() => real(1).alive, { intervals: [20] }).toBe(false);
    expect(server.world().lifts[0].members).toEqual([ids[0], ids[2]]);
    // Tapping from then on, so that it is back as soon as it may be, and jumping at once.
    await b.page.evaluate(() => { let n = 0; kartDev.online.script(() => { const { me } = kartDev.online.state(); n++; return me.alive ? { jump: n % 20 < 4 } : { fire: n % 10 < 4 }; }); });
    await expect.poll(() => real(1).alive, { timeout: 5000, intervals: [20] }).toBe(true);
    const back = server.world().tick;
    console.log(map, 'back', ((until - back) / 60).toFixed(2), 's before the end of the lift it was in,', ((back - at) / 60).toFixed(2), 's after the cast');
    expect(back).toBeLessThan(until);
    expect(liftOf(server.world(), real(1))).toBeUndefined();
    await ended();
    await reaches(until + 30);
    expect(pulls(1, back + 1, server.world().tick)).toEqual([FULL]);
    await b.hold({});
    await agree(); await clean();
  });

  if (part === 'comings') await test.step('11: the match ends during a lift, and the next one starts clean', async () => {
    await fresh();
    await put(a, X); await put(b, X + 5); await put(c, X - 5);
    await arm(a, a, 'utha');
    const { tick } = server.world();
    await a.dev({ do: 'seconds', seconds: (tick - 180) / 60 + 2.5 });
    await play(a, { cast: true });
    await expect.poll(() => server.world().lifts.length, { intervals: [20] }).toBe(1);
    await expect(a.page.getByRole('button', { name: 'Rematch' })).toBeEnabled({ timeout: 20_000 });
    for (const p of all) await p.hold({});
    await a.dev({ do: 'seconds', seconds: 120 });
    await a.page.getByRole('button', { name: 'Rematch' }).click();
    // There is no world between two matches.
    await expect.poll(() => (server.world() as ReturnType<typeof server.world> | null)?.tick ?? Infinity, { timeout: 15_000 }).toBeLessThan(170);
    await Promise.all(all.map((p) => p.playing()));
    expect(server.world().lifts).toEqual([]);
    await clean();
    const from = server.world().tick;
    for (const p of all) await p.page.evaluate(() => { let n = 0; kartDev.online.script(() => ({ jump: n++ < 4 })); });
    await reaches(from + 60);
    server.track.splice(0, server.track.findIndex((s) => s.tick === from));
    for (const i of [0, 1, 2]) expect(ownLift(server.world(), server.world().fighters[i])).toBeUndefined();
  });

  for (const stop of stops) await stop();
  await finish(all, true);
  for (const l of lines) l.stop();
  await server.stop();
});

for (const calm of [false, true]) test(`eight karts with Utha again and again, seven of them bots${calm ? ', with reduced motion' : ''}`, async ({ browser }) => {
  const server = await rigged();
  const a = await Client.open(browser, 'Ravi');
  if (calm) await a.page.emulateMedia({ reducedMotion: 'reduce' });
  await a.create(server.url);
  await a.page.getByRole('button', { name: 'Fill with bots' }).click();
  await expect(a.page.locator('.s-members .s-bot')).toHaveCount(7);
  await begin([a], 600);
  await a.page.evaluate(() => {
    const w = window as any, { audio } = kartDev, { stream, stopStream } = audio;
    w.loops = [];
    audio.stream = function (id: string, ...rest: any[]) { if (/^utha/.test(id) && !w.loops.includes(id)) w.loops.push(id); return stream.call(this, id, ...rest); };
    audio.stopStream = function (id: string) { w.loops = w.loops.filter((l: string) => l !== id); return stopStream.call(this, id); };
    kartDev.online.script((t: number) => ({ throttle: true, steer: [0, 1, 0, -1][Math.floor(t / 40) % 4], fire: t % 40 < 5 }));
  });
  // Everybody who has nothing gets it, so that lifts, slams and knockouts overlap.
  const { equip } = await import('../src/shared/combat/world');
  const supply = setInterval(() => { for (const f of server.world().fighters) if (f.alive && !f.weapon) equip(f, 'utha'); }, 400);
  const got = await a.page.evaluate((ms) => new Promise<any>((done) => {
    const times: number[] = [], from = performance.now(), most = { auras: 0, zones: 0, cracks: 0 };
    let last = from, n = 0;
    const look = () => {
      const t = performance.now(); times.push(t - last); last = t;
      if (++n % 10 === 0) { const { utha } = kartDev.online.state(); for (const k of ['auras', 'zones', 'cracks'] as const) most[k] = Math.max(most[k], utha[k]); }
      if (t - from < ms) requestAnimationFrame(look);
      else { times.sort((p, q) => p - q); done({ frames: times.length, mean: times.reduce((p, q) => p + q) / times.length, p95: times[Math.floor(times.length * .95)], worst: times.at(-1), most }); }
    };
    requestAnimationFrame(look);
  }), 20_000);
  clearInterval(supply);
  await a.page.screenshot({ path: `test-results/uthaMatch-eight${calm ? '-calm' : ''}.png` });
  const tally = Object.fromEntries((['lift', 'slamLock', 'slamImpact', 'slamCancel', 'liftEnd'] as const).map((t) => [t, server.of(t).length]));
  console.log('eight karts', calm ? 'calm' : '', JSON.stringify({ ...got, ...tally, server: await (await fetch(`${server.url}/healthz`).catch(() => null))?.text().catch(() => '') }));
  expect(tally.lift).toBeGreaterThan(8);
  // Whatever is still going on ends by itself, and nothing stays behind.
  for (const f of server.world().fighters) if (f.weapon === 'utha' && f.ammo) equip(f, null);
  server.crate(null);
  await a.hold({});
  await expect.poll(async () => { const s = await a.state(), u = s.utha; return [s.lifts.length, u.auras, u.crowns, u.beams, u.beacons, u.zones, u.cracks, u.surges, u.comets, u.rings, u.aim]; }, { timeout: 12_000 }).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, false]);
  expect(await a.page.evaluate(() => (window as any).loops)).toEqual([]);
  await a.page.waitForTimeout(300);
  const [locks, ends] = [server.of('slamLock').length, server.of('slamImpact').length + server.of('slamCancel').length];
  expect(ends).toBe(locks);
  expect(server.of('liftEnd').length).toBe(server.of('lift').length);
  await finish([a], true);
  await server.stop();
});
