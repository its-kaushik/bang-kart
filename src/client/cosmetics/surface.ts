import { BufferGeometry, Float32BufferAttribute, Matrix4, Shape, ShapeGeometry, Vector3 } from 'three';
import type { Point } from './cells';

/**
 * Something to decorate. `u` runs along the direction of travel and `v` across it, both in metres,
 * so one motif can wrap a tyre, a hover pad or a flat strip.
 */
export interface Surface {
  length: number;
  /** Half width of the part that reads as tread. */
  half: number;
  /** Half width including shoulders and sidewalls. Equal to `half` when there are none. */
  reach: number;
  frame(u: number, v: number): { p: Vector3; n: Vector3 };
}

/**
 * Tyre with its axle along X. `square` near 0 gives a flat slick, near 1 a round doughnut.
 * `inner` is the radius where the sidewall meets the rim.
 */
export function tyre(radius: number, half: number, inner: number, square: number): Surface {
  const n = 64, rows: { x: number; r: number; d: number; nx: number; nr: number }[] = [];
  let length = 0;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI / 2;
    const x = half * Math.sin(a) ** square, r = inner + (radius - inner) * Math.max(0, Math.cos(a)) ** square;
    if (i) length += Math.hypot(x - rows[i - 1].x, r - rows[i - 1].r);
    rows.push({ x, r, d: length, nx: 0, nr: 1 });
  }
  for (let i = 1; i <= n; i++) {
    const a = rows[i - 1], b = rows[Math.min(n, i + 1)];
    const dx = b.x - a.x, dr = b.r - a.r, l = Math.hypot(dx, dr) || 1;
    rows[i].nx = -dr / l;
    rows[i].nr = dx / l;
  }
  const shoulder = rows.find(p => p.nx > .5)!.d;
  return {
    length: 2 * Math.PI * radius, half: shoulder, reach: length,
    frame(u, v) {
      const d = Math.min(length, Math.abs(v)), side = Math.sign(v) || 1;
      let i = 1;
      while (i < n && rows[i].d < d) i++;
      const a = rows[i - 1], b = rows[i], t = (d - a.d) / (b.d - a.d || 1);
      const mix = (k: 'x' | 'r' | 'nx' | 'nr') => a[k] + (b[k] - a[k]) * t;
      const angle = u / radius, sin = Math.sin(angle), cos = Math.cos(angle);
      return {
        p: new Vector3(side * mix('x'), mix('r') * cos, mix('r') * sin),
        n: new Vector3(side * mix('nx'), mix('nr') * cos, mix('nr') * sin).normalize(),
      };
    },
  };
}

/** Upright band around a vertical axis, for hover pads. */
export function band(radius: number, height: number): Surface {
  return {
    length: 2 * Math.PI * radius, half: height / 2, reach: height / 2,
    frame(u, v) {
      const n = new Vector3(Math.sin(u / radius), 0, Math.cos(u / radius));
      return { p: n.clone().multiplyScalar(radius).setY(v), n };
    },
  };
}

/** Flat panel facing +X, with `u` along Z. For the outside of a track. */
export function strip(length: number, height: number): Surface {
  return { length, half: height / 2, reach: height / 2,
    frame: (u, v) => ({ p: new Vector3(0, v, u - length / 2), n: new Vector3(1, 0, 0) }) };
}

type Vertex = { p: Vector3; n: Vector3 };

