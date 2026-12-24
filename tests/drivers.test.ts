import { Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Graphics } from '../src/client/cel';
import { createDriver, DRIVERS } from '../src/client/drivers';

const graphics = new Graphics();

/** Smallest gap between a driver and the roll hoop or beacon behind it, in metres. */
function hoopGap(driver: NonNullable<ReturnType<typeof createDriver>>) {
  const point = new Vector3();
  driver.root.updateMatrixWorld(true);
  let nearest = Infinity;
  for (const mesh of driver.skin) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const { x,y,z } = point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      if (!Number.isFinite(x+y+z)) throw new Error('Invalid vertex');
      // KartView hoop crossbar, uprights and beacon in chassis metres.
      const dz = z + .6;
      if (dz > .1) continue;
      if (y >= .505 && y <= 1.455) nearest = Math.min(nearest,
        Math.hypot(Math.abs(x) - (.31 - (y-.98)*.07), dz) - .035);
      nearest = Math.min(nearest,
        Math.hypot(Math.max(0,Math.abs(x)-.26), y-1.46, dz) - .035,
        Math.hypot(x, Math.max(0,Math.abs(y-1.58)-.025), dz) - .06);
      if (y > 1.48 && y < 1.54) nearest = Math.min(nearest, Math.hypot(x, dz) - .09);
    }
  }
  return nearest;
}

describe('driver visuals', () => {
  it('keeps the approved order, labels, unique IDs and embedded Rookie fallback', () => {
    const names = ['Rookie', 'Cyber Ninja', 'Astronaut', 'Skull Rider', 'Raccoon', 'Frog',
      'Shark', 'Capybara', 'Monitor Head', 'Goldfish', 'Banana', 'Alien'];
    expect(DRIVERS).toEqual(names.map(name => ({ id: name.toLowerCase().replace(' ', '-'), name })));
    expect(new Set(DRIVERS.map(d => d.id)).size).toBe(12);
    for (const id of ['rookie', '', 'absent', 'constructor']) expect(createDriver(id, graphics)).toBeNull();
  });

  it.each(DRIVERS.slice(1))('$name shares geometry but has independent pose and lifetime', ({ id }) => {
    const a = createDriver(id, graphics)!;
    const b = createDriver(id, graphics)!;
    const seat = new Group();
    seat.add(a.root, b.root);
    const meshes = (root: Group) => {
      const out: Mesh[] = [];
      root.traverse(o => { if (o instanceof Mesh) out.push(o); });
      return out;
    };
    const first = meshes(a.root);
    const second = meshes(b.root);
    expect(first.length).toBeLessThanOrEqual(9);
    expect(second.length).toBe(first.length);
    let disposed = false;
    const onDispose = () => { disposed = true; };
    for (const [i, mesh] of first.entries()) {
      expect(mesh).not.toBe(second[i]);
      expect(mesh.geometry).toBe(second[i].geometry);
      expect(mesh.material).toBe(second[i].material);
      mesh.geometry.addEventListener('dispose', onDispose);
    }
    a.head.rotation.y = .3;
    a.release();
    a.release();
    expect(disposed).toBe(false);
    for (const mesh of first) mesh.geometry.removeEventListener('dispose', onDispose);
    expect(b.head.rotation.y).toBe(0);
    expect(seat.children.length).toBe(1);
    expect(b.root.parent).toBe(seat);
    b.release();
    expect(seat.children.length).toBe(0);
  });

  it.each(DRIVERS.slice(1))('$name has finite geometry and clears the roll hoop at steering and glance poses', ({ id }) => {
    const driver = createDriver(id, graphics)!;
    expect(driver.head.position.toArray()).toEqual([0, 1.13, -.24]);
    for (const [pitch, yaw, roll] of [[0,0,0], [.05,.3,0], [0,-.24,0],
      [0,-.35,.182], [0,.35,-.182], [0,.35,.182], [0,-.35,-.182]]) {
      driver.head.rotation.set(pitch, yaw, roll);
      const nearest = hoopGap(driver);
      expect(nearest, `pose ${pitch}, ${yaw}, ${roll}`).toBeGreaterThan(0);
    }
    driver.release();
  });

  it.each(DRIVERS.slice(1))('$name gestures stay clear of the hoop and return to the still pose', ({ id }) => {
    const driver = createDriver(id, graphics)!;
    const pose = () => {
      driver.root.updateMatrixWorld(true);
      const out: unknown[] = [];
      driver.root.traverse(o => out.push(o.visible, ...o.matrixWorld.elements));
      return JSON.stringify(out);
    };
    const still = pose();
    const seen = new Set<string>();
    for (let t = 0; t < 9; t += .06) {
      driver.idle(t);
      seen.add(pose());
      expect(hoopGap(driver), `${t} s`).toBeGreaterThan(0);
    }
    expect(seen.size).toBeGreaterThan(1);
    driver.idle(1);
    driver.idle(null);
    expect(pose()).toBe(still);
    driver.release();
  });
});
