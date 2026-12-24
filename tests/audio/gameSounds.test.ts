import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BODIES } from '../../src/client/bodies';
import { blend, layersOf, shift, targetRevs } from '../../src/client/audio/engines';
import { GameAudio } from '../../src/client/audio/gameAudio';
import { assetOf, GAME_SOUNDS, MAP_SOUNDS, introOf, loopOf, RECORDINGS } from '../../src/client/audio/gameSounds';
import { Fanfare, FLAIR_SOUNDS, trackOf } from '../../src/client/audio/flairSounds';
import { ELIMINATIONS, KEEPS } from '../../src/client/flair';
import { VICTORIES } from '../../src/client/victory';
import type { AudioManager } from '../../src/client/audio/manager';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import type { CombatInput } from '../../src/shared/combat/types';
import { HANDLING as H } from '../../src/shared/tuning';
import { box, field, FIRE, join } from '../combat/helpers';

const peak = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rms = (s: Float32Array) => Math.sqrt(s.reduce((m, v) => m + v * v, 0) / s.length);
/** The jump where a loop repeats, next to the largest jump inside it. */
const seam = (s: Float32Array) => {
  let inside = 0;
  for (let i = 1; i < s.length; i++) inside = Math.max(inside, Math.abs(s[i] - s[i - 1]));
  return Math.abs(s[0] - s[s.length - 1]) / inside;
};

describe('sounds made in code', () => {
  it.each(Object.entries({ ...MAP_SOUNDS, ...FLAIR_SOUNDS }))('%s is audible, clean and unclipped', (_, sound) => {
    const s = sound.make();
    expect(s.every(Number.isFinite)).toBe(true);
    expect(peak(s)).toBeGreaterThan(0.5);
    expect(peak(s)).toBeLessThanOrEqual(0.901);
    expect(rms(s)).toBeGreaterThan(0.02);
    if (sound.loop) expect(seam(s)).toBeLessThanOrEqual(1);
    else expect(Math.abs(s[0]) + Math.abs(s[s.length - 1])).toBeLessThan(0.01);
  });
});

describe('recordings', () => {
  it('all exist, are small, and none is left unused', () => {
    const used = [...Object.values(GAME_SOUNDS).flatMap((s) => s.files), ...BODIES.flatMap((b) => layersOf(b.id))];
    expect([...used].sort()).toEqual([...RECORDINGS].sort());
    const files = readdirSync('public/audio/game').map((f) => f.replace('.mp3', '')).sort();
    expect(files).toEqual([...RECORDINGS].sort());
    const bytes = RECORDINGS.reduce((sum, f) => sum + statSync(`public/${assetOf(f)}`).size, 0);
    expect(bytes).toBeLessThan(3.6e6);
  });
  it('have a known origin', () => {
    const sources = JSON.parse(readFileSync('tools/audio/sources.json', 'utf8'));
    const files: string[] = [];
    for (const { item, file, cuts } of Object.values(sources) as { item: string; file: string; cuts: Record<string, unknown[]> }[]) {
      expect(item).toMatch(/^sonniss-gdc-\d{4}-game-audio-bundle-normalized$/);
      expect(file).toMatch(/\.flac$/);
      for (const [name, cut] of Object.entries(cuts)) {
        files.push(name);
        if (Array.isArray(cut[3])) expect(sources[cut[3][0]]?.file).toBeTruthy();
      }
    }
    expect(files.sort()).toEqual([...RECORDINGS].sort());
  });
  it('uses separate shots and keeps the flame attack outside its sustained loop', () => {
    const shots = GAME_SOUNDS.gun_shot.files.map((f) => readFileSync(`public/${assetOf(f)}`).toString('base64'));
    expect(new Set(shots).size).toBe(4);
    expect(introOf('flame')).toBeGreaterThan(0);
    expect(loopOf('flame')).toBeGreaterThan(5);
  });
  it('loop exactly the sounds the game sustains', () => {
    expect(Object.entries({ ...GAME_SOUNDS, ...MAP_SOUNDS }).filter(([, s]) => s.loop).map(([k]) => k).sort())
      .toEqual(['brake', 'flame', 'rattle', 'reverse', 'rocket_fly', 'scrape', 'scrub', 'shield_hum', 'skid', 'wind']);
    for (const b of BODIES) for (const f of layersOf(b.id)) expect(loopOf(f), f).toBeGreaterThan(3.5);
  });
});

