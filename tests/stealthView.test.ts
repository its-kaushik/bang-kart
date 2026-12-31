import { describe, expect, it } from 'vitest';
import { GameAudio } from '../src/client/audio/gameAudio';
import { HUSHED, StealthAudio } from '../src/client/audio/stealthAudio';
import type { AudioManager, At, StreamShape } from '../src/client/audio/manager';
import { aimOf, heartOf, readStealth, readStealthNews, RULES } from '../src/client/stealth/link';
import { Veils } from '../src/client/stealth/veils';
import { EARSHOT, flickers, HeartBeat, lookOf, nearness, unseen, type CloakView } from '../src/client/stealth/view';
import * as config from '../src/shared/combat/config';
import { MAPS } from '../src/shared/maps';
import { Illusionist } from './illusionFixture';

const cloak = (o: Partial<CloakView> = {}): CloakView => ({ id: 1, fighter: 2, left: 5, total: 8, exposed: false, dash: null, ...o });
const run = (o: Illusionist, seconds: number) => { for (let i = 0; i < seconds * 60; i++) o.tick(); };

describe('who sees what', () => {
  it('shows its driver an outline, and everybody else nothing', () => {
    expect(lookOf(cloak(), 2)).toBe('ghost');
    expect(lookOf(cloak(), 1)).toBe('gone');
    expect(lookOf(undefined, 1)).toBe('plain');
  });
  it('shows it in the light, and hides it again after', () => {
    expect(lookOf(cloak({ exposed: true }), 1)).toBe('plain');
    expect(unseen({ cloaks: [cloak({ exposed: true })] }, 2, 1)).toBe(false);
    expect(unseen({ cloaks: [cloak()] }, 2, 1)).toBe(true);
  });
  it('flickers three times in the last second and never before, and gives no name away with it', () => {
    let on = false, times = 0;
    for (let left = 8; left > 0; left -= 1 / 60) { const now = flickers(left); if (now && !on) times++; on = now; if (left > 1) expect(now).toBe(false); }
    expect(times).toBe(3);
    const late = cloak({ left: .9 });
    expect(lookOf(late, 1)).toBe('shade');
    expect(unseen({ cloaks: [late] }, 2, 1)).toBe(true);
    expect(lookOf(cloak({ left: .9, dash: { tell: 0, warn: .18, dx: 0, dy: 0, dz: 1 } }), 1)).toBe('gone');
  });
  it('draws the cloth over within a third of a second, and shows late joiners none of that', () => {
    const v = new Veils();
    v.update(1 / 60, { cloaks: [cloak({ left: 8 })], aim: null, heart: null }, 1);
    expect(v.of(2)!.on).toBeLessThan(.2);
    expect(v.has(2)).toBe(true);
    for (let i = 0; i < 20; i++) v.update(1 / 60, { cloaks: [cloak({ left: 7.6 })], aim: null, heart: null }, 1);
    expect(v.of(2)!.on).toBe(1);
    const late = new Veils();
    late.update(1 / 60, { cloaks: [cloak({ left: 4 })], aim: null, heart: null }, 1);
    expect(late.of(2)!.on).toBe(1);
    for (let i = 0; i < 20; i++) late.update(1 / 60, { cloaks: [], aim: null, heart: null }, 1);
    expect(late.of(2)).toBeNull();
  });
});

