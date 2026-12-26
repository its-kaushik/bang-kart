import { readdirSync, readFileSync, statSync } from 'node:fs';
import { InstancedMesh, Scene, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { heatAt, LOCK, ramAt, ramOf, type RamKind } from './ramFixture';
import { GameAudio } from '../src/client/audio/gameAudio';
import type { AudioManager, StreamShape } from '../src/client/audio/manager';
import { RAM_CUES } from '../src/client/audio/ramSounds';
import { BODIES } from '../src/client/bodies';
import { meterState } from '../src/client/boost/meter';
import { amountOf } from '../src/client/boost/rewards';
import { Graphics } from '../src/client/cel';
import { FlairKit, TRAILS } from '../src/client/flair';
import { heatGaugeState } from '../src/client/heat/gauge';
import { HeatFx, rattleOf } from '../src/client/heat/heatFx';
import type { HeatView } from '../src/client/heat/view';
import { HeatWatch } from '../src/client/heat/watch';
import { KartView } from '../src/client/kartView';
import { RamFx } from '../src/client/ram/ramFx';
import { severityOf, shakeOf } from '../src/client/ram/view';
import { addFighter, createWorld } from '../src/shared/combat/world';
import { createKart, NO_INPUT } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));
beforeAll(() => {
  const pixels = (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'getImageData' ? pixels : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const DT = 1 / 60;
const COLD: HeatView = { heat: 0, over: false, lock: 0, lockFor: LOCK };
const heard = (fps: number, release = Infinity, spoil: (v: HeatView, t: number) => HeatView | null = (v) => v, from = -1) => {
  const watch = new HeatWatch(), out: string[] = [];
  for (let i = Math.round(from * fps); i < fps * 9; i++) {
    const cue = watch.step(1 / fps, spoil(heatAt(i / fps, release).heat, i / fps));
    if (cue) out.push(cue.kind + ('level' in cue ? cue.level : ''));
  }
  return out;
};

describe('the moments of an overboost', () => {
  it.each([20, 30, 60, 144])('are each reported once at %i fps', (fps) => {
    expect(heard(fps)).toEqual(['over', 'warn1', 'warn2', 'warn3', 'overheat', 'ready']);
    expect(heard(fps, 1.2)).toEqual(['over', 'warn1']);
  });
  it('are not repeated when corrections take the thrust or the lock away for a moment', () => {
    const flicker = (v: HeatView, t: number) => (Math.floor((t + 1) * 60) % 20 < 2 ? { ...v, over: false, lock: 0 } : v);
    expect(heard(60, Infinity, flicker)).toEqual(['over', 'warn1', 'warn2', 'warn3', 'overheat', 'ready']);
  });
  it('are not claimed for a lock already running after a reconnect, but its end is', () => {
    expect(heard(60, Infinity, (v) => v, 3)).toEqual(['ready']);
  });
  it('never say ready for a lock that a respawn or a correction took away', () => {
    expect(heard(60, Infinity, (v, t) => (t > 3 ? COLD : v))).not.toContain('ready');
    expect(heard(60, Infinity, (v, t) => (t > 3 && t < 5 ? null : t >= 5 ? COLD : v))).not.toContain('ready');
  });
});

describe('gauge, meter and rewards', () => {
  it('goes from overboost to a warning to a countdown', () => {
    expect(heatGaugeState(null).mode).toBe('off');
    expect(heatGaugeState(heatAt(-0.5).heat).mode).toBe('off');
    expect(heatGaugeState(heatAt(0.6).heat).mode).toBe('over');
    expect(heatGaugeState(heatAt(1.6).heat).mode).toBe('hot');
    expect(heatGaugeState(heatAt(2.01).heat)).toMatchObject({ mode: 'locked', word: 'Overheated 5' });
    expect(heatGaugeState(heatAt(6.5).heat).word).toBe('Overheated 1');
    expect(heatGaugeState(heatAt(7.1).heat).mode).toBe('off');
  });
  it('says OVERHEATED before anything else the meter could say', () => {
    const lock = { ...COLD, lock: 3 };
    expect(meterState({ fuel: 0.6, power: 1, spent: true }, true, lock)).toBe('overheated');
    expect(meterState({ fuel: 0, power: 1, spent: false }, false, { ...COLD, heat: 0.4, over: true })).toBe('over');
    expect(meterState({ fuel: 0.6, power: 0, spent: false }, false, COLD)).toBe('ready');
  });
  it('shows the fuel that was really added', () => {
    expect(amountOf(0.3)).toBe('+30');
    expect(amountOf(0.064)).toBe('+6');
    expect(amountOf(0.001)).toBe('+1');
    expect(amountOf(0)).toBe('FULL');
  });
});

describe('strength of a ram', () => {
  it('grows with speed, and with overboost and a head-on', () => {
    const at = (speed: number, o = {}) => severityOf({ ...ramOf('side'), speed, ...o });
    expect(at(14)).toBeLessThan(at(24));
    expect(at(24)).toBeLessThan(at(24, { over: true }));
    expect(at(24)).toBeLessThan(at(24, { mutual: true }));
    expect(at(66, { over: true, mutual: true })).toBe(1);
  });
  it('shakes most for whoever is hit, and not at all far away', () => {
    const ram = ramOf('side');
    expect(shakeOf(ram, ram.target, 0)).toBeGreaterThan(shakeOf(ram, ram.attacker, 0));
    expect(shakeOf(ram, 9, 5)).toBeLessThan(shakeOf(ram, ram.attacker, 0));
    expect(shakeOf(ram, 9, 30)).toBe(0);
    expect(shakeOf({ ...ram, speed: 66, over: true }, ram.target, 0)).toBeLessThan(0.8);
  });
});

const setup = (calm = false) => {
  const scene = new Scene(), kit = new FlairKit(scene, new Graphics(), { seed: 5 }), rams = new RamFx(kit), heat = new HeatFx(kit);
  kit.calm = calm;
  const end = (at: { x: number; z: number }) => { kit.update(DT, new Vector3(at.x - 6, 3.5, at.z)); rams.frame(DT); };
  return { scene, kit, rams, heat, end };
};
const motesOf = (kind: RamKind, calm = false) => {
  const { kit, rams, end } = setup(calm);
  let most = 0;
  rams.play(ramOf(kind), true);
  for (let t = 0; t < 0.4; t += DT) {
    const { target, attacker } = ramAt(kind, t);
    rams.update(DT, 1, target, 'apex', false);
    rams.update(DT, 0, attacker, 'apex', true);
    end(attacker);
    most = Math.max(most, kit.stats().motes);
  }
  return most;
};

describe('ram effects', () => {
  it('scale with the hit, and hold back with reduced motion', () => {
    expect(motesOf('rear')).toBeLessThan(motesOf('side'));
    expect(motesOf('side')).toBeLessThan(motesOf('over'));
    expect(motesOf('over', true)).toBeLessThan(motesOf('over') * 0.6);
  });
  it('show one incident once, whoever is named first, and a later one again', () => {
    const { rams, end } = setup(), ram = ramOf('side');
    expect(rams.play(ram, true)).toBe(true);
    expect(rams.play({ ...ram, attacker: 1, target: 0 }, true)).toBe(false);
    expect(rams.play({ ...ram, target: 2 }, true)).toBe(true);
    for (let i = 0; i < 40; i++) end({ x: 0, z: 31 });
    expect(rams.play(ram, true)).toBe(true);
  });
  it('are over within a second', () => {
    const { kit, rams, end } = setup();
    rams.play(ramOf('over'), true);
    for (let t = 0; t < 1.1; t += DT) { rams.update(DT, 1, ramAt('over', t).target, 'apex', true); end({ x: 0, z: 31 }); }
    expect(kit.stats().motes).toBe(0);
  });
  it('go at once when a kart is dropped and when the match resets', () => {
    const { kit, rams, heat, end } = setup();
    rams.play(ramOf('over'), true);
    for (let t = 0; t < 0.1; t += DT) { rams.update(DT, 1, ramAt('over', t).target, 'apex', true); heat.update(DT, 1, ramAt('over', t).target, 'apex', { ...COLD, heat: 0.9, over: true }, true); end({ x: 0, z: 31 }); }
    const all = kit.stats().motes;
    heat.drop(1);
    rams.drop(1);
    expect(kit.stats().motes).toBeLessThan(all);
    rams.clear();
    heat.clear();
    expect(kit.stats().motes).toBe(0);
  });
});

describe('heat effects', () => {
  const run = (body: string, from: number, to: number, calm = false, trail = 'none') => {
    const s = setup(calm), jet = s.kit.trail(trail, body);
    let sum = 0, frames = 0;
    for (let t = from; t < to; t += DT) {
      const f = heatAt(t);
      jet?.update(DT, f.pose, f.power);
      s.heat.update(DT, 1, f.pose, body, f.heat, true);
      s.end(f.pose);
      sum += s.kit.stats().motes;
      frames++;
    }
    return { ...s, mean: sum / frames, jet };
  };
  it.each(BODIES.map((b) => b.id))('%s strains more as it heats up, then steams, then stops', (body) => {
    const early = run(body, 0, 0.6).mean, late = run(body, 1.4, 1.95).mean;
    expect(early).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(early);
    expect(run(body, 1.8, 2.6).mean).toBeGreaterThan(0);
    expect(run(body, 1.8, 9).kit.stats().motes).toBe(0);
  });
  it('shows nothing for a cold kart or without heat rules', () => {
    const { kit, heat, end } = setup();
    for (let i = 0; i < 60; i++) { heat.update(DT, 1, createKart(0, 0, 0), 'apex', i % 2 ? COLD : null, true); end({ x: 0, z: 0 }); }
    expect(kit.stats().motes).toBe(0);
  });
  it.each(TRAILS.map((t) => t.id))('leaves %s all of its pieces', (trail) => {
    // Shared pools would let sparks push out the oldest pieces of a trail.
    const own = ['smoke', 'ember', 'lick', 'pow', 'chip', 'shock', 'steam', 'waft'] as const;
    const { kit } = run('apex', 0.5, 1.9, false, trail);
    const alone = setup(), jet = alone.kit.trail(trail, 'apex')!;
    for (let t = 0.5; t < 1.9; t += DT) { jet.update(DT, heatAt(t).pose, 1); alone.end(heatAt(t).pose); }
    const rest = kit.stats().motes - own.reduce((n, id) => n + kit.pool(id).size, 0);
    expect(rest).toBeGreaterThan(alone.kit.stats().motes * 0.75);
  });
  it('stays within bounds for eight karts ramming in overboost, adds no objects as it goes, and frees them all', () => {
    const { scene, kit, rams, heat, end } = setup();
    let before = 0, after = 0, most = 0;
    scene.traverse(() => before++);
    for (let i = 0; i < 400; i++) {
      const f = heatAt(1.5);
      for (let k = 0; k < 8; k++) {
        const pose = { ...f.pose, x: k * 2 };
        rams.update(DT, k, pose, BODIES[k % 6].id, k === 0);
        heat.update(DT, k, pose, BODIES[k % 6].id, f.heat, k === 0);
        if (i % 25 === 0 && k % 2) rams.play({ ...ramOf('over'), attacker: k - 1, target: k }, k === 1);
      }
      end({ x: 0, z: 31 });
      most = Math.max(most, kit.stats().motes);
    }
    scene.traverse(() => after++);
    expect(after).toBe(before);
    expect(most).toBeLessThan(700);
    kit.dispose();
    let left = 0;
    scene.traverse((o) => { if (o instanceof InstancedMesh) left++; });
    expect(left).toBe(0);
  });
});

describe('the kart itself', () => {
  const chassis = (v: KartView) => v.root.children[0];
  const swing = (calm: boolean, yaw = 0) => {
    const v = new KartView(0xffffff, new Graphics()), k = createKart(0, 0, yaw);
    v.calm = calm;
    v.update(k, NO_INPUT, DT, 0);
    v.jolt(1, 0, 1);
    let roll = 0, pitch = 0;
    for (let i = 1; i < 120; i++) { v.update(k, NO_INPUT, DT, i * DT); roll = Math.max(roll, Math.abs(chassis(v).rotation.z)); pitch = Math.max(pitch, Math.abs(chassis(v).rotation.x)); }
    return { roll, pitch, rest: Math.abs(chassis(v).rotation.z) + Math.abs(chassis(v).rotation.x) };
  };
  it('rocks sideways when hit on the side, along when hit from behind, and settles', () => {
    const side = swing(false), rear = swing(false, Math.PI / 2);
    expect(side.roll).toBeGreaterThan(0.08);
    expect(side.pitch).toBeLessThan(side.roll / 4);
    expect(rear.pitch).toBeGreaterThan(rear.roll * 4);
    expect(side.rest).toBeLessThan(0.01);
    expect(swing(true).roll).toBeLessThan(side.roll / 2);
  });
  it('shakes only in overboost, and not with reduced motion', () => {
    expect(rattleOf(null)).toBe(0);
    expect(rattleOf(heatAt(3).heat)).toBe(0);
    expect(rattleOf(heatAt(1.8).heat)).toBeGreaterThan(rattleOf(heatAt(0.2).heat));
    const travel = (calm: boolean) => {
      const v = new KartView(0xffffff, new Graphics()), k = createKart(0, 0, 0);
      v.calm = calm;
      let most = 0;
      for (let i = 0; i < 60; i++) { v.rattle = 1; v.update(k, NO_INPUT, DT, i * DT); most = Math.max(most, Math.abs(chassis(v).position.x)); }
      return most;
    };
    expect(travel(false)).toBeGreaterThan(0.005);
    expect(travel(true)).toBe(0);
  });
});

describe('sound', () => {
  const setupSound = (mine = true) => {
    const effects: { key: string; at: unknown }[] = [], streams = new Map<string, number>();
    const audio = new Proxy({}, { get: (_, name) => (...a: unknown[]) => {
      if (name === 'effect') effects.push({ key: a[0] as string, at: a[1] });
      if (name === 'stream') streams.set(a[0] as string, Math.max(streams.get(a[0] as string) ?? 0, (a[2] as StreamShape).gain));
    } }) as unknown as AudioManager;
    const world = createWorld(DEPOT_07, 1);
    const me = addFighter(world, { name: 'a', at: DEPOT_07.spawns[0] }), other = addFighter(world, { name: 'b', at: DEPOT_07.spawns[1] });
    const now = { t: -1, boost: false };
    const sound = new GameAudio(audio, world, me, {
      body: () => 'apex', shown: (f) => f.kart, input: () => ({ ...NO_INPUT, boost: now.boost }),
      flair: (f) => ({ trail: 'none', elimination: 'standard', boost: 0, heat: f === (mine ? me : other) ? heatAt(now.t).heat : null }),
    });
    const play = (silent = false) => { for (now.t = -1; now.t < 8; now.t += DT) sound.frame(DT, silent); };
    return { effects, streams, world, me, other, sound, now, play };
  };
  const keys = (...ids: (keyof typeof RAM_CUES)[]) => ids.flatMap((id) => RAM_CUES[id].map((c) => c.key));
  it('tells the driver every stage once', () => {
    const { effects, streams, play, me } = setupSound();
    play();
    expect(effects.map((e) => e.key)).toEqual(keys('overboost', 'warn1', 'warn2', 'warn3', 'overheat', 'ready'));
    for (const part of ['roar', 'shudder', 'hiss']) expect(streams.get(`kart${me.id}.${part}`)).toBeGreaterThan(0);
  });
  it('lets others hear the overboost and the bang, from where it is, but no personal notices', () => {
    const { effects, play } = setupSound(false);
    play();
    expect(effects.map((e) => e.key)).toEqual(keys('overboost', 'overheat'));
    expect(effects.every((e) => e.at !== null)).toBe(true);
  });
  it('says nothing while paused, and does not catch up', () => {
    const { effects, streams, play } = setupSound();
    play(true);
    expect(effects).toEqual([]);
    expect(Math.max(...[...streams].filter(([id]) => /roar|shudder|hiss/.test(id)).map(([, g]) => g))).toBe(0);
  });
  it('clicks when boost is pressed while locked', () => {
    const { effects, sound, now } = setupSound();
    now.t = 3;
    sound.frame(DT, false);
    now.boost = true;
    for (let i = 0; i < 30; i++) sound.frame(DT, false);
    expect(effects.map((e) => e.key)).toEqual(keys('locked'));
  });
  it('plays a ram once, in place of the bump', () => {
    const { effects, sound, world, me, other } = setupSound(), ram = { ...ramOf('side'), attacker: me.id, target: other.id };
    sound.ram(ram);
    sound.ram(ram);
    world.events.push({ type: 'bump', a: me.id, b: other.id, x: 0, y: 0, z: 0, speed: 20 });
    sound.tick();
    expect(effects.map((e) => e.key)).toEqual(keys('ram'));
  });
  it('adds only the rest of a ram that arrives after its bump was heard', () => {
    const { effects, sound, world, me, other } = setupSound();
    world.events.push({ type: 'bump', a: me.id, b: other.id, x: 0, y: 0, z: 0, speed: 20 });
    sound.tick();
    world.events.length = 0;
    world.tick += 8;
    sound.ram({ ...ramOf('side'), attacker: other.id, target: me.id });
    expect(effects.map((e) => e.key)).toEqual(['bump', ...keys('ram').filter((k) => k !== 'bump')]);
  });
  it('gives one chime for rewards that come together, and none for a full tank', () => {
    const { effects, sound, world } = setupSound();
    sound.rewarded('ram', 0);
    sound.rewarded('ko', 30);
    sound.rewarded('deflect', 20);
    expect(effects.map((e) => e.key)).toEqual(keys('rewardKo'));
    world.tick += 30;
    sound.rewarded('ram', 6);
    expect(effects).toHaveLength(2);
  });
});

it('keeps the fixture out of the game', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(`${dir}/${n}`).isDirectory() ? walk(`${dir}/${n}`) : [`${dir}/${n}`]));
  for (const file of walk('src').filter((f) => f.endsWith('.ts'))) expect(readFileSync(file, 'utf8')).not.toMatch(/ramFixture|phase-3b3\/preview/);
});
