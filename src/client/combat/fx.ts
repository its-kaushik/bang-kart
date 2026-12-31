import {
  BoxGeometry, BufferAttribute, Color, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, PlaneGeometry, Quaternion, RingGeometry, Object3D, ShaderMaterial, UniformsLib, UniformsUtils, Vector3,
} from 'three';

import { layFlat } from '../geometry';

/** Matches the sun in arenaView, so smoke is lit from the same side as everything else. */
const SUN = new Vector3(-48, 72, 40).normalize();

const spread = (n: number) => (Math.random() - 0.5) * 2 * n;

/** Lit and shaded colour for each quarter of a puff's life. Hard steps, like drawn animation frames. */
type Palette = readonly (readonly [Color, Color])[];
const palette = (...pairs: [number, number][]): Palette => pairs.map(([a, b]) => [new Color(a), new Color(b)] as const);
export const PALETTE = {
  fire: palette([0xffffff, 0xffe45c], [0xffe14a, 0xff9320], [0xff9a26, 0xe8401c], [0x737893, 0x454a66]),
  flame: palette([0xfffbe0, 0xffe04a], [0xffd63a, 0xff9a1f], [0xff8f1f, 0xf0441a], [0xe0391c, 0x9c2230]),
  smoke: palette([0xfffaf0, 0xc3cbe0], [0xf2eef0, 0xb0b8d2], [0xdcdce8, 0x9aa2c0], [0xc9cbdc, 0x8d95b4]),
  trail: palette([0xffd257, 0xff7a24], [0xfffaf0, 0xc3cbe0], [0xf0eef2, 0xaeb6d0], [0xd8dae6, 0x99a1be]),
  soot: palette([0x7a809c, 0x474c68], [0x6d7390, 0x40455f], [0x626884, 0x3a3f58], [0x585e78, 0x343950]),
  magic: palette([0xffffff, 0xffe45c], [0xffe45c, 0xffa62b], [0xb98cff, 0x7a48e0], [0x8a5af0, 0x4b2ba8]),
  spark: palette([0xffffff, 0xbdf6ff], [0xbdf6ff, 0x4fd6ff], [0x6fe0ff, 0x2f9df0], [0x4fb8ff, 0x2a6fd8]),
} as const;

const PUFFS = 320;

/**
 * Every cloud, flame and smoke trail. One pool and one draw call.
 * Puffs are solid two-tone balls that break up as they shrink, so they need no sorting or blending.
 */
class Puffs {
  private mesh: InstancedMesh;
  private pos = new Float32Array(PUFFS * 3);
  private vel = new Float32Array(PUFFS * 3);
  private life = new Float32Array(PUFFS);
  private span = new Float32Array(PUFFS);
  private from = new Float32Array(PUFFS);
  private to = new Float32Array(PUFFS);
  private lift = new Float32Array(PUFFS);
  private drag = new Float32Array(PUFFS);
  private look: Palette[] = new Array(PUFFS).fill(PALETTE.smoke);
  /** Height of the ground each one started over. */
  private ground = new Float32Array(PUFFS);
  /** The ground under a point. Set by whoever knows the map. */
  floor: (x: number, y: number, z: number) => number = () => 0;
  private next = 0;
  private lit = new InstancedBufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(DynamicDrawUsage);
  private dark = new InstancedBufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(DynamicDrawUsage);
  /** x: how far dissolved, y: a fixed random number per puff. */
  private melt = new InstancedBufferAttribute(new Float32Array(PUFFS * 2), 2).setUsage(DynamicDrawUsage);

