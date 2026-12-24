import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshBasicMaterial, NormalBlending, Points,
  Scene, ShaderMaterial, type Texture,
} from 'three';
import { forwardSpeed, sideSpeed, type KartEvents, type KartInput, type KartState } from '../shared/kart';
import type { ArenaMap } from '../shared/map';
import { floorAt, slopeAt } from '../shared/relief';
import { KartView } from './kartView';

/** Fixed-size particle pool. Nothing is allocated while driving. */
class Particles {
  private geo = new BufferGeometry();
  private pos: Float32Array;
  private vel: Float32Array;
  private look: Float32Array;
  private tint: Float32Array;
  private life: Float32Array;
  private span: Float32Array;
  private size: Float32Array;
  private ground: Float32Array;
  private next = 0;
  private alive = 0;
  private material: ShaderMaterial;

  constructor(scene: Scene, private count: number, private o: { map: Texture; grow: number; gravity: number; drag: number; alpha: number; additive: boolean }) {
    this.pos = new Float32Array(count * 3).fill(-999);
    this.vel = new Float32Array(count * 3);
    this.look = new Float32Array(count * 2);
    this.tint = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.span = new Float32Array(count).fill(1);
    this.size = new Float32Array(count);
    this.ground = new Float32Array(count);
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('look', new BufferAttribute(this.look, 2).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('tint', new BufferAttribute(this.tint, 3).setUsage(DynamicDrawUsage));
    this.material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: o.additive ? AdditiveBlending : NormalBlending,
      uniforms: { map: { value: o.map }, scale: { value: 600 } },
      vertexShader: `attribute vec2 look; attribute vec3 tint; uniform float scale; varying float a; varying vec3 c;
        void main(){ a = look.y; c = tint; vec4 p = modelViewMatrix * vec4(position, 1.);
        gl_PointSize = min(look.x * scale / max(.1, -p.z), 220.); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform sampler2D map; varying float a; varying vec3 c;
        void main(){ gl_FragColor = vec4(c, texture2D(map, gl_PointCoord).a * a);
        #include <colorspace_fragment>
        }`,
    });
    const points = new Points(this.geo, this.material);
    points.frustumCulled = false;
    scene.add(points);
  }

  resize(pixelHeight: number) {
    this.material.uniforms.scale.value = pixelHeight * 0.8;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, color: Color, ground = 0) {
    const i = this.next;
    this.next = (i + 1) % this.count;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    color.toArray(this.tint, i * 3);
    this.life[i] = this.span[i] = life;
    this.size[i] = size;
    this.ground[i] = ground;
    this.alive = Math.max(this.alive, life);
  }

  update(dt: number) {
    if (this.alive <= 0) return;
    this.alive -= dt;
    const slow = Math.exp(-this.o.drag * dt);
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const t = Math.max(0, this.life[i] / this.span[i]);
      const j = i * 3;
      this.vel[j + 1] -= this.o.gravity * dt;
      for (let a = 0; a < 3; a++) {
        this.vel[j + a] *= slow;
        this.pos[j + a] += this.vel[j + a] * dt;
      }
      const low = this.ground[i] + 0.03;
      if (this.pos[j + 1] < low) {
        this.pos[j + 1] = low;
        this.vel[j + 1] *= -0.4;
      }
      this.look[i * 2] = this.size[i] * (1 + this.o.grow * (1 - t));
      this.look[i * 2 + 1] = this.o.alpha * t;
    }
    for (const a of Object.values(this.geo.attributes)) (a as BufferAttribute).needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.look.fill(0);
    this.alive = 0;
    this.geo.getAttribute('look').needsUpdate = true;
  }
}

/** Ring buffer of tyre-mark quads; the oldest are overwritten. */
class Skids {
  private static readonly MAX = 700;
  private pos = new Float32Array(Skids.MAX * 12);
  private col = new Float32Array(Skids.MAX * 16);
  private geo = new BufferGeometry();
  private next = 0;
  private last = KartView.REAR.map(() => ({ on: false, x: 0, y: 0, z: 0, lx: 0, lz: 0, rx: 0, rz: 0, a: 0 }));

  constructor(scene: Scene) {
    const index: number[] = [];
    for (let i = 0; i < Skids.MAX; i++) {
      const v = i * 4;
      index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 4).setUsage(DynamicDrawUsage));
    this.geo.setIndex(index);
    const mesh = new Mesh(this.geo, new MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    mesh.frustumCulled = false;
    mesh.position.y = 0.022;
    scene.add(mesh);
  }

