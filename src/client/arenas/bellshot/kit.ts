import {
  BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute, IcosahedronGeometry, Matrix4, Quaternion, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
export const PI = Math.PI;
export const QUARTER = PI / 2;

export const C = {
  sand: 0xf0c987, plank: 0xa9603f, plankDark: 0x7d4430, timber: 0x7a4632, timberDark: 0x4f2f2b, trim: 0xc07a48,
  hull: 0xa5352f, hullDark: 0x7e2730, rope: 0xe0b872, ropeDark: 0xb98a4c, iron: 0x5d6784, ironDark: 0x3c4562,
  gold: 0xf2b51d, goldDark: 0xc77d12, red: 0xd9332c, cream: 0xf6ecd6, coral: 0xef6a52, ochre: 0xe09a2b, blue: 0x2f7fd0,
  rock: 0x8f95a4, rockDark: 0x737b90, basalt: 0x626b80, leaf: 0x5cc230, leafLight: 0x92dd3c, leafDark: 0x35a040, trunk: 0xb0713c, trunkDark: 0x8a5230,
  void: 0x241c2c, yellow: 0xf8c21c,
} as const;

/** Small repeatable random source, so the island is the same for everyone. */
export function dice(seed: number) {
  let s = seed * 7919 + 13;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return { next, in: (a: number, b: number) => a + next() * (b - a), pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)], sign: () => (next() < 0.5 ? -1 : 1) };
}

const color = new Color();
const [va, vb, vc] = [new Vector3(), new Vector3(), new Vector3()];

/** Collects coloured shapes into one mesh. Unlike the depot's batch, shapes can bring their own colours and scale. */
export class Kit {
  private parts: BufferGeometry[] = [];
  private pos: number[] = [];
  private col: number[] = [];
  private nor: number[] = [];

  /** `hex` paints the whole shape. Null keeps the colours it already has. */
  add(source: BufferGeometry, hex: number | null, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 | number = 1) {
    const g = source.index ? source.toNonIndexed() : source.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && !(name === 'color' && hex === null)) g.deleteAttribute(name);
    const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(turn[0], turn[1], turn[2], 'YXZ')), s));
    if (hex !== null) {
      const n = g.getAttribute('position').count;
      const c = new Float32Array(n * 3);
      color.set(hex);
      for (let i = 0; i < n; i++) color.toArray(c, i * 3);
      g.setAttribute('color', new Float32BufferAttribute(c, 3));
    }
    this.parts.push(g);
    return this;
  }

  box(hex: number, size: V3, at: V3, turn: V3 = [0, 0, 0]) {
    const [x, y, z] = size.map((v) => v / 2);
    const m = new Matrix4().makeRotationFromEuler(new Euler(turn[0], turn[1], turn[2], 'YXZ')).setPosition(...at);
    const p = (a: number, b: number, c: number): V3 => {
      va.set(a * x, b * y, c * z).applyMatrix4(m);
      return [va.x, va.y, va.z];
    };
    const [a, b, c, d, e, f, g, h] = [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1)];
    return this.quad(hex, a, b, c, d).quad(hex, f, e, h, g).quad(hex, b, f, g, c).quad(hex, e, a, d, h).quad(hex, d, c, g, h).quad(hex, e, f, b, a);
  }

  /** A square beam between two points. */
  beam(hex: number, a: V3, b: V3, wide: number, deep = wide) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const yaw = Math.atan2(d.x, d.z);
    const pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
    return this.box(hex, [wide, deep, d.length()], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [pitch, yaw, 0]);
  }

  /** Round pole between two points. */
  pole(hex: number, a: V3, b: V3, r0: number, r1 = r0, sides = 8) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const g = new CylinderGeometry(r1, r0, d.length(), sides).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize()));
    return this.add(g, hex, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }

  quad(hex: number, a: V3, b: V3, c: V3, d: V3) {
    return this.tri(hex, a, b, c).tri(hex, a, c, d);
  }

  /** Counter-clockwise seen from the front. */
  tri(hex: number, a: V3, b: V3, c: V3) {
    va.set(...a);
    vb.set(...b).sub(va);
    vc.set(...c).sub(va);
    vb.cross(vc).normalize();
    color.set(hex);
    for (const p of [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(vb.x, vb.y, vb.z);
      this.col.push(color.r, color.g, color.b);
    }
    return this;
  }

  /** Thick twisted rope through a line of points. */
  rope(points: V3[], r = 0.11, light: number = C.rope, dark: number = C.ropeDark) {
    const sides = r < 0.07 ? 4 : 5;
    const rings = points.map((p, i) => {
      const [q, n] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const t = new Vector3(n[0] - q[0], n[1] - q[1], n[2] - q[2]).normalize();
      const side = new Vector3(0, 1, 0).cross(t);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      const up = t.clone().cross(side);
      return Array.from({ length: sides }, (_, k): V3 => {
        const a = (k / sides) * 2 * PI;
        return [p[0] + (side.x * Math.cos(a) + up.x * Math.sin(a)) * r, p[1] + (side.y * Math.cos(a) + up.y * Math.sin(a)) * r, p[2] + (side.z * Math.cos(a) + up.z * Math.sin(a)) * r];
      });
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides;
      this.quad((i + k) % 3 ? light : dark, rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k]);
    }
    return this;
  }

  /** Rope hanging between two points. */
  sag(a: V3, b: V3, drop: number, r = 0.11) {
    const n = Math.max(6, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / Math.max(0.36, r * 3)));
    return this.rope(Array.from({ length: n + 1 }, (_, i): V3 => {
      const t = i / n;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    }), r);
  }

  /** Rope wound round a pole. */
  coil(at: V3, r: number, turns = 3, thick = 0.13) {
    for (let i = 0; i < turns; i++) this.add(new TorusGeometry(r, thick, 5, 12).rotateX(QUARTER), i % 2 ? C.ropeDark : C.rope, [at[0], at[1] + i * thick * 1.7, at[2]]);
    return this;
  }

  build(): BufferGeometry {
    if (this.pos.length) {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
      g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
      this.parts.push(g);
    }
    const out = mergeGeometries(this.parts);
    this.parts = [];
    this.pos = [];
    this.nor = [];
    this.col = [];
    return out;
  }
}

