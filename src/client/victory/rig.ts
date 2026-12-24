import { Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three';
import type { Graphics } from '../cel';
import type { DriverId } from '../drivers';
import { lerp } from '../../shared/math';
import { mix, type V3 } from './ease';
import { bakeSuit, LIMB, SUITS } from './suits';

/** Pairs hold the +X side first, then the -X side. The first number of a hand or foot counts outward from the body. */
type Pair<T> = [T, T];

export interface Pose {
  /** Feet, in metres in the kart's space, and the way the driver faces in radians. */
  at: V3; yaw: number;
  /** Below 1 is squashed, above is stretched. */
  squash: number;
  /** Hips against the standing pose, in centimetres: outward to +X, up, forward. */
  hips: V3;
  /** Body angles: forward, turn, sideways. */
  body: V3;
  /** Head angles on top of the body. */
  head: V3;
  /** Centimetres from the hips, moving with the body. */
  hands: Pair<V3>;
  /** Which way elbows point. */
  elbows: Pair<V3>;
  /** Soles, in centimetres from `at`. */
  feet: Pair<V3>;
  /** Arm length against the normal one. Longer sleeves let a fist clear a wide head. */
  sleeves: Pair<number>;
  /** Toes up. */
  toes: Pair<number>;
  /** 0 is the normal body, 1 is Gigachad's. */
  brawn: number;
}

export const stand = (): Pose => ({
  at: [0, 0, 0], yaw: 0, squash: 1, hips: [0, 0, 0], body: [0, 0, 0], head: [0, 0, 0],
  hands: [[27, 4, 5], [27, 4, 5]], elbows: [[1, -.3, -.8], [1, -.3, -.8]],
  feet: [[10, 0, 0], [10, 0, 0]], toes: [0, 0], sleeves: [1, 1], brawn: 0,
});

/** Moves `p` part of the way to `to`. Anything left out of `to` stays. */
export function blend(p: Pose, to: Partial<Pose>, w: number) {
  if (w <= 0) return;
  for (const k of ['at', 'hips', 'body', 'head'] as const) if (to[k]) p[k] = mix(p[k], to[k], w);
  for (const k of ['yaw', 'squash', 'brawn'] as const) if (to[k] !== undefined) p[k] = lerp(p[k], to[k], w);
  for (const k of ['hands', 'elbows', 'feet'] as const) if (to[k]) p[k] = [mix(p[k][0], to[k][0], w), mix(p[k][1], to[k][1], w)];
  for (const k of ['toes', 'sleeves'] as const) if (to[k]) p[k] = [lerp(p[k][0], to[k][0], w), lerp(p[k][1], to[k][1], w)];
}

const paint = new MeshStandardMaterial({ vertexColors: true });
const shapes = new Map<DriverId, ReturnType<typeof bakeSuit>>();
const DOWN = new Vector3(0, -1, 0);
const SIDES = [1, -1] as const;

/** Middle joint of a two-part limb. The limb stretches when the target is out of reach, as cartoons do. */
export function bend(a: Vector3, b: Vector3, length: number, pole: Vector3, out: Vector3) {
  const dir = b.clone().sub(a);
  const d = Math.max(1e-3, dir.length());
  dir.divideScalar(d);
  const l = Math.max(length, d / 1.998);
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(dir, -dir.z);
  return out.copy(a).addScaledVector(dir, d / 2).addScaledVector(side.normalize(), Math.sqrt(Math.max(0, l * l - d * d / 4)));
}

/** A standing body for one driver. It has no head: `neck` marks where the kart's own driver head goes. */
export class Rig {
  readonly root = new Group();
  /** In metres, turned with the head. The origin is the head's own origin. */
  readonly neck = new Group();
  readonly meshes: Mesh[] = [];
  private figure = new Group();
  private hips = new Group();
  private torso: Mesh;
  private buff: Mesh;
  private arms: { upper: Mesh; fore: Mesh; hand: Mesh }[] = [];
  private legs: { thigh: Mesh; shin: Mesh; shoe: Mesh }[] = [];
  private leg: number;
  private wide: number;

  constructor(id: DriverId, graphics: Graphics) {
    let shape = shapes.get(id);
    if (!shape) shapes.set(id, shape = bakeSuit(id));
    const suit = SUITS[id];
    this.leg = suit.leg ?? 1;
    this.wide = suit.wide ?? 1;
    this.figure.scale.setScalar(.01);
    this.root.add(this.figure);
    this.figure.add(this.hips);
    this.neck.scale.setScalar(100);
    this.neck.rotation.order = 'YXZ';
    this.hips.rotation.order = 'YXZ';
    this.hips.add(this.neck);
    const attach = (parent: Object3D, geometry: BufferGeometry) => {
      const mesh = new Mesh(geometry, paint);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      graphics.outline(mesh, geometry);
      this.meshes.push(mesh);
      return mesh;
    };
    this.torso = attach(this.hips, shape.torso);
    this.buff = attach(this.hips, shape.buff);
    for (const _ of SIDES) {
      this.arms.push({ upper: attach(this.hips, shape.upper), fore: attach(this.hips, shape.fore), hand: attach(this.hips, shape.hand) });
      this.legs.push({ thigh: attach(this.figure, shape.thigh), shin: attach(this.figure, shape.shin), shoe: attach(this.figure, shape.shoe) });
    }
    graphics.shade(this.root);
  }

  /** Metres from the soles to the head's origin when standing. */
  get height() { return (LIMB.hips * this.leg + 54) / 100; }

  pose(p: Pose) {
    const { hips } = this;
    this.root.position.set(...p.at);
    this.root.rotation.y = p.yaw;
    const fat = 1 / Math.sqrt(p.squash);
    this.figure.scale.set(fat, p.squash, fat).multiplyScalar(.01);
    hips.position.set(p.hips[0], LIMB.hips * this.leg + p.hips[1], p.hips[2]);
    hips.rotation.set(p.body[0], p.body[1], p.body[2]);
    hips.updateMatrix();
    this.neck.position.set(0, 54 + 5 * p.brawn, 0);
    this.neck.rotation.set(p.head[0], p.head[1], p.head[2]);

    const swole = p.brawn > .5;
    this.torso.visible = !swole;
    this.buff.visible = swole;
    if (swole) this.buff.scale.set(.6 + .4 * p.brawn, 1, .6 + .4 * p.brawn);
    const reach = LIMB.arm * (1 + .3 * p.brawn);
    const joint = new Vector3(), end = new Vector3(), mid = new Vector3(), pole = new Vector3();
    for (const [i, s] of SIDES.entries()) {
      const { upper, fore, hand } = this.arms[i];
      joint.set(s * lerp(19 * this.wide, 37, p.brawn), lerp(29, 36, p.brawn), 0);
      end.set(s * p.hands[i][0], p.hands[i][1], p.hands[i][2]);
      pole.set(s * p.elbows[i][0], p.elbows[i][1], p.elbows[i][2]);
      bend(joint, end, reach * p.sleeves[i], pole, mid);
      span(upper, joint, mid, LIMB.arm, 1 + .85 * p.brawn);
      span(fore, mid, end, LIMB.arm, 1 + .5 * p.brawn);
      hand.position.copy(end);
      hand.quaternion.copy(fore.quaternion);
      hand.scale.setScalar(1 + .3 * p.brawn);

      const { thigh, shin, shoe } = this.legs[i];
      joint.set(s * 9 * this.wide, 0, 0).applyMatrix4(hips.matrix);
      const lift = 7;
      end.set(s * p.feet[i][0], p.feet[i][1] + lift, p.feet[i][2]);
      bend(joint, end, LIMB.leg * this.leg, pole.set(s * .35, 0, 1), mid);
      span(thigh, joint, mid, LIMB.leg, 1 + .35 * p.brawn);
      span(shin, mid, end, LIMB.leg, 1 + .15 * p.brawn);
      shoe.position.set(end.x, end.y - lift, end.z);
      shoe.rotation.set(-p.toes[i], s * .22, 0);
    }
  }

  /** Centre of a hand in the space `root` sits in, after `pose`. */
  hand(i: 0 | 1, out = new Vector3()) {
    this.root.updateMatrix();
    this.figure.updateMatrix();
    return out.copy(this.arms[i].hand.position)
      .applyMatrix4(this.hips.matrix).applyMatrix4(this.figure.matrix).applyMatrix4(this.root.matrix);
  }
}

const turn = new Quaternion(), way = new Vector3();
function span(mesh: Mesh, from: Vector3, to: Vector3, length: number, thick: number) {
  way.copy(to).sub(from);
  const d = Math.max(1e-3, way.length());
  mesh.position.copy(from);
  mesh.quaternion.copy(turn.setFromUnitVectors(DOWN, way.divideScalar(d)));
  mesh.scale.set(thick, d / length, thick);
}

/** Head size in centimetres from the head's origin, measured from the real model without its hat. */
export interface Silhouette {
  half: number; top: number; bottom: number;
  /** Eye line, with the width of the head and how far the face sticks out there. */
  eye: { y: number; half: number; front: number };
  /** Furthest forward point of the chin area. */
  chin: number;
}
// The faces are painted on, so the eye line is the one thing that has to be listed.
const EYES: Record<DriverId, number> = {
  rookie: 19, 'cyber-ninja': 18, astronaut: 20, 'skull-rider': 20, raccoon: 18, frog: 30, shark: 25, capybara: 25,
  'monitor-head': 23, goldfish: 14, banana: 21, alien: 22,
};
const sizes = new Map<DriverId, Silhouette>();

export function silhouette(id: DriverId, head: Object3D, rest: number): Silhouette {
  let size = sizes.get(id);
  if (size) return size;
  size = { half: 0, top: -Infinity, bottom: Infinity, eye: { y: EYES[id], half: 20, front: 0 }, chin: 0 };
  const p = new Vector3();
  const visit = (o: Object3D, m: Matrix4) => {
    if (o.name.startsWith('headgear')) return;
    // Children of a mesh are its ink.
    if (o instanceof Mesh) {
      const at = o.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(m).multiplyScalar(rest * 100);
        size!.half = Math.max(size!.half, Math.abs(p.x));
        size!.top = Math.max(size!.top, p.y);
        size!.bottom = Math.min(size!.bottom, p.y);
        if (Math.abs(p.y - size!.eye.y) < 5 && p.z > 6) {
          // The bridge rests on the face, not on ears or cheeks.
          if (Math.abs(p.x) < 20) size!.eye.front = Math.max(size!.eye.front, p.z);
          size!.eye.half = Math.max(size!.eye.half, Math.abs(p.x));
        }
        if (p.y < 6) size!.chin = Math.max(size!.chin, p.z);
      }
      return;
    }
    for (const c of o.children) { c.updateMatrix(); visit(c, m.clone().multiply(c.matrix)); }
  };
  visit(head, new Matrix4());
  sizes.set(id, size);
  return size;
}
