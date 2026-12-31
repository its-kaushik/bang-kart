import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Mesh, PlaneGeometry, ShaderMaterial, type BufferGeometry, type Matrix4, type Object3D } from 'three';
import { layFlat } from '../geometry';
import { dome, lump } from './shapes';

const MOST = 64;
/** The clear ice round every held shot. Only its edges are drawn, so that what is inside can be told apart. One draw call for everybody's. */
export class Lumps {
  private mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private state = new InstancedBufferAttribute(new Float32Array(MOST * 2), 2).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
  private n = 0;
  constructor(parent: Object3D) {
    const g = lump().clone();
    g.setAttribute('state', this.state);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 state; varying vec2 s; varying vec3 n; varying vec3 e;
        void main() {
          s = state;
          vec4 c = modelViewMatrix * instanceMatrix * vec4(position, 1.);
          // Flat faces, as cut ice has.
          n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); e = normalize(-c.xyz);
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 s; varying vec3 n; varying vec3 e;
        void main() {
          // s: how close it is to breaking free, and whether it goes next.
          float facing = abs(dot(normalize(n), normalize(e))), rim = 1. - facing;
          vec3 cold = mix(vec3(.16, .62, 1.), vec3(.8, .97, 1.), step(.72, rim)), hot = mix(vec3(1., .3, .03), vec3(1., .86, .3), step(.72, rim));
          vec3 c = mix(cold, hot, s.x);
          if (s.y > .5) c = mix(c, vec3(1., .82, .1), .75);
          float a = .1 + step(.5, rim) * .2 + step(.72, rim) * .5;
          // One hard glint on whichever face looks up and to the left.
          if (dot(normalize(n), normalize(vec3(-.5, .75, .45))) > .972) { c = vec3(1.); a = .85; }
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
  add(at: Matrix4, heat: number, next: boolean) {
    if (this.n >= MOST) return;
    at.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    this.state.setXY(this.n++, heat, Number(next));
  }
  end() {
    const { mesh } = this;
    mesh.visible = this.n > 0;
    mesh.count = this.n;
    if (this.n) mesh.instanceMatrix.needsUpdate = this.state.needsUpdate = true;
  }
  get count() { return this.n; }
  clear() { this.n = 0; this.end(); }
}

/** The reach of the field, on the ground, as the face of a clock. The bright part of its edge is the time that is left. */
export class Dial {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  constructor(parent: Object3D) {
    this.mesh = new Mesh(FLAT, new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      uniforms: { left: { value: 1 }, heat: { value: 0 }, turn: { value: 0 }, strong: { value: 1 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float left; uniform float heat; uniform float turn; uniform float strong;
        void main() {
          float r = length(p), a01 = fract(atan(p.x, p.y) / 6.2831853 + 1.);
          if (r > 1.) discard;
          vec3 dark = vec3(.007, .012, .04), cold = vec3(.12, .72, 1.), hot = vec3(1., .22, .03), c = mix(cold, hot, heat);
          bool on = a01 < left;
          float a = .05 + .1 * smoothstep(.55, 1., r);
          // Twelve hours, and frost creeping in from the edge.
          float hour = abs(fract(a01 * 12. + .5) - .5) / 12. * 6.2831853 * r;
          float ferns = abs(sin(a01 * 6.2831853 * 18. + sin(r * 26.) * .8 + turn)) * .5 + .5;
          if (r > .8 - .1 * ferns && r < .9) a = max(a, .2 * strong);
          if (hour < .02 && r > .76 && r < .89) { c = vec3(1.); a = .9 * strong; }
          if (r > .9) {
            float edge = min(r - .9, 1. - r);
            c = edge < .018 ? dark : on ? mix(c, vec3(1.), step(.5, fract(a01 * 48.)) * .35) : dark;
            a = on || edge < .018 ? .95 * strong : .35 * strong;
          }
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
    parent.add(this.mesh);
  }
  show(x: number, y: number, z: number, slope: number, radius: number, left: number, heat: number, turn: number, strong: number) {
    const { mesh } = this, u = mesh.material.uniforms;
    mesh.position.set(x, y + .06, z);
    layFlat(mesh, 0, slope);
    mesh.scale.setScalar(radius);
    u.left.value = left; u.heat.value = heat; u.turn.value = turn; u.strong.value = strong;
    mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
}
const FLAT = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** The moment everything stops: a shell of cold that runs out to the edge of the field, and a grid of light on it. */
export class Pulse {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  age = 9;
  private radius = 6;
  constructor(parent: Object3D) {
    this.mesh = new Mesh(dome(), new ShaderMaterial({
      transparent: true, depthWrite: false, side: 2, uniforms: { t: { value: 0 }, mine: { value: 0 } },
      vertexShader: 'varying vec3 n; varying vec3 e; varying vec3 q; void main(){ q = position; vec4 c = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-c.xyz); gl_Position = projectionMatrix * c; }',
      fragmentShader: /* glsl */ `
        varying vec3 n; varying vec3 e; varying vec3 q; uniform float t; uniform float mine;
        void main() {
          float rim = 1. - abs(dot(normalize(n), normalize(e))), fade = 1. - smoothstep(.45, 1., t);
          float lines = max(step(.94, abs(sin(atan(q.x, q.z) * 9.))), step(.93, abs(sin(asin(clamp(q.y, -1., 1.)) * 9.))));
          float a = step(.74, rim) * .55 + step(.9, rim) * .35 + lines * (mine > .5 ? .16 : .5);
          vec3 c = mix(vec3(.1, .62, 1.), vec3(.9, .99, 1.), max(step(.9, rim), lines));
          a *= fade;
          if (a < .02) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
    parent.add(this.mesh);
  }
  open(radius: number, mine: boolean) {
    this.age = 0;
    this.radius = radius;
    this.mesh.material.uniforms.mine.value = Number(mine);
  }
  /** It stays round whoever sent it out. */
  update(dt: number, k: { x: number; y: number; z: number } | null) {
    this.age += dt;
    const t = this.age / .55;
    this.mesh.visible = t < 1 && !!k;
    if (!k || t >= 1) return;
    this.mesh.position.set(k.x, k.y + .4, k.z);
    // Out at once, then it hangs there, as if it had been stopped too.
    this.mesh.scale.setScalar(this.radius * Math.max(.05, 1 - (1 - Math.min(1, t * 2.2)) ** 3));
    this.mesh.material.uniforms.t.value = t;
  }
  hide() { this.age = 9; this.mesh.visible = false; }
}