describe('the heart', () => {
  it('begins faintly at ten metres and beats faster the nearer it is', () => {
    expect(nearness(10)).toBe(0);
    expect(nearness(9.9)).toBeGreaterThan(0);
    const beats = (near: number) => { const h = new HeartBeat(); let n = 0; for (let i = 0; i < 600; i++) if (h.step(1 / 60, { near })) n++; return n; };
    const rates = [.02, .3, .6, 1].map(beats);
    expect([...rates].sort((a, b) => a - b)).toEqual(rates);
    expect(rates[3]).toBeGreaterThan(rates[0] * 2);
    expect(new HeartBeat().step(1, null)).toBe(false);
  });
  it('goes by the nearest one alone, and says neither who nor where', () => {
    const o = new Illusionist(3, MAPS[0], [[0, -20, 0], [0, -14, 0], [3, -17, 0]]);
    const cloaks = [cloak({ fighter: 2 }), cloak({ id: 2, fighter: 3 })];
    const heart = heartOf(o.world, cloaks, 1)!;
    expect(Object.keys(heart)).toEqual(['near']);
    expect(heart.near).toBeCloseTo(nearness(Math.hypot(3, 3)), 5);
    expect(heartOf(o.world, [cloak({ fighter: 2, exposed: true })], 1)).toBeNull();
    // Nobody hears their own.
    expect(heartOf(o.world, [cloak({ fighter: 1 })], 1)).toBeNull();
  });
  it('is stopped by solid cover and by the deck of the ship', () => {
    const o = new Illusionist(2, MAPS[0]), wall = o.world.arena.solids.find((s) => s.height > 2 && !s.base && Math.min(s.hx, s.hz) < 2.4)!;
    const [me, foe] = o.fighters, along = wall.hx < wall.hz, reach = Math.min(wall.hx, wall.hz) + 1.5, yaw = (wall as { yaw?: number }).yaw ?? 0;
    const [dx, dz] = along ? [Math.cos(yaw), -Math.sin(yaw)] : [Math.sin(yaw), Math.cos(yaw)];
    Object.assign(me.kart, { x: wall.x - dx * reach, z: wall.z - dz * reach }); Object.assign(foe.kart, { x: wall.x + dx * reach, z: wall.z + dz * reach });
    expect(Math.hypot(foe.kart.x - me.kart.x, foe.kart.z - me.kart.z)).toBeLessThan(EARSHOT.from);
    expect(heartOf(o.world, [cloak()], 1)).toBeNull();
    const b = new Illusionist(2, MAPS[1]), top = MAPS[1].relief!.deck.top;
    Object.assign(b.fighters[0].kart, { x: 0, y: 0, z: 0 }); Object.assign(b.fighters[1].kart, { x: 0, y: top, z: 1 });
    expect(heartOf(b.world, [cloak()], 1)).toBeNull();
  });
  it('sounds from nowhere, one beat at a time, and not at all when paused', () => {
    const heard: { key: string; at: At; tag?: string; gain?: number }[] = [];
    const a = new StealthAudio((key, at, s) => heard.push({ key, at, tag: s.tag, gain: s.gain }), () => undefined, () => undefined);
    const now = { cloaks: [cloak(), cloak({ id: 2, fighter: 3 })], aim: null, heart: { near: .8 } };
    for (let i = 0; i < 120; i++) a.frame(1 / 60, now, 1, false, () => ({ x: 4, z: 4 }));
    expect(heard.length).toBeGreaterThan(2);
    expect(heard.every((h) => h.key === 'stealth_heart' && h.at === null && h.tag === heard[0].tag)).toBe(true);
    heard.length = 0;
    for (let i = 0; i < 120; i++) a.frame(1 / 60, now, 1, true, () => null);
    expect(heard).toEqual([]);
  });
});

describe('the link', () => {
  it('has the numbers of the rules', () => {
    const rules = (config as unknown as { STEALTH?: { duration: number; hear: number; dash: { tell: number; length: number; speed: number; damage: number; stall: number } } }).STEALTH;
    if (rules) expect({ duration: rules.duration, warning: rules.dash.tell, reach: rules.dash.length, speed: rules.dash.speed, stall: rules.dash.stall, damage: rules.dash.damage, heart: rules.hear }).toEqual(RULES);
  });
  it('aims for its own driver alone, never at someone hidden, and stops with the dash', () => {
    const o = new Illusionist(3, MAPS[0], [[0, -26, 0], [0, -19, 0], [9, 9, 0]]), [me, foe] = o.fighters;
    o.hide(me);
    expect(readStealth(o.world as never, 1, null).aim?.target).toBe(2);
    expect(readStealth(o.world as never, 2, null).aim).toBeNull();
    o.hide(foe);
    expect(aimOf(o.world as never, 1)?.target).toBeNull();
    o.dash(me, 'miss');
    expect(readStealth(o.world as never, 1, null).aim).toBeNull();
  });
  it('tells how a dash went', () => {
    const at = { x: 1, y: 0, z: 2 }, end = (outcome: string) => readStealthNews({ type: 'dashEnd', use: 1, fighter: 1, outcome, target: 2, double: 0, ...at } as never);
    expect(['hit', 'shield', 'protected', 'clone', 'solid', 'miss'].map((o) => end(o)!.kind)).toEqual(['strike', 'stopped', 'stopped', 'fooled', 'miss', 'miss']);
    expect(readStealthNews({ type: 'stealthEnd', use: 1, fighter: 1, reason: 'dash', ...at } as never)).toBeNull();
  });
});

