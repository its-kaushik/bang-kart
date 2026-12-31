import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Matrix4, Euler, Quaternion, Vector3, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const color = new Color();
const EAST_WEST = new Vector3(0, 0, 1);
const tip = new Quaternion();

/** Turns something to `yaw`, then lays it on ground that rises by `slope` per metre towards +x. */
export function layFlat(o: Object3D, yaw: number, slope: number) {
  o.rotation.set(0, yaw, 0);
  if (slope) o.quaternion.premultiply(tip.setFromAxisAngle(EAST_WEST, Math.atan(slope)));
}

/** Collects coloured shapes into one vertex-coloured mesh, so static scenery is one draw call. */
export class Batch {
  private parts: BufferGeometry[] = [];

  add(source: BufferGeometry, hex: number, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0) {
    const g = source.index ? source.toNonIndexed() : source.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.applyMatrix4(new Matrix4().compose(
      new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ')), new Vector3(1, 1, 1),
    ));
    const n = g.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    color.set(hex);
    for (let i = 0; i < n; i++) color.toArray(c, i * 3);
    g.setAttribute('color', new Float32BufferAttribute(c, 3));
    this.parts.push(g);
    return this;
  }

  box(hex: number, w: number, h: number, d: number, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0) {
    return this.add(new BoxGeometry(w, h, d), hex, x, y, z, yaw, pitch, roll);
  }

  /** Adds a shape that has its colours already, moved by `matrix`. */
  join(source: BufferGeometry, matrix: Matrix4) {
    this.parts.push(source.clone().applyMatrix4(matrix));
    return this;
  }

  get empty() {
    return !this.parts.length;
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts = [];
    return merged;
  }
}

/** Flat painted quads on the floor, wound to face up. */
export class FloorPaint {
  private pos: number[] = [];
  private col: number[] = [];

  quad(hex: number, pts: [number, number][]) {
    color.set(hex);
    // Fan, choosing the winding that faces up.
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[0], pts[i], pts[i + 1]];
      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
      for (const p of up ? [a, b, c] : [a, c, b]) {
        this.pos.push(p[0], 0, p[1]);
        this.col.push(color.r, color.g, color.b);
      }
    }
  }

  /** Rectangle with its length along local Z. */
  rect(hex: number, x: number, z: number, width: number, length: number, yaw = 0) {
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const w = width / 2;
    const l = length / 2;
    this.quad(hex, ([[-w, -l], [w, -l], [w, l], [-w, l]] as const).map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]));
  }

  line(hex: number, x1: number, z1: number, x2: number, z2: number, width: number) {
    this.rect(hex, (x1 + x2) / 2, (z1 + z2) / 2, width, Math.hypot(x2 - x1, z2 - z1), Math.atan2(x2 - x1, z2 - z1));
  }

  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    return g;
  }
}