/** Flat-sided boulder about one metre in radius, sitting on y 0. */
export function boulder(seed: number, detail = 1): BufferGeometry {
  const g = new IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    va.fromBufferAttribute(p, i);
    // The same corner gets the same push, whichever face it belongs to.
    const n = Math.sin(va.x * 12.9 + va.y * 78.2 + va.z * 37.7 + seed * 4.1) * 43758.5;
    const k = 0.78 + 0.34 * (n - Math.floor(n));
    p.setXYZ(i, va.x * k, Math.max(-0.12, va.y * k * 0.95), va.z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Boulders big and small round a spot. */
export function rocks(kit: Kit, r: ReturnType<typeof dice>, x: number, z: number, size: number, n: number, tones: readonly number[] = [C.rock, C.rockDark], y = 0) {
  for (let i = 0; i < n; i++) {
    const s = i ? size * r.in(0.3, 0.62) : size;
    const a = r.in(0, 2 * PI);
    const d = i ? size * r.in(0.75, 1.15) : 0;
    kit.add(boulder(Math.floor(r.in(0, 40))), r.pick(tones), [x + Math.cos(a) * d, y - 0.05, z + Math.sin(a) * d], [0, r.in(0, 6), 0], [s, s * r.in(0.75, 1.1), s * r.in(0.8, 1.05)]);
  }
}

/** Folded leaf blade that arcs out along +Z and down. Light on one side of the rib, dark on the other. */
function blade(kit: Kit, base: V3, yaw: number, length: number, width: number, rise: number, fall: number, light: number, dark: number, notched = true) {
  const n = notched ? 6 : 4;
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (t: number, side: number): V3 => {
    const w = width * Math.sin(PI * Math.min(1, 0.13 + t * 0.87) ** 0.8) * side;
    const out = length * (t - 0.16 * t * t);
    const y = rise * t * 1.7 - fall * t * t - Math.abs(w) * 0.42;
    return [base[0] + out * s + w * c, base[1] + y, base[2] + out * c - w * s];
  };
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const cut = notched ? 0.72 : 1;
    for (const side of [1, -1]) {
      const [r0, r1, e0, e1] = [at(t0, 0), at(t1, 0), at(t0, side * (i ? cut : 0.7)), at(t1, side)];
      const hex = side > 0 ? light : dark;
      // Both faces: leaves are seen from above and below.
      if (side > 0) kit.quad(hex, r0, e0, e1, r1).quad(dark, r1, e1, e0, r0);
      else kit.quad(hex, r1, e1, e0, r0).quad(dark, r0, e0, e1, r1);
    }
  }
}

/** Palm about `h` metres tall, leaning along `yaw`. */
export function palm(kit: Kit, at: V3, h: number, yaw: number, lean: number, r: ReturnType<typeof dice>) {
  const n = 7;
  const point = (t: number): V3 => {
    const d = lean * t * t;
    return [at[0] + Math.sin(yaw) * d, at[1] + h * t, at[2] + Math.cos(yaw) * d];
  };
  const thick = 0.2 + h * 0.028;
  for (let i = 0; i < n; i++) kit.pole(i % 2 ? C.trunk : C.trunkDark, point(i / n), point((i + 1.06) / n), thick * (1.12 - i * 0.07), thick * (0.86 - i * 0.07), 7);
  const top = point(1);
  const fronds = 9;
  for (let i = 0; i < fronds; i++) {
    const long = h * 0.12 + r.in(2.5, 3.4);
    blade(kit, top, (i / fronds) * 2 * PI + r.in(-0.15, 0.15), long, long * 0.27, r.in(0.8, 1.7), r.in(2.6, 3.8), i % 3 ? C.leaf : C.leafLight, C.leafDark);
  }
  for (let i = 0; i < 3; i++) kit.add(new IcosahedronGeometry(0.26, 1), C.trunkDark, [top[0] + Math.cos(i * 2.1) * 0.35, top[1] - 0.3, top[2] + Math.sin(i * 2.1) * 0.35]);
}

/** Low tuft of broad leaves, sometimes in flower. */
export function bush(kit: Kit, x: number, y: number, z: number, size: number, r: ReturnType<typeof dice>, flower = false) {
  const n = 7;
  const spin = r.in(0, 6);
  for (let i = 0; i < n; i++) blade(kit, [x, y, z], spin + (i / n) * 2 * PI, size * r.in(0.8, 1.15), size * 0.3, size * r.in(0.7, 1.15), size * 0.95, i % 2 ? C.leafLight : C.leaf, C.leafDark, false);
  if (!flower) return;
  const [fx, fy, fz] = [x + Math.sin(spin) * size * 0.4, y + size * 0.72, z + Math.cos(spin) * size * 0.4];
  for (let i = 0; i < 5; i++) blade(kit, [fx, fy, fz], (i / 5) * 2 * PI, size * 0.42, size * 0.2, size * 0.2, size * 0.12, 0xf2453a, 0xc92a35, false);
  kit.pole(C.yellow, [fx, fy, fz], [fx, fy + size * 0.32, fz], size * 0.04, size * 0.06, 5);
}

export function barrel(kit: Kit, x: number, y: number, z: number, s = 1, lying: number | null = null) {
  const turn: V3 = lying === null ? [0, 0, 0] : [QUARTER, lying, 0];
  const up = lying === null ? 0.62 * s : 0.5 * s;
  const at: V3 = [x, y + up, z];
  kit.add(new CylinderGeometry(0.42, 0.52, 0.62, 10).translate(0, 0.31, 0), 0xb06a37, at, turn, s);
  kit.add(new CylinderGeometry(0.52, 0.42, 0.62, 10).translate(0, -0.31, 0), 0xb06a37, at, turn, s);
  for (const b of [-0.38, 0.38]) kit.add(new CylinderGeometry(0.51, 0.51, 0.13, 10).translate(0, b, 0), C.iron, at, turn, s);
  kit.add(new CylinderGeometry(0.34, 0.34, 0.03, 10).translate(0, 0.63, 0), 0x7f4a2b, at, turn, s);
}

/** Plain slatted box. Never yellow, so it cannot be mistaken for a pickup. */
export function cargo(kit: Kit, x: number, y: number, z: number, s: number, yaw: number, hex = 0x9b6238) {
  const h = s / 2;
  kit.box(hex, [s * 0.92, s * 0.92, s * 0.92], [x, y + h, z], [0, yaw, 0]);
  const [c, n] = [Math.cos(yaw), Math.sin(yaw)];
  for (const e of [0.08, 0.92]) kit.box(0x6f4029, [s, s * 0.15, s], [x, y + s * e, z], [0, yaw, 0]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const [dx, dz] = [a * h * 0.88, b * h * 0.88];
    kit.box(0x6f4029, [s * 0.14, s, s * 0.14], [x + dx * c + dz * n, y + h, z - dx * n + dz * c], [0, yaw, 0]);
  }
}
