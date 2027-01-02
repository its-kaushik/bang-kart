import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { DecoyAudio } from '../src/client/audio/decoyAudio';
import { Company, Wardrobe } from '../src/client/decoys/company';
import { pinned } from '../src/client/decoys/hud';
import { asLatch, asStrike, readDecoyNews, readDecoys, RULES, withFakeParcels, withFakeTows } from '../src/client/decoys/link';
import { SwapCamera } from '../src/client/decoys/swapCamera';
import { BELIEVED, Hoaxes, OnceOnly } from '../src/client/decoys/view';
import type { FighterView } from '../src/client/combat/fighterView';
import { CALM } from '../src/client/brawl/view';
import { readMeme } from '../src/client/meme/view';
import * as config from '../src/shared/combat/config';
import { Illusionist, type Illusions } from './illusionFixture';

const news = (o: Illusionist) => o.world.events.map((e) => readDecoyNews(e)).filter((n) => !!n);
const step = (c: Company, o: Illusionist) => c.step(readDecoys(o.world as never, null), (id) => o.f(id));
const begin = (hp = 64) => {
  const o = new Illusionist(3), c = new Company();
  o.f(2).hp = hp;
  const s = o.split(o.f(2));
  o.tick();
  return { o, c, s, first: step(c, o) };
};

describe('the doubles', () => {
  it('has the numbers of the rules', () => {
    const rules = (config as unknown as { DECOYS?: { duration: number; count: number; mock: number; tow: number } }).DECOYS;
    if (rules) expect({ duration: rules.duration, count: rules.count, mock: rules.mock, tow: rules.tow }).toEqual(RULES);
    expect(BELIEVED).toBe(RULES.mock);
  });
  it('come as fighters with numbers of their own, that carry what their driver shows', () => {
    const { o, c, first } = begin();
    expect(first.came).toHaveLength(3);
    for (const f of c.doubles) { expect(f.id).toBeLessThan(0); expect([f.hp, f.name, f.alive]).toEqual([64, 'Meera', true]); expect(c.ownerOf(f.id)).toBe(2); }
    expect(o.world.fighters).toHaveLength(3);
  });
  it('stay the same objects from tick to tick', () => {
    const { o, c } = begin(), was = [...c.doubles];
    o.tick();
    expect(step(c, o)).toEqual({ came: [], gone: [], traded: [] });
    c.doubles.forEach((f, i) => expect(f).toBe(was[i]));
  });
  it('are worn again', () => {
    let made = 0;
    const w = new Wardrobe((paint) => { made++; return { paint, hide: () => undefined } as FighterView; }), views = [1, 2, 3].map(() => w.take(5, 5));
    for (const v of views) w.give(v);
    for (let i = 0; i < 3; i++) w.take(5, 5);
    expect([made, w.made]).toEqual([3, 3]);
    w.take(6, 6);
    expect(made).toBe(4);
  });
});

describe('a swap', () => {
  it('trades the two bodies once, and no bar or weapon on screen changes with it', () => {
    const { o, c, s } = begin(), d = s.doubles[0], key = -d.id;
    o.hurt(d, 1, 30);
    o.arm(d, 'rocket');
    o.tick(); step(c, o);
    const shown = (id: number, hp: number, weapon: string | null) => ({ hp: c.mask(id)?.hp ?? hp, weapon: c.mask(id) ? c.mask(id)!.weapon : weapon });
    const before = { real: shown(2, o.f(2).hp, null), double: shown(key, d.hp, d.weapon) };
    o.swap(o.f(2), d);
    o.tick();
    expect(step(c, o).traded).toEqual([[2, key]]);
    // The real driver is now in what was the body of the double.
    expect(shown(2, 0, null)).toEqual(before.double);
    expect(shown(key, 0, null)).toEqual(before.real);
    o.tick();
    expect(step(c, o).traded).toEqual([]);
  });
  it('lets a real hit show on the body that took it, and forgets the mask with the last double', () => {
    const { o, c, s } = begin();
    o.hurt(s.doubles[0], 1, 30); o.swap(o.f(2), s.doubles[0]); o.tick(); step(c, o);
    expect(c.mask(2)!.hp).toBe(34);
    o.f(2).hp -= 20; o.tick(); step(c, o);
    expect(c.mask(2)!.hp).toBe(14);
    s.until = o.world.tick; o.tick();
    expect(step(c, o).gone).toHaveLength(3);
    expect(c.mask(2)).toBeNull();
    expect(c.doubles).toEqual([]);
  });
  it('glides the view over in a third of a second, cuts with reduced motion, and gives the chase camera back', () => {
    const cam = new PerspectiveCamera(), g = new SwapCamera();
    cam.position.set(0, 3, 0);
    g.begin(cam, false, 10);
    cam.position.set(10, 3, 0);
    let x = -1;
    for (let i = 0; i < 30; i++) { g.release(cam); expect(cam.position.x).toBe(10); g.apply(cam, 1 / 60); expect(cam.position.x).toBeGreaterThanOrEqual(x - 1e-9); x = cam.position.x; }
    expect([g.gliding, x]).toEqual([false, 10]);
    g.begin(cam, true, 10);
    expect(g.gliding).toBe(false);
  });
});