  constructor(scene: Object3D) {
    const g = new IcosahedronGeometry(1, 3);
    g.setAttribute('lit', this.lit);
    g.setAttribute('dark', this.dark);
    g.setAttribute('melt', this.melt);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      fog: true,
      uniforms: { ...UniformsUtils.clone(UniformsLib.fog), sun: { value: SUN } },
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        attribute vec3 lit; attribute vec3 dark; attribute vec2 melt;
        uniform vec3 sun;
        varying vec3 vLit; varying vec3 vDark; varying vec3 vLocal; varying vec2 vMelt; varying float vSun; varying float vFacing;
        void main() {
          float s = melt.y * 40.;
          float lump = 1. + .16 * sin(position.x * 4.3 + s) * sin(position.y * 4.7 + s * 1.7) + .1 * sin(position.z * 6.1 + s * .6);
          vec3 n = normalize(mat3(instanceMatrix) * normal);
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position * lump, 1.);
          vLit = lit; vDark = dark; vLocal = position; vMelt = melt;
          vSun = dot(n, sun);
          vFacing = dot(normalize(normalMatrix * n), normalize(-mvPosition.xyz));
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        varying vec3 vLit; varying vec3 vDark; varying vec3 vLocal; varying vec2 vMelt; varying float vSun; varying float vFacing;
        void main() {
          vec3 p = vLocal * 3.4 + vMelt.y * 30.;
          float holes = .5 + .5 * sin(p.x + sin(p.z * 1.3)) * sin(p.y + sin(p.x * .9)) * cos(p.z * .8);
          if (holes < vMelt.x) discard;
          vec3 c = vSun > .12 ? vLit : vDark;
          if (vFacing < .3) c = vDark * .72;
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }), PUFFS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  add(look: Palette, x: number, y: number, z: number, vx: number, vy: number, vz: number, from: number, to: number, life: number, lift = 0, drag = 2) {
    const i = this.next;
    this.next = (i + 1) % PUFFS;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = this.span[i] = life;
    this.from[i] = from;
    this.to[i] = to;
    this.lift[i] = lift;
    this.drag[i] = drag;
    this.look[i] = look;
    this.ground[i] = this.floor(x, y, z);
  }

  update(dt: number) {
    const m = this.mesh.instanceMatrix.array as Float32Array;
    let n = 0;
    for (let i = 0; i < PUFFS; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) continue;
      const age = 1 - this.life[i] / this.span[i];
      const slow = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3 + 1] += this.lift[i] * dt;
      for (let a = i * 3; a < i * 3 + 3; a++) {
        this.vel[a] *= slow;
        this.pos[a] += this.vel[a] * dt;
      }
      // Bursts to size quickly, then settles.
      let size = this.from[i] + (this.to[i] - this.from[i]) * (1 - (1 - age) ** 3);
      // Then shrinks away as a round ball, with only a few bites taken out of it.
      if (age > 0.6) size *= 1 - ((age - 0.6) / 0.4) ** 2 * 0.85;
      const low = this.ground[i] + size * 0.4;
      if (this.pos[i * 3 + 1] < low) this.pos[i * 3 + 1] = low;
      m.fill(0, n * 16, n * 16 + 16);
      m[n * 16] = m[n * 16 + 5] = m[n * 16 + 10] = size;
      m[n * 16 + 12] = this.pos[i * 3];
      m[n * 16 + 13] = this.pos[i * 3 + 1];
      m[n * 16 + 14] = this.pos[i * 3 + 2];
      m[n * 16 + 15] = 1;
      const [lit, dark] = this.look[i][Math.min(3, Math.floor(age * 4))];
      lit.toArray(this.lit.array, n * 3);
      dark.toArray(this.dark.array, n * 3);
      this.melt.array[n * 2] = Math.max(0, (age - 0.55) / 0.45) * 0.42;
      this.melt.array[n * 2 + 1] = i / PUFFS;
      n++;
    }
    const was = this.mesh.count;
    this.mesh.count = n;
    if (n || was) upload(n, this.mesh.instanceMatrix, this.lit, this.dark, this.melt);
  }

  clear() {
    this.life.fill(0);
    this.mesh.count = 0;
  }
}

/** Sends only the live part of each buffer to the GPU. */
function upload(count: number, ...attributes: BufferAttribute[]) {
  for (const a of attributes) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, count * a.itemSize);
    a.needsUpdate = true;
  }
}

