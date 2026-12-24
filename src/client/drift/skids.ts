import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Object3D } from 'three';

/** Seconds a mark stays, and how long the last part of that it spends fading. */
const LIFE = 7;
const FADE = 2.5;
/** Shortest piece, in metres. */
const STEP = 0.22;

export interface Tread { width: number; color: readonly [number, number, number]; /** Leaves separate bars, like a track. */ ribbed?: boolean }
export const RUBBER: Tread = { width: 0.14, color: [0.05, 0.055, 0.07] };

interface Last { on: boolean; x: number; y: number; z: number; lx: number; lz: number; rx: number; rz: number; a: number }

/** Marks on the ground. One mesh of a fixed size: the oldest pieces are reused, and all of them fade. */
export class SkidMarks {
  private pos: Float32Array;
  private col: Float32Array;
  private born: Float32Array;
  private geo = new BufferGeometry();
  private now = { value: 0 };
  private next = 0;
  private count = 0;
  private lastMark = -Infinity;
  private last = new Map<number, Last>();
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;

  constructor(private parent: Object3D, private max: number) {
    this.pos = new Float32Array(max * 12);
    this.col = new Float32Array(max * 16);
    this.born = new Float32Array(max * 4).fill(-LIFE);
    const index: number[] = [];
    for (let i = 0; i < max; i++) {
      const v = i * 4;
      index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
    for (const [name, data, n] of [['position', this.pos, 3], ['color', this.col, 4], ['born', this.born, 1]] as const) {
      this.geo.setAttribute(name, new BufferAttribute(data, n).setUsage(DynamicDrawUsage));
    }
    this.geo.setIndex(index);
    const material = new MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.now = this.now;
      shader.vertexShader = 'attribute float born; uniform float now; varying float vLeft;\n'
        + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvLeft = clamp((${LIFE.toFixed(1)} - now + born) / ${FADE.toFixed(1)}, 0., 1.);`);
      shader.fragmentShader = 'varying float vLeft;\n'
        + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vLeft;');
    };
    this.mesh = new Mesh(this.geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.position.y = 0.022;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** Carries the mark of one wheel on to here. `wheel` is any number that is its own. No strength lifts the wheel. */
  mark(wheel: number, x: number, y: number, z: number, strength: number, tread: Tread = RUBBER) {
    let l = this.last.get(wheel);
    if (strength <= 0) {
      if (l) l.on = false;
      return;
    }
    if (!l) this.last.set(wheel, l = { on: false, x: 0, y: 0, z: 0, lx: 0, lz: 0, rx: 0, rz: 0, a: 0 });
    const d = Math.hypot(x - l.x, z - l.z);
    // Too far to have driven since the last frame: a respawn, or a correction.
    if (!l.on || d > 4) {
      Object.assign(l, { on: true, x, y, z, a: 0 });
      return;
    }
    if (d < STEP) return;
    const w = tread.width / d, [dx, dz] = [x - l.x, z - l.z];
    const [ax, az, bx, bz] = [x + dz * w, z - dx * w, x - dz * w, z + dx * w];
    if (l.a > 0) {
      const i = this.next;
      this.next = (i + 1) % this.max;
      this.count = Math.min(this.max, this.count + 1);
      this.pos.set([l.lx, l.y, l.lz, l.rx, l.y, l.rz, ax, y, az, bx, y, bz], i * 12);
      const bar = tread.ribbed && i % 2 ? 0.35 : 1;
      for (let v = 0; v < 4; v++) this.col.set([...tread.color, (v < 2 ? l.a : strength) * bar], (i * 4 + v) * 4);
      this.born.fill(this.now.value, i * 4, i * 4 + 4);
      this.lastMark = this.now.value;
      this.mesh.visible = true;
      for (const [name, n] of [['position', 12], ['color', 16], ['born', 4]] as const) {
        const attr = this.geo.getAttribute(name) as BufferAttribute;
        attr.addUpdateRange(i * n, n);
        attr.needsUpdate = true;
      }
    }
    Object.assign(l, { x, y, z, lx: ax, lz: az, rx: bx, rz: bz, a: strength });
  }

  update(dt: number) {
    if (!this.mesh.visible) return;
    this.now.value += dt;
    if (this.now.value - this.lastMark > LIFE) this.clear();
  }

  /** Pieces still on the ground, at most. */
  get size() { return this.count; }

  /** The next mark of every wheel starts afresh. What is on the ground stays. */
  lift() {
    for (const l of this.last.values()) l.on = false;
  }

  /** Forgets wheels that have left. */
  forget(wheel: number) { this.last.delete(wheel); }

  clear() {
    this.lift();
    this.born.fill(-LIFE);
    const attr = this.geo.getAttribute('born') as BufferAttribute;
    attr.clearUpdateRanges();
    attr.needsUpdate = true;
    this.now.value = 0;
    this.lastMark = -Infinity;
    this.count = this.next = 0;
    this.mesh.visible = false;
  }

  dispose() {
    this.parent.remove(this.mesh);
    this.geo.dispose();
    this.mesh.material.dispose();
  }
}