  mark(wheel: number, x: number, y: number, z: number, strength: number) {
    const l = this.last[wheel];
    if (strength <= 0) {
      l.on = false;
      return;
    }
    if (l.on) {
      const dx = x - l.x;
      const dz = z - l.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.22) return;
      const w = 0.14 / d;
      const [ax, az, bx, bz] = [x + dz * w, z - dx * w, x - dz * w, z + dx * w];
      if (l.a > 0) {
        const i = this.next;
        this.next = (i + 1) % Skids.MAX;
        this.pos.set([l.lx, l.y, l.lz, l.rx, l.y, l.rz, ax, y, az, bx, y, bz], i * 12);
        for (let v = 0; v < 4; v++) this.col.set([0.05, 0.055, 0.07, v < 2 ? l.a : strength], (i * 4 + v) * 4);
        for (const [name, n] of [['position', 12], ['color', 16]] as const) {
          const attr = this.geo.getAttribute(name) as BufferAttribute;
          attr.addUpdateRange(i * n, n);
          attr.needsUpdate = true;
        }
      }
      Object.assign(l, { x, y, z, lx: ax, lz: az, rx: bx, rz: bz, a: strength });
    } else Object.assign(l, { on: true, x, y, z, a: 0 });
  }

  lift() {
    for (const l of this.last) l.on = false;
  }
}

const SMOKE = new Color(0xe9e6df);
const SPARK = new Color(0xffc45a);
const DUST = new Color(0xd8cfc0);
const spread = (n: number) => (Math.random() - 0.5) * 2 * n;

export class Effects {
  private smoke: Particles;
  private sparks: Particles;
  private skids: Skids;
  private map: Pick<ArenaMap, 'relief'> = {};

  constructor(scene: Scene, disc: Texture) {
    this.skids = new Skids(scene);
    this.smoke = new Particles(scene, 140, { map: disc, grow: 2.4, gravity: -0.8, drag: 1.8, alpha: 0.34, additive: false });
    this.sparks = new Particles(scene, 90, { map: disc, grow: -0.5, gravity: 14, drag: 0.6, alpha: 1, additive: true });
  }

  /** Marks and smoke lie on this map's ground from now on. */
  use(map: ArenaMap) {
    this.map = map;
  }

  resize(pixelHeight: number) {
    this.smoke.resize(pixelHeight);
    this.sparks.resize(pixelHeight);
  }

  /** Called once per simulation tick, so effect density does not depend on frame rate. */
  tick(k: KartState, input: KartInput, ev: KartEvents, tick: number) {
    const fwd = forwardSpeed(k);
    const slide = Math.abs(sideSpeed(k));
    const braking = input.brake && fwd > 7;
    const launching = input.throttle && fwd >= 0 && fwd < 5 && Math.hypot(k.vx, k.vz) > 0.1;
    const strength = Math.min(0.62, Math.max(0, slide - 3.6) * 0.12 + (braking ? 0.4 : 0) + (launching ? 0.35 : 0));
    const slope = slopeAt(this.map, k.x, k.y, k.z);
    KartView.REAR.forEach((w, i) => {
      // No tyre touches anything in the air.
      if (k.air) return this.skids.mark(i, 0, 0, 0, 0);
      const x = k.x + w.x * Math.cos(k.yaw) + w.z * Math.sin(k.yaw);
      const z = k.z - w.x * Math.sin(k.yaw) + w.z * Math.cos(k.yaw);
      const y = k.y + slope * (x - k.x);
      this.skids.mark(i, x, y, z, strength);
      if (strength > 0.12 && (tick + i) % 3 === 0) {
        this.smoke.emit(x, y + 0.18, z, k.vx * 0.22 + spread(0.7), 0.5 + Math.random() * 0.6, k.vz * 0.22 + spread(0.7), 0.5 + strength * 0.5, 0.45 + Math.random() * 0.35, SMOKE, y);
      }
    });

    const floor = floorAt(this.map, k.x, k.y, k.z);
    const hard = ev.impact > 4;
    const n = hard ? Math.min(16, Math.round(ev.impact)) : ev.impact > 0 && ev.scrape > 9 && tick % 3 === 0 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      this.sparks.emit(ev.px, k.y + 0.35 + Math.random() * 0.35, ev.pz,
        ev.nx * (1.5 + Math.random() * 3) + k.vx * 0.45 + spread(1.8), 1.5 + Math.random() * 3,
        ev.nz * (1.5 + Math.random() * 3) + k.vz * 0.45 + spread(1.8), 0.13, 0.25 + Math.random() * 0.3, SPARK, floor);
    }
    if (hard) for (let i = 0; i < 5; i++) {
      this.smoke.emit(ev.px, k.y + 0.4, ev.pz, ev.nx * 2 + spread(1.4), 0.8 + Math.random(), ev.nz * 2 + spread(1.4), 0.7, 0.6, DUST, floor);
    }
  }

  frame(dt: number) {
    this.smoke.update(dt);
    this.sparks.update(dt);
  }

  clear() {
    this.smoke.clear();
    this.sparks.clear();
    this.skids.lift();
  }
}