const STREAKS = 180;
const forward = new Vector3(0, 0, 1);

/** Tracers, sparks and speed lines: stretched flat-coloured slivers in one draw call. */
class Streaks {
  private mesh: InstancedMesh;
  private pos = new Float32Array(STREAKS * 3);
  private vel = new Float32Array(STREAKS * 3);
  private life = new Float32Array(STREAKS);
  private span = new Float32Array(STREAKS);
  private size = new Float32Array(STREAKS * 2);
  private fall = new Float32Array(STREAKS);
  private tint = new Float32Array(STREAKS * 3);
  private next = 0;
  private m = new Matrix4();
  private q = new Quaternion();
  private p = new Vector3();
  private s = new Vector3();
  private d = new Vector3();

  constructor(scene: Object3D) {
    // Origin at the tip, so a tracer never pokes through what it hits.
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0, -0.5), new MeshBasicMaterial({ toneMapped: false }), STREAKS);
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(STREAKS * 3), 3).setUsage(DynamicDrawUsage);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  add(color: Color, x: number, y: number, z: number, vx: number, vy: number, vz: number, length: number, width: number, life: number, fall = 0) {
    const i = this.next;
    this.next = (i + 1) % STREAKS;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = this.span[i] = life;
    this.size[i * 2] = length;
    this.size[i * 2 + 1] = width;
    this.fall[i] = fall;
    color.toArray(this.tint, i * 3);
  }

  update(dt: number) {
    const colors = this.mesh.instanceColor!;
    let n = 0;
    for (let i = 0; i < STREAKS; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.vel[j + 1] -= this.fall[i] * dt;
      for (let a = j; a < j + 3; a++) this.pos[a] += this.vel[a] * dt;
      const t = this.life[i] / this.span[i];
      this.d.set(this.vel[j], this.vel[j + 1], this.vel[j + 2]).normalize();
      this.q.setFromUnitVectors(forward, this.d);
      // Tracers (no gravity) keep their width; sparks thin out as they die.
      const w = this.size[i * 2 + 1] * (this.fall[i] ? t : 1);
      this.m.compose(this.p.fromArray(this.pos, j), this.q, this.s.set(w, w, this.size[i * 2] * (this.fall[i] ? 0.4 + 0.6 * t : 1)));
      this.m.toArray(this.mesh.instanceMatrix.array, n * 16);
      for (let a = 0; a < 3; a++) colors.array[n * 3 + a] = this.tint[j + a];
      n++;
    }
    const was = this.mesh.count;
    this.mesh.count = n;
    if (n || was) upload(n, this.mesh.instanceMatrix, colors);
  }

  clear() {
    this.life.fill(0);
    this.mesh.count = 0;
  }
}

interface Card { mesh: Mesh; material: ShaderMaterial; life: number; span: number; size: number }

/** A small fixed set of shader cards, reused oldest first. */
class Cards {
  private cards: Card[] = [];
  private next = 0;

  constructor(scene: Object3D, count: number, make: () => Mesh<PlaneGeometry | RingGeometry, ShaderMaterial>) {
    for (let i = 0; i < count; i++) {
      const mesh = make();
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.cards.push({ mesh, material: mesh.material, life: 0, span: 1, size: 1 });
    }
  }

  show(x: number, y: number, z: number, size: number, life: number, inner: number, outer: number, slope = 0) {
    const c = this.cards[this.next];
    this.next = (this.next + 1) % this.cards.length;
    c.mesh.position.set(x, y, z);
    layFlat(c.mesh, 0, slope);
    c.mesh.visible = true;
    c.life = c.span = life;
    c.size = size;
    c.material.uniforms.inner.value.setHex(inner);
    c.material.uniforms.outer.value.setHex(outer);
    c.material.uniforms.spin.value = Math.random() * 6.28;
    c.material.uniforms.age.value = 0;
    c.mesh.scale.setScalar(size);
  }