describe('engines', () => {
  it.each(BODIES.map((b) => b.id))('%s blends smoothly from idle to flat out', (id) => {
    let last = blend(id, 0);
    for (let revs = 0; revs <= 1.0001; revs += 0.01) {
      const now = blend(id, revs);
      const heard = now.filter((l) => l.share > 0);
      expect(heard.length).toBeLessThanOrEqual(2);
      expect(heard.reduce((sum, l) => sum + l.share ** 2, 0)).toBeCloseTo(1);
      // Stretching a recording too far makes it sound like a toy.
      for (const l of heard) {
        expect(l.rate).toBeGreaterThanOrEqual(0.88);
        expect(l.rate).toBeLessThanOrEqual(1.12);
      }
      now.forEach((l, i) => expect(Math.abs(l.share ** 2 - last[i].share ** 2)).toBeLessThan(0.15));
      last = now;
    }
  });
  const at = (speed: number, gear: number, keys = {}) => targetRevs({ speed, throttle: false, brake: false, handbrake: false, ...keys }, gear, 4, H.topSpeed, H.reverseSpeed);
  it('idle at rest, climb in gear, and drop on a change up', () => {
    expect(at(0, 0)).toBe(0);
    expect(at(0, 0, { throttle: true })).toBeGreaterThan(0.1);
    expect(at(H.topSpeed, 3, { throttle: true })).toBeCloseTo(1);
    expect(at(5, 0, { throttle: true })).toBeGreaterThan(at(6, 1, { throttle: true }));
    expect(at(15, 2)).toBeLessThan(at(15, 2, { throttle: true }));
    expect(at(-H.reverseSpeed, 0, { brake: true })).toBeGreaterThan(at(-1, 0, { brake: true }));
  });
  it('changes gear once at each step, without flickering', () => {
    let gear = 0;
    let changes = 0;
    const go = (share: number) => { const next = shift(gear, share, 4); changes += Number(next !== gear); gear = next; };
    for (let s = 0; s <= 1; s += 0.005) go(s);
    expect([gear, changes]).toEqual([3, 3]);
    for (let i = 0; i < 50; i++) go(0.72 + (i % 2) * 0.03);
    expect(changes).toBe(3);
    for (let s = 1; s >= 0; s -= 0.005) go(s);
    expect([gear, changes]).toEqual([0, 6]);
  });
});

