import { describe, expect, it } from 'vitest';
import { BODIES } from '../../src/client/bodies';
import { ENGINES, renderEngine, targetRevs } from '../../src/client/audio/engines';
import { GameAudio } from '../../src/client/audio/gameAudio';
import { GAME_SOUNDS } from '../../src/client/audio/gameSounds';
import type { AudioManager } from '../../src/client/audio/manager';
import { RATE } from '../../src/client/audio/synth';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import type { CombatInput } from '../../src/shared/combat/types';
import { HANDLING as H } from '../../src/shared/tuning';
import { field, FIRE, join } from '../combat/helpers';

const peak = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rms = (s: Float32Array) => Math.sqrt(s.reduce((m, v) => m + v * v, 0) / s.length);
/** The jump where a loop repeats, next to the largest jump inside it. */
const seam = (s: Float32Array) => {
  let inside = 0;
  for (let i = 1; i < s.length; i++) inside = Math.max(inside, Math.abs(s[i] - s[i - 1]));
  return Math.abs(s[0] - s[s.length - 1]) / inside;
};

describe('sounds made in code', () => {
  it.each(Object.entries(GAME_SOUNDS))('%s is audible, clean and unclipped', (_, sound) => {
    const s = sound.make();
    expect(s.every(Number.isFinite)).toBe(true);
    expect(peak(s)).toBeGreaterThan(0.5);
    expect(peak(s)).toBeLessThanOrEqual(0.901);
    expect(rms(s)).toBeGreaterThan(0.02);
    if (sound.loop) expect(seam(s)).toBeLessThanOrEqual(1);
    else expect(Math.abs(s[0]) + Math.abs(s[s.length - 1])).toBeLessThan(0.01);
  });
  it('gives every kart its own seamless engine', () => {
    expect(Object.keys(ENGINES).sort()).toEqual(BODIES.map((b) => b.id).sort());
    const all = Object.values(ENGINES).map((e) => [renderEngine(e, true), renderEngine(e, false)]);
    for (const s of all.flat()) {
      expect(peak(s)).toBeCloseTo(0.9, 2);
      expect(rms(s)).toBeGreaterThan(0.05);
      expect(seam(s)).toBeLessThanOrEqual(1);
      expect(s.length / RATE).toBeGreaterThan(0.8);
    }
    expect(new Set(all.map(([on]) => on.length)).size).toBe(BODIES.length);
  });
});

describe('engine revs', () => {
  const at = (speed: number, keys = {}) => targetRevs({ speed, throttle: false, brake: false, handbrake: false, ...keys }, H.topSpeed, H.reverseSpeed);
  it('idle at rest, climb with speed, and drop off the throttle', () => {
    expect(at(0)).toBe(0);
    expect(at(0, { throttle: true })).toBeGreaterThan(0.1);
    expect(at(H.topSpeed, { throttle: true })).toBeCloseTo(1);
    expect(at(15)).toBeLessThan(at(15, { throttle: true }));
    expect(at(-H.reverseSpeed, { brake: true })).toBeGreaterThan(at(-1, { brake: true }));
    expect(at(-H.reverseSpeed, { brake: true })).toBeLessThan(0.6);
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
    expect(streams.get(`${id}.on`)).toBeGreaterThan(0.05);
    expect(streams.get(`${id}.reverse`)).toBe(0);
    run(120, { ...NO_COMBAT_INPUT, brake: true });
    expect(streams.get(`${id}.reverse`)).toBeGreaterThan(0.5);
    game.frame(1 / 60, true);
    expect([...streams.values()].every((g) => g === 0)).toBe(true);
  });
  it('warns on low health at a steady pace, not every frame', () => {
    const { me, run, count } = setup();
    me.hp = 20;
    run(120);
    expect(count('low_health')).toBe(2);
  });
});
