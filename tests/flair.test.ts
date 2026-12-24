import { readdirSync, readFileSync } from 'node:fs';
import { Group, InstancedMesh, Mesh, Scene, ShaderMaterial, Texture, Vector3, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BODIES } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { HEADGEAR, PAINTS, WHEELS } from '../src/client/cosmetics';
import { DRIVERS } from '../src/client/drivers';
import { ELIMINATIONS, EXITS, FLAIR_DEFAULTS, FLAIR_GAIN, FlairKit, KEEPS, LOOP, RATE, render, SHOW, TRAILS, type SoundCue } from '../src/client/flair';
import { copyDriver, copyKart } from '../src/client/flair/actor';
import { KartView } from '../src/client/kartView';
import { COMBAT } from '../src/shared/combat/config';
import { createKart, NO_INPUT } from '../src/shared/kart';

// Node has no canvas. The Chrome preview draws the real artwork.
vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));
beforeAll(() => {
  const pixels = (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'getImageData' ? pixels : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const graphics = new Graphics();
const EYE = new Vector3(0, 3.5, -6.9);
const DT = 1 / 60;
const setup = (seed = 3) => {
  const scene = new Scene(), cues: SoundCue[] = [];
  return { scene, cues, kit: new FlairKit(scene, graphics, { seed, sound: (c) => cues.push({ ...c }) }) };
};
const drive = (t: number) => ({ x: 0, z: t * 20, yaw: 0, vx: 0, vz: 20 });
const all = (root: Object3D) => { const out: Object3D[] = []; root.traverse((o) => out.push(o)); return out; };
/** Everything an effect must leave alone on the kart it copies. */
const snapshot = (root: Object3D) => all(root).flatMap((o) => [o, o.parent, o.visible, ...o.matrix.elements, o.position.x, o.position.y, o.rotation.y, o.scale.x,
  ...(o instanceof Mesh ? [o.geometry, o.material] : [])]);
const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
/** Every number sent to the GPU this frame. */
const drawn = (kit: FlairKit) => all(kit.root).filter((o) => o instanceof InstancedMesh)
  .flatMap((m) => Array.from((m as InstancedMesh).instanceMatrix.array.slice(0, (m as InstancedMesh).count * 16)));
const kartOf = (driver: string, body: string, i = 0) => {
  const kart = new KartView(0xd9402b, graphics, 0xff3024, body);
  kart.setDriver(driver);
  kart.dress({ headgear: HEADGEAR[i % 6].id, wheels: WHEELS[i % 6].id, paint: PAINTS[i % 6].id });
  kart.update(createKart(0, 0, 0), NO_INPUT, DT, 0);
  return kart;
};

describe('catalogue', () => {
  it('lists the approved names in order, with a placement for each kart and a sound for each effect', () => {
    expect(TRAILS.map((t) => t.name)).toEqual(['Afterburner', 'Live Wire', 'Starfall', 'Pixel Rush', 'Ink Splash', 'Quack Attack']);
    expect(ELIMINATIONS.map((e) => e.name)).toEqual(['Comic Boom', 'RIP', 'Alien Abduction', 'Chicken Burst', 'Black Hole', 'Soul Departure']);
    const ids = [...TRAILS, ...ELIMINATIONS].map((e) => e.id);
    expect(new Set(ids).size).toBe(12);
    expect(Object.keys(EXITS)).toEqual(BODIES.map((b) => b.id));
    expect(Object.keys(FLAIR_GAIN)).toEqual(ids);
    expect(Object.keys(KEEPS)).toEqual(ELIMINATIONS.map((e) => e.id));
  });

  it.each(['', 'absent', 'constructor', 'toString', ...Object.values(FLAIR_DEFAULTS).map((d) => d.id)])('does nothing for "%s"', (id) => {
    const { kit, cues } = setup();
    expect(kit.trail(id, 'apex')).toBeNull();
    expect(kit.eliminate(id, { x: 0, z: 0, yaw: 0 })).toBeNull();
    expect(kit.stats()).toMatchObject({ shows: 0, trails: 0, motes: 0, pools: 0 });
    expect(cues).toEqual([]);
  });

  it('ends every knockout before the respawn the game already has', () => {
    expect(COMBAT.respawnDelay).toBe(2);
    expect(SHOW).toBeLessThan(COMBAT.respawnDelay);
  });

  it('never imports the simulation, input or garage', () => {
    for (const file of readdirSync('src/client/flair')) {
      const from = [...readFileSync(`src/client/flair/${file}`, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]);
      for (const path of from) expect(path, file).not.toMatch(/shared|garage|combat|input|main/);
    }
  });
});

describe('trails', () => {
  it.each(TRAILS.flatMap((t) => BODIES.map((b) => [t.id, b.id] as const)))('%s runs behind %s, then clears itself', (id, body) => {
    const { kit, cues } = setup();
    const trail = kit.trail(id, body)!;
    let most = 0, t = 0;
    for (; t < 1; t += DT) {
      const pose = drive(t);
      trail.update(DT, pose, 1);
      kit.update(DT, new Vector3(0, 3.5, pose.z - 6.9));
      most = Math.max(most, kit.stats().motes);
      const m = drawn(kit);
      expect(m.every(Number.isFinite)).toBe(true);
      // Nothing is drawn ahead of the driver, or through the floor.
      for (let i = 0; i < m.length; i += 16) {
        expect(m[i + 14]).toBeLessThan(pose.z + .3);
        expect(m[i + 13]).toBeGreaterThan(-.35);
      }
    }
    expect(most).toBeGreaterThan(12);
    for (let i = 0; i < 90; i++) { trail.update(DT, drive(t), 0); kit.update(DT, EYE); }
    expect(kit.stats().motes).toBe(0);
    expect(drawn(kit)).toEqual([]);
    expect(cues.map((c) => `${c.key} ${c.phase}`)).toEqual([`${id} start`, `${id} stop`]);
  });

  it.each(BODIES.map((b) => b.id))('gives %s plain jets without a trail, with one puff at the start and nothing left after', (body) => {
    const { kit } = setup();
    const trail = kit.stock(body);
    expect(trail.id).toBe(FLAIR_DEFAULTS.trail.id);
    const most = (power: number, from: number, frames: number) => {
      let n = 0;
      for (let i = 0; i < frames; i++) { trail.update(DT, drive(from + i * DT), power); kit.update(DT, EYE); n = Math.max(n, kit.stats().motes); }
      return n;
    };
    expect(most(0, 0, 10)).toBe(0);
    const start = most(1, .2, 6);
    most(1, .3, 40);
    const steady = most(1, 1, 30);
    expect(steady).toBeGreaterThan(0);
    expect(start).toBeGreaterThan(steady);
    expect(drawn(kit).length).toBeGreaterThan(0);
    most(0, 1.5, 60);
    expect(drawn(kit)).toEqual([]);
  });

  it('draws nothing while there is no boost, for bad power values too', () => {
    const { kit, cues } = setup();
    const trail = kit.trail('starfall', 'viper')!;
    for (const power of [0, -1, NaN, .01]) trail.update(DT, drive(0), power);
    kit.update(DT, EYE);
    expect(kit.stats().motes).toBe(0);
    expect(cues).toEqual([]);
  });

  it('never draws a line across the arena after a respawn', () => {
    const { kit } = setup();
    const trail = kit.trail('pixel-rush', 'apex')!;
    for (let i = 0; i < 20; i++) { trail.update(DT, drive(i * DT), 1); kit.update(DT, EYE); }
    kit.clear();
    trail.update(DT, { ...drive(0), x: 40, z: 40 }, 1);
    trail.update(DT, { ...drive(0), x: -40, z: -40 }, 1);
    kit.update(DT, EYE);
    const m = drawn(kit);
    expect(m.length).toBeGreaterThan(0);
    for (let i = 0; i < m.length; i += 16) expect(Math.abs(Math.abs(m[i + 12]) - 40)).toBeLessThan(4);
  });

  it('emits about as much at 30 as at 240 frames a second', () => {
    const count = (fps: number) => {
      const { kit } = setup();
      const trail = kit.trail('starfall', 'apex')!;
      let sum = 0;
      for (let i = 0; i < fps * 3; i++) {
        trail.update(1 / fps, drive(i / fps), 1);
        kit.update(1 / fps, EYE);
        sum += kit.stats().motes;
      }
      return sum / (fps * 3);
    };
    const [slow, fast] = [count(30), count(240)];
    expect(Math.abs(slow - fast) / fast).toBeLessThan(.12);
  });

  it('keeps two karts apart: removing one trail leaves the other', () => {
    const { kit, cues } = setup();
    const a = kit.trail('quack-attack', 'apex')!, b = kit.trail('quack-attack', 'bunker')!;
    for (let i = 0; i < 30; i++) { a.update(DT, drive(i * DT), 1); b.update(DT, { ...drive(i * DT), x: 9 }, 1); kit.update(DT, EYE); }
    a.release();
    a.release();
    kit.update(DT, EYE);
    const m = drawn(kit);
    expect(m.length).toBeGreaterThan(0);
    for (let i = 0; i < m.length; i += 16) expect(m[i + 12]).toBeGreaterThan(5);
    expect(kit.stats().trails).toBe(1);
    expect(cues.filter((c) => c.phase === 'stop')).toHaveLength(1);
  });
});

describe('eliminations', () => {
  it.each(ELIMINATIONS.map((e) => e.id))('%s plays for all twelve drivers and six karts, and leaves no trace', (id) => {
    const { kit, scene, cues } = setup();
    const baseline: number[] = [];
    DRIVERS.forEach((driver, i) => {
      const kart = kartOf(driver.id, BODIES[i % 6].id, i);
      const before = snapshot(kart.root);
      const show = kit.eliminate(id, { x: 5, z: -4, yaw: i, kart })!;
      expect(same(snapshot(kart.root), before), driver.id).toBe(true);
      let frames = 0;
      while (!show.over) {
        kit.update(DT, EYE);
        expect(drawn(kit).every(Number.isFinite)).toBe(true);
        for (const o of all(show.root)) expect([...o.position, ...o.scale, ...o.quaternion].every(Number.isFinite), driver.id).toBe(true);
        expect(++frames).toBeLessThan(140);
      }
      expect(frames / 60).toBeGreaterThan(SHOW - .05);
      expect(frames / 60).toBeLessThan(COMBAT.respawnDelay);
      expect(same(snapshot(kart.root), before), driver.id).toBe(true);
      expect(show.root.parent).toBeNull();
      expect(kit.stats()).toMatchObject({ shows: 0, motes: 0, lent: 0 });
      baseline.push(all(scene).length, kit.stats().materials);
      kart.release();
    });
    // Objects and materials stop growing after the first run.
    expect(new Set(baseline.filter((_, i) => i % 2 === 0)).size).toBe(1);
    expect(new Set(baseline.filter((_, i) => i % 2)).size).toBe(1);
    expect(cues).toHaveLength(12);
  });

  it('works without a kart, and can be stopped at any moment, twice', () => {
    for (const { id } of ELIMINATIONS) for (const stop of [0, 7, 40, 100]) {
      const { kit } = setup();
      const show = kit.eliminate(id, { x: 0, z: 0, yaw: 0 })!;
      for (let i = 0; i < stop; i++) kit.update(DT, EYE);
      show.stop();
      show.stop();
      kit.update(DT, EYE);
      expect(kit.stats(), `${id} ${stop}`).toMatchObject({ shows: 0, motes: 0, lent: 0 });
      expect(drawn(kit)).toEqual([]);
    }
  });

  it('holds eight at once and drops the oldest after that', () => {
    const { kit } = setup();
    const shows = Array.from({ length: 11 }, (_, i) => kit.eliminate(ELIMINATIONS[i % 6].id, { x: i * 4, z: 0, yaw: 0 })!);
    expect(kit.stats().shows).toBe(FlairKit.MAX_SHOWS);
    expect(shows.map((s) => s.over)).toEqual(shows.map((_, i) => i < 3));
    // Each keeps its own fade and timing.
    const souls = [kit.eliminate('soul-departure', { x: 0, z: 0, yaw: 0 })!, kit.eliminate('soul-departure', { x: 1, z: 0, yaw: 0 })!];
    const skins = souls.map((s) => all(s.root).flatMap((o) => (o instanceof Mesh && (o.material as ShaderMaterial).uniforms?.fade ? [o.material] : [])));
    expect(skins[0].length).toBeGreaterThan(0);
    expect(skins[0].some((m) => skins[1].includes(m))).toBe(false);
    kit.clear();
    expect(kit.stats()).toMatchObject({ shows: 0, motes: 0, lent: 0 });
  });

  it('repeats exactly from the same seed', () => {
    const run = () => {
      const { kit } = setup(42);
      kit.eliminate('chicken-burst', { x: 0, z: 0, yaw: 1 });
      for (let i = 0; i < 45; i++) kit.update(DT, EYE);
      return drawn(kit);
    };
    expect(run()).toEqual(run());
  });
});

describe('equipped looks', () => {
  it.each(DRIVERS.map((d, i) => [d.id, BODIES[i % 6].id, i] as const))('copies %s in %s with hat, wheels and paint, but no weapon or shield', (driver, body, i) => {
    const kart = kartOf(driver, body, i);
    const weapon = new Mesh(), shield = new Mesh();
    kart.mount.add(weapon);
    kart.root.add(shield);
    // The hit that knocks a kart out also turns it white, and the game hides the kart.
    const looks = new Set(all(kart.root).filter((o) => o instanceof Mesh && o !== weapon && o !== shield).flatMap((o) => (o as Mesh).material));
    kart.flash();
    kart.root.visible = false;
    const copy = copyKart(kart), soul = copyDriver(kart);
    const meshes = (o: Object3D) => all(o).filter((m): m is Mesh => m instanceof Mesh);
    expect(meshes(copy).flatMap((m) => m.material).every((m) => looks.has(m))).toBe(true);
    const hat = all(kart.root).find((o) => o.name.startsWith('headgear:'))!;
    for (const m of meshes(hat).filter((m) => m.visible)) for (const model of [copy, soul]) {
      expect(meshes(model).some((c) => c.geometry === m.geometry)).toBe(true);
    }
    expect(meshes(copy).length).toBeGreaterThan(meshes(soul).length);
    expect(new Set(meshes(copy).map((m) => m.geometry)).size).toBeGreaterThan(new Set(meshes(soul).map((m) => m.geometry)).size);
    expect(meshes(copy)).not.toContain(weapon);
    expect(copy.children.every((o) => o instanceof Group)).toBe(true);
    kart.release();
  });
});

describe('sounds', () => {
  it.each([...TRAILS, ...ELIMINATIONS].map((e) => e.id))('%s is audible, even and free of clicks at its ends', (id) => {
    const loop = TRAILS.some((t) => t.id === id);
    const wave = render(id);
    expect(wave.length).toBe(Math.round((loop ? LOOP : SHOW) * RATE));
    expect(wave.every((v) => Number.isFinite(v) && Math.abs(v) <= .851)).toBe(true);
    const rms = Math.sqrt(wave.reduce((s, v) => s + v * v, 0) / wave.length);
    expect(rms).toBeGreaterThan(.03);
    expect(Math.abs(wave.reduce((s, v) => s + v, 0) / wave.length)).toBeLessThan(.02);
    if (loop) {
      // The seam is no bigger a step than the sound already makes elsewhere.
      let step = 0;
      for (let i = 1; i < wave.length; i++) step = Math.max(step, Math.abs(wave[i] - wave[i - 1]));
      expect(Math.abs(wave[0] - wave[wave.length - 1])).toBeLessThanOrEqual(step);
    } else expect(Math.abs(wave[wave.length - 1])).toBeLessThan(.001);
    expect(render(id)).toEqual(wave);
  });
});

it('gives everything back when the kit is dropped', () => {
  const { kit, scene } = setup();
  for (const { id } of TRAILS) kit.trail(id, 'apex')!.update(.1, drive(0), 1);
  for (const { id } of ELIMINATIONS) kit.eliminate(id, { x: 0, z: 0, yaw: 0 });
  kit.update(DT, EYE);
  const freed = vi.fn();
  for (const o of all(kit.root)) if (o instanceof InstancedMesh) { o.addEventListener('dispose', freed); o.material.addEventListener('dispose', freed); }
  const count = all(kit.root).filter((o) => o instanceof InstancedMesh).length;
  expect(count).toBeGreaterThan(20);
  kit.dispose();
  expect(freed).toHaveBeenCalledTimes(count * 2);
  expect(scene.children).toEqual([]);
  expect(kit.stats()).toMatchObject({ shows: 0, trails: 0, motes: 0, pools: 0, materials: 0 });
});

it.each(ELIMINATIONS.map((e) => e.id))('%s plays the same on a raised deck, just higher up', (id) => {
  const DECK = 5.88;
  const play = (y: number) => {
    const { kit } = setup();
    const show = kit.eliminate(id, { x: 0, y, z: 0, yaw: 0, own: true })!;
    const seen: number[][] = [];
    for (let t = 0; t < 1; t += DT) {
      kit.update(DT, new Vector3(0, 3.5 + y, -7));
      const m = drawn(kit);
      seen.push([show.root.position.y, ...m.filter((_, i) => i % 16 === 13)]);
    }
    return seen;
  };
  const [low, high] = [play(0), play(DECK)];
  expect(high.map((f) => f.length)).toEqual(low.map((f) => f.length));
  high.forEach((frame, i) => frame.forEach((v, j) => expect(Math.abs(v - DECK - low[i][j])).toBeLessThan(0.1)));
});
