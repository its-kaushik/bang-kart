import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, Euler, type BufferAttribute, type Object3D } from 'three';
import type { Owner } from './pool';

export interface Stroke {
  x: number; y: number; z: number; vx: number; vz: number;
  /** Direction of the stroke on the floor, and how far it banks up from it. */
  yaw: number; bank: number;
  /** Climb, for strokes that leave the ground: upward speed, and the pitch they lie at. */
  vy?: number; pitch?: number;
  length: number; width: number; life: number;
  /** 0 is a brush stroke, 1 a splat. */
  kind: 0 | 1;
}
interface Slot extends Stroke { vy: number; pitch: number; age: number; seed: number; owner: Owner | null }

const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), e = new Euler();

/** Brush marks that draw themselves on, then break into dry bristles. One draw call, no blending. */
export class Strokes {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private slots: Slot[];
  private mark: InstancedBufferAttribute;
  private next = 0;
  private live = 0;

  constructor(private parent: Object3D, count: number, private random: () => number) {
    const g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    /** Age, seed and kind. */
    this.mark = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    g.setAttribute('mark', this.mark);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      fog: true, side: 2, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      uniforms: UniformsUtils.clone(UniformsLib.fog),
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        attribute vec3 mark; varying vec3 vMark; varying vec2 vP;
        void main() {
          vMark = mark; vP = uv;
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        varying vec3 vMark; varying vec2 vP;
        float hash(float n) { return fract(sin(n * 91.17) * 4375.5); }
        void main() {
          // Twelve drawings a second, like an animated page.
          float age = floor(vMark.x * 14.) / 14.;
          float seed = vMark.y * 57.;
          float edge;
          float dry = 0.;
          if (vMark.z < .5) {
            float u = vP.y, v = vP.x * 2. - 1.;
            v += .16 * sin(u * 5. + seed);
            float bristle = floor(v * 13. + 20.);
            float h = hash(bristle + seed);
            // Pressed in at the start, lifted off at the tail.
            float body = smoothstep(0., .09, u) * (1. - .75 * smoothstep(.35, 1., u)) * (.9 + .1 * sin(u * 17. + seed));
            if (u > .3 + age * 6.) discard;
            if (u > .52 + .5 * h) discard;
            dry = step(.45, u) * step(.62, hash(bristle * 1.7 + seed + 3.));
            if (dry > .5 && hash(floor(u * 16.) + bristle) > .45) discard;
            if (h < (age - .45) * 2.) discard;
            edge = body * .86 - abs(v);
          } else {
            vec2 c = vP * 2. - 1.;
            float a = atan(c.y, c.x);
            float r = .5 + .16 * sin(a * 5. + seed) + .13 * sin(a * 8. - seed * 2.) + .08 * sin(a * 13. + seed);
            r *= min(1., .4 + age * 7.);
            if (age > .55) r *= 1. - (age - .55) * 1.9;
            edge = r - length(c);
          }
          if (edge < 0.) discard;
          // A paper-white rim keeps black ink readable on dark asphalt.
          vec3 col = edge < .1 ? vec3(1., .97, .9) : vec3(.012, .012, .035);
          gl_FragColor = vec4(col, 1.);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }), count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.count = 0;
    parent.add(this.mesh);
    this.slots = Array.from({ length: count }, () => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, bank: 0, pitch: 0, length: 1, width: 1, life: 1, kind: 0, age: 0, seed: 0, owner: null,
    }));
  }

  get size() { return this.live; }

  add(owner: Owner, o: Stroke) {
    const slot = this.slots[this.next];
    this.next = (this.next + 1) % this.slots.length;
    if (slot.owner === null) this.live++;
    Object.assign(slot, { vy: 0, pitch: 0 }, o);
    slot.y += owner.floor ?? 0;
    slot.age = 0;
    slot.seed = this.random();
    slot.owner = owner;
  }

  update(dt: number) {
    let n = 0;
    if (this.live) for (const t of this.slots) {
      if (t.owner === null) continue;
      t.age += dt;
      if (t.age >= t.life) { t.owner = null; this.live--; continue; }
      const slow = Math.exp(-3 * dt);
      t.vx *= slow; t.vy *= slow; t.vz *= slow;
      t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
      m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(t.pitch, t.yaw, t.bank, 'YXZ')), s.set(t.width, 1, t.length));
      m.toArray(this.mesh.instanceMatrix.array, n * 16);
      this.mark.setXYZ(n, t.age / t.life, t.seed, t.kind);
      n++;
    }
    const was = this.mesh.count;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n || was) for (const a of [this.mesh.instanceMatrix, this.mark] as BufferAttribute[]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  clear(owner?: Owner) {
    for (const t of this.slots) if (t.owner !== null && (!owner || t.owner === owner)) { t.owner = null; this.live--; }
    if (!owner) { this.mesh.count = 0; this.mesh.visible = false; }
  }

  dispose() {
    this.clear();
    this.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
