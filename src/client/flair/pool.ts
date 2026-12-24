import {
  BackSide, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4,
  Quaternion, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, Euler, type Object3D,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Matches the sun in arenaView. */
const SUN = new Vector3(-48, 72, 40).normalize();

export type Finish = 'toon' | 'glow' | 'bubble' | 'flame';
export interface PoolSpec {
  shape: () => BufferGeometry;
  count: number;
  finish?: Finish;
  /** Outline colour. Null draws none. */
  ink?: number | null;
  /** Outline thickness, where 1 matches the karts. */
  weight?: number;
  shadow?: boolean;
}

// The same three lighting bands as cel.ts. These pieces are small and quick, so they skip received shadows.
const FRAGMENT = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 sun; uniform float time;
  varying vec3 vTint; varying vec3 vN; varying vec3 vP; varying vec3 vE;
  void main() {
    vec3 n = normalize(vN);
    float d = dot(n, sun);
    float facing = dot(n, normalize(vE));
    #if defined(BUBBLE)
      // Only the rim and two highlights are drawn, so bubbles need no blending or sorting.
      float shine = max(step(.955, dot(n, normalize(vec3(-.45, .8, .1) + normalize(vE) * .6))), step(.985, dot(n, normalize(vec3(.5, -.35, 0.) + normalize(vE)))));
      if (facing > .52 && shine < .5) discard;
      vec3 c = shine > .5 ? vec3(1.) : mix(vTint, vec3(1., .72, .95), step(.1, sin(vP.y * 5. + vP.x * 3.))* .55);
      if (facing < .22) c *= .62;
    #elif defined(FLAME)
      // Blue at the nozzle, then orange, with licking edges that move in drawn steps.
      float t = floor(time * 18.) / 18.;
      float a = atan(vP.y, vP.x);
      float z = vP.z + .07 * sin(a * 3. + t * 31.) + .05 * sin(a * 5. - t * 47.);
      vec3 c = z < .1 ? vec3(.93, 1., 1.) : z < .24 ? vec3(.13, .72, 1.) : z < .4 ? vec3(.03, .22, .95) : z < .66 ? vec3(1., .22, .01) : vec3(1., .62, .03);
      if (facing > .72 && z > .4 && z < .8) c = vec3(1., .85, .2);
      if (facing < .3) c *= .72;
    #else
      float aa = clamp(fwidth(d) * .55, .004, .055);
      vec3 ramp = mix(vec3(.47,.52,.73), vec3(.86,.91,1.04), smoothstep(-.14 - aa, -.14 + aa, d));
      ramp = mix(ramp, vec3(1.29,1.22,1.13), smoothstep(.56 - aa, .56 + aa, d));
      #ifdef GLOW
        ramp = mix(vec3(1.), vec3(1.22), smoothstep(.5 - aa, .5 + aa, d));
      #endif
      vec3 c = vTint * ramp;
    #endif
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const SWAY = /* glsl */ `
  vec3 sway(vec3 p) {
    #ifdef FLAME
      float t = floor(time * 24.) / 24.;
      float k = p.z * p.z;
      p.x += .1 * k * sin(t * 37. + p.z * 7. + instanceMatrix[3].x * 9.);
      p.y += .1 * k * cos(t * 43. + p.z * 8.);
    #endif
    return p;
  }`;

function solid(finish: Finish) {
  return new ShaderMaterial({
    fog: true, vertexColors: true, defines: { [finish.toUpperCase()]: 1 },
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), sun: { value: SUN }, time: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float time;
      varying vec3 vTint; varying vec3 vN; varying vec3 vP; varying vec3 vE;
      ${SWAY}
      void main() {
        mat3 m = mat3(instanceMatrix);
        vTint = color * instanceColor;
        vN = m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])));
        vP = position;
        vec4 world = modelMatrix * instanceMatrix * vec4(sway(position), 1.);
        vE = cameraPosition - world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: FRAGMENT,
  });
}