describe('game sounds', () => {
  const setup = (gap = 40, solids: ReturnType<typeof box>[] = []) => {
    const w = field(solids);
    const [me, other] = [join(w, 0, 0), join(w, 0, gap)];
    const played: string[] = [];
    const stopped: string[] = [];
    const flair = { trail: 'none', elimination: 'standard', boost: 0 };
    const streams = new Map<string, number>();
    const pans = new Map<string, number>();
    const audio = {
      effect: (key: string) => played.push(key),
      stream: (id: string, _: string, s: { gain: number; localPan?: number }) => {
        streams.set(id, s.gain);
        pans.set(id, s.localPan ?? 0);
      },
      stopStream: (id: string) => streams.delete(id),
      stopEffect: (tag: string) => { stopped.push(tag); },
    } as unknown as AudioManager;
    const inputs = new Map<number, CombatInput>();
    const game = new GameAudio(audio, w, me, { body: () => 'apex', shown: (f) => f.kart, input: (f) => inputs.get(f.id), flair: () => flair });
    const run = (n: number, input: CombatInput = NO_COMBAT_INPUT) => {
      inputs.set(me.id, input);
      for (let i = 0; i < n; i++) { stepWorld(w, inputs); game.tick(); game.frame(1 / 60, false); }
    };
    return { w, me, other, played, stopped, flair, streams, pans, game, run, count: (k: string) => played.filter((p) => p === k).length };
  };
  it.each([
    ['wall', 'wall_light', 'wall_heavy', 'gun_hit_wall'],
    ['barrier', 'wall_light', 'wall_heavy', 'gun_hit_wall'],
    ['container', 'metal_tap', 'metal_crash', 'gun_hit_steel'],
    ['crate', 'wood_tap', 'wood_crash', 'gun_hit_wood'],
    ['rail', 'wood_tap', 'wood_crash', 'gun_hit_wood'],
    ['gantryLeg', 'metal_tap', 'metal_crash', 'gun_hit_steel'],
    ['shedPillar', 'metal_tap', 'metal_crash', 'gun_hit_steel'],
  ] as const)('uses the surface of a rotated %s for crashes and bullets', (kind, light, heavy, bullet) => {
    const solid = { ...box(0, 5, 4, 1, 2, kind), yaw: Math.PI / 2 };
    const { me, w, game, played } = setup(40, [solid]);
    Object.assign(me.contact, { impact: 5, px: 1, pz: 7 });
    game.tick();
    w.tick += 30;
    me.contact.impact = 16;
    game.tick();
    w.events.push({ type: 'shot', fighter: me.id, x: 0, y: 1, z: 0, tx: 1, ty: 1, tz: 7, hit: 'solid' });
    game.tick();
    expect(played).toEqual([light, heavy, 'gun_shot', bullet]);
  });

  it('distinguishes the wooden deck from cover directly below it', () => {
    const deck = { ...box(0, 5, 4, 1, 5, 'slab'), base: 4 };
    const { w, me, game, played } = setup(40, [deck, box(0, 5, 4, 1, 4, 'cover')]);
    Object.assign(me.contact, { impact: 5, px: 0, pz: 4 });
    for (const y of [1, 4.5]) {
      w.events.push({ type: 'shot', fighter: me.id, x: 0, y, z: 0, tx: 0, ty: y, tz: 4, hit: 'solid' });
    }
    game.tick();
    expect(played).toEqual(['gun_shot', 'gun_hit_wall', 'gun_shot', 'gun_hit_wood', 'wall_light']);
  });

  it('moves from scrub to directional squeal and silences both on pause', () => {
    const { me, streams, pans, game } = setup();
    const id = `kart${me.id}`;
    me.kart.vz = 15;
    const slide = (vx: number) => {
      me.kart.vx = vx;
      for (let i = 0; i < 20; i++) game.frame(1 / 60, false);
    };
    slide(0);
    expect(streams.get(id + '.scrub')).toBe(0);
    slide(3);
    expect(streams.get(id + '.scrub')).toBeGreaterThan(0);
    expect(streams.get(id + '.skid')).toBe(0);
    slide(10);
    expect(streams.get(id + '.skid')).toBeGreaterThan(0.9);
    expect(pans.get(id + '.skid')).toBeLessThan(0);
    slide(-10);
    expect(pans.get(id + '.skid')).toBeGreaterThan(0);
    game.frame(1 / 60, true);
    expect([streams.get(id + '.skid'), streams.get(id + '.scrub')]).toEqual([0, 0]);
  });

  it('a rocket launches, flies, explodes and knocks out', () => {
    const { me, played, streams, run } = setup(20);
    run(120);
    equip(me, 'rocket');
    run(1, FIRE);
    expect(played).toContain('rocket_launch');
    expect([...streams.keys()].some((k) => k.startsWith('rocket'))).toBe(true);
    run(60);
    for (const k of ['explosion_rocket', 'ko', 'ko_yours']) expect(played.filter((p) => p === k), k).toHaveLength(1);
    expect([...streams.keys()].some((k) => k.startsWith('rocket'))).toBe(false);
  });
  it('silences an eliminated owner and their rocket even before projectile cleanup', () => {
    const { me, run, streams, game } = setup();
    equip(me, 'rocket');
    run(1, FIRE);
    expect([...streams.keys()].some((k) => k.startsWith('rocket'))).toBe(true);
    me.alive = false;
    game.frame(1 / 60, false);
    for (const [key, gain] of streams) {
      expect(key.startsWith('rocket')).toBe(false);
      if (key.startsWith(`kart${me.id}.`)) expect(gain).toBe(0);
    }
  });
  it.each(ELIMINATIONS.map((e) => e.id))('%s replaces the usual knockout sound, and ends with the respawn', (id) => {
    const { me, played, stopped, flair, run, count } = setup(20);
    flair.elimination = id;
    run(120);
    equip(me, 'rocket');
    run(1, FIRE);
    run(60);
    expect([count(id), count('ko'), count('ko_yours')]).toEqual([1, KEEPS[id].blast ? 1 : 0, 1]);
    expect(stopped).toEqual([]);
    run(180);
    expect(stopped).toHaveLength(1);
    expect(played.filter((k) => k === id)).toHaveLength(1);
  });
  it('a trail is only heard while boosting', () => {
    const { me, streams, flair, game, run } = setup();
    flair.trail = 'afterburner';
    run(5);
    expect(streams.get(`kart${me.id}.trail`)).toBe(0);
    flair.boost = 0.5;
    run(1);
    expect(streams.get(`kart${me.id}.trail`)).toBeGreaterThan(0);
    game.silence();
    expect([...streams.keys()]).toEqual([]);
  });
  it('a victory track starts in step with a late file, and never after the act is over', async () => {
    const heard: [string, number][] = [];
    const stops: string[] = [];
    const waiting: (() => void)[] = [];
    const audio = {
      load: () => new Promise<void>((go) => waiting.push(go)),
      effect: (key: string, _: unknown, { from }: { from: number }) => heard.push([key, from]),
      stopEffect: (tag: string) => { stops.push(tag); },
    } as unknown as AudioManager;
    const fanfare = new Fanfare(audio, 'v');
    const act = (id: string) => ({ id, time: 0, running: true });
    const [first, second, third] = [act('gigachad'), act('money-rain'), act('trophy-flex')];
    const plays = [fanfare.play(first), fanfare.play(second)];
    second.time = 1.2;
    waiting.splice(0).forEach((go) => go());
    await Promise.all(plays);
    expect(heard).toEqual([['money-rain', 1.2]]);
    const late = fanfare.play(third);
    third.running = false;
    waiting.splice(0).forEach((go) => go());
    await late;
    expect(heard).toHaveLength(1);
    expect(stops).toHaveLength(3);
    expect(VICTORIES.every((v) => trackOf(v.id))).toBe(true);
  });
  it('a machine gun sounds every round, then clicks once', () => {
    const { me, run, count } = setup();
    equip(me, 'machineGun');
    run(150, FIRE);
    expect(count('gun_shot')).toBe(20);
    expect(count('empty')).toBe(1);
  });
  it('plays one grenade blast after the throw and one placement per mine', () => {
    const { me, run, count } = setup();
    equip(me, 'grenade');
    run(1, FIRE);
    expect([count('grenade_throw'), count('explosion_grenade')]).toEqual([1, 0]);
    run(120);
    expect(count('explosion_grenade')).toBe(1);
    equip(me, 'landmine');
    run(1, FIRE);
    run(60);
    expect(count('mine_drop')).toBe(1);
  });
  it('a shield switches on and off once each', () => {
    const { me, run, count } = setup();
    equip(me, 'shield');
    run(1, FIRE);
    run(330);
    expect([count('shield_on'), count('shield_off')]).toEqual([1, 1]);
  });
  it('driving is heard, and pausing silences it', () => {
    const { me, streams, game, run } = setup();
    run(20, { ...NO_COMBAT_INPUT, throttle: true });
    const [id] = [`kart${me.id}`];
    expect([0, 1, 2, 3].reduce((sum, i) => sum + streams.get(`${id}.${i}`)!, 0)).toBeGreaterThan(0.05);
    expect(streams.get(`${id}.reverse`)).toBe(0);
    run(120, { ...NO_COMBAT_INPUT, brake: true });
    expect(streams.get(`${id}.reverse`)).toBeGreaterThan(0.5);
    game.frame(1 / 60, true);
    expect([...streams.values()].every((g) => g === 0)).toBe(true);
  });
  it('leaving a match, or another kart leaving it, stops every sound', () => {
    const { w, me, other, streams, game, run } = setup();
    run(20, { ...NO_COMBAT_INPUT, throttle: true });
    expect([...streams.keys()].some((k) => k.startsWith(`kart${other.id}.`))).toBe(true);
    w.fighters = w.fighters.filter((f) => f !== other);
    game.frame(1 / 60, false);
    expect([...streams.keys()].some((k) => k.startsWith(`kart${other.id}.`))).toBe(false);
    expect([...streams.keys()].some((k) => k.startsWith(`kart${me.id}.`))).toBe(true);
    game.rev('viper');
    game.frame(1 / 60, false);
    game.silence();
    expect([...streams.keys()]).toEqual([]);
  });
  it('warns once per low-health episode, even after further damage or a pause', () => {
    const { me, other, game, run, count } = setup();
    other.hp = 10;
    me.hp = 50;
    run(1);
    expect(count('low_health')).toBe(0);
    me.hp = 30;
    run(1);
    expect(count('low_health')).toBe(1);
    game.frame(1 / 60, true);
    me.hp = 10;
    run(600);
    game.silence(); // online connection hold
    game.frame(1 / 60, false);
    expect(count('low_health')).toBe(1);
    me.hp = 100;
    run(1);
    me.hp = 25;
    game.frame(1 / 60, true);
    expect(count('low_health')).toBe(1);
    run(1);
    expect(count('low_health')).toBe(2);
    me.alive = false;
    game.frame(1 / 60, false);
    expect(count('low_health')).toBe(2);
  });
});
