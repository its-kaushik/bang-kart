import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { Batch } from '../geometry';

/** Rocket and grenade as they fly. Shared, so that one held in a queue looks exactly like one in the air. */
const QUARTER = Math.PI / 2, DARK = 0x2a303c, STEEL = 0xb8c2cf, YELLOW = 0xffc928, RED = 0xf03a28, CREAM = 0xfff1d6;
const tube = (front: number, back: number, length: number) => new CylinderGeometry(front, back, length, 14).rotateX(QUARTER);

export function rocketBody(b: Batch, x: number, y: number, z: number, size = 1) {
  b.add(tube(0.13 * size, 0.13 * size, 0.62 * size), CREAM, x, y, z);
  b.add(new ConeGeometry(0.13 * size, 0.3 * size, 14).rotateX(QUARTER), RED, x, y, z + 0.46 * size);
  b.add(tube(0.135 * size, 0.135 * size, 0.09 * size), RED, x, y, z + 0.1 * size);
  b.add(tube(0.08 * size, 0.12 * size, 0.1 * size), DARK, x, y, z - 0.35 * size);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    b.box(RED, 0.03 * size, 0.2 * size, 0.24 * size, x + Math.sin(a) * 0.19 * size, y + Math.cos(a) * 0.19 * size, z - 0.24 * size, 0, 0, -a);
  }
}

export function grenadeBody(b: Batch, x: number, y: number, z: number, size = 1) {
  b.add(new SphereGeometry(0.2 * size, 14, 10), 0x3fae4d, x, y, z);
  b.add(new TorusGeometry(0.2 * size, 0.025 * size, 6, 18).rotateX(QUARTER), 0x246b35, x, y, z);
  b.add(new CylinderGeometry(0.075 * size, 0.09 * size, 0.11 * size, 10), STEEL, x, y + 0.22 * size, z);
  b.box(YELLOW, 0.06 * size, 0.04 * size, 0.24 * size, x, y + 0.27 * size, z - 0.07 * size, 0, 0.5);
}

/** Size of both in flight. */
const FLYING = 1.35;
let rocket: BufferGeometry | undefined, grenade: BufferGeometry | undefined;
const built = (body: typeof rocketBody) => { const b = new Batch(); body(b, 0, 0, 0, FLYING); return b.build(); };
export const flyingRocket = () => rocket ??= built(rocketBody);
export const flyingGrenade = () => grenade ??= built(grenadeBody);