/** Inverted hull, sized like the one in cel.ts, for instanced pieces. */
function ink(color: number, weight: number, finish: Finish) {
  return new ShaderMaterial({
    side: BackSide, fog: true, defines: { [finish.toUpperCase()]: 1 },
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ink: { value: new Color(color) }, width: { value: 0.005 * weight }, time: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float width; uniform float time;
      ${SWAY}
      void main() {
        mat3 m = mat3(instanceMatrix);
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(sway(position), 1.);
        vec3 n = normalize(mat3(modelViewMatrix) * (m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))));
        // Small pieces get finer lines, so they never turn into blots.
        float bulk = max(length(m[0]), max(length(m[1]), length(m[2])));
        float size = min(width * clamp(-mvPosition.z / projectionMatrix[1][1], .7, 24.), bulk * .16);
        mvPosition.xy += n.xy * size;
        mvPosition.z -= size * .65;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Welded copy with one shared normal per corner, so the outline has no gaps. */
function hull(source: BufferGeometry) {
  const points = new BufferGeometry();
  points.setAttribute('position', source.getAttribute('position'));
  points.setIndex(source.index);
  const g = mergeVertices(points);
  const index = g.index!;
  const normals = new Float32Array(g.attributes.position.count * 3);
  const face = source.getAttribute('normal');
  for (let i = 0; i < index.count; i++) {
    const j = index.getX(i) * 3;
    const k = source.index ? source.index.getX(i) : i;
    normals[j] += face.getX(k);
    normals[j + 1] += face.getY(k);
    normals[j + 2] += face.getZ(k);
  }
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  g.normalizeNormals();
  return g;
}

const hulls = new WeakMap<BufferGeometry, BufferGeometry>();
const hullOf = (shape: BufferGeometry) => {
  let g = hulls.get(shape);
  if (!g) hulls.set(shape, g = hull(shape));
  return g;
};

/** Which effect a piece belongs to, so that one can be cleared without touching the others. */
export interface Owner { /** Height of the ground it plays on. Pieces keep the one they started from. */ readonly floor?: number }

/**
 * `spin` tumbles, `along` points at its travel (or at `dir`), `up` stands and rocks,
 * `face` turns flat shapes to the camera, `grid` does too but snaps to a lattice. */
export type Mode = 'spin' | 'along' | 'up' | 'face' | 'grid';

export interface Mote {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  size: number;
  /** Seconds to live. */
  life: number;
  mode: Mode;
  /** Final size as a multiple of the first. */
  grow: number;
  gravity: number;
  drag: number;
  /** Share of speed kept on landing. 0 passes through the floor. */
  bounce: number;
  /** Stretch along each axis. */
  sx: number; sy: number; sz: number;
  yaw: number; spin: number;
  dir: Vector3 | null;
  color: number;
  /** Lets `grid` sprites turn to the camera. */
  turns: boolean;
  /** Full size from birth to death, for bolts. */
  flat: boolean;
}
const PLAIN: Mote = {
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1, life: 0.5, mode: 'spin', grow: 1, gravity: 0, drag: 0, bounce: 0,
  sx: 1, sy: 1, sz: 1, yaw: 0, spin: 0, dir: null, color: 0xffffff, turns: false, flat: false,
};
interface Slot extends Omit<Mote, 'dir' | 'color'> { age: number; floor: number; owner: Owner | null; aim: Vector3; aimed: boolean; tint: Color; lean: number }

/** Closer to the lens than this, pieces shrink away instead of filling the view. */
const LENS_NEAR = 1.6, LENS_FAR = 3.4;
const FORWARD = new Vector3(0, 0, 1);
const GRID = 0.09;
const m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), d = new Vector3(), e = new Euler();

/**
 * Many copies of one small shape: one draw call, plus one for its outline.
 * Holds simulated motes, and poses pushed with `draw` that last a single frame.
 */
export class Pool {
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private line: InstancedMesh<BufferGeometry, ShaderMaterial> | null = null;
  private slots: Slot[];
  private next = 0;
  private live = 0;
  private matrix: InstancedBufferAttribute;
  private tint: InstancedBufferAttribute;
  /** Instances written by `draw` since the last update. */
  private posed = 0;
  private posedBy: Owner[] = [];

  constructor(private parent: Object3D, readonly spec: PoolSpec) {
    const { count, finish = 'toon' } = spec;
    const shape = spec.shape();
    this.mesh = new InstancedMesh(shape, solid(finish), count);
    this.matrix = this.mesh.instanceMatrix.setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.tint = this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.mesh.castShadow = spec.shadow ?? false;
    const meshes = [this.mesh];
    if (spec.ink !== null) {
      this.line = new InstancedMesh(hullOf(shape), ink(spec.ink ?? 0x10132c, spec.weight ?? 1, finish), count);
      this.line.instanceMatrix = this.matrix;
      meshes.push(this.line);
    }
    for (const mesh of meshes) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      parent.add(mesh);
    }
    this.slots = Array.from({ length: count }, () => ({
      ...PLAIN, age: 1, floor: 0, life: 0, owner: null, aim: new Vector3(), aimed: false, tint: new Color(), lean: 0,
    }));
  }

  /** Motes alive now. */
  get size() { return this.live; }

  add(owner: Owner, o: Partial<Mote>) {
    const slot = this.slots[this.next];
    this.next = (this.next + 1) % this.slots.length;
    if (slot.owner === null) this.live++;
    const { dir, color, ...rest } = { ...PLAIN, ...o };
    Object.assign(slot, rest);
    slot.age = 0;
    slot.owner = owner;
    slot.floor = owner.floor ?? 0;
    slot.lean = 0;
    slot.aimed = dir !== null;
    if (dir) slot.aim.copy(dir);
    slot.tint.set(color);
  }

  /** Draws one more copy for the coming frame only. */
  draw(owner: Owner, matrix: Matrix4, color: Color) {
    if (this.posed >= this.spec.count) return;
    matrix.toArray(this.matrix.array, this.posed * 16);
    this.matrix.array[this.posed * 16 + 13] += owner.floor ?? 0;
    color.toArray(this.tint.array, this.posed * 3);
    this.posedBy[this.posed++] = owner;
  }

  update(dt: number, time: number, eye: Vector3) {
    let n = this.posed;
    this.posed = 0;
    if (this.live) for (const t of this.slots) {
      if (t.owner === null) continue;
      t.age += dt;
      if (t.age >= t.life) { t.owner = null; this.live--; continue; }
      if (n >= this.spec.count) continue;
      this.step(t, dt);
      if (t.age < t.life && this.pose(t, eye)) {
        m4.toArray(this.matrix.array, n * 16);
        t.tint.toArray(this.tint.array, n * 3);
        n++;
      }
    }
    const was = this.mesh.count;
    for (const mesh of this.line ? [this.mesh, this.line] : [this.mesh]) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.material.uniforms.time.value = time;
    }
    if (n || was) for (const a of [this.matrix, this.tint] as BufferAttribute[]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  private step(t: Slot, dt: number) {
    t.vy -= t.gravity * dt;
    const slow = Math.exp(-t.drag * dt);
    t.vx *= slow; t.vy *= slow; t.vz *= slow;
    t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
    t.lean += t.spin * dt;
    const rest = t.size * t.sy * 0.5;
    // Out of sight under the floor.
    if (!t.bounce && t.y < -rest) t.age = t.life;
    if (t.bounce > 0 && t.y < rest) {
      t.y = rest;
      t.vy = Math.abs(t.vy) * t.bounce;
      t.vx *= 0.8; t.vz *= 0.8;
    }
  }

  private pose(t: Slot, eye: Vector3) {
    const age = t.age / t.life;
    let size = t.size * (1 + (t.grow - 1) * (1 - (1 - age) ** 2));
    if (!t.flat) size *= Math.min(1, 0.35 + age * 8) * (age > 0.62 ? Math.max(0, 1 - ((age - 0.62) / 0.38) ** 2) : 1);
    const up = eye.y - t.floor;
    const lens = Math.hypot(t.x - eye.x, t.y - up, t.z - eye.z);
    size *= Math.min(1, Math.max(0, (lens - LENS_NEAR) / (LENS_FAR - LENS_NEAR)));
    if (size < 0.004) return false;
    p.set(t.x, t.y, t.z);
    const facing = Math.atan2(eye.x - t.x, eye.z - t.z);
    if (t.mode === 'along') q.setFromUnitVectors(FORWARD, t.aimed ? d.copy(t.aim).normalize() : d.set(t.vx, t.vy, t.vz).normalize());
    else if (t.mode === 'up') q.setFromEuler(e.set(0.16 * Math.sin(t.lean * 1.3), t.yaw, 0.3 * Math.sin(t.lean), 'YXZ'));
    else if (t.mode === 'face') q.setFromEuler(e.set(-Math.asin(Math.min(1, Math.max(-1, (up - t.y) / Math.max(.1, lens)))), facing + t.yaw, t.lean, 'YXZ'));
    else if (t.mode === 'grid') {
      // Position and size move in steps, like sprites on an old display.
      p.set(Math.round(t.x / GRID) * GRID, Math.round(t.y / GRID) * GRID, Math.round(t.z / GRID) * GRID);
      size = Math.max(1, Math.round(size / GRID * 2)) * GRID / 2;
      q.setFromEuler(e.set(0, t.yaw + (t.turns ? facing : 0), 0, 'YXZ'));
    } else q.setFromEuler(e.set(t.lean, t.yaw, t.lean * 0.7, 'YXZ'));
    // Bolts are measured in metres along their length, so only their thickness fades.
    p.y += t.floor;
    m4.compose(p, q, s.set(t.sx * size, t.sy * size, t.flat && t.aimed ? t.sz : t.sz * size));
    return true;
  }

  /** Removes one owner's motes, or everyone's. */
  clear(owner?: Owner) {
    for (const t of this.slots) if (t.owner !== null && (!owner || t.owner === owner)) { t.owner = null; this.live--; }
    // Poses already queued for the coming frame go too.
    let kept = 0;
    for (let i = 0; i < this.posed; i++) {
      if (!owner || this.posedBy[i] === owner) continue;
      this.matrix.array.copyWithin(kept * 16, i * 16, i * 16 + 16);
      this.tint.array.copyWithin(kept * 3, i * 3, i * 3 + 3);
      this.posedBy[kept++] = this.posedBy[i];
    }
    this.posed = kept;
    if (!owner) {
      for (const mesh of [this.mesh, this.line]) if (mesh) { mesh.count = 0; mesh.visible = false; }
    }
  }

  /** Frees the buffers and shaders. The shapes themselves are shared and stay. */
  dispose() {
    this.clear();
    for (const mesh of [this.mesh, this.line]) if (mesh) {
      this.parent.remove(mesh);
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}