describe('what others hear of a hidden kart', () => {
  const listen = (seat: number, parcel = false) => {
    const o = new Illusionist(2, MAPS[0], [[0, -26, 0], [3, -26, 0]]);
    o.wheel.set(2, (t) => ({ throttle: true, brake: false, steer: t > .8 ? 1 : 0, handbrake: t > .8, fire: false, boost: false }));
    const loops = new Map<string, number>(), all = new Map<string, number>(), shots: string[] = [];
    const audio = { effect: (key: string) => shots.push(key), stream: (id: string, _k: string, s: StreamShape) => { loops.set(id, s.gain); all.set(id, Math.max(all.get(id) ?? 0, s.gain)); }, stopStream: (id: string) => loops.delete(id), stopEffect: () => undefined, panEffect: () => undefined } as unknown as AudioManager;
    const me = o.fighters[seat - 1], game = new GameAudio(audio, o.world, me, { body: () => 'apex', shown: (f) => f.kart, input: (f) => o.inputs.get(f.id), flair: () => ({ trail: 'none', elimination: 'standard', boost: .8 }) });
    if (parcel) o.world.parcels.push({ id: 7, owner: 1, carrier: 2, due: o.world.tick + 480, x: 0, y: 0, z: 0, passes: 0, rest: 0 } as never);
    o.hide(o.f(2));
    for (let i = 0; i < 110; i++) { o.tick(); game.tick(); game.frame(1 / 60, false); }
    return { loops, all, shots };
  };
  const engine = (m: Map<string, number>) => [...m].filter(([id]) => /^kart2\.(\d|rattle|reverse|roar|shudder|hiss|shield)$/.test(id)).reduce((n, [, g]) => n + g, 0);
  it('is no engine at all, with faint tyres and exhaust', () => {
    const { all } = listen(1);
    expect(engine(all)).toBe(0);
    const slide = Math.max(all.get('kart2.skid') ?? 0, all.get('kart2.scrub') ?? 0);
    expect(slide).toBeGreaterThan(0);
    expect(slide).toBeLessThanOrEqual(HUSHED.drift * 1.6);
    expect(all.get('kart2.trail')!).toBeGreaterThan(0);
  });
  it('leaves its driver their own engine, and tells nobody else of the vanishing', () => {
    const own = listen(2);
    expect(engine(own.all)).toBeGreaterThan(.2);
    expect(own.shots).toContain('stealth_vanish');
    expect(listen(1).shots).not.toContain('stealth_vanish');
  });
  it('keeps the ticking of a real parcel', () => { expect(listen(1, true).shots.some((k) => /tick/.test(k) && !/^stealth/.test(k))).toBe(true); });
  it('warns of a dash', () => {
    const heard: { key: string; at: At }[] = [], a = new StealthAudio((key, at) => heard.push({ key, at }), () => undefined, () => undefined);
    const o = new Illusionist(2);
    o.hide(o.f(2)); run(o, .1); o.dash(o.f(2), 'miss'); o.tick();
    for (const e of o.world.events) { const n = readStealthNews(e); if (n) a.play(n, () => ({ x: 3, z: 3 })); }
    expect(heard).toEqual([{ key: 'stealth_lock', at: expect.objectContaining({ x: expect.any(Number) }) }]);
  });
});
