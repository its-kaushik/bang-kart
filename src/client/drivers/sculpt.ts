import {
  BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Shape, ShapeGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Batch } from '../geometry';

export const ink = 0x17162a;
export const white = 0xfff3df;
export const gold = 0xffba12;
export const cyan = 0x16efff;
export const sides = [-1, 1] as const;
export const quarter = Math.PI / 2;
type Point = [number, number];
type Position = [number, number, number];

export const box = (w: number, h: number, d: number, bevel: number) =>
  new RoundedBoxGeometry(w, h, d, 1, bevel);
export const disc = (r: number, depth: number, end = r) => new CylinderGeometry(end, r, depth, 20);
export const ring = (r: number, thickness: number) => new TorusGeometry(r, thickness, 6, 24).rotateX(quarter);

export function plate(points: Point[], depth: number, bevel = .5) {
  const shape = new Shape();
  for (const [i, [x, y]] of points.entries()) i ? shape.lineTo(x, y) : shape.moveTo(x, y);
  shape.closePath();
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel,
    bevelThickness: bevel, bevelSegments: 1 }).translate(0, 0, -depth / 2);
}

// Elliptical cross sections from bottom to top. Shift their centres to sculpt an
// off-axis crown or snout. A smaller exponent squares off a section's corners.
type Section = [height: number, widthRadius: number, depthRadius: number, z?: number, x?: number];
export function loft(sections: Section[], count = 20, exponent = 1) {
  const pos: number[] = [];
  const indices: number[] = [];
  const curve = (n: number) => Math.sign(n) * Math.abs(n) ** exponent;
  for (const [row, [y, w, d, z = 0, x = 0]] of sections.entries()) {
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count;
      pos.push(x + w * curve(Math.sin(angle)), y, z + d * curve(Math.cos(angle)));
      if (!row) continue;
      const a = row * count + i, b = row * count + (i + 1) % count;
      indices.push(a - count, b - count, a, b - count, b, a);
    }
  }
  const last = pos.length / 3 - count;
  for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Markings follow the shell, including in profile. Subdivide long triangles
// before projection so wide stripes and eye masks don't cut through the face.
export function marking(points: Point[], surface: (x: number, y: number) => number) {
  const shape = new Shape();
  points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  const source = new ShapeGeometry(shape).toNonIndexed().attributes.position;
  const pos: number[] = [];
  function triangle(a: Point, b: Point, c: Point, depth: number) {
    const mid = (p: Point, q: Point): Point => [(p[0]+q[0])/2, (p[1]+q[1])/2];
    if (depth > 0) {
      const ab = mid(a,b), bc = mid(b,c), ca = mid(c,a);
      triangle(a,ab,ca,depth-1);
      triangle(ab,b,bc,depth-1);
      triangle(ca,bc,c,depth-1);
      triangle(ab,bc,ca,depth-1);
    } else {
      for (const [x,y] of [a,b,c]) pos.push(x,y,surface(x,y));
    }
  }
  const point = (i: number): Point => [source.getX(i), source.getY(i)];
  for (let i = 0; i < source.count; i += 3) triangle(point(i),point(i+1),point(i+2),2);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos,3));
  g.computeVertexNormals();
  return g;
}

export class Sculpt extends Batch {
  oval(color: number, x: number, y: number, z: number, rx: number, ry: number, rz: number,
    roll = 0, yaw = 0, pitch = 0) {
    const n = Math.max(rx, ry, rz) >= 15 ? 20 : 12;
    this.add(new SphereGeometry(1, n, n / 2 + 2).scale(rx, ry, rz), color, x,y,z, yaw,pitch,roll);
  }

  line(color: number, radius: number, ...points: Position[]) {
    const path = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
    this.add(new TubeGeometry(path, points.length * 2, radius, 6), color);
  }
}

// In centimetres. Head origin at the face centre. Suit in chassis space.
// Keep ink on solid silhouettes, off facial markings and reflections.
export class Model {
  readonly suit = new Sculpt();
  readonly head = new Sculpt();
  readonly detail = new Sculpt();
  water?: BufferGeometry;
  /** One piece that can move on its own about `at`, in head space. Ink goes round `solid` only. */
  loose?: { at: Position; solid: Sculpt; marks: Sculpt };

  part(...at: Position) {
    return (this.loose = { at, solid: new Sculpt(), marks: new Sculpt() });
  }

  constructor(coat: number, stripe: number, glove: number, collar = stripe) {
    const b = this.suit;
    b.add(disc(13,9), collar, 0,103,-21);
    b.add(box(40,46,30,11), coat, 0,80,-24, 0,-.1);
    b.add(box(4,33,2,1), stripe, 0,81,-8.6, 0,-.1);
    b.add(disc(18,8,22).scale(1,1,.79), collar, 0,99,-22);
    b.add(ring(21,2).scale(1,1,.79), stripe, 0,103,-22);
    for (const s of sides) {
      b.oval(coat, 20*s,86,-12, 8.6,9,14, 0,-s*.18,-.12);
      b.oval(coat, 18*s,83,5, 7.6,7.6,14, 0,-s*.2,.08);
      b.add(disc(8.1,4).rotateX(quarter), stripe, 17*s,83,10,-s*.2,.08);
      b.oval(glove, 15*s,83,19, 8,8,8.5);
      b.oval(glove, 10.6*s,86,17, 4,4,5);
    }
  }
}
