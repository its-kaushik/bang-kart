import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BODIES } from '../../src/client/bodies';
import { blend, layersOf, shift, targetRevs } from '../../src/client/audio/engines';
import { GameAudio } from '../../src/client/audio/gameAudio';
import { assetOf, GAME_SOUNDS, loopOf, RECORDINGS } from '../../src/client/audio/gameSounds';
import type { AudioManager } from '../../src/client/audio/manager';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import type { CombatInput } from '../../src/shared/combat/types';
import { HANDLING as H } from '../../src/shared/tuning';
import { field, FIRE, join } from '../combat/helpers';

describe('recordings', () => {
  it('all exist, are small, and none is left unused', () => {
    const used = [...Object.values(GAME_SOUNDS).flatMap((s) => s.files), ...BODIES.flatMap((b) => layersOf(b.id))];
    expect([...used].sort()).toEqual([...RECORDINGS].sort());
    const files = readdirSync('public/audio/game').map((f) => f.replace('.mp3', '')).sort();
    expect(files).toEqual([...RECORDINGS].sort());
    const bytes = RECORDINGS.reduce((sum, f) => sum + statSync(`public/${assetOf(f)}`).size, 0);
    expect(bytes).toBeLessThan(2.5e6);
  });
  it('have a known origin', () => {
    const sources = JSON.parse(readFileSync('tools/audio/sources.json', 'utf8'));
    const recipe = readFileSync('tools/audio/build.py', 'utf8');
    const named = [...recipe.matchAll(/(?:cut|engine)\('(\w+)'/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(60);
    for (const n of named) expect(sources[n]?.file, n).toBeTruthy();
  });
  it('loop exactly the sounds the game sustains', () => {
    expect(Object.entries(GAME_SOUNDS).filter(([, s]) => s.loop).map(([k]) => k).sort())
      .toEqual(['brake', 'flame', 'reverse', 'rocket_fly', 'scrape', 'shield_hum', 'skid', 'wind']);
    for (const b of BODIES) for (const f of layersOf(b.id)) expect(loopOf(f), f).toBeGreaterThan(0.8);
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
      if (id !== 'phantom') for (const l of heard) { expect(l.rate).toBeGreaterThan(0.55); expect(l.rate).toBeLessThan(1.75); }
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
  const setup = (gap = 40) => {
    const w = field();
    const [me, other] = [join(w, 0, 0), join(w, 0, gap)];
    const played: string[] = [];
    const streams = new Map<string, number>();
    const audio = {
      effect: (key: string) => played.push(key),
      stream: (id: string, _: string, s: { gain: number }) => streams.set(id, s.gain),
      stopStream: (id: string) => streams.delete(id),
    } as unknown as AudioManager;
    const inputs = new Map<number, CombatInput>();
    const game = new GameAudio(audio, w, me, { body: () => 'apex', shown: (f) => f.kart, input: (f) => inputs.get(f.id) });
    const run = (n: number, input: CombatInput = NO_COMBAT_INPUT) => {
      inputs.set(me.id, input);
      for (let i = 0; i < n; i++) { stepWorld(w, inputs); game.tick(); game.frame(1 / 60, false); }
    };
    return { w, me, other, played, streams, game, run, count: (k: string) => played.filter((p) => p === k).length };
  };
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
  it('a machine gun sounds every round, then clicks once', () => {
    const { me, run, count } = setup();
    equip(me, 'machineGun');
    run(150, FIRE);
    expect(count('gun_shot')).toBe(20);
    expect(count('empty')).toBe(1);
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
  it('warns on low health at a steady pace, not every frame', () => {
    const { me, run, count } = setup();
    me.hp = 20;
    run(120);
    expect(count('low_health')).toBe(2);
  });
});
