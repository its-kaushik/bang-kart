import { readdirSync, readFileSync, statSync } from 'node:fs';
import { InstancedMesh, Scene, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { frameAt, pads as fixturePads } from './driftFixture';
import { DRIFT_CUES } from '../src/client/audio/driftSounds';
import { GameAudio } from '../src/client/audio/gameAudio';
import { GAME_SOUNDS, type GameSoundKey } from '../src/client/audio/gameSounds';
import type { AudioManager, StreamShape } from '../src/client/audio/manager';
import { BODIES } from '../src/client/bodies';
import { BoostFeel, FEEL } from '../src/client/boost/feel';
import { meterState } from '../src/client/boost/meter';
import { Graphics } from '../src/client/cel';
import { DriftFx } from '../src/client/drift/driftFx';
import { gaugeState, noticeOf } from '../src/client/drift/gauge';
import { SkidMarks } from '../src/client/drift/skids';
import { Drifts, type DriftView } from '../src/client/drift/view';
import { DriftWatch } from '../src/client/drift/watch';
import { FlairKit } from '../src/client/flair';
import { BoostPads } from '../src/client/pads/pads';
import { addFighter, createWorld } from '../src/shared/combat/world';
import { createKart } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));
beforeAll(() => {
  const pixels = (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'getImageData' ? pixels : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const DT = 1 / 60;
const IDLE: DriftView = { sliding: false, tier: 0, toNext: 0, burst: 0, firing: false, left: 0 };
/** Every moment reported during the canned drift. */
const heard = (fps: number, release: number, spoil: (v: DriftView, t: number) => DriftView = (v) => v) => {
  const watch = new DriftWatch(), out: string[] = [];
  for (let i = -fps; i < fps * 5; i++) {
    const t = i / fps, cue = watch.step(1 / fps, spoil(frameAt(t, release).drift, t));
    if (cue) out.push(`${cue.kind}${cue.tier}`);
  }
  return out;
};

describe('the moments of a drift', () => {
  it.each([20, 30, 60, 144])('are each reported once at %i fps', (fps) => {
    expect(heard(fps, 2.3)).toEqual(['start0', 'tier1', 'tier2', 'tier3', 'release3']);
    expect(heard(fps, 0.9)).toEqual(['start0', 'tier1', 'release1']);
    expect(heard(fps, 0.4)).toEqual(['start0']);
  });
  it('are not repeated when corrections take a tier, the slide or the boost away for a moment', () => {
    const flicker = (v: DriftView, t: number) => {
      const beat = Math.floor((t + 1) * 60) % 12;
      if (beat === 3 && v.tier) return { ...v, tier: (v.tier - 1) as 0 | 1 | 2 };
      return beat === 6 || beat === 7 ? IDLE : v;
    };
    expect(heard(60, 2.3, flicker)).toEqual(['start0', 'tier1', 'tier2', 'tier3', 'release3']);
  });
  it('are not claimed for a drift or a boost already running when first seen', () => {
    const watch = new DriftWatch();
    expect(watch.step(DT, { ...IDLE, sliding: true, tier: 2 })).toBeNull();
    watch.reset();
    expect(watch.step(DT, { ...IDLE, burst: 3, firing: true, left: 0.8 })).toBeNull();
  });
  it('start over for the next drift', () => {
    const watch = new DriftWatch(), out: string[] = [];
    for (let n = 0; n < 2; n++) for (let i = -30; i < 180; i++) { const c = watch.step(DT, frameAt(i / 60, 0.9).drift); if (c) out.push(c.kind + c.tier); }
    expect(out).toEqual(['start0', 'tier1', 'release1', 'start0', 'tier1', 'release1']);
  });
});

describe('gauge and meter', () => {
  it('fills block by block, asks to let go at the top, then drains', () => {
    expect(gaugeState(null).mode).toBe('off');
    expect(gaugeState(frameAt(0.05).drift).mode).toBe('off');
    expect(gaugeState(frameAt(0.3).drift)).toMatchObject({ mode: 'charge', tier: 0 });
    let last = 0;
    for (let t = 0.2; t < 2.4; t += DT) {
      const sum = gaugeState(frameAt(t).drift).fill.reduce((a, b) => a + b);
      expect(sum).toBeGreaterThanOrEqual(last - 1e-9);
      last = sum;
    }
    expect(gaugeState(frameAt(2.2).drift)).toEqual({ mode: 'max', tier: 3, fill: [1, 1, 1] });
    expect(gaugeState(frameAt(2.4, 2.2).drift)).toMatchObject({ mode: 'free', tier: 3 });
    expect(gaugeState(frameAt(5, 2.2).drift).mode).toBe('off');
  });
  it('says what a pad really added', () => {
    expect(noticeOf(0.2, false)).toBe('+20');
    expect(noticeOf(0.067, false)).toBe('+7');
    expect(noticeOf(0.001, false)).toBe('+1');
    expect(noticeOf(0.4, true)).toBe('FULL BOOST');
  });
  it('marks a boost that burns no fuel', () => {
    expect(meterState({ fuel: 0, power: 1, spent: true }, true)).toBe('free');
    expect(meterState({ fuel: 0.5, power: 1, spent: false })).toBe('burning');
  });
});

describe('camera', () => {
  it('pushes harder for higher tiers, within one limit, and not at all with reduced motion', () => {
    const most = ([0, 1, 2, 3] as const).map((tier) => {
      const feel = new BoostFeel(), calm = new BoostFeel();
      let top = 0;
      for (let i = 0; i < 200; i++) {
        const on = i > 10 && i < 110;
        feel.update(DT, Number(on), false, on ? tier : 0);
        calm.update(DT, Number(on), true, on ? tier : 0);
        expect(calm.fov).toBe(0);
        top = Math.max(top, feel.fov);
      }
      expect(feel.fov).toBeLessThan(0.3);
      return top;
    });
    expect(most[3]).toBeGreaterThan(most[2]);
    expect(most[2]).toBeGreaterThan(most[1]);
    expect(most[1]).toBeGreaterThanOrEqual(most[0]);
    expect(most[3]).toBeLessThanOrEqual(FEEL.most);
  });
});

describe('effects', () => {
  const setup = () => {
    const scene = new Scene(), kit = new FlairKit(scene, new Graphics(), { seed: 5 }), fx = new DriftFx(scene, kit);
    const eye = new Vector3(24, 3.5, 33);
    const step = (t: number, karts: number, release = Infinity) => {
      for (let i = 0; i < karts; i++) { const f = frameAt(t, release, i * 1.5); fx.update(DT, i, { ...f, air: 0 }, BODIES[i % 6].id, f.drift, i === 0); }
      kit.update(DT, eye);
      fx.frame(DT);
    };
    return { scene, kit, fx, step };
  };
  it.each(BODIES.map((b) => b.id))('%s shows more with every tier', (body) => {
    const at = [0.45, 1, 1.7, 2.4].map((end) => {
      const scene = new Scene(), kit = new FlairKit(scene, new Graphics(), { seed: 5 }), fx = new DriftFx(scene, kit);
      let charged = 0;
      for (let t = -0.2; t < end; t += DT) {
        const f = frameAt(t);
        fx.update(DT, 1, { ...f, air: 0 }, body, f.drift, true);
        kit.update(DT, new Vector3(f.x, 3, f.z));
        fx.frame(DT);
        if (t > end - 0.2) charged += kit.stats().motes;
      }
      return charged;
    });
    expect(at[1]).toBeGreaterThan(0);
    expect(at[2]).toBeGreaterThan(at[1]);
    expect(at[3]).toBeGreaterThan(at[1]);
  });
  it('stay within bounds with eight karts, add no objects as they go, and clean up', () => {
    const { scene, kit, fx, step } = setup();
    let most = 0;
    for (let t = -0.2; t < 1; t += DT) step(t, 8, 2.2);
    let objects = 0, after = 0;
    scene.traverse(() => objects++);
    for (let round = 0; round < 3; round++) for (let t = -0.2; t < 4.5; t += DT) { step(t, 8, 2.2); most = Math.max(most, kit.stats().motes); }
    scene.traverse(() => after++);
    expect(after).toBe(objects);
    expect(most).toBeLessThan(900);
    fx.clear();
    expect(kit.stats().motes).toBe(0);
    expect(fx.marks.size).toBe(0);
    fx.dispose();
    kit.dispose();
    let left = 0;
    scene.traverse((o) => { if (o instanceof InstancedMesh) left++; });
    expect(left).toBe(0);
  });
  it('leave nothing behind for a kart that is dropped, or nobody that parks', () => {
    const { kit, fx, step } = setup();
    for (let t = 0; t < 1.7; t += DT) step(t, 1);
    expect(kit.stats().motes).toBeGreaterThan(0);
    fx.drop(0);
    expect(kit.stats().motes).toBe(0);
    for (let i = 0; i < 60; i++) { fx.update(DT, 0, createKart(0, 0, 0), 'apex', IDLE, true); kit.update(DT, new Vector3()); }
    expect(kit.stats().motes).toBe(0);
  });
});

describe('skid marks', () => {
  it('fade within seconds and never exceed their limit', () => {
    const marks = new SkidMarks(new Scene(), 50);
    for (let i = 0; i < 400; i++) { marks.mark(0, i * 0.4, 0, 0, 0.5); marks.update(DT); }
    expect(marks.size).toBeGreaterThan(10);
    expect(marks.size).toBeLessThanOrEqual(50);
    marks.lift();
    for (let i = 0; i < 60 * 8; i++) marks.update(DT);
    expect(marks.size).toBe(0);
  });
});

describe('pads', () => {
  const setup = () => {
    const scene = new Scene(), kit = new FlairKit(scene, new Graphics(), { seed: 5 }), pads = new BoostPads(scene, kit), back: number[] = [];
    pads.onReady = (p) => back.push(p.id);
    const eye = new Vector3(-8, 3, 22);
    const run = (charge: number, seconds: number) => { for (let i = 0; i < seconds * 60; i++) { pads.update(fixturePads(charge), DT, eye); kit.update(DT, eye); } };
    return { scene, kit, pads, back, run };
  };
  const kart = () => ({ x: -8, y: 0, z: 30 });
  it('show one collection, whether the news or the state comes first', () => {
    for (const first of ['news', 'state']) {
      const { pads, run } = setup();
      run(1, 0.5);
      if (first === 'state') run(0.1, 0.02);
      expect(pads.collect(0, kart)).toBe(true);
      run(0.1, 0.1);
      expect(pads.collect(0, kart)).toBe(false);
      // A correction gives it back for a moment, and the server then takes it again.
      run(1, 0.05);
      run(0.1, 0.05);
      expect(pads.collect(0, kart)).toBe(false);
      expect(pads.collect(99, kart)).toBe(false);
      run(0.1, 1);
      expect(pads.busy).toBe(0);
    }
  });
  it('sparkle without counting as a kart effect still running', () => {
    const { kit, run } = setup();
    run(1, 2);
    expect(kit.stats().motes).toBe(0);
  });
  it('come back once, and not for a guess put right or a new map', () => {
    const { pads, back, run } = setup();
    run(1, 1);
    run(0.5, 0.1);
    run(1, 1);
    expect(back).toEqual([]);
    run(0.5, 1);
    run(1, 1);
    expect(back).toEqual([0, 1]);
    pads.clear();
    run(1, 1);
    expect(back).toEqual([0, 1]);
  });
  it('draw any number with the same few objects, and clean up', () => {
    const { scene, kit, pads, run } = setup();
    run(1, 0.2);
    let some = 0, many = 0;
    scene.traverse(() => some++);
    for (let i = 0; i < 20; i++) { pads.update(Array.from({ length: 16 }, (_, id) => ({ ...fixturePads(1)[id % 2], id, x: id * 3 })), DT, new Vector3()); kit.update(DT, new Vector3()); }
    scene.traverse(() => many++);
    expect(many).toBe(some);
    pads.dispose();
    kit.dispose();
    let left = 0;
    scene.traverse((o) => { if (o instanceof InstancedMesh) left++; });
    expect(left).toBe(0);
  });
});

describe('sound', () => {
  const play = (release: number, silent = false, me = true) => {
    const effects: { key: string; rate: number; gain: number }[] = [], hum: number[] = [], trails = new Set<string>();
    const audio = new Proxy({}, { get: (_, name) => (...a: unknown[]) => {
      if (name === 'effect') effects.push({ key: a[0] as string, ...(a[2] as { rate: number; gain: number }) });
      if (name === 'stream') {
        const [id, , shape] = a as [string, string, StreamShape];
        if (id.endsWith('.charge')) hum.push(shape.gain ?? 0);
        if (id.endsWith('.trail') && (shape.gain ?? 0) > 0) trails.add(id);
      }
    } }) as unknown as AudioManager;
    const world = createWorld(DEPOT_07, 1);
    const mine = addFighter(world, { name: 'a', at: DEPOT_07.spawns[0] }), other = addFighter(world, { name: 'b', at: DEPOT_07.spawns[1] });
    let t = 0;
    const sound = new GameAudio(audio, world, mine, {
      body: () => 'apex', shown: (f) => ({ ...f.kart, ...(f === (me ? mine : other) ? { vx: 5, vz: 14 } : {}) }), input: () => undefined,
      flair: (f) => { const d = f === (me ? mine : other) ? frameAt(t, release).drift : null; return { trail: 'none', elimination: 'standard', boost: Number(!!d?.firing), drift: d }; },
    });
    for (t = -0.5; t < 4.5; t += DT) sound.frame(DT, silent);
    return { keys: effects.map((e) => e.key), effects, hum: Math.max(...hum), trails, sound };
  };
  it('plays each cue once, rising with the tier', () => {
    const { effects, hum, trails } = play(2.3);
    const charge = [DRIFT_CUES.charge1, DRIFT_CUES.charge2, DRIFT_CUES.charge3].map(([c]) => ({ rate: c.rate, loudness: c.gain * GAME_SOUNDS[c.key as GameSoundKey].gain }));
    for (const k of ['loudness', 'rate'] as const) expect(charge[0][k] < charge[1][k] && charge[1][k] < charge[2][k]).toBe(true);
    // Blue comes up most often, so it must not pass for a shield or a crate.
    expect(['shield_on', 'crate_pickup']).not.toContain(DRIFT_CUES.charge1[0].key);
    const expected = (['charge1', 'charge2', 'charge3', 'release3'] as const).flatMap((id) => DRIFT_CUES[id].map((c) => c.key));
    expect(effects.map((e) => e.key)).toEqual(expected);
    expect(hum).toBeGreaterThan(0);
    // One thrust sound, shared with E.
    expect(trails.size).toBe(1);
  });
  it('says nothing while paused, and does not catch up', () => {
    expect(play(2.3, true).keys).toEqual([]);
    expect(play(2.3, true).hum).toBe(0);
  });
  it('is heard for rivals too', () => expect(play(0.9, false, false).keys).toEqual([DRIFT_CUES.charge1[0].key, DRIFT_CUES.release1[0].key]));
});

describe('the store of drifts', () => {
  it('hands the last shown tier back to the rules link, and forgets the dead', () => {
    const was: number[] = [], drifts = new Drifts((_, w) => { was.push(w); return { ...IDLE, burst: 2, left: 0.5 }; });
    const k = createKart(0, 0, 0);
    drifts.update(1, k, true);
    drifts.update(1, k, true);
    expect(was).toEqual([0, 2]);
    expect(drifts.update(1, k, false)).toBeNull();
    expect(drifts.of(1)).toBeNull();
    drifts.update(1, k, true);
    expect(was[2]).toBe(0);
  });
});

it('the game never imports the fixture', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = `${dir}/${n}`; return statSync(p).isDirectory() ? walk(p) : [p]; });
  for (const f of walk('src').filter((n) => n.endsWith('.ts'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/driftFixture|phase-3b2/);
});
