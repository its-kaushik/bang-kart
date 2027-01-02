import { CylinderGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type BufferGeometry, type Object3D } from 'three';
import { layFlat } from '../geometry';

const pipe = new CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, .5, 0);
/** A beam of light, standing on its own y = 0 and one metre wide each way. */
const beam = (parent: Object3D, order: number) => {
  const mesh = new Mesh(pipe, new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2,
    uniforms: { time: { value: 0 }, tall: { value: 1 }, alpha: { value: 1 }, clear: { value: 0 }, fall: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 p; varying vec3 n; varying vec3 e; varying float deep;
      void main() {
        p = vec2(atan(position.x, position.z) / 6.2831853 + .5, position.y);
        vec4 c = modelViewMatrix * vec4(position, 1.);
        n = normalize(mat3(viewMatrix) * vec3(position.x, 0., position.z)); e = normalize(-c.xyz); deep = -c.z;
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 p; varying vec3 n; varying vec3 e; varying float deep;
      uniform float time; uniform float tall; uniform float alpha; uniform float clear; uniform float fall;
      float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      void main() {
        float s = p.y * tall, rim = 1. - abs(dot(normalize(n), normalize(e)));
        // Strokes that race up it, or down it once it is falling in.
        float id = floor(p.x * 30.), run = fract(s * .07 * (.7 + hash(id)) - time * (1.5 + 1.6 * hash(id + 9.)) * (1. - 2. * fall) + hash(id + 3.));
        bool stroke = run < .42 && abs(fract(p.x * 30.) - .5) < .3 * (1. - run) && hash(id + 5.) > .3;
        vec3 gold = mix(vec3(1., .43, .005), vec3(.3, .16, .8), fall), pale = mix(vec3(1., .66, .06), vec3(.62, .5, 1.), fall);
        // Seen through from outside. From inside, which is where the caster's own camera is, it is much thinner.
        vec3 c = gold; float a = .46 * (1. - .7 * clear);
        if (rim > .42) { c = pale; a = .6 - .34 * clear; }
        if (rim > .78) { c = vec3(1., .93, .6); a = .92 - .45 * clear; }
        if (stroke) { c = rim > .42 ? vec3(1.) : vec3(1., .9, .5); a = .95 - .45 * clear; }
        // It fades towards the sky, and right in front of the lens.
        a *= alpha * (1. - smoothstep(.35, 1., p.y) * (1. - fall)) * smoothstep(3., 6.5, deep);
        if (a < .012) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  parent.add(mesh);
  return mesh;
};

/** The big one, for the cast and for its collapse. It is gone in under a second, so that nobody has to fight blind. */
export class Beam {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  fighter = -1;
  age = 9;
  private fall = false;
  static readonly LIFE = { rise: .85, fall: .55 };
  constructor(parent: Object3D) { this.mesh = beam(parent, 4); }
  open(x: number, y: number, z: number, mine: boolean, fall: boolean) {
    const u = this.mesh.material.uniforms;
    this.age = 0; this.fall = fall;
    u.clear.value = Number(mine); u.fall.value = Number(fall);
    this.mesh.position.set(x, y, z);
    this.mesh.visible = true;
  }
  /** `roof` is the underside of whatever is above, where it stops. */
  update(dt: number, time: number, k: { x: number; y: number; z: number } | null, roof: number) {
    const { mesh } = this;
    if (!mesh.visible) return;
    const t = (this.age += dt) / (this.fall ? Beam.LIFE.fall : Beam.LIFE.rise), u = mesh.material.uniforms;
    if (t >= 1) { this.hide(); return; }
    if (k && !this.fall) mesh.position.set(k.x, Math.min(mesh.position.y, k.y), k.z);
    const full = Math.min(46, roof - mesh.position.y), tall = this.fall ? full * (1 - t) ** 2 : full;
    // Slams open, then is squeezed.
    const wide = this.fall ? 2.6 * (1 - .75 * t) : 4 * (t < .1 ? .3 + 7.6 * t : 1.06 - .8 * ((t - .1) / .9));
    mesh.scale.set(wide, Math.max(.05, tall), wide);
    u.tall.value = tall; u.time.value = time % 100; u.alpha.value = this.fall ? 1 - t * .5 : t < .14 ? 1 : (1 - (t - .14) / .86) ** 1.5;
  }
  hide() { this.mesh.visible = false; this.fighter = -1; this.age = 9; }
}

/** A thread of light over the caster, so that rivals know whom to shoot. */
export class Beacon {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor(parent: Object3D) { this.mesh = beam(parent, 3); }
  show(x: number, y: number, z: number, roof: number, time: number, alpha: number) {
    const u = this.mesh.material.uniforms, tall = Math.max(.05, Math.min(13, roof - y));
    this.mesh.position.set(x, y, z);
    this.mesh.scale.set(.3, tall, .3);
    u.tall.value = tall; u.time.value = time % 100; u.alpha.value = alpha; u.clear.value = u.fall.value = 0;
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
}

const MOST = 16;
/** The light round every kart that is held up. Rims only, so that the kart and its colours stay clear. One draw call for all. */
export class Auras {
  private mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private state = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
  private n = 0;
  constructor(parent: Object3D) {
    const g = new SphereGeometry(1, 24, 16);
    g.setAttribute('state', this.state);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 state; varying vec3 s; varying vec3 q; varying vec3 n; varying vec3 e;
        void main() {
          s = state; q = position;
          vec4 c = modelViewMatrix * instanceMatrix * vec4(position, 1.);
          n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); e = normalize(-c.xyz);
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 s; varying vec3 q; varying vec3 n; varying vec3 e; uniform float time;
        void main() {
          // s: how strong, whether this is the caster, and an offset so that no two move together.
          float rim = 1. - abs(dot(normalize(n), normalize(e))), w = atan(q.x, q.z) / 6.2831853;
          float lick = fract(q.y * .8 - time * .7 + s.z + .12 * sin(w * 25.));
          vec3 c = mix(vec3(1., .4, .005), vec3(1., .6, .03), step(.8, rim)); float a = step(.6, rim) * .26 + step(.8, rim) * .42;
          if (lick < .09 && rim > .35 && fract(w * 9. + s.z) > .45) { c = vec3(1., .8, .25); a = .7; }
          if (s.y > .5 && rim > .88) { c = vec3(1., .95, .7); a = .95; }
          a *= s.x; if (a < .015) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }), MOST);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, yaw: number, strong: number, caster: boolean, phase: number) {
    if (this.n >= MOST) return;
    m4.compose(at.set(x, y + .75, z), q.setFromAxisAngle(UP, yaw), size.set(1.35, 1.2, 1.7)).toArray(this.mesh.instanceMatrix.array, this.n * 16);
    this.state.setXYZ(this.n++, strong, Number(caster), phase);
  }
  end(time: number) {
    const { mesh } = this;
    mesh.count = this.n; mesh.visible = this.n > 0;
    mesh.material.uniforms.time.value = time % 100;
    if (this.n) mesh.instanceMatrix.needsUpdate = this.state.needsUpdate = true;
  }
  get count() { return this.n; }
}
const m4 = new Matrix4(), q = new Quaternion(), at = new Vector3(), size = new Vector3(), UP = new Vector3(0, 1, 0), dir = new Vector3();

const cone = new CylinderGeometry(.12, 1, 1, 20, 1, true).translate(0, .5, 0);
/** What a diving kart drags down behind it. */
export class Comet {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  use = -1;
  constructor(parent: Object3D) {
    this.mesh = new Mesh(cone, new ShaderMaterial({
      transparent: true, depthWrite: false, side: 2, uniforms: { time: { value: 0 }, clear: { value: 0 } },
      vertexShader: 'varying vec2 p; varying float deep; void main(){ p = vec2(atan(position.x, position.z) / 6.2831853 + .5, position.y); vec4 c = modelViewMatrix * vec4(position, 1.); deep = -c.z; gl_Position = projectionMatrix * c; }',
      fragmentShader: /* glsl */ `
        varying vec2 p; varying float deep; uniform float time; uniform float clear;
        void main() {
          float torn = .5 + .5 * sin(p.x * 44. + p.y * 5.) * sin(p.x * 25. - p.y * 9. - time * 40.);
          if (torn < p.y * 1.05) discard;
          vec3 c = p.y < .16 ? vec3(1.) : p.y < .42 ? vec3(1., .86, .3) : p.y < .72 ? vec3(1., .45, .03) : vec3(.95, .12, .03);
          gl_FragColor = vec4(c, (.88 - .5 * clear) * smoothstep(2.2, 4.5, deep));
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    parent.add(this.mesh);
  }
  /** (vx, vy, vz) is how it moves. The tail points the other way. */
  show(x: number, y: number, z: number, vx: number, vy: number, vz: number, time: number, mine: boolean) {
    const fast = dir.set(-vx, -vy, -vz).length();
    if (fast < 1) dir.set(0, 1, 0); else dir.divideScalar(fast);
    this.mesh.position.set(x, y + .4, z);
    this.mesh.quaternion.setFromUnitVectors(UP, dir);
    this.mesh.scale.set(1.45, Math.min(7.5, 2.5 + fast * .16), 1.45);
    this.mesh.material.uniforms.time.value = time % 100;
    this.mesh.material.uniforms.clear.value = Number(mine);
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; this.use = -1; }
}

const wall = new CylinderGeometry(1, 1, 1, 56, 5, true).translate(0, .5, 0);
/** The wave from a landing: a tall crest that stops at the heavy ring and a low one that runs on to the last. */
export class Surge {
  readonly root = new Group();
  private crests: { mesh: Mesh<BufferGeometry, ShaderMaterial>; reach: number; tall: number; life: number }[];
  age = 9;
  constructor(parent: Object3D, near: number, far: number) {
    this.crests = [[near, 2.3, .36], [far, 1.15, .62]].map(([reach, tall, life], i) => {
      const mesh = new Mesh(wall, new ShaderMaterial({
        side: 2, uniforms: { t: { value: 0 }, low: { value: i } },
        vertexShader: /* glsl */ `
          varying vec2 p; varying float deep; uniform float t;
          void main() {
            float w = atan(position.x, position.z); p = vec2(w, position.y);
            float crest = 1. + .26 * sin(w * 11. + t * 5.) + .16 * sin(w * 19. - t * 8.), lean = .8 + .2 * position.y * position.y;
            vec4 c = modelViewMatrix * vec4(position.x * lean, position.y * crest, position.z * lean, 1.);
            deep = -c.z; gl_Position = projectionMatrix * c;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 p; varying float deep; uniform float t; uniform float low;
          void main() {
            // The side that rolls over the camera would hide the road.
            if (deep < 7.) discard;
            float torn = .5 + .5 * sin(p.x * 13. + p.y * 5.) * sin(p.x * 7. - p.y * 9. + t * 6.);
            if (torn < (t - .45) * 2.) discard;
            if (p.y < .5 && fract(p.x * 12. / 3.14159) > .5) discard;
            vec3 c = p.y > .92 ? vec3(.05, .02, .03) : p.y > .7 ? vec3(1.) : p.y > .42 ? vec3(1., .82, .24) : low > .5 ? vec3(1., .5, .05) : vec3(1., .2, .02);
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
      }));
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return { mesh, reach, tall, life };
    });
    this.root.visible = false;
    parent.add(this.root);
  }
  open(x: number, y: number, z: number, slope: number) { this.root.position.set(x, y + .04, z); layFlat(this.root, 0, slope); this.age = 0; this.root.visible = true; this.update(0); }
  update(dt: number) {
    if (!this.root.visible) return;
    this.age += dt;
    let on = false;
    for (const { mesh, reach, tall, life } of this.crests) {
      const t = this.age / life;
      mesh.visible = t < 1;
      if (t >= 1) continue;
      on = true;
      const out = Math.max(.1, reach * (1 - (1 - t) ** 2.4));
      mesh.scale.set(out, Math.max(.02, tall * Math.min(1, .5 + t * 4) * (1 - t * t)), out);
      mesh.material.uniforms.t.value = t;
    }
    this.root.visible = on;
  }
  hide() { this.root.visible = false; this.age = 9; }
}
