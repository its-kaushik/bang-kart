import { Mesh, MeshBasicMaterial, Scene, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BODIES } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { FighterView } from '../src/client/combat/fighterView';
import { WeaponModels } from '../src/client/combat/models';
import { Wreck } from '../src/client/combat/wreck';
import { KartView } from '../src/client/kartView';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT } from '../src/shared/combat/world';
import { createKart } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));

describe('body-specific effects', () => {
  it('keeps the selected running gear through a KO and reuses each set on later bursts', () => {
    const scene = new Scene();
    const wreck = new Wreck(scene, 0xff3024, new Graphics());
    const root = scene.children[0];
    const seen = new Map<string, Mesh[]>();
    for (const { id, create } of [...BODIES, ...BODIES]) {
      wreck.burst(createKart(0, 0, 0), 0, 0, id);
      const pieces = root.children as Mesh[];
      expect(root.visible).toBe(true);
      expect(pieces).toHaveLength(id === 'apex' ? 11 : 8);
      const body = create(0xd9402b, 0xff3024);
      for (const { pivot, spin } of body.wheels) {
        // The original Apex rear debris starts 1 cm lower than its axle.
        const tolerance = id === 'apex' ? 0.011 : 0;
        expect(pieces.some((m) => m.geometry === spin.geometry && m.position.distanceTo(pivot.position) <= tolerance), id).toBe(true);
      }
      if (id === 'phantom') {
        const tyres = seen.get('apex')!.slice(0, 4).map((m) => m.geometry);
        expect(pieces.every((m) => !tyres.includes(m.geometry))).toBe(true);
      }
      body.release();
      if (seen.has(id)) expect(pieces.every((p, i) => p === seen.get(id)![i])).toBe(true);
      seen.set(id, [...pieces]);
      wreck.update(2);
      expect(root.visible).toBe(false);
    }
  });

  it('carries styled wheels and pads into a KO, then hands the factory pieces back', () => {
    const graphics = new Graphics(), scene = new Scene();
    const wreck = new Wreck(scene, 0xff3024, graphics);
    const root = scene.children[0];
    for (const { id } of BODIES) {
      wreck.burst(createKart(0, 0, 0), 0, 0, id);
      const look = () => (root.children as Mesh[]).map((m) => [m.geometry, m.material, ...m.children, m.scale.x]);
      const plain = look();
      const kart = new KartView(0xd9402b, graphics, 0xff3024, id);
      kart.dress({ wheels: 'pole-position', primary: 'blue' });
      const white = () => (root.children as Mesh[]).filter((m) => m.material instanceof MeshBasicMaterial).length;
      // The hit that knocks a kart out also flashes it.
      kart.flash();
      wreck.burst(createKart(0, 0, 0), 0, 0, id, kart.debris());
      expect(white(), id).toBe(0);
      expect(look(), id).not.toEqual(plain);
      expect(root.children).toHaveLength(plain.length);
      wreck.update(0.1);
      wreck.update(2);
      wreck.burst(createKart(0, 0, 0), 0, 0, id);
      look().forEach((piece, i) => piece.forEach((part, k) => expect(part).toBe(plain[i][k])));
      kart.release();
    }
  });

  it('clears the basket rail and keeps barrel ends fixed through recoil and swapping back', () => {
    const graphics = new Graphics();
    const view = new FighterView(new Scene(), graphics, new WeaponModels(graphics), 0xd9402b, 0xff3024, false);
    const f = addFighter(createWorld(DEPOT_07), { name: 'Player', at: DEPOT_07.spawns[0] });
    const bounds = (id: string, recoil: boolean) => {
      view.kart.setBody(id);
      view.update(f, f.kart, NO_COMBAT_INPUT, 0.4, 1);
      if (recoil) view.fired();
      view.update(f, f.kart, NO_COMBAT_INPUT, 1 / 60, 2);
      const mesh = view.kart.mount.children.find((o) => o.visible) as Mesh;
      mesh.updateMatrix();
      mesh.geometry.computeBoundingBox();
      return mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix);
    };
    for (const weapon of ['rocket', 'machineGun', 'flamethrower', 'horn', 'grenade'] as const) {
      equip(f, weapon);
      for (const recoil of [false, true]) {
        const before = bounds('apex', recoil);
        const fit = bounds('checkout', recoil);
        expect(fit.min.z + KartView.MOUNT.z).toBeGreaterThan(-0.81);
        expect(fit.max.z).toBeCloseTo(before.max.z, 6);
        expect(bounds('apex', recoil)).toEqual(before);
      }
    }
  });
});