/** Turns triangles outward and keeps the surface's own smooth normals. */
function mesh(triangles: [Vertex, Vertex, Vertex][]) {
  const pos: number[] = [], normal: number[] = [];
  const ab = new Vector3(), ac = new Vector3();
  for (const [a, b, c] of triangles) {
    ab.subVectors(b.p, a.p).cross(ac.subVectors(c.p, a.p));
    if (ab.lengthSq() < 1e-16) continue;
    for (const v of ab.dot(a.n) + ab.dot(b.n) + ab.dot(c.n) >= 0 ? [a, b, c] : [a, c, b]) {
      pos.push(v.p.x, v.p.y, v.p.z);
      normal.push(v.n.x, v.n.y, v.n.z);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  return g;
}

const lifted = (s: Surface, u: number, v: number, lift: number): Vertex => {
  const { p, n } = s.frame(u, v);
  return { p: p.addScaledVector(n, lift), n };
};

/** Skin over the full length between two edges, which may vary along it. */
export function sheet(s: Surface, lo: number | ((u: number) => number), hi: number | ((u: number) => number),
  lift: number, along: number, across: number, from = 0, to = s.length) {
  const edge = (e: typeof lo, u: number) => typeof e === 'number' ? e : e(u);
  const at = (i: number, j: number) => {
    const u = from + (to - from) * i / along, a = edge(lo, u), b = edge(hi, u);
    return lifted(s, u, a + (b - a) * j / across, lift);
  };
  const out: [Vertex, Vertex, Vertex][] = [];
  for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    out.push([a, b, c], [a, c, d]);
  }
  return mesh(out);
}

/** Flat artwork wrapped onto the surface. Long triangles are split so they follow the curve. */
export function decal(s: Surface, points: Point[], lift: number, longest = s.length / 22) {
  const shape = new Shape();
  points.forEach(([u, v], i) => i ? shape.lineTo(u, v) : shape.moveTo(u, v));
  const source = new ShapeGeometry(shape).toNonIndexed().attributes.position;
  const out: [Vertex, Vertex, Vertex][] = [];
  function split(a: Point, b: Point, c: Point, depth: number) {
    const span = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(b[0] - c[0], b[1] - c[1]), Math.hypot(c[0] - a[0], c[1] - a[1]));
    if (depth && span > longest) {
      const mid = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      split(a, ab, ca, depth - 1);
      split(ab, b, bc, depth - 1);
      split(ca, bc, c, depth - 1);
      split(ab, bc, ca, depth - 1);
    } else out.push([a, b, c].map(([u, v]) => lifted(s, u, v, lift)) as [Vertex, Vertex, Vertex]);
  }
  const point = (i: number): Point => [source.getX(i), source.getY(i)];
  for (let i = 0; i < source.count; i += 3) split(point(i), point(i + 1), point(i + 2), 2);
  return mesh(out);
}

/** Raised convex plate with bevelled sides. */
export function slab(s: Surface, polygon: Point[], low: number, high: number, bevel: number) {
  const centre: Point = [0, 0];
  for (const p of polygon) for (const k of [0, 1] as const) centre[k] += p[k] / polygon.length;
  const rim: Point[] = [];
  const longest = s.length / 14;
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / longest));
    for (let k = 0; k < n; k++) rim.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  const out: [Vertex, Vertex, Vertex][] = [];
  const middle = lifted(s, ...centre, high);
  const inward = ([u, v]: Point): Point => {
    const d = Math.hypot(u - centre[0], v - centre[1]) || 1, k = Math.max(.5, 1 - bevel / d);
    return [centre[0] + (u - centre[0]) * k, centre[1] + (v - centre[1]) * k];
  };
  const tops = rim.map(p => lifted(s, ...inward(p), high));
  const feet = rim.map(p => lifted(s, ...p, low));
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    out.push([middle, tops[i], tops[j]]);
    // Bevels lean away from the middle, so they catch the light as facets.
    const away = tops[i].p.clone().add(tops[j].p).multiplyScalar(.5).sub(middle.p).normalize();
    const n = middle.n.clone().multiplyScalar(.6).addScaledVector(away, .8).normalize();
    const f = (v: Vertex) => ({ p: v.p, n });
    out.push([f(tops[i]), f(feet[i]), f(feet[j])], [f(tops[i]), f(feet[j]), f(tops[j])]);
  }
  return mesh(out);
}

/** Stands a shape modelled along +Y upright on the surface. `turn` spins it about its own axis. */
export function stand(s: Surface, g: BufferGeometry, u: number, v: number, lift: number, turn = 0) {
  const { p, n } = s.frame(u, v);
  const ahead = s.frame(u + 1e-3, v).p.sub(p).normalize();
  const side = new Vector3().crossVectors(n, ahead).normalize();
  ahead.crossVectors(side, n);
  return g.rotateY(turn).applyMatrix4(new Matrix4().makeBasis(side, n, ahead).setPosition(p.addScaledVector(n, lift)));
}
