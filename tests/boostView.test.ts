import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { frameAt, LENGTH } from './boostFixture';
import { FEEL, BoostFeel } from '../src/client/boost/feel';
import { Ignition } from '../src/client/boost/ignition';
import { meterState } from '../src/client/boost/meter';
import { ChaseCamera } from '../src/client/chaseCamera';
import { GameAudio } from '../src/client/audio/gameAudio';
import type { AudioManager, StreamShape } from '../src/client/audio/manager';
import { addFighter, createWorld } from '../src/shared/combat/world';
import { createKart } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { CAMERA } from '../src/shared/tuning';

const run = (ig: Ignition, power: number, seconds: number, fps = 60) => {
  let starts = 0;
  for (let i = 0; i < Math.round(seconds * fps); i++) starts += Number(ig.step(1 / fps, power));
  return starts;
};

describe('the start of a boost', () => {
  it.each([30, 60, 120])('counts once per press at %i fps, however long it is held', (fps) => {
    const ig = new Ignition();
    expect(run(ig, 0, 0.5, fps)).toBe(0);
    expect(run(ig, 1, 2, fps)).toBe(1);
    expect(run(ig, 0, 0.5, fps)).toBe(0);
    expect(run(ig, 1, 2, fps)).toBe(1);
  });

  it('is not repeated by fast taps or a brief correction', () => {
    const ig = new Ignition();
    run(ig, 0, 1);
    let starts = 0;
    for (let n = 0; n < 12; n++) starts += run(ig, 1, 0.08) + run(ig, 0, 0.08);
    expect(starts).toBe(1);
  });

  it('is not claimed for a boost already burning when it comes into view', () => {
    expect(run(new Ignition(), 1, 1)).toBe(0);
  });
});

describe('camera', () => {
  it('widens a little, eases back, and stays put with reduced motion', () => {
    const feel = new BoostFeel();
    const calm = new BoostFeel();
    let most = 0, jump = 0, last = 0;
    for (let i = 0; i < 240; i++) {
      const power = i > 20 && i < 150 ? 1 : 0;
      feel.update(1 / 60, power, false);
      calm.update(1 / 60, power, true);
      most = Math.max(most, feel.fov);
      jump = Math.max(jump, Math.abs(feel.fov - last));
      last = feel.fov;
      expect(calm.fov).toBe(0);
    }
    expect(most).toBeGreaterThan(FEEL.fov * 0.95);
    expect(most).toBeLessThanOrEqual(FEEL.fov + FEEL.kick);
    expect(jump).toBeLessThan(1);
    expect(feel.fov).toBeLessThan(0.2);
  });

  it('never moves or turns for a boost, and forgets it on a respawn', () => {
    const [a, b] = [new ChaseCamera(DEPOT_07.solids), new ChaseCamera(DEPOT_07.solids)];
    const k = { ...createKart(-30, 31, Math.PI / 2), vx: 22 };
    for (const c of [a, b]) c.snap(k);
    b.boost = 1;
    for (let i = 0; i < 90; i++) {
      k.x += 22 / 60;
      for (const c of [a, b]) c.update(k, 1 / 60);
      expect(b.camera.position).toEqual(a.camera.position);
      expect(b.camera.quaternion.toArray()).toEqual(a.camera.quaternion.toArray());
    }
    expect(b.camera.fov).toBeGreaterThan(a.camera.fov + 3);
    b.snap(k);
    expect(b.camera.fov).toBeCloseTo(CAMERA.fov, 1);
  });
});

describe('meter', () => {
  it('names every state from the fixture', () => {
    const seen: string[] = [];
    for (let t = 0; t <= LENGTH; t += 1 / 60) {
      const s = meterState(frameAt(t));
      if (seen.at(-1) !== s) seen.push(s);
    }
    expect(seen).toEqual(['ready', 'burning', 'ready', 'burning', 'spent', 'empty', 'low']);
  });
});

describe('sound', () => {
  const setup = (trail: string) => {
    const world = createWorld(DEPOT_07, 1);
    const me = addFighter(world, { name: 'You', at: DEPOT_07.spawns[0] });
    const rival = addFighter(world, { name: 'Mia', at: DEPOT_07.spawns[1] });
    const now = { boost: 0 };
    const heard: ({ id: string; key: string } & StreamShape)[] = [];
    const audio = { stream: (id: string, key: string, s: StreamShape) => { if (id.endsWith('.trail')) heard.push({ id, key, ...s }); }, stopStream: vi.fn(), effect: vi.fn(), stopEffect: vi.fn() };
    const sound = new GameAudio(audio as unknown as AudioManager, world, me, {
      body: () => 'apex', shown: (f) => f.kart, input: () => undefined, flair: () => ({ trail, elimination: 'standard', boost: now.boost }),
    });
    const frame = (paused = false) => { heard.length = 0; sound.frame(1 / 60, paused); return heard.map((h) => ({ ...h })); };
    return { me, rival, now, frame, audio };
  };

  it('is one stream per kart: loud and high at the start, settled after, silent once released', () => {
    const { me, rival, now, frame, audio } = setup('starfall');
    frame();
    now.boost = 1;
    const [first, other] = frame();
    for (let i = 0; i < 60; i++) frame();
    const [later] = frame();
    expect(first).toMatchObject({ id: `kart${me.id}.trail`, key: 'starfall', at: null });
    expect(other).toMatchObject({ id: `kart${rival.id}.trail`, at: { x: rival.kart.x } });
    expect(first.gain).toBeGreaterThan(later.gain * 1.4);
    expect(first.rate).toBeGreaterThan(1.3);
    expect(later).toMatchObject({ gain: 1, rate: 1 });
    now.boost = 0;
    expect(frame().every((s) => s.gain === 0)).toBe(true);
    // No separate one-shot that a replay could repeat.
    expect(audio.effect).not.toHaveBeenCalled();
  });

  it('gives a kart without a trail a quieter roar, and resuming from a pause is not a new start', () => {
    const { now, frame } = setup('none');
    frame();
    now.boost = 1;
    for (let i = 0; i < 60; i++) frame();
    const [steady] = frame();
    expect(steady).toMatchObject({ key: 'afterburner', gain: 0.7 });
    for (let i = 0; i < 60; i++) expect(frame(true)[0].gain).toBe(0);
    expect(frame()[0]).toEqual(steady);
  });
});

it('the game never imports the fixture', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(`${dir}/${f}`).isDirectory() ? files(`${dir}/${f}`) : [`${dir}/${f}`]));
  for (const f of files('src').filter((p) => p.endsWith('.ts'))) expect(readFileSync(f, 'utf8'), f).not.toContain('boostFixture');
  // The Docker build type-checks these folders but never sees the phase folders, so an import from one breaks the deploy.
  for (const f of ['src', 'tests', 'e2e'].flatMap(files).filter((p) => p.endsWith('.ts'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/from '[./]+\/phase-/);
});
