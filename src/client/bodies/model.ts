import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Mesh, Quaternion, Vector3 } from 'three';
import { box } from '../drivers/sculpt';
import { Batch } from '../geometry';
import { Body, DARK, mattPaint, QUARTER } from './parts';

export const sides = [-1, 1] as const;
export const tyre = 0x191c28;
export const axle = (radius: number, width: number, n = 20) =>
  new CylinderGeometry(radius, radius, width, n).rotateZ(QUARTER);

type Point = [number, number, number];
export function bar(a: Point, b: Point, radius: number) {
  const from = new Vector3(...a), to = new Vector3(...b);
  const mid = from.clone().lerp(to, .5);
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0,1,0), to.clone().sub(from).normalize());
  return new CylinderGeometry(radius, radius, from.distanceTo(to), 10)
    .applyQuaternion(rotation).translate(mid.x, mid.y, mid.z);
}

// Faceted, chamfered panels. Cross sections run from tail to nose.
type Section = readonly [z: number, left: number, right: number, bottom: number, top: number, bevel: number];
export function panel(...rows: Section[]) {
  const points: number[] = [], faces: number[] = [];
  for (const [z,l,r,b,t,c] of rows) {
    const start = points.length / 3;
    for (const [x,y] of [[l+c,b],[r-c,b],[r,b+c],[r,t-c],[r-c,t],[l+c,t],[l,t-c],[l,b+c]]) {
      points.push(x,y,z);
    }
    if (start) for (let i = 0; i < 8; i++) {
      const a = start+i, b = start+(i+1)%8;
      faces.push(a-8,b-8,a, b-8,b,a);
    }
  }
  const last = points.length/3-8;
  for (let i = 1; i < 7; i++) faces.push(0,i+1,i, last,last+i,last+i+1);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points,3));
  g.setIndex(faces);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

export class Model {
  readonly shell = new Batch();
  readonly base = new Batch();
  readonly wheels: { shape: BufferGeometry; at: Point; radius: number; steer: boolean; brake: boolean }[] = [];

  constructor() {
    this.shell.add(box(.46,.56,.12,.05), DARK, 0,.78,-.5,0,-.18);
    this.shell.add(box(.53,.12,.62,.05), DARK, 0,.53,-.16);
  }

  pair(shape: BufferGeometry, x: number, y: number, z: number, radius: number, steer: boolean, brake = !steer) {
    for (const s of sides) this.wheels.push({ shape, at: [s*x,y,z], radius, steer, brake });
  }
}

/** Bake the stationary parts once per design. Only transforms and mesh instances are per kart. */
export function design(sculpt: (model: Model) => void) {
  function bake() {
    const model = new Model();
    sculpt(model);
    return {
      shell: model.shell.build(), base: model.base.empty ? null : model.base.build(), wheels: model.wheels,
    };
  }
  let shapes: ReturnType<typeof bake>;
  return () => {
    shapes ??= bake();
    const body = new Body();
    const solid = (g: BufferGeometry) => {
      const mesh = new Mesh(g, mattPaint());
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    body.shell.add(solid(shapes.shell));
    if (shapes.base) body.base.add(solid(shapes.base));
    for (const w of shapes.wheels) body.wheel(w.shape, ...w.at, w.radius, w.steer, w.brake);
    return body;
  };
}
