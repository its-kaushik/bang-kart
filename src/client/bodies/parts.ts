import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Batch } from '../geometry';

export const DARK = 0x252b34;
export const STEEL = 0xaeb8c2;
export const YELLOW = 0xf6b820;
export const CREAM = 0xfff1d6;
export const QUARTER = Math.PI / 2;

const cache = new Map<string, unknown>();
/** Karts share every model and material that does not depend on their paint. */
export function shared<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

export const rounded = (w: number, h: number, d: number, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);

export const mattPaint = () => shared('matt', () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 }));
export const glossPaint = () => shared('gloss', () => new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 }));

export const mesh = (key: string, g: Batch, m: MeshStandardMaterial) => {
  const out = new Mesh(shared<BufferGeometry>(key, () => g.build()), m);
  out.castShadow = true;
  out.receiveShadow = true;
  return out;
};

/** Shell follows lean and suspension. Running gear stays level with the road. */
export class Body {
  constructor(readonly shell = new Group()) {}
  readonly base = new Group();
  private homes: number[] = [];
  readonly wheels: { pivot: Group; spin: Mesh; radius: number; steer: boolean; brake: boolean }[] = [];

  wheel(shape: BufferGeometry, x: number, y: number, z: number, radius: number, steer: boolean, brake = !steer) {
    const pivot = new Group();
    pivot.position.set(x, y, z);
    const spin = new Mesh(shape, mattPaint());
    spin.castShadow = true;
    pivot.add(spin);
    this.base.add(pivot);
    this.wheels.push({ pivot, spin, radius, steer, brake });
    this.homes.push(y);
    return spin;
  }

  update(turn: number, distance: number, locked: number) {
    for (const { pivot, spin, radius, steer, brake } of this.wheels) {
      if (steer) pivot.rotation.y = -turn * .45;
      spin.rotation.x += distance / radius * (brake ? locked : 1);
    }
  }

  /** Tyres, or belts, flattened by this share of their height, and trolley wheels turned by `shimmy`. Call after `update`. */
  give(squash: number, shimmy: number) {
    const tall = 1 - squash, wide = 1 + squash * .6;
    let i = 0;
    for (const { pivot, radius, steer } of this.wheels) {
      const home = this.homes[i];
      // Flattened against the road, not towards the hub.
      pivot.position.y = home - radius * squash;
      pivot.scale.set(wide, tall, 1);
      if (!steer) pivot.rotation.y = shimmy * (i % 2 ? 1 : -1);
      else if (shimmy) pivot.rotation.y += shimmy;
      i++;
    }
  }

  release() {
    this.shell.removeFromParent();
    this.base.removeFromParent();
  }
}
