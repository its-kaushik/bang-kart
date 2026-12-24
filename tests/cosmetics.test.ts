import { BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, ShaderMaterial, Texture, Vector3, type Material, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BODIES } from '../src/client/bodies';
import type { Body } from '../src/client/bodies/parts';
import { Graphics } from '../src/client/cel';
import { createDriver, DRIVERS } from '../src/client/drivers';
import { HAT } from '../src/client/garage/stage';
import { KartView } from '../src/client/kartView';
import { createKart, NO_INPUT } from '../src/shared/kart';
import { applyPaint, createWheel, DEFAULTS, FACTORY, HEADGEAR, PLAIN, mountHeadgear, mountWheels, PAINTS, WHEELS } from '../src/client/cosmetics';

// Node has no canvas. The Chrome review draws the real artwork.
vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));
beforeAll(() => {
  const pixels = (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'getImageData' ? pixels : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const graphics = new Graphics();
const meshes = (root: Object3D) => {
  const out: Mesh[] = [];
  root.traverse(o => { if (o instanceof Mesh) out.push(o); });
  return out;
};
/** Everything a release has to put back. */
const snapshot = (root: Object3D) => {
  const out: unknown[] = [];
  root.traverse(o => out.push(o, o.visible, ...(o instanceof Mesh ? [o.geometry, o.material] : [])));
  return out;
};
const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** A real body prepared as KartView prepares it. */
function host(id: string): Body {
  const body = BODIES.find(b => b.id === id)!.create(0xd9402b, 0xff3024);
  for (const group of [body.shell, body.base]) {
    for (const mesh of meshes(group)) graphics.outline(mesh, mesh.geometry);
    graphics.shade(group);
  }
  return body;
}
/** Rookie's head comes from KartView, so only its transform is reproduced here. */
function wearer(id: string) {
  const driver = createDriver(id, graphics);
  if (driver) return { head: driver.head, driver };
  const head = new Group();
  head.position.set(0, 1.13, -.24);
  head.scale.setScalar(1.39);
  return { head, driver: null };
}
const finite = (g: BufferGeometry) => ['position', 'normal'].every(k => g.attributes[k].array.every(Number.isFinite));

describe('catalogue', () => {
  it('lists the approved names in order with unique IDs and separate defaults', () => {
    const slug = (names: string[]) => names.map(name => ({ id: name.toLowerCase().replace(' ', '-'), name }));
    expect(HEADGEAR).toEqual(slug(['Turbo Prop', 'Glitch Halo', 'Duck Pilot', 'Crooked Crown', 'Wind-Up', 'Periscope']));
    expect(WHEELS).toEqual(slug(['Pole Position', 'Neon Circuit', 'Road Spikes', 'Jelly Pop', 'Lava Flow', 'Donut Drift']));
    expect(PAINTS).toEqual(slug(['Carbon Phantom', 'Liquid Chrome', 'Neon Tokyo', 'Molten Core', 'Galaxy', 'Comic Chaos']));
    expect(new Set([...HEADGEAR, ...WHEELS, ...PAINTS].map(e => e.id)).size).toBe(18);
  });

  it.each(['', 'absent', 'constructor', 'toString', ...Object.values(DEFAULTS).map(d => d.id)])('leaves everything alone for "%s"', id => {
    const { head } = wearer('frog'), body = host('apex');
    const before = [snapshot(head), snapshot(body.shell), snapshot(body.base)];
    expect(mountHeadgear(id, 'frog', head, graphics)).toBeNull();
    expect(mountWheels(id, 'apex', body, graphics)).toBeNull();
    expect(applyPaint(id, 'apex', body, graphics)).toBeNull();
    expect(createWheel(id, graphics)).toBeNull();
    expect([snapshot(head), snapshot(body.shell), snapshot(body.base)].every((s, i) => same(s, before[i]))).toBe(true);
  });
});

const pairs = DRIVERS.flatMap(d => HEADGEAR.map(h => [d.id, h.id] as const));
describe('headgear', () => {
  it.each(pairs)('%s takes %s on and off cleanly', (driverId, id) => {
    const { head, driver } = wearer(driverId);
    const before = snapshot(head);
    const hat = mountHeadgear(id, driverId, head, graphics)!;
    expect(meshes(hat.root).length).toBeLessThanOrEqual(8);
    for (const mesh of hat.skin) expect(finite(mesh.geometry)).toBe(true);

    // Clear of Apex's beacon and hoop, the closest things behind any head, at every steering pose.
    const p = new Vector3();
    for (const [yaw, roll] of [[0, 0], [.35, .18], [-.35, .18], [.35, -.18], [-.35, -.18]]) {
      head.rotation.set(0, yaw, roll);
      hat.update(.37, { speed: 20 });
      head.updateMatrixWorld(true);
      let gap = Infinity;
      for (const mesh of hat.skin) {
        const position = mesh.geometry.attributes.position;
        for (let i = 0; i < position.count; i++) {
          p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
          gap = Math.min(gap, Math.hypot(p.x, Math.max(0, Math.abs(p.y - 1.58) - .025), p.z + .6) - .06,
            Math.hypot(Math.max(0, Math.abs(p.x) - .26), p.y - 1.46, p.z + .6) - .035);
        }
      }
      expect(gap, `${yaw}, ${roll}`).toBeGreaterThan(0);
    }
    head.rotation.set(0, 0, 0);

    // The driver's own idle loop resets its parts every frame. That must not undo the fit.
    const shown = meshes(head).filter(m => m.visible).length;
    driver?.idle(1);
    driver?.idle(null);
    expect(meshes(head).filter(m => m.visible).length).toBe(shown);
    hat.release();
    hat.release();
    expect(same(snapshot(head), before)).toBe(true);
  });

  it.each(DRIVERS)('$name keeps Turbo Prop clear through a full turn and its own gestures', ({ id }) => {
    const { head, driver } = wearer(id);
    if (!driver) return; // Rookie's helmet lives in KartView, and its crest is far below the blades.
    const hat = mountHeadgear('turbo-prop', id, head, graphics)!;
    const blades = hat.skin[1];
    const spin = blades.parent!, seat = spin.parent!;
    const position = blades.geometry.attributes.position, p = new Vector3();
    let low = Infinity, reach = 0;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const r = Math.hypot(p.x, p.z);
      reach = Math.max(reach, r);
      if (r > 6) low = Math.min(low, p.y + spin.position.y);
    }
    for (let t = 0; t < 7; t += .1) {
      driver.idle(t);
      driver.root.updateMatrixWorld(true);
      const into = seat.matrixWorld.clone().invert();
      for (const mesh of driver.skin) {
        const v = mesh.geometry.attributes.position;
        for (let i = 0; i < v.count; i += 3) {
          p.fromBufferAttribute(v, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(into);
          if (Math.hypot(p.x, p.z) < reach) expect(p.y, `${t.toFixed(1)} s`).toBeLessThan(low);
        }
      }
    }
    hat.release();
  });

  it('only takes the fruit off the capybara that needs it', () => {
    const a = wearer('capybara'), b = wearer('capybara');
    const visible = (w: typeof a) => meshes(w.head).filter(m => m.visible).length;
    const full = visible(b);
    const hat = mountHeadgear('duck-pilot', 'capybara', a.head, graphics)!;
    expect(visible(a) - meshes(hat.root).length).toBeLessThan(full);
    expect(visible(b)).toBe(full);
    hat.release();
    expect(visible(a)).toBe(full);
  });

  it('moves gently, caps the prop, holds still on request and saves the glance for the garage', () => {
    for (const { id } of HEADGEAR) {
      const { head } = wearer('astronaut');
      const hat = mountHeadgear(id, 'astronaut', head, graphics)!;
      const pose = () => { head.updateMatrixWorld(true); return JSON.stringify(hat.skin.map(m => m.matrixWorld.elements)); };
      const rest = pose();
      const seen = new Set<string>();
      for (let i = 0; i < 60; i++) { hat.update(.1, { still: true }); seen.add(pose()); }
      expect([...seen]).toEqual([rest]);
      hat.release();
    }
    for (const { id } of HEADGEAR) {
      const { head } = wearer('astronaut');
      const hat = mountHeadgear(id, 'astronaut', head, graphics)!;
      const pose = () => { head.updateMatrixWorld(true); return JSON.stringify(hat.skin.map(m => m.matrixWorld.elements)); };
      const seen = new Set([pose()]);
      for (let i = 0; i < 60; i++) { hat.update(.1, {}); seen.add(pose()); }
      expect(seen.size > 1).toBe(id !== 'periscope');
      for (let i = 0; i < 60; i++) { hat.update(.1, { garage: true }); seen.add(pose()); }
      expect(seen.size).toBeGreaterThan(1);
      hat.release();
    }
    const { head } = wearer('astronaut');
    const hat = mountHeadgear('turbo-prop', 'astronaut', head, graphics)!;
    const spin = hat.skin[1].parent!;
    hat.update(1 / 60, { speed: 1000 });
    expect(spin.rotation.y).toBeLessThan(.3);
  });
});

const extent = (g: BufferGeometry, scale: { x: number; y: number }) => {
  const p = g.attributes.position;
  let r = 0, w = 0;
  for (let i = 0; i < p.count; i++) {
    r = Math.max(r, Math.hypot(p.getY(i), p.getZ(i)) * scale.y);
    w = Math.max(w, Math.abs(p.getX(i)) * scale.x);
  }
  return { r, w };
};
describe('wheels', () => {
  it.each(BODIES.flatMap(b => WHEELS.map(w => [b.id, w.id] as const)))('%s wears %s inside its stock outline', (bodyId, id) => {
    const body = host(bodyId);
    const before = [snapshot(body.shell), snapshot(body.base)];
    const stock = body.wheels.map(w => ({ ...extent(w.spin.geometry, w.spin.scale), spin: w.spin, parent: w.spin.parent }));
    const set = mountWheels(id, bodyId, body, graphics)!;
    for (const [i, { spin }] of body.wheels.entries()) {
      expect(spin).toBe(stock[i].spin);
      expect(spin.parent).toBe(stock[i].parent);
      for (const mesh of meshes(spin).filter(m => m.visible)) {
        const now = extent(mesh.geometry, spin.scale);
        expect(now.r).toBeLessThanOrEqual(stock[i].r + 1e-4);
        expect(now.w).toBeLessThanOrEqual(stock[i].w + 1e-4);
        expect(finite(mesh.geometry)).toBe(true);
      }
      // One tyre, one ink hull and at most one bright layer.
      expect(meshes(spin).filter(m => m.visible).length).toBeLessThanOrEqual(3);
      expect(spin.geometry.attributes.position.count / 3).toBeLessThan(6500);
    }
    expect(body.wheels.length + set.skin.length).toBeGreaterThan(0);
    body.update(.5, 3, 1);
    set.release();
    set.release();
    expect([snapshot(body.shell), snapshot(body.base)].every((s, i) => same(s, before[i]))).toBe(true);
  });
});

describe('paint', () => {
  it.each(BODIES.flatMap(b => PAINTS.map(p => [b.id, p.id] as const)))('%s takes %s on bodywork only and gets its factory finish back', (bodyId, id) => {
    const body = host(bodyId);
    const before = [snapshot(body.shell), snapshot(body.base)];
    const sources = new Map(meshes(body.shell).concat(meshes(body.base)).map(m => [m, m.geometry]));
    const coat = applyPaint(id, bodyId, body, graphics)!;
    expect(coat.meshes.length).toBeGreaterThan(0);
    let painted = 0;
    for (const mesh of coat.meshes) {
      const source = sources.get(mesh)!, g = mesh.geometry;
      const [rest, bodywork] = g.groups;
      // Every triangle is drawn once, by one material.
      expect(rest.count + bodywork.count).toBe(source.attributes.position.count);
      expect(new Set(g.index!.array).size).toBe(source.attributes.position.count);
      expect(g.attributes.position).toBe(source.attributes.position);
      expect(mesh.material).toHaveLength(2);
      for (const v of g.attributes.uv.array) if (v < 0 || v > 1) throw new Error('Off the sheet');
      painted += bodywork.count / 3;
    }
    expect(painted).toBeGreaterThan(150);
    for (const { spin } of body.wheels) expect(coat.meshes).not.toContain(spin);
    coat.release();
    coat.release();
    expect([snapshot(body.shell), snapshot(body.base)].every((s, i) => same(s, before[i]))).toBe(true);
  });

  it('leaves lamps, hazard stripes, glass and hubs in their factory colours', () => {
    const safe: [string, number][] = [['viper', 0xff3023], ['viper', 0x69ddff], ['ruckus', 0xfff5cf], ['ruckus', 0xff3921], ['phantom', 0x00edff], ['bunker', 0xf6b820], ['bunker', 0xff3622], ['apex', 0xff4827]];
    for (const [bodyId, hex] of safe) {
      const body = host(bodyId), coat = applyPaint('galaxy', bodyId, body, graphics)!;
      const want = new Color(hex);
      let kept = 0;
      for (const mesh of coat.meshes) {
        const { index, groups, attributes: { color } } = mesh.geometry;
        for (let k = 0; k < index!.count; k++) {
          const i = index!.getX(k);
          if (Math.abs(color.getX(i) - want.r) + Math.abs(color.getY(i) - want.g) + Math.abs(color.getZ(i) - want.b) > 1e-4) continue;
          expect(k).toBeLessThan(groups[0].count);
          kept++;
        }
      }
      expect(kept, `${bodyId} ${hex.toString(16)}`).toBeGreaterThan(0);
    }
  });
});

describe('ownership', () => {
  it('keeps the other slots when one changes, in any order', () => {
    const body = host('ruckus'), { head } = wearer('banana');
    const clean = [snapshot(body.shell), snapshot(body.base), snapshot(head)];
    for (let i = 0; i < 24; i++) {
      const on = [
        mountWheels(WHEELS[i % 6].id, 'ruckus', body, graphics)!,
        applyPaint(PAINTS[(i * 5) % 6].id, 'ruckus', body, graphics)!,
        mountHeadgear(HEADGEAR[(i + 2) % 6].id, 'banana', head, graphics)!,
      ];
      const order = [[0, 1, 2], [1, 0, 2], [2, 1, 0]][i % 3];
      on[order[0]].release();
      if (order[0] !== 1) expect((on[1] as { meshes: Mesh[] }).meshes.every(m => Array.isArray(m.material))).toBe(true);
      on[order[1]].release();
      on[order[2]].release();
    }
    expect([snapshot(body.shell), snapshot(body.base), snapshot(head)].every((s, i) => same(s, clean[i]))).toBe(true);
  });

  it('shares shapes between karts, and releasing one leaves the other dressed', () => {
    const a = host('checkout'), b = host('checkout');
    const dress = (body: Body) => [mountWheels('donut-drift', 'checkout', body, graphics)!, applyPaint('galaxy', 'checkout', body, graphics)!] as const;
    const first = dress(a), second = dress(b);
    expect(a.wheels[0].spin.geometry).toBe(b.wheels[0].spin.geometry);
    expect(first[1].meshes[0].geometry).toBe(second[1].meshes[0].geometry);
    let disposed = 0;
    const count = () => { disposed++; };
    b.wheels[0].spin.geometry.addEventListener('dispose', count);
    const before = [snapshot(b.shell), snapshot(b.base)];
    for (const part of first) part.release();
    expect(disposed).toBe(0);
    expect([snapshot(b.shell), snapshot(b.base)].every((s, i) => same(s, before[i]))).toBe(true);
    b.wheels[0].spin.geometry.removeEventListener('dispose', count);
  });

  it('survives a damage flash that swaps materials and puts them back', () => {
    const body = host('apex');
    const wheels = mountWheels('lava-flow', 'apex', body, graphics)!, coat = applyPaint('molten-core', 'apex', body, graphics)!;
    const white = new MeshBasicMaterial(), before = [snapshot(body.shell), snapshot(body.base)];
    const skin = [...meshes(body.shell), ...meshes(body.base)].filter(m => !(m.material instanceof ShaderMaterial));
    expect(wheels.skin.every(m => skin.includes(m))).toBe(true);
    const saved = skin.map((m): [Mesh, Material | Material[]] => [m, m.material]);
    for (const m of skin) m.material = white;
    for (const [m, material] of saved) m.material = material;
    expect([snapshot(body.shell), snapshot(body.base)].every((s, i) => same(s, before[i]))).toBe(true);
    coat.release();
    wheels.release();
  });
});

describe('on a kart', () => {
  const kartOn = (body = 'apex') => new KartView(0xd9402b, graphics, 0xff3024, body);
  const step = (kart: KartView) => kart.update(createKart(0, 0, 0), NO_INPUT, 1 / 60, 0);
  /** Order of siblings may differ after a swap, so this compares what is drawn. */
  const drawn = (kart: KartView) => {
    const out: unknown[] = [];
    kart.root.traverseVisible(o => { if (o instanceof Mesh) out.push([o.geometry.uuid, ([] as Material[]).concat(o.material).map(m => m.uuid).join()].join()); });
    return (out as string[]).sort();
  };
  const full = { headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'galaxy', primary: 'red', secondary: 'white' };

  it.each(BODIES)('$name goes back to its exact factory look, one category at a time', ({ id }) => {
    const kart = kartOn(id), fresh = drawn(kart);
    kart.dress(full);
    expect(kart.style).toEqual(full);
    kart.dress({ ...full, paint: 'original', primary: FACTORY, secondary: FACTORY });
    expect(kart.style).toMatchObject({ headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'original' });
    kart.dress({ ...PLAIN, headgear: 'duck-pilot' });
    kart.dress(PLAIN);
    expect(drawn(kart)).toEqual(fresh);
    kart.dress({ ...PLAIN, primary: 'blue' });
    expect(drawn(kart)).not.toEqual(fresh);
    kart.dress(PLAIN);
    expect(drawn(kart)).toEqual(fresh);
  });

  it('keeps every slot through driver and body swaps, with nothing doubled', () => {
    const kart = kartOn(), direct = kartOn('bunker');
    kart.dress(full);
    for (const { id } of BODIES) for (const d of DRIVERS) { kart.setBody(id); kart.setDriver(d.id); }
    kart.setBody('bunker');
    kart.setDriver('frog');
    direct.setDriver('frog');
    direct.dress(full);
    expect(kart.style).toEqual(full);
    // Coats are lent per kart, so compare shapes only.
    const shapes = (k: KartView) => drawn(k).map(s => s.split(',')[0]).sort();
    expect(shapes(kart)).toEqual(shapes(direct));
  });

  it('restores only the slot whose ID is unknown', () => {
    const kart = kartOn();
    kart.dress({ ...full, wheels: 'square', primary: 'constructor' });
    expect(kart.style).toEqual({ ...full, wheels: 'stock', primary: FACTORY });
  });

  it('flashes white all over, and changing clothes mid-flash leaves no white behind', () => {
    const kart = kartOn('phantom');
    kart.setDriver('cyber-ninja');
    kart.dress({ ...full, headgear: 'glitch-halo', wheels: 'neon-circuit' });
    step(kart);
    const before = drawn(kart);
    const colours = () => { const all = new Set<Material>(); kart.root.traverseVisible(o => { if (o instanceof Mesh && !(o.material instanceof ShaderMaterial)) for (const m of [o.material].flat()) all.add(m); }); return all; };
    kart.flash();
    // White, the contact shadow and nothing else.
    expect(colours().size).toBe(2);
    kart.dress(PLAIN);
    kart.setBody('viper');
    kart.dress({ ...full, headgear: 'glitch-halo', wheels: 'neon-circuit' });
    kart.setBody('phantom');
    expect(drawn(kart).map(s => s.split(',')[0]).sort()).toEqual(before.map(s => s.split(',')[0]).sort());
    expect(colours().size).toBeGreaterThan(4);
  });

  it('gives each kart its own colours and reuses returned paint', () => {
    const a = kartOn('viper'), b = kartOn('viper');
    const coat = (k: KartView) => k.debris().paint!;
    a.dress({ ...PLAIN, paint: 'galaxy', primary: 'red' });
    b.dress({ ...PLAIN, paint: 'galaxy', primary: 'blue' });
    expect(coat(a)).not.toBe(coat(b));
    const seen = new Set<Material>();
    for (let i = 0; i < 60; i++) {
      a.dress({ ...PLAIN, paint: i % 2 ? 'galaxy' : 'molten-core', primary: ['red', 'blue', 'green'][i % 3] });
      seen.add(coat(a));
    }
    expect(seen.size).toBeLessThanOrEqual(3);
    expect(seen.has(coat(b))).toBe(false);
  });

  it('keeps every hat inside the space the Garage camera allows, through its knocks and turns', () => {
    const kart = kartOn(), p = new Vector3();
    let top = 0, reach = 0;
    for (const d of DRIVERS) for (const h of HEADGEAR) {
      kart.setDriver(d.id);
      kart.dress({ ...PLAIN, headgear: h.id });
      for (let i = 0; i < 6; i++) {
        kart.update(createKart(0, 0, 0), NO_INPUT, .11, 0);
        kart.root.updateMatrixWorld(true);
        kart.root.traverse(o => {
          if (!o.name.startsWith('headgear:')) return;
          for (const m of meshes(o)) if (!(m.material instanceof ShaderMaterial)) for (let v = 0, at = m.geometry.attributes.position; v < at.count; v += 3) {
            p.fromBufferAttribute(at, v).applyMatrix4(m.matrixWorld);
            top = Math.max(top, p.y);
            reach = Math.max(reach, Math.hypot(p.x, p.z));
          }
        });
      }
    }
    expect(top).toBeGreaterThan(1.9);
    expect(top).toBeLessThan(HAT.top);
    expect(reach).toBeLessThan(HAT.reach);
  });
});