describe('what comes with them', () => {
  it('is a bomb with the same clock on every double of whoever has a real one', () => {
    const { o } = begin();
    o.world.parcels.push({ id: 7, owner: 1, carrier: 2, due: o.world.tick + 240, x: 0, y: 0, z: 0, passes: 0, rest: 0 } as never);
    const all = withFakeParcels(readMeme(o.world), o.world as never).parcels;
    expect(all).toHaveLength(4);
    expect(new Set(all.map((p) => p.left)).size).toBe(1);
    // The sounds and the HUD go by the real one.
    expect(readMeme(o.world).parcels).toHaveLength(1);
  });
  it('is a cable on one that a hook has caught', () => {
    const { o, s } = begin();
    o.hook(s.doubles[1], o.me); o.tick();
    expect(withFakeTows(CALM, o.world as never).tows).toMatchObject([{ owner: 1, target: -s.doubles[1].id }]);
    expect(news(o).map((n) => asLatch(n!)?.kind)).toContain('latch');
  });
});

describe('a mock knockout', () => {
  const real = () => { const log: string[] = []; return { log, sounds: { knockout: () => log.push('ko'), hush: () => log.push('hush'), shoot: () => log.push('shoot'), burst: () => log.push('burst'), pickup: () => log.push('pickup'), hurt: () => log.push('hurt') } }; };
  const listen = (by: number, me: number) => {
    const { o, s } = begin(), { log, sounds } = real(), a = new DecoyAudio((key) => log.push(key), sounds as never);
    const score = () => o.fighters.map((f) => [f.kos, f.deaths, f.hp, f.alive]), before = score();
    o.hurt(s.doubles[0], by, 100); o.tick();
    for (const n of news(o)) a.play(n!, me);
    const at: Record<string, number> = {};
    for (let i = 0; i < 60; i++) { const n = log.length; a.frame(1 / 60, false); for (const k of log.slice(n)) at[k] = i / 60; }
    expect(score()).toEqual(before);
    return { log, at };
  };
  it('fools its attacker for half a second, then laughs', () => {
    const { log, at } = listen(1, 1);
    expect(log).toEqual(['hurt', 'ko', 'hush', 'decoy_pop', 'decoy_scam']);
    expect(at.decoy_scam).toBeGreaterThan(.42);
    expect(at.decoy_scam).toBeLessThanOrEqual(.52);
  });
  it('is only a pop to everybody else', () => { expect(listen(3, 1).log).toEqual(['decoy_pop']); });
  it('looks like any other takedown to whoever dashed, at the double and not at the real one', () => {
    const { o, s } = begin(), d = s.doubles[2], { x, z } = d.kart;
    o.pop(d, 1, 'dash'); o.tick();
    const strikes = news(o).flatMap((n) => asStrike(n!) ?? []);
    expect(strikes).toMatchObject([{ kind: 'strike', fighter: 1, target: -d.id, as: 2, x, z }]);
    const other = begin();
    other.o.pop(other.s.doubles[0], 1, 'hit'); other.o.tick();
    expect(news(other.o).map((n) => asStrike(n!)).filter(Boolean)).toEqual([]);
  });
  it('gives way to a real one at once', () => {
    const h = new Hoaxes();
    h.add({ key: -5, fighter: 2, x: 0, y: 0, z: 0 });
    expect(h.step(1 / 60)).toEqual([]);
    h.hurry();
    expect(h.step(1 / 60)).toHaveLength(1);
    expect(h.now).toEqual([]);
  });
  it('is told once', () => { const o = new OnceOnly(), e = { kind: 'pop', use: 1, key: -5, fighter: 2, by: 1, how: 'hit', x: 0, y: 0, z: 0 } as const; expect([o.first(e), o.first(e)]).toEqual([true, false]); });
});

describe('the marks of the driver', () => {
  const cam = new PerspectiveCamera(60, 1280 / 720, .1, 400);
  cam.position.set(0, 3, 0); cam.lookAt(0, 3, 10); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  it('stand on what is in view, and at the edge towards what is not', () => {
    expect(pinned(0, 3, 10, cam, 1280, 720)).toMatchObject({ x: 640, y: 360, off: false });
    // Looking along +z, +x is to the left.
    const left = pinned(30, 3, 2, cam, 1280, 720), right = pinned(-30, 3, -2, cam, 1280, 720), behind = pinned(0, 1, -10, cam, 1280, 720);
    expect([left.off, right.off, behind.off]).toEqual([true, true, true]);
    expect(left.x).toBeLessThan(100);
    expect(right.x).toBeGreaterThan(1180);
    expect(behind.y).toBeGreaterThan(500);
    for (const p of [left, right, behind]) { expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(1280); expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(720); }
  });
});
export type { Illusions };

it('a mock shot sets off the same warning in a practice match as a real one, and your own none', async () => {
  const { dangerTo } = await import('../src/client/combat/danger');
  const player = { id: 1, kart: { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0 } } as never;
  const shot = (kind: 'rocket' | 'grenade', owner = 2) => ({ id: 9, owner, kind, x: 0, y: 1, z: kind === 'rocket' ? 12 : 2, vx: 0, vy: 0, vz: kind === 'rocket' ? -30 : 0, age: 0 }) as never;
  for (const kind of ['rocket', 'grenade'] as const) {
    const near = { rocket: 1, grenade: 5 }, real = dangerTo({ projectiles: [shot(kind)], fakes: [] }, player, near);
    expect(real).not.toBe('');
    expect(dangerTo({ projectiles: [], fakes: [shot(kind)] }, player, near)).toBe(real);
    expect(dangerTo({ projectiles: [], fakes: [shot(kind, 1)] }, player, near)).toBe('');
  }
});
