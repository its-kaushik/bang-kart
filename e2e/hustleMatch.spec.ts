import { expect, test } from '@playwright/test';
import { AIRSTRIKE } from '../src/shared/combat/config';
import { equip } from '../src/shared/combat/world';
import type { Outcome } from '../src/shared/combat/types';
import { slowLine } from '../tests/net/slowLine';
import { count, film, listen, told } from './meme';
import { arm, begin, Client, finish, gather } from './online';
import { rigged } from './rigged';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;
test.setTimeout(240_000);
/** Set to a folder to film the first player's screen. */
const RECORD = process.env.KART_RECORD;
const EAST = Math.PI / 2;

/** Only keys that a person has: aims at a place, waits for the view from above, and calls. */
const call = (c: Client, x: number, z: number) => c.page.evaluate(([x, z]) => {
  let done = false;
  kartDev.online.script(() => {
    const { me } = kartDev.online.state();
    if (done || me.weapon !== 'airstrike' || me.stack?.lock) return {};
    if (!me.aim || me.aim.held < 30) return { fire: true };
    done = true;
    return { strike: { token: me.aims, x, z, yaw: me.aim.yaw } };
  });
}, [x, z] as const);
const press = (c: Client, ticks: number) => c.page.evaluate((n) => { let i = 0; kartDev.online.script(() => ({ fire: i++ > 0 && i <= n + 1 })); }, ticks);

const PLACE = { 'depot-07': { z: 31, far: -20 }, 'bellshot-bay': { z: -38, far: -20 } } as const;