  update(dt: number) {
    for (const c of this.cards) {
      if (!c.mesh.visible) continue;
      c.life -= dt;
      if (c.life <= 0) c.mesh.visible = false;
      else c.material.uniforms.age.value = 1 - c.life / c.span;
    }
  }

  clear() {
    for (const c of this.cards) c.mesh.visible = false;
  }
}

const cardUniforms = () => ({ inner: { value: new Color() }, outer: { value: new Color() }, spin: { value: 0 }, age: { value: 0 } });

/** One quad for every card of a kind. */
const upright = new PlaneGeometry(2, 2);
const flat = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** Spiky comic-book impact star that always faces the camera. */
const star = () => new Mesh(upright, new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: cardUniforms(),
  vertexShader: /* glsl */ `
    varying vec2 p;
    void main() {
      p = position.xy;
      float size = length(modelMatrix[0].xyz);
      vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
      // Nudge toward the camera so the kart or wall it hit does not cut it in half.
      c.xyz *= max(.5, 1. - size * .6 / max(.1, -c.z));
      gl_Position = projectionMatrix * (c + vec4(position.xy * size, 0., 0.));
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 p; uniform vec3 inner; uniform vec3 outer; uniform float spin; uniform float age;
    void main() {
      float a = atan(p.y, p.x) + spin;
      // Straight-sided points, alternating long and short.
      float turn = a * 10. / 6.2831853;
      float point = abs(fract(turn) - .5) * 2.;
      float reach = mod(floor(turn + .5), 2.) < 1. ? 1. : .68;
      float edge = mix(.3, reach, point * point) * min(1., .6 + age * 3.);
      float r = length(p);
      // It opens from the middle as it dies, leaving only the points.
      if (r > edge || r < (age - .5) * 1.3) discard;
      gl_FragColor = vec4(r < edge * .66 ? inner : outer, 1.);
      #include <colorspace_fragment>
    }`,
}));

/** Flat shock ring that races outward along the floor. */
const ring = () => new Mesh(flat, new ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: cardUniforms(),
  vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */ `
    varying vec2 p; uniform vec3 inner; uniform vec3 outer; uniform float spin; uniform float age;
    void main() {
      float r = length(p);
      float front = 1. - pow(1. - age, 3.);
      float wobble = .03 * sin(atan(p.y, p.x) * 9. + spin);
      float width = .3 * (1. - age);
      if (r > front + wobble || r < front - width + wobble) discard;
      gl_FragColor = vec4(r > front - width * .45 + wobble ? inner : outer, .9);
      #include <colorspace_fragment>
    }`,
}));

const C = {
  white: new Color(0xffffff), yellow: new Color(0xffe14a), orange: new Color(0xff8a24),
  cyan: new Color(0x7fe9ff), violet: new Color(0xa678ff), tracer: new Color(0xfff2a0),
};

/** All transient combat effects. Fixed pools, so heavy fire never allocates or slows down over time. */
export class CombatFx {
  readonly puffs: Puffs;
  readonly streaks: Streaks;
  private stars: Cards;
  private rings: Cards;
  /** Rise per metre towards +x of the ground under a point. Set by whoever knows the map. */
  slope: (x: number, y: number, z: number) => number = () => 0;

  constructor(scene: Object3D) {
    this.puffs = new Puffs(scene);
    this.streaks = new Streaks(scene);
    this.stars = new Cards(scene, 14, star);
    this.rings = new Cards(scene, 8, ring);
  }

