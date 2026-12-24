import { CapsuleGeometry, CylinderGeometry, Group, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { KartState } from '../../shared/kart';
import { findBody, type BodyId } from '../bodies';
import type { Graphics } from '../cel';
import { wrapPanel } from '../cosmetics';
import { Batch } from '../geometry';
import { frontWheel, glossPaint, mattPaint, rearWheel } from '../kartView';

const LIFE = 1.9;
const GRAVITY = 21;

const PANEL_COLOUR = {
  viper: 0xe21832, ruckus: 0xffb506, phantom: 0x8133c8, checkout: 0xcad7e3, bunker: 0x83803b,
};

interface Piece { mesh: Mesh; home: Vector3; v: Vector3; spin: Vector3; rest: number; panel: boolean; stretch: Vector3 }
type Styled = { at: Vector3; model: Object3D };
/** Cosmetics to carry over from the kart. `KartView.debris` makes one. */
export interface Dressing { wheels: Styled[] | null; pads: Styled[]; paint: Material | null }

let common: { geometry: BufferGeometry; at: [number, number, number]; rest: number }[] | null = null;
/** Original Apex pieces, shared with the practice dummies. */
function parts() {
  const DARK = 0x252b34;
  const YELLOW = 0xf6b820;
  return (common ??= [
    { geometry: frontWheel(), at: [0.6, 0.3, 0.7], rest: 0.16 },
    { geometry: frontWheel(), at: [-0.6, 0.3, 0.7], rest: 0.16 },
    { geometry: rearWheel(), at: [0.66, 0.4, -0.64], rest: 0.2 },
    { geometry: rearWheel(), at: [-0.66, 0.4, -0.64], rest: 0.2 },
    { geometry: new Batch().add(new CapsuleGeometry(0.085, 0.98, 4, 10).rotateZ(Math.PI / 2), YELLOW).build(), at: [0, 0.3, 1.05], rest: 0.09 },
    {
      geometry: new Batch()
        .add(new CylinderGeometry(0.035, 0.035, 0.95, 8), DARK, 0.31, 0, 0).add(new CylinderGeometry(0.035, 0.035, 0.95, 8), DARK, -0.31, 0, 0)
        .add(new CapsuleGeometry(0.035, 0.6, 3, 8).rotateZ(Math.PI / 2), DARK, 0, 0.47, 0).build(),
      at: [0, 1, -0.6], rest: 0.05,
    },
    { geometry: new Batch().add(new CylinderGeometry(0.075, 0.06, 0.52, 12), 0xaeb8c2).build(), at: [0.23, 0.84, -0.98], rest: 0.07 },
  ]);
}

/** The pieces one kart breaks into. Cosmetic only: they are never part of the simulation. */
export class Wreck {
  private root = new Group();
  private pieces: Piece[] = [];
  private age = LIFE;
  private kits = new Map<BodyId, Piece[]>();
  /** Puts the factory look back on the pieces dressed for the last burst. */
  private undress: (() => void)[] = [];

  constructor(scene: Object3D, private paint: number, private graphics: Graphics) {
    this.select('apex');
    this.root.visible = false;
    scene.add(this.root);
  }

  /** Keep only the current pieces in the scene. A trial during a KO leaves that burst alone. */
  private select(id: BodyId) {
    const cached = this.kits.get(id);
    if (cached === this.pieces) return;
    this.root.clear();
    if (cached) {
      this.pieces = cached;
      for (const p of cached) this.root.add(p.mesh);
      return;
    }
    const { graphics } = this;
    this.pieces = [];
    this.kits.set(id, this.pieces);
    const add = (geometry: BufferGeometry, at: [number, number, number], rest: number, panel = false) => {
      const mesh = new Mesh(geometry, panel ? glossPaint() : mattPaint());
      mesh.castShadow = true;
      graphics.outline(mesh, geometry);
      this.root.add(mesh);
      this.pieces.push({ mesh, home: new Vector3(...at), v: new Vector3(), spin: new Vector3(), rest, panel, stretch: new Vector3(1, 1, 1) });
    };
    if (id === 'apex') {
      for (const p of parts()) add(p.geometry, p.at, p.rest);
    } else if (id === 'phantom') {
      // The four hover pads are batched together on the intact kart.
      const pod = new Batch().add(new CylinderGeometry(0.32, 0.26, 0.21, 20), 0x252b34)
        .add(new CylinderGeometry(0.32, 0.32, 0.07, 20), 0x00edff).build();
      for (const x of [-0.592, 0.592]) for (const z of [-0.68, 0.68]) add(pod, [x, 0.22, z], 0.11);
    } else {
      // Reuse the factory wheel geometry and axle positions, including casters and rollers.
      const body = findBody(id).create(this.paint, this.paint);
      for (const { pivot, spin, radius } of body.wheels) add(spin.geometry, pivot.position.toArray(), radius / 2);
      body.release();
    }
    const paint = id === 'apex' ? this.paint : PANEL_COLOUR[id];
    const panel = (w: number, h: number, d: number) => {
      const batch = new Batch().add(new RoundedBoxGeometry(w, h, d, 2, 0.05), paint);
      if (id === 'apex') batch.box(0xfff1d6, w * 0.2, h * 1.04, d * 0.8, 0, 0.005, 0);
      return wrapPanel(batch.build(), w, d);
    };
    const fender = panel(0.5, 0.16, 0.85);
    add(fender, [0.6, 0.88, -0.64], 0.09, true);
    add(fender, [-0.6, 0.88, -0.64], 0.09, true);
    add(panel(0.56, 0.2, 0.8), [0, 0.5, 0.7], 0.11, true);
    add(panel(1, 0.24, 0.3), [0, 0.5, -0.95], 0.13, true);
    graphics.shade(this.root);
  }

  /** Styled parts only borrow the kart's shared shapes and materials, so there is nothing to dispose of. */
  private dress({ wheels, pads, paint }: Dressing) {
    const near = (at: Vector3) => this.pieces.filter((p) => !p.panel)
      .reduce((a, b) => (b.home.distanceToSquared(at) < a.home.distanceToSquared(at) ? b : a));
    for (const { at, model } of wheels ?? []) {
      const piece = near(at);
      const { mesh, stretch } = piece;
      const [geometry, material, ink] = [mesh.geometry, mesh.material, [...mesh.children]];
      const styled = model as Mesh;
      mesh.geometry = styled.geometry;
      mesh.material = styled.material;
      mesh.clear().add(...styled.children.filter((o) => o.visible));
      stretch.copy(styled.scale);
      this.undress.push(() => {
        mesh.geometry = geometry;
        mesh.material = material;
        mesh.clear().add(...ink);
        stretch.setScalar(1);
      });
    }
    for (const { at, model } of pads) {
      const piece = near(at);
      model.position.copy(at).sub(piece.home);
      piece.mesh.add(model);
      this.undress.push(() => model.removeFromParent());
    }
    if (paint) for (const { mesh } of this.pieces.filter((p) => p.panel)) {
      const { material } = mesh;
      mesh.material = paint;
      this.undress.push(() => { mesh.material = material; });
    }
  }

  burst(k: KartState, vx: number, vz: number, body: BodyId, dressing?: Dressing) {
    for (const undo of this.undress.splice(0)) undo();
    this.select(body);
    if (dressing) this.dress(dressing);
    this.age = 0;
    this.root.visible = true;
    const [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)];
    for (const p of this.pieces) {
      const x = p.home.x * c + p.home.z * s;
      const z = -p.home.x * s + p.home.z * c;
      p.mesh.position.set(k.x + x, k.y + p.home.y, k.z + z);
      p.mesh.rotation.set(0, k.yaw, 0);
      p.mesh.scale.copy(p.stretch);
      const out = 4 + Math.random() * 3.5;
      p.v.set(x * out + vx * 0.4 + Math.random() - 0.5, 6 + Math.random() * 5, z * out + vz * 0.4 + Math.random() - 0.5);
      p.spin.set(Math.random() * 16 - 8, Math.random() * 16 - 8, Math.random() * 16 - 8);
    }
  }

  /** `floor` gives the height of the ground under a piece. */
  update(dt: number, floor: (x: number, y: number, z: number) => number = () => 0) {
    if (!this.root.visible) return;
    this.age += dt;
    if (this.age >= LIFE) return this.clear();
    for (const { mesh, v, spin, rest, stretch } of this.pieces) {
      v.y -= GRAVITY * dt;
      mesh.position.addScaledVector(v, dt);
      const ground = floor(mesh.position.x, mesh.position.y, mesh.position.z) + rest;
      if (mesh.position.y < ground) {
        mesh.position.y = ground;
        v.set(v.x * 0.62, v.y < -1.5 ? -v.y * 0.42 : 0, v.z * 0.62);
        spin.multiplyScalar(0.6);
      }
      mesh.rotation.x += spin.x * dt;
      mesh.rotation.y += spin.y * dt;
      mesh.rotation.z += spin.z * dt;
      mesh.scale.copy(stretch).multiplyScalar(Math.min(1, (LIFE - this.age) / 0.35));
    }
  }

  clear() {
    this.age = LIFE;
    this.root.visible = false;
    for (const undo of this.undress.splice(0)) undo();
  }
}
