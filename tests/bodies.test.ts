import { Box3, Group, Mesh, MeshBasicMaterial, MeshToonMaterial, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BODIES, findBody } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { DRIVERS } from '../src/client/drivers';
import { KartView } from '../src/client/kartView';
import { createKart, NO_INPUT } from '../src/shared/kart';

// Node lacks canvas. The Chrome review uses the real number plate and contact patch.
vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));

const graphics = new Graphics();
const view = (id?: string) => new KartView(0xd9402b, graphics, 0xff3024, id);

function visible(root: Group) {
  const meshes: Mesh[] = [];
  root.traverseVisible(o => { if (o instanceof Mesh) meshes.push(o); });
  return meshes;
}

function pose(root: Group) {
  root.updateMatrixWorld(true);
  const values: number[] = [];
  root.traverse(o => values.push(...o.matrixWorld.elements));
  expect(values.every(Number.isFinite)).toBe(true);
  return values;
}

describe('cosmetic bodies', () => {
  it('preserves the catalogue and falls back to the real Apex', () => {
    const names = ['Apex','Viper','Ruckus','Phantom','Checkout','Bunker'];
    expect(BODIES.map(b => [b.id,b.name])).toEqual(names.map(n => [n.toLowerCase(),n]));
    expect(DRIVERS).toHaveLength(12);
    for (const id of [undefined, '', 'constructor', 'missing']) {
      expect(findBody(id)).toBe(BODIES[0]);
      const kart = view(id);
      expect([kart.bodyId,kart.driverId]).toEqual(['apex','rookie']);
      kart.release();
    }
  });

  it.each(BODIES)('$name shares resources, with independent poses and lifetimes', ({id}) => {
    const a = view(id), b = view(id);
    const scene = new Group();
    scene.add(a.root,b.root);
    const second = visible(b.root);
    const first = visible(a.root);
    expect(first.length).toBe(second.length);
    const disposed = vi.fn();
    first.forEach((mesh,i) => {
      expect(mesh).not.toBe(second[i]);
      expect(mesh.geometry).toBe(second[i].geometry);
      expect(mesh.material).toBe(second[i].material);
      mesh.geometry.addEventListener('dispose',disposed);
    });
    const still = pose(b.root);
    a.update({...createKart(0,0,0),vz:8},{...NO_INPUT,steer:1},.1,1);
    expect(pose(a.root)).not.toEqual(still);
    a.flash();
    a.release();
    expect(pose(b.root)).toEqual(still);
    expect(disposed).not.toHaveBeenCalled();
    for (const mesh of first) mesh.geometry.removeEventListener('dispose',disposed);
    expect(scene.children).toEqual([b.root]);
    b.release();
  });

  it.each(BODIES)('$name stays within Apex scale and rolls in both directions', ({ id,create }) => {
    const body = create(0xd9402b,0xff3024);
    const bounds = new Box3().setFromObject(body.shell,true).expandByObject(body.base,true);
    expect(Math.max(Math.abs(bounds.min.x),bounds.max.x)).toBeLessThan(.93);
    expect(Math.max(Math.abs(bounds.min.z),bounds.max.z)).toBeLessThan(1.22);
    expect(bounds.min.y).toBeCloseTo(id === 'phantom' ? .095 : 0,1);
    expect(body.wheels.length).toBe(id === 'phantom' ? 0 : 4);
    const steers = id === 'bunker' || id === 'phantom' ? 0 : 2;
    expect(body.wheels.filter(w => w.steer)).toHaveLength(steers);
    body.update(1,.1,1);
    for (const {pivot,spin,steer} of body.wheels) {
      expect(pivot.rotation.y).toBeCloseTo(steer ? -.45 : 0);
      expect(spin.rotation.x).toBeGreaterThan(0);
    }
    body.update(0,-.1,1);
    for (const w of body.wheels) expect(w.spin.rotation.x).toBeCloseTo(0);
    body.release();
  });

  it('replaces only the body, including during flash, and leaves no old wheels or shell', () => {
    const kart = view();
    const weapon = new Group();
    kart.mount.add(weapon);
    kart.setDriver('capybara');
    const rider = kart.riderRoot;
    kart.flash();
    for (const id of ['checkout','bunker','phantom','checkout','apex','missing']) {
      kart.setBody(id);
      expect(kart.bodyId).toBe(findBody(id).id);
      expect(kart.riderRoot).toBe(rider);
      expect(weapon.parent).toBe(kart.mount);
      expect(kart.mount.position.toArray()).toEqual([-.66,1.05,-.42]);
      const fresh = view(id);
      fresh.setDriver('capybara');
      const current = visible(kart.root);
      const expected = visible(fresh.root);
      expect(current).toHaveLength(expected.length);
      for (const mesh of current) expect(expected.some(m => m.geometry === mesh.geometry && m.material === mesh.material)).toBe(true);
      fresh.release();
    }
    kart.release();
  });

  for (const {id: body} of BODIES) {
    it.each(DRIVERS)(body + ' / $name seats one driver through motion, flash, reset and release', ({id}) => {
      const scene = new Group();
      const kart = view(body);
      scene.add(kart.root);
      kart.setDriver(id);
      const rider = kart.riderRoot;
      expect(kart.driverId).toBe(id);
      expect(kart.bodyId).toBe(body);
      expect(!!rider).toBe(id !== 'rookie');
      const all = visible(kart.root);
      kart.reveal(true,false);
      const driver = visible(kart.root);
      expect(driver.length).toBeGreaterThan(0);
      if (rider) expect(driver).toEqual(visible(rider));
      kart.reveal(false,true);
      const hardware = visible(kart.root);
      expect(hardware.every(mesh => !driver.includes(mesh))).toBe(true);
      expect(hardware.length+driver.length).toBe(all.length);
      kart.reveal(true,true);
      const k = Object.freeze({...createKart(2,3,0),vz:12,vx:2,yawRate:1.7});
      kart.glance(.3,.05,3.8);
      pose(kart.root);
      kart.glance(0,0);
      kart.hit(8);
      kart.update(k,{...NO_INPUT,steer:1,handbrake:true},1/60,1);
      pose(kart.root);
      const skin = all.filter(m => m.material instanceof MeshToonMaterial ||
        (m.material instanceof MeshBasicMaterial && !m.material.transparent));
      const paints = skin.map(m => m.material);
      kart.flash();
      expect(skin.every(m => m.material instanceof MeshBasicMaterial && m.material === skin[0].material)).toBe(true);
      kart.update({...k,vz:-5},{...NO_INPUT,steer:-1},.1,2);
      expect(skin.every((m,i) => m.material === paints[i])).toBe(true);
      kart.settle(k);
      pose(kart.root);
      expect([kart.driverId,kart.bodyId]).toEqual([id,body]);
      kart.release();
      kart.release();
      expect(scene.children).toHaveLength(0);
      if (rider) expect(rider.parent).toBeNull();
    });
  }
});