  /** `thin` keeps the flash, ring and sparks but leaves out what would hide the view of a driver in the middle of it who is still going. */
  explosion(x: number, y: number, z: number, radius: number, thin = false) {
    const s = radius / 4;
    this.stars.show(x, y + 0.5, z, (thin ? 1.6 : 3.3) * s, 0.16, 0xffffff, 0xffe14a);
    this.rings.show(x, this.puffs.floor(x, y, z) + 0.05, z, radius, 0.38, 0xffffff, 0xffb03a, this.slope(x, y, z));
    for (let i = 0; i < (thin ? 7 : 11); i++) {
      const a = (i / (thin ? 7 : 11)) * 6.28 + spread(0.3);
      const v = (4 + Math.random() * 3) * s;
      this.puffs.add(PALETTE.fire, x + Math.cos(a) * 0.4 * s, y + 0.3, z + Math.sin(a) * 0.4 * s,
        Math.cos(a) * v, 1.5 + Math.random() * 4, Math.sin(a) * v, 0.35 * s, (0.75 + Math.random() * 0.45) * s * (thin ? 0.4 : 1), (0.5 + Math.random() * 0.25) * (thin ? 0.6 : 1), 1.5, 4);
    }
    if (!thin) this.puffs.add(PALETTE.fire, x, y + 0.6, z, 0, 3, 0, 0.6 * s, 1.5 * s, 0.5, 2, 3);
    for (let i = 0; i < (thin ? 0 : 6); i++) {
      this.puffs.add(PALETTE.smoke, x + spread(0.8 * s), y + 0.8, z + spread(0.8 * s), spread(2), 2.5 + Math.random() * 2, spread(2),
        0.3 * s, (0.7 + Math.random() * 0.4) * s, 0.8 + Math.random() * 0.35, 1.2, 2.2);
    }
    this.sparks(x, y + 0.3, z, 14, 11 * s, C.yellow, C.orange);
  }

  sparks(x: number, y: number, z: number, count: number, speed: number, a: Color = C.yellow, b: Color = C.white) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 6.28;
      const v = speed * (0.5 + Math.random() * 0.7);
      this.streaks.add(i % 2 ? a : b, x, y, z, Math.cos(angle) * v, speed * (0.25 + Math.random() * 0.6), Math.sin(angle) * v,
        0.35 + speed * 0.05, 0.075, 0.22 + Math.random() * 0.2, 20);
    }
  }

  impact(x: number, y: number, z: number, size = 0.6, outer = 0xffe14a) {
    this.stars.show(x, y, z, size, 0.1, 0xffffff, outer);
  }

  muzzle(x: number, y: number, z: number, size: number) {
    this.stars.show(x, y, z, size, 0.055, 0xffffff, 0xffc02e);
  }

  ring(x: number, y: number, z: number, radius: number, inner: number, outer: number, life = 0.35) {
    this.rings.show(x, y + 0.05, z, radius, life, inner, outer, this.slope(x, y, z));
  }

  tracer(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
    const [dx, dy, dz] = [tx - x, ty - y, tz - z];
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.5) return;
    const speed = 170;
    const length = Math.min(3.4, d * 0.8);
    const k = speed / d;
    // Start with its tail at the muzzle and stop with its tip at the target.
    const lead = length / d;
    this.streaks.add(C.tracer, x + dx * lead, y + dy * lead, z + dz * lead, dx * k, dy * k, dz * k, length, 0.075, Math.max(0.018, (d - length) / speed));
  }

  collect(x: number, y: number, z: number) {
    this.stars.show(x, y + 1.2, z, 1.9, 0.16, 0xffffff, 0xffe14a);
    this.rings.show(x, y + 0.05, z, 2.8, 0.4, 0xffe14a, 0xa678ff, this.slope(x, y, z));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28;
      this.puffs.add(PALETTE.magic, x, y + 1.1, z, Math.cos(a) * 6, 1.5 + Math.random() * 2, Math.sin(a) * 6, 0.08, 0.15, 0.42, 1, 4);
    }
    this.sparks(x, y + 1.1, z, 12, 8, C.yellow, C.violet);
  }

  shieldHit(x: number, y: number, z: number) {
    this.stars.show(x, y, z, 0.9, 0.12, 0xffffff, 0x62dcff);
    this.sparks(x, y, z, 6, 6, C.cyan, C.white);
  }

  update(dt: number) {
    this.puffs.update(dt);
    this.streaks.update(dt);
    this.stars.update(dt);
    this.rings.update(dt);
  }

  clear() {
    for (const p of [this.puffs, this.streaks, this.stars, this.rings]) p.clear();
  }
}