for (const [map, rtt] of [['depot-07', 0], ['bellshot-bay', 150]] as const) for (const part of ['Ruko', 'Paisa', 'gambles'] as const) test(`${map} at ${rtt} ms: ${part} between three players`, async ({ browser }) => {
  const server = await rigged();
  const lines = rtt ? await Promise.all([0, 1, 2].map(() => slowLine(server.port, rtt / 2))) : [];
  const origins = [0, 1, 2].map((i) => (lines[i] ? `http://localhost:${lines[i].port}` : server.url));
  const { all, code } = await gather(browser, ['Ravi', 'Mia', 'Zoya'], origins), [a, b, c] = all, { z } = PLACE[map];
  if (map !== 'depot-07') await a.page.locator(`[data-key="map-${map}"]`).click();
  await expect.poll(async () => (await c.room()).map).toBe(map);
  await begin(all, 600);
  for (const p of all) await listen(p.page);
  const ids = await Promise.all(all.map(async (p) => (await p.fighter()).id));
  const real = (i: number) => server.world().fighters.find((f) => f.id === ids[i])!;
  const put = async (who: Client, x: number, yaw = EAST, dz = 0) => {
    await a.dev({ do: 'place', member: await who.you(), x, z: z + dz, yaw, y: 0 });
    for (const p of all) await expect.poll(async () => { const { kart } = await p.fighter(await who.you()); return Math.hypot(kart.x - x, kart.z - z - dz); }).toBeLessThan(0.8);
  };
  /** Everyone alive, whole, unprotected and with nothing in hand or in the air. */
  const fresh = async () => {
    server.draw(null);
    server.crate(null);
    for (const p of all) await p.hold({});
    for (const [i, p] of all.entries()) if (!real(i).alive) await p.respawn();
    await expect.poll(() => real(0).alive && real(1).alive && real(2).alive && !server.world().projectiles.length && !server.world().strikes.length, { timeout: 15_000 }).toBe(true);
    for (const [i, p] of all.entries()) { await a.dev({ do: 'hp', member: await p.you(), hp: 100 }); await a.dev({ do: 'equip', member: await p.you(), weapon: null }); real(i).protection = 0; }
    server.events.length = 0;
    for (const p of all) await p.page.evaluate(() => { (window as any).heard.length = 0; });
    await a.page.waitForTimeout(200 + rtt);
  };
  /** All three pages and the server agree. */
  const agree = async () => {
    const plain = (s: any) => ids.map((id) => { const f = s.fighters.find((o: any) => o.id === id); return [f.alive, Math.round(f.hp), f.kos, f.deaths, f.weapon, f.ammo, f.stack?.copies ?? 0, f.ruko?.shots.length ?? 0]; });
    for (const p of all) await expect.poll(async () => plain(await p.state()), { timeout: 4000 }).toEqual(plain(server.world()));
  };
  const field = async (who: Client, i: number) => { await who.tap(); await expect.poll(() => !!real(i).ruko).toBe(true); };
  const invest = async (weapon: any) => {
    await arm(a, a, 'paisa');
    await a.tap();
    await expect.poll(() => real(0).stack?.stage).toBe('armed');
    const { x, y, z: pz } = server.world().pickups[0];
    server.crate(0, weapon);
    await a.dev({ do: 'place', member: await a.you(), x, z: pz, yaw: EAST, y });
    await expect.poll(() => real(0).stack?.stage).toBe('offer');
    server.crate(null);
    expect(real(0)).toMatchObject({ weapon, stack: { copies: 2 } });
    await expect(a.page.locator('#hud .hustle .offer')).toBeVisible();
  };
  const stop = RECORD ? await film(a.page, `${RECORD}/${map}-${part}`) : null;

  if (part === 'Ruko') await test.step('two Rukos want the same rocket: one has it, and its shooter gets it back', async () => {
    await fresh();
    await put(a, -20); await put(b, -20, EAST, 3); await put(c, 8, -EAST, 1.5);
    await arm(a, a, 'ruko'); await arm(a, b, 'ruko'); await arm(a, c, 'rocket');
    await field(a, 0); await field(b, 1);
    await c.tap();
    await expect.poll(() => real(0).ruko!.shots.length + (real(1).ruko?.shots.length ?? 0), { timeout: 3000 }).toBe(1);
    expect(server.of('rukoCatch')).toHaveLength(1);
    expect(server.of('rukoCatch')[0].owner).toBe(ids[2]);
    await agree();
    const n = server.of('rukoCatch')[0].fighter === ids[0] ? 0 : 1, who = all[n];
    console.log(map, 'the rocket went to', who.name);
    // Straight back at Zoya.
    await put(who, -20, Math.atan2(28, 1.5 - (n ? 3 : 0)), n ? 3 : 0);
    const before = real(n).kos;
    await who.tap();
    await expect.poll(() => real(2).alive, { timeout: 3000 }).toBe(false);
    expect(server.of('ko')).toMatchObject([{ attacker: ids[n], target: ids[2], weapon: 'rocket' }]);
    expect(server.of('damage')).toMatchObject([{ attacker: ids[n], target: ids[2] }]);
    expect(server.of('explosion')).toHaveLength(1);
    expect([real(n).kos, real(2).kos]).toEqual([before + 1, expect.any(Number)]);
    await agree();
    for (const p of all) expect(count((await told(p.page)).heard, 'voice freeze'), p.name).toBeLessThanOrEqual(2);
    expect(count((await told(who.page)).heard, 'voice freeze')).toBeGreaterThan(0);
  });

  if (part === 'Ruko') await test.step('bombs of a real airstrike outlive it, and come down where their own marker says', async () => {
    await fresh();
    await put(a, -20); await put(b, 30, -EAST); await put(c, 40, -EAST);
    await arm(a, a, 'ruko'); await arm(a, c, 'airstrike');
    await call(c, -20, z);
    await expect.poll(() => server.world().strikes.length, { timeout: 5000 }).toBe(1);
    await a.page.waitForTimeout(1300);
    await field(a, 0);
    // The warning and the queue are both needed right now, so neither may cover the other.
    const [queue, warning] = await a.page.evaluate(() => ['.hustle .queue', '.tricks .danger .card'].map((q) => { const { top, bottom, height } = document.querySelector(`#hud ${q}`)!.getBoundingClientRect(); return { top, bottom, height }; }));
    await a.page.screenshot({ path: `test-results/hustle-${map}-warned.png` });
    expect(Math.min(queue.height, warning.height)).toBeGreaterThan(20);
    expect(warning.top).toBeGreaterThanOrEqual(queue.bottom);
    await expect.poll(() => real(0).ruko?.shots.length ?? 0, { timeout: 4000 }).toBeGreaterThan(0);
    await expect.poll(() => server.world().strikes.length, { timeout: 4000 }).toBe(0);
    const held = real(0).ruko!.shots.map((h) => h.id), others = server.of('explosion').length;
    console.log(map, 'bombs caught:', held.length, 'went off:', others);
    expect(real(0).ruko!.shots.every((h) => h.kind === 'bomb' && h.from === ids[2])).toBe(true);
    expect((await a.state()).hustle.held).toBe(held.length);
    // The lifetimes of the marks: gone with the strike, and one of its own for what is let go.
    expect((await a.state()).hustle.landings).toBe(0);
    await a.page.screenshot({ path: `test-results/hustle-${map}-bombs.png` });
    await a.tap();
    for (const p of all) await p.page.waitForFunction(() => kartDev.online.state().hustle.landings === 1, null, { timeout: 2000, polling: 'raf' });
    expect(server.of('rukoRelease')[0]).toMatchObject({ mode: 'one', shots: [held[0]] });
    if (held.length > 1) await press(a, 20);
    await expect.poll(() => server.of('explosion').length, { timeout: 5000 }).toBe(others + held.length);
    expect(server.of('explosion').map((e) => e.source).sort()).toEqual([...new Set(server.of('explosion').map((e) => e.source))].sort());
    await agree();
    for (const p of all) await expect.poll(async () => { const { hustle, tricks: _, strikes } = await p.state(); return [hustle.landings, hustle.queues, strikes.length]; }).toEqual([0, 0, 0]);
    expect(count((await told(a.page)).heard, 'voice freeze')).toBe(1);
  });

  if (part === 'Ruko') await test.step('a mixed queue, a latecomer who sees it, and the whole volley', async () => {
    await fresh();
    await put(a, -20); await put(b, 2, -EAST, 1); await put(c, 2, -EAST, -1);
    const d = await Client.open(browser, 'Late');
    await d.goto(`${origins[0]}/?room=${code}`);
    await d.page.getByLabel('Your name').fill('Late');
    await arm(a, a, 'ruko'); await arm(a, b, 'rocket'); await arm(a, c, 'controlUday');
    await field(a, 0);
    await Promise.all([b.tap(), c.tap()]);
    await expect.poll(() => real(0).ruko?.shots.length ?? 0, { timeout: 3000 }).toBe(2);
    await d.page.getByRole('button', { name: 'Join room' }).click();
    await d.playing();
    const seen = (await d.state()).fighters.find((f: any) => f.id === ids[0]).ruko, truth = structuredClone(real(0).ruko);
    expect(!!truth, 'still collecting as the latecomer arrives').toBe(true);
    expect([seen.id, seen.until, seen.shots.map((h: any) => [h.id, h.kind])]).toEqual([truth!.id, truth!.until, truth!.shots.map((h) => [h.id, h.kind])]);
    expect((await d.state()).hustle.queues).toBe(1);
    await press(a, 20);
    await expect.poll(() => server.of('rukoRelease').length).toBe(1);
    expect(server.of('rukoRelease')[0]).toMatchObject({ mode: 'all', shots: truth!.shots.map((h) => h.id) });
    await expect.poll(() => server.world().projectiles.length, { timeout: 5000 }).toBe(0);
    await agree();
    expect((await told(a.page)).heard.filter((h) => /^ruko_(volley|launch)$/.test(h))).toEqual(['ruko_volley']);
    await finish([d], true);
  });

  if (part === 'Ruko') await test.step('eight rockets caught, and all of them let go at once', async () => {
    await fresh();
    await put(a, -20); await put(b, 4, -EAST, 1.5); await put(c, 4, -EAST, -1.5);
    await arm(a, a, 'ruko');
    await field(a, 0);
    // Handed a new rocket as soon as the last is gone, and pressing again and again.
    const supply = setInterval(() => { for (const i of [1, 2]) if (real(i).alive && !real(i).weapon) equip(real(i), 'rocket'); }, 40);
    for (const p of [b, c]) await p.page.evaluate(() => { let i = 0; kartDev.online.script(() => ({ fire: i++ % 14 < 3 })); });
    await expect.poll(() => real(0).ruko?.shots.length ?? 0, { timeout: 4500, intervals: [30] }).toBe(8);
    clearInterval(supply);
    for (const p of [b, c]) await p.hold({});
    const held = real(0).ruko!.shots.map((h) => h.id);
    expect((await a.state()).hustle.held).toBe(8);
    await a.page.screenshot({ path: `test-results/hustle-${map}-full.png` });
    await press(a, 20);
    await expect.poll(() => server.of('rukoRelease').length).toBe(1);
    expect(server.of('rukoRelease')[0]).toMatchObject({ mode: 'all', shots: held });
    await expect.poll(() => server.world().projectiles.length, { timeout: 5000 }).toBe(0);
    for (const id of held) expect(server.of('explosion').filter((e) => e.source === id), `${id}`).toHaveLength(1);
    expect(server.of('ko').filter((e) => e.attacker === ids[0]).length).toBeLessThanOrEqual(2);
    console.log(map, 'full volley: knockouts', server.of('ko').filter((e) => e.attacker === ids[0]).length);
    await agree();
    await a.page.waitForTimeout(500);
  });

  if (part === 'Paisa') await test.step('a fake crate never sets off an investment', async () => {
    await fresh();
    await put(a, -20); await put(b, 0, -EAST);
    await arm(a, a, 'paisa'); await a.tap();
    await expect.poll(() => real(0).stack?.stage).toBe('armed');
    const { id } = real(0).stack!;
    await arm(a, b, 'controlUday'); await b.tap();
    await expect.poll(() => !!real(0).control, { timeout: 3000 }).toBe(true);
    await expect.poll(async () => (await a.fighter()).control).toBeTruthy();
    const { control } = real(0), { decoysOf } = await import('../src/shared/combat/control');
    const [fake] = decoysOf(server.world().arena, control!);
    await a.dev({ do: 'place', member: await a.you(), x: fake.x, z: fake.z, yaw: 0, y: fake.y });
    await expect.poll(async () => count((await told(a.page)).heard, 'decoy_pop'), { timeout: 3000 }).toBe(1);
    await a.page.waitForTimeout(300 + rtt);
    expect(real(0)).toMatchObject({ weapon: 'paisa', stack: { id, stage: 'armed', copies: 0 } });
    expect(server.of('paisaPrize')).toHaveLength(0);
    await agree();
  });

  if (part === 'Paisa') await test.step('×2 kept with a tap: two whole grenade pickups, each voice once', async () => {
    await fresh();
    await invest('grenade');
    await a.tap();
    await expect.poll(() => real(0).stack?.stage).toBe('kept');
    expect(server.of('fire').filter((e) => e.weapon === 'grenade')).toHaveLength(0);
    await put(a, -20, EAST);
    const ammo: number[] = [];
    for (let i = 0; i < 4; i++) {
      ammo.push(real(0).ammo + 10 * (real(0).stack?.copies ?? 0));
      await expect.poll(() => real(0).cooldown).toBe(0);
      await a.page.waitForTimeout(150 + rtt);
      await a.tap();
      await expect.poll(() => server.of('fire').filter((e) => e.weapon === 'grenade').length).toBe(i + 1);
    }
    expect(ammo).toEqual([22, 21, 12, 11]);
    await expect.poll(() => real(0).weapon).toBeNull();
    await agree();
    const { heard } = await told(a.page);
    expect(count(heard, 'voice double')).toBe(1);
    expect(server.of('activate').map((e) => e.weapon)).toEqual(expect.arrayContaining(['paisa']));
    expect(server.of('activate').length).toBeLessThanOrEqual(2);
  });

  if (part === 'Paisa') await test.step('a line lost during a gamble keeps two', async () => {
    await fresh();
    await invest('rocket');
    server.draw('bankrupt');
    await a.hold({ fire: true });
    await expect.poll(() => real(0).stack?.held ?? 0, { timeout: 4000 }).toBeGreaterThan(120);
    await expect(a.page.locator('#hud .hustle .risk')).toBeVisible();
    await a.page.evaluate(() => kartDev.online.cut());
    await expect.poll(() => real(0).stack?.stage).toBe('kept');
    await a.page.waitForTimeout(300);
    await a.playing();
    await a.page.waitForTimeout(5300);
    expect(real(0)).toMatchObject({ alive: true, weapon: 'rocket', stack: { copies: 2, stage: 'kept' } });
    expect(server.of('paisaBank')).toMatchObject([{ cancelled: true, copies: 2 }]);
    expect(server.of('paisaResult')).toHaveLength(0);
    await agree();
  });

  if (part === 'gambles') await test.step('all four outcomes, arranged', async () => {
    for (const outcome of ['safe', 'scammed', 'bankrupt'] as Outcome[]) {
      await fresh();
      await invest('rocket');
      const { deaths, kos } = real(0), others = [real(1).kos, real(2).kos];
      server.draw(outcome);
      await a.hold({ fire: true });
      await expect.poll(() => server.of('paisaResult').length, { timeout: 7000 }).toBe(1);
      await a.page.waitForTimeout(500 + rtt);
      await a.page.screenshot({ path: `test-results/hustle-${map}-${outcome}.png` });
      if (outcome === 'bankrupt') {
        const [card, wait] = await a.page.evaluate(() => ['.hustle .end', '.down'].map((q) => { const { top, bottom, height } = document.querySelector(`#hud ${q}`)!.getBoundingClientRect(); return { top, bottom, height }; }));
        expect(Math.min(card.height, wait.height)).toBeGreaterThan(20);
        expect(wait.top, 'the wait to come back is under the card').toBeGreaterThanOrEqual(card.bottom);
      }
      await a.hold({});
      expect(server.of('paisaResult')).toMatchObject([{ outcome }]);
      expect(server.of('fire').filter((e) => e.weapon === 'rocket')).toHaveLength(0);
      expect([real(0).alive, real(0).weapon, real(0).stack?.copies ?? 0]).toEqual({ safe: [true, 'rocket', 2], scammed: [true, null, 0], bankrupt: [false, null, 0] }[outcome as string]);
      expect([real(0).deaths - deaths, real(0).kos - kos, real(1).kos, real(2).kos]).toEqual([Number(outcome === 'bankrupt'), 0, ...others]);
      expect(server.of('ko')).toHaveLength(Number(outcome === 'bankrupt'));
      expect(server.of('explosion')).toHaveLength(0);
      await agree();
      expect(count((await told(a.page)).heard, 'voice double')).toBe(1);
    }
  });

  if (part === 'gambles') await test.step('a jackpot of four airstrikes, one after the other', async () => {
    await fresh();
    await put(b, 30, -EAST); await put(c, 40, -EAST);
    await invest('airstrike');
    server.draw('jackpot');
    await a.hold({ fire: true });
    await expect.poll(() => server.of('paisaResult').length, { timeout: 7000 }).toBe(1);
    server.draw(null);
    await a.page.waitForTimeout(400 + rtt);
    await a.page.screenshot({ path: `test-results/hustle-${map}-jackpot.png` });
    expect(real(0).stack).toMatchObject({ copies: 4 });
    await a.hold({});
    for (let left = 4; left > 0; left--) {
      expect(real(0).stack?.copies ?? 0).toBe(left);
      await a.page.waitForTimeout(200 + rtt);
      await call(a, 0, z);
      await expect.poll(() => server.of('strikeCall').length, { timeout: 5000 }).toBe(5 - left);
      expect(server.world().strikes).toHaveLength(1);
      if (left > 1) {
        // Too early for the next: holding opens no aim.
        await a.page.waitForTimeout(200 + rtt);
        await a.hold({ fire: true });
        await a.page.waitForTimeout(500);
        expect(real(0).aim).toBeNull();
        await a.hold({});
      }
      await expect.poll(() => server.world().strikes.length, { timeout: 8000 }).toBe(0);
    }
    expect(real(0).weapon).toBeNull();
    const booms = server.of('explosion').filter((e) => e.weapon === 'airstrike');
    expect(booms).toHaveLength(4 * AIRSTRIKE.bombs);
    for (const p of all) await expect.poll(async () => (await p.state()).strikes.length).toBe(0);
    await agree();
    expect(count((await told(a.page)).heard, 'voice double')).toBe(1);
  });

  if (stop) await stop();
  await finish(all, true);
  for (const l of lines) l.stop();
  await server.stop();
});
