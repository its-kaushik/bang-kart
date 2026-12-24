import { readFileSync } from 'node:fs';
import { InstancedMesh, Mesh, Texture, Vector3, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BODIES } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { HEADGEAR, PAINTS, WHEELS } from '../src/client/cosmetics';
import { DRIVERS } from '../src/client/drivers';
import { KartView } from '../src/client/kartView';
import { NO_VICTORY, playVictory, VICTORIES } from '../src/client/victory';
import { bend } from '../src/client/victory/rig';
import { createKart, NO_INPUT } from '../src/shared/kart';

// Node has no canvas. The Chrome previews draw the real artwork.
vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));
beforeAll(() => {
  const pixels = (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'getImageData' ? pixels : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const graphics = new Graphics();
const state = createKart(3, -2, .7);
function dressed(driver: string, body: string, n = 0) {
  const kart = new KartView(0xd9402b, graphics, 0xff3024, body);
  kart.setDriver(driver);
  kart.dress({ headgear: HEADGEAR[n % 6].id, wheels: WHEELS[(n + 1) % 6].id, paint: PAINTS[(n + 2) % 6].id });
  kart.update(state, NO_INPUT, 1 / 60, 0);
  return kart;
}
/** Everything a release has to put back: the tree, what each part draws, and where it is. */
function snapshot(root: Object3D) {
  const out: unknown[] = [];
  root.traverse(o => out.push(o, o.visible, ...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray(),
    ...(o instanceof Mesh ? [o.geometry, o.material] : [])));
  return out;
}
const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => v === b[i] || (typeof v === 'number' && Math.abs(v - (b[i] as number)) < 1e-12));
/** Where everything that would be drawn is, as plain numbers. A hidden part only counts as hidden. */
function places(root: Object3D) {
  root.updateMatrixWorld(true);
  const out: number[] = [], seen = new Set<Object3D>();
  root.traverseVisible(o => seen.add(o));
  root.traverse(o => {
    out.push(Number(seen.has(o)));
    if (seen.has(o)) out.push(...o.matrixWorld.elements, ...(o instanceof InstancedMesh ? o.instanceMatrix.array : []));
  });
  return out;
}
const shown = (root: Object3D) => {
  const out: string[] = [];
  root.traverseVisible(o => { if (o instanceof Mesh) out.push(o.name || o.parent?.parent?.name || 'part'); });
  return out;
};

describe('catalogue', () => {
  it('lists the six approved acts in order, all short', () => {
    expect(VICTORIES.map(v => v.name)).toEqual(['Trophy Flex', 'Deal With It', 'Money Rain', 'Gigachad', 'Grave Dancing', 'Accidental Launch']);
    for (const v of VICTORIES) {
      expect(v.id).toBe(v.name.toLowerCase().replaceAll(' ', '-'));
      expect(v.seconds).toBeLessThanOrEqual(6.5);
      expect(v.hero).toBeLessThan(v.seconds);
    }
  });
  it.each(['', 'absent', 'constructor', NO_VICTORY.id])('leaves the kart alone for "%s"', id => {
    const kart = dressed('frog', 'apex'), before = snapshot(kart.root);
    expect(playVictory(id, kart, graphics)).toBeNull();
    expect(same(snapshot(kart.root), before)).toBe(true);
  });
  it.each(VICTORIES)('$name has a soundtrack of its own length that never clips', ({ sound, seconds }) => {
    const wav = readFileSync(`public/${sound}`);
    expect(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 12)).toBe('RIFFWAVE');
    expect((wav.length - 44) / wav.readUInt32LE(28)).toBeCloseTo(seconds, 2);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    expect(peak / 32768).toBeGreaterThan(.5);
    expect(peak / 32768).toBeLessThan(.95);
  });
});

const cases = VICTORIES.flatMap(v => DRIVERS.flatMap((d, i) => BODIES.map((b, j) => [v.id, d.id, b.id, i + j] as const)));
describe('every act with every driver and body', () => {
  it.each(cases)('%s, %s, %s', (id, driver, body, n) => {
    const kart = dressed(driver, body, n);
    const before = snapshot(kart.root), style = { ...kart.style };
    const act = playVictory(id, kart, graphics)!;
    for (const w of [0, .08, .22, .41, .58, .77, .96]) {
      act.seek(w * act.seconds);
      expect(places(kart.root).every(Number.isFinite), `at ${w}`).toBe(true);
      expect(kart.style).toEqual(style);
    }
    act.release();
    act.release();
    expect(same(snapshot(kart.root), before)).toBe(true);
    kart.release();
  });
});

describe('playing', () => {
  it.each(VICTORIES)('$name draws a moment the same way however it is reached', ({ id, seconds }) => {
    const kart = dressed('alien', 'ruckus');
    const act = playVictory(id, kart, graphics)!;
    const times = [.17, .4, .52, .73, .9].map(w => w * seconds);
    const first = times.map(t => { act.seek(t); return places(act.root); });
    for (const i of [3, 0, 4, 2, 1]) {
      act.seek(times[i]);
      const again = places(act.root);
      expect(again.length).toBe(first[i].length);
      expect(again.every((v, k) => Math.abs(v - first[i][k]) < 1e-6)).toBe(true);
    }
    act.release();
  });

  it.each(VICTORIES)('$name clears its props before the end, then hands the kart back by itself', ({ id, seconds }) => {
    const kart = dressed('capybara', 'checkout', 3), before = snapshot(kart.root);
    const act = playVictory(id, kart, graphics)!;
    act.seek(seconds / 2);
    expect(shown(act.root).length).toBeGreaterThan(0);
    act.seek(seconds - 1e-3);
    expect(shown(act.root)).toEqual([]);
    act.seek(0);
    let frames = 0;
    while (act.update(1 / 60)) frames++;
    expect(frames / 60).toBeCloseTo(seconds, 1);
    expect(act.running).toBe(false);
    expect(act.update(1 / 60)).toBe(false);
    expect(same(snapshot(kart.root), before)).toBe(true);
  });

  it.each(VICTORIES)('$name frees its own buffers and reuses every model on replay', ({ id }) => {
    const kart = dressed('shark', 'phantom');
    const run = () => {
      const act = playVictory(id, kart, graphics)!, shapes = new Set<unknown>(), materials = new Set<unknown>();
      let made = 0, freed = 0;
      kart.root.traverse(o => {
        if (!(o instanceof Mesh)) return;
        shapes.add(o.geometry);
        materials.add(o.material);
        if (o instanceof InstancedMesh) { made++; o.addEventListener('dispose', () => freed++); }
      });
      act.release();
      expect(freed).toBe(made);
      return { shapes, materials };
    };
    const a = run(), b = run();
    expect(b.shapes).toEqual(a.shapes);
    expect(b.shapes.size).toBe(a.shapes.size);
    for (const s of b.shapes) expect(a.shapes.has(s)).toBe(true);
    for (const m of b.materials) expect(a.materials.has(m)).toBe(true);
  });

  it('keeps the hat on the head it was fitted to, through the whole act', () => {
    const kart = dressed('raccoon', 'viper', 3);
    let hat: Object3D | undefined;
    kart.root.traverse(o => { if (o.name.startsWith('headgear')) hat = o; });
    const parent = hat!.parent, act = playVictory('trophy-flex', kart, graphics)!;
    const seat = hat!.getWorldPosition(new Vector3());
    act.seek(3);
    kart.root.updateMatrixWorld(true);
    expect(hat!.parent).toBe(parent);
    expect(hat!.getWorldPosition(new Vector3()).distanceTo(seat)).toBeGreaterThan(.5);
    act.release();
  });

  it('works on top of the frame updates of a parked kart, and survives a hit flash', () => {
    const kart = dressed('rookie', 'bunker', 1), act = playVictory('gigachad', kart, graphics)!;
    for (let i = 0; i < 150; i++) {
      kart.update(state, NO_INPUT, 1 / 60, i / 60);
      kart.glance(.2, .1, i / 60);
      if (i === 90) kart.flash();
      act.update(1 / 60);
    }
    act.release();
    kart.settle(state);
    kart.update(state, NO_INPUT, 1 / 60, 0);
    const fresh = dressed('rookie', 'bunker', 1);
    kart.root.updateMatrixWorld(true);
    fresh.root.updateMatrixWorld(true);
    const looks = (k: KartView) => { const out: unknown[] = []; k.root.traverse(o => { if (o instanceof Mesh) out.push(o.geometry, o.visible); }); return out; };
    expect(looks(kart)).toEqual(looks(fresh));
  });

  it.each([['rookie', 'frog'], ['frog', 'rookie'], ['alien', 'shark']])('stops cleanly if %s is swapped for %s part way', (from, to) => {
    const kart = dressed(from, 'apex'), act = playVictory('grave-dancing', kart, graphics)!;
    act.seek(2);
    kart.setDriver(to);
    expect(act.update(1 / 60)).toBe(false);
    kart.setBody('viper');
    kart.settle(state);
    kart.update(state, NO_INPUT, 1 / 60, 0);
    const fresh = dressed(to, 'viper');
    const visible = (k: KartView) => { const out = new Set<unknown>(); k.root.traverseVisible(o => { if (o instanceof Mesh) out.add(o.geometry); }); return out; };
    expect(visible(kart)).toEqual(visible(fresh));
    expect(visible(kart).size).toBe(visible(fresh).size);
  });

  it('holds the hero pose when motion is reduced, and still ends', () => {
    const kart = dressed('banana', 'apex'), act = playVictory('money-rain', kart, graphics, { still: true })!;
    const first = places(act.root);
    act.update(1);
    expect(places(act.root)).toEqual(first);
    while (act.update(.1));
    expect(act.running).toBe(false);
  });

  it('lets two karts perform at once', () => {
    const a = dressed('frog', 'apex'), b = dressed('frog', 'apex');
    const before = snapshot(b.root);
    const [one, two] = [playVictory('gigachad', a, graphics)!, playVictory('gigachad', b, graphics)!];
    one.seek(3); two.seek(1);
    const held = places(two.root);
    one.release();
    expect(places(two.root)).toEqual(held);
    two.release();
    expect(same(snapshot(b.root), before)).toBe(true);
  });
});

describe('limbs', () => {
  it('bend at the elbow within reach and stretch evenly beyond it', () => {
    const mid = new Vector3(), pole = new Vector3(0, 0, 1);
    bend(new Vector3(), new Vector3(0, 20, 0), 16, pole, mid);
    expect(mid.length()).toBeCloseTo(16);
    expect(mid.z).toBeGreaterThan(0);
    bend(new Vector3(), new Vector3(0, 80, 0), 16, pole, mid);
    expect(mid.y).toBeCloseTo(40);
    // Target on the joint, and a pole along the limb.
    for (const [to, way] of [[new Vector3(), pole], [new Vector3(0, 0, 9), pole]]) {
      expect(bend(new Vector3(), to, 16, way, mid).toArray().every(Number.isFinite)).toBe(true);
    }
  });
});
