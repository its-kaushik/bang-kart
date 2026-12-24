import { Color, DynamicDrawUsage, Euler, InstancedMesh, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import type { Graphics } from '../cel';
import { bit, BITS } from './props';

const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), e = new Euler(), s = new Vector3();

/**
 * Many copies of one small piece in a single draw call. The number is fixed, and each piece's place is worked out
 * from the time alone, so nothing piles up and any moment can be drawn again. Owns its buffers: call `dispose`.
 */
export class Flock {
  readonly mesh: InstancedMesh;

  constructor(kind: keyof typeof BITS, readonly count: number, parent: Object3D, graphics: Graphics, colors?: readonly number[]) {
    const { geometry, material } = bit(kind);
    this.mesh = new InstancedMesh(geometry, material, count);
    this.mesh.name = 'victory:' + kind;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = kind !== 'ember';
    const c = new Color();
    if (colors) for (let i = 0; i < count; i++) this.mesh.setColorAt(i, c.setHex(colors[i % colors.length]));
    graphics.shade(this.mesh);
    parent.add(this.mesh);
  }

  /** Places every piece. `where` returns null for a piece that is not out at the moment. */
  each(where: (i: number) => { at: readonly number[]; turn?: readonly number[]; size?: number } | null) {
    let shown = false;
    for (let i = 0; i < this.count; i++) {
      const piece = where(i);
      const size = Math.max(0, piece?.size ?? 1);
      if (!piece || size === 0) m.makeScale(0, 0, 0);
      else {
        shown = true;
        const [x, y, z] = piece.turn ?? [0, 0, 0];
        m.compose(p.set(piece.at[0], piece.at[1], piece.at[2]), q.setFromEuler(e.set(x, y, z)), s.setScalar(size));
      }
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.visible = shown;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}
