import { Box3, Group, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from 'three';
import type { Graphics } from '../cel';
import { DRIVERS, type DriverId } from '../drivers';
import type { KartView } from '../kartView';
import { clamp, lerp } from '../../shared/math';
import { hump, ramp, type V3 } from './ease';
import { Flock } from './flock';
import { createProp, type BITS } from './props';
import { blend, Rig, silhouette, type Pose, type Silhouette } from './rig';

/** Where the driver sits, and the top of the seat cushion. */
const SEAT = { z: -.24, hips: .57, top: .6 } as const;

interface Rest { object: Object3D; position: Vector3; quaternion: Quaternion; scale: Vector3 }
const restOf = (object: Object3D): Rest => ({ object, position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone() });

/** Movement of the whole kart, about a point half a metre up. Metres and radians. */
export interface Tilt { at?: V3; turn?: V3; squash?: number }

/**
 * Lends a live kart to an act, and gives it back exactly as it was. The kart's own head, hat, wheels and paint stay
 * mounted: the head is only moved to follow the standing body. Everything added hangs under `root`.
 */
export class Stage {
  /** Level with the ground, in the kart's space. */
  readonly root = new Group();
  /** Moves with the kart when it is thrown about. */
  readonly car = new Group();
  readonly rig: Rig;
  readonly size: Silhouette;
  /** Half the width of this body, and its rearmost point, in metres. */
  readonly half: number;
  readonly tail: number;
  /** Top of head and hat above the head's origin, in centimetres. */
  readonly crown: number;
  readonly driverId: DriverId;
  private flocks: Flock[] = [];
  private head: Rest;
  private chassis: Rest;
  private groups: Rest[];
  private blob: Rest | null;
  private suit: Mesh[];
  private suitShown: boolean[];
  private cleanups: (() => void)[] = [];
  private open = true;

  constructor(readonly kart: KartView, readonly graphics: Graphics, /** Direction of the viewer in the kart's space, in radians from its nose toward +X. */ readonly view: number) {
    this.driverId = DRIVERS.find(d => d.id === kart.driverId)!.id;
    const chassis = kart.mount.parent!;
    const seat = kart.riderRoot ?? chassis;
    // Rookie's head is part of the kart. It is the only enlarged group there.
    const head = seat.children.find(o => o instanceof Group && (kart.riderRoot ? !o.name : Math.abs(o.scale.x - 1.39) < 1e-3))!;
    this.head = restOf(head);
    this.chassis = restOf(chassis);
    this.groups = kart.root.children.filter(o => o instanceof Group && o !== chassis).map(restOf);
    const blob = kart.root.children.find(o => o instanceof Mesh);
    this.blob = blob ? restOf(blob) : null;
    this.suit = seat.children.filter(o => o instanceof Mesh) as Mesh[];
    this.suitShown = this.suit.map(m => m.visible);
    this.size = silhouette(this.driverId, head, this.head.scale.x);

    const reach = this.extent([...this.groups.map(g => g.object), ...chassis.children.filter(o => o instanceof Group && o !== kart.riderRoot && o !== head && o !== kart.mount)]);
    this.half = Math.max(reach.max.x, -reach.min.x);
    this.tail = reach.min.z;
    const hat = this.extent([head], head);
    this.crown = Math.max(this.size.top, hat.max.y * this.head.scale.x * 100);

    this.rig = new Rig(this.driverId, graphics);
    this.root.name = 'victory';
    this.root.add(this.car, this.rig.root);
    kart.root.add(this.root);
    this.seated();
  }

  /** Box around some of the kart, in the space of `base`. */
  private extent(objects: Object3D[], base: Object3D = this.kart.root) {
    const all = new Box3(), one = new Box3(), m = new Matrix4();
    base.updateWorldMatrix(true, true);
    const inverse = base.matrixWorld.clone().invert();
    for (const o of objects) o.traverse(mesh => {
      if (!(mesh instanceof Mesh) || !mesh.visible) return;
      mesh.geometry.computeBoundingBox();
      all.union(one.copy(mesh.geometry.boundingBox!).applyMatrix4(m.multiplyMatrices(inverse, mesh.matrixWorld)));
    });
    return all;
  }

  prop(name: Parameters<typeof createProp>[0], parent: Object3D = this.root) {
    const prop = createProp(name, this.graphics);
    parent.add(prop);
    return prop;
  }

  flock(kind: keyof typeof BITS, count: number, colors?: readonly number[], parent: Object3D = this.root) {
    const flock = new Flock(kind, count, parent, this.graphics, colors);
    this.flocks.push(flock);
    return flock;
  }

  /** Runs when the act ends, for anything it hung outside `root`. */
  onRelease(fn: () => void) { this.cleanups.push(fn); }

  /** Every solid mesh of the kart, its cosmetics and the standing body. Not ink, props or the ground shadow. */
  surfaces() {
    const out: { mesh: Mesh; driver: boolean }[] = [];
    const walk = (o: Object3D, driver: boolean) => {
      driver ||= o === this.head.object;
      if (o === this.blob?.object || o === this.root) return;
      if (o instanceof Mesh && (o.material as { type?: string }).type !== 'ShaderMaterial') out.push({ mesh: o, driver });
      for (const c of o.children) walk(c, driver);
    };
    walk(this.kart.root, false);
    return [...out, ...this.rig.meshes.map(mesh => ({ mesh, driver: true }))];
  }

  /** Metres along the ground from the kart's centre: to the viewer's right, and toward the viewer. */
  spot(right: number, near: number, y = 0): V3 {
    const [s, c] = [Math.sin(this.view), Math.cos(this.view)];
    return [right * c + near * s, y, -right * s + near * c];
  }

  /** A clear patch of ground beside this body, on the viewer's right. */
  get beside(): V3 { return [this.half + .52, 0, .5]; }
  /** Standing on the seat. */
  get perch(): V3 { return [0, SEAT.top, SEAT.z + .03]; }

  /** The driver on the seat with the original body showing. `head` turns it in radians. */
  seated(head: V3 = [0, 0, 0]) {
    this.show(false);
    const o = this.head.object;
    o.position.copy(this.head.position);
    o.scale.copy(this.head.scale);
    o.quaternion.identity();
    o.rotation.set(...head);
  }

  private show(standing: boolean) {
    this.rig.root.visible = standing;
    if (this.kart.driverId === this.driverId) this.suit.forEach((m, i) => { m.visible = !standing && this.suitShown[i]; });
  }

  /** Puts the driver on their feet in a pose, and the head on top. */
  act(p: Pose) {
    this.show(true);
    this.rig.pose(p);
    const head = this.head.object;
    this.rig.neck.updateWorldMatrix(true, false);
    head.parent!.updateWorldMatrix(true, false);
    const m = head.parent!.matrixWorld.clone().invert().multiply(this.rig.neck.matrixWorld);
    m.decompose(head.position, head.quaternion, new Vector3());
    // The head keeps its size while the body squashes and stretches.
    head.scale.copy(this.head.scale);
  }

  /**
   * Gets the driver out of the seat to `p.at` between `a` and `b`, and back between `c` and `d`.
   * Handles the seated moments itself. Returns false when the driver is seated and the pose was not used.
   */
  outing(t: number, p: Pose, a: number, b: number, c: number, d: number, height = .55) {
    if (t <= a || t >= d) {
      // A small duck before the jump and a nod after landing.
      this.seated([t <= a ? .22 * ramp(t, 0, a) : .16 * hump(t, d, d + .25), 0, 0]);
      return false;
    }
    const back = t > c, w = back ? 1 - ramp(t, c, d) : ramp(t, a, b);
    if (w < 1) {
      const from: V3 = [0, SEAT.hips - (this.rig.height - .54), SEAT.z];
      const over = Math.sin(w * Math.PI) * height;
      const to = p.at, yaw = p.yaw;
      blend(p, { hands: [[31, 44, 6], [31, 44, 6]], feet: [[10, 9, 6], [10, 9, -4]] }, Math.sin(w * Math.PI));
      blend(p, { body: [0, 0, 0], head: [0, 0, 0], hands: [[15, 26, 40], [15, 26, 40]], hips: [0, 0, 0], squash: 1, brawn: 0 }, 1 - w);
      p.at = [lerp(from[0], to[0], w), lerp(from[1], to[1], w) + over, lerp(from[2], to[2], w)];
      p.yaw = lerp(0, yaw, w);
      p.squash *= 1 + .16 * Math.sin(w * Math.PI);
    } else if (!back) {
      const land = clamp((t - b) / .22, 0, 1);
      p.squash *= 1 - .2 * Math.sin(land * Math.PI) * (1 - land * .4);
    }
    this.act(p);
    return true;
  }

  /** Throws the kart about. Its shadow stays on the ground and shrinks with height. */
  tilt({ at = [0, 0, 0], turn = [0, 0, 0], squash = 1 }: Tilt = {}) {
    const fat = 1 / Math.sqrt(squash);
    // Squashing keeps the wheels on the ground. Turning is about the middle of the kart.
    this.car.rotation.set(...turn);
    this.car.scale.set(fat, squash, fat);
    const pivot = new Vector3(0, .5, 0);
    this.car.position.copy(pivot).applyQuaternion(this.car.quaternion).multiplyScalar(-1).add(pivot).add(new Vector3(...at));
    this.car.updateMatrix();
    for (const g of [this.chassis, ...this.groups]) {
      const m = this.car.matrix.clone().multiply(new Matrix4().compose(g.position, g.quaternion, g.scale));
      m.decompose(g.object.position, g.object.quaternion, g.object.scale);
    }
    this.blob?.object.scale.copy(this.blob.scale).multiplyScalar(clamp(1 - at[1] / 5, 0, 1) || 1e-4);
  }


  release() {
    if (!this.open) return;
    this.open = false;
    for (const fn of this.cleanups) fn();
    for (const f of this.flocks) f.dispose();
    this.root.removeFromParent();
    this.show(false);
    for (const r of [this.head, this.chassis, ...this.groups, ...(this.blob ? [this.blob] : [])]) {
      r.object.position.copy(r.position);
      r.object.quaternion.copy(r.quaternion);
      r.object.scale.copy(r.scale);
    }
  }
}
