import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, ShaderMaterial, type IUniform, type Object3D } from 'three';
import { damp } from '../../shared/math';
import type { Ground } from '../../shared/relief';
import { floorUnder } from './ground';
import type { Aim } from './view';

const VERTEX = 'attribute vec3 place; varying vec3 o; void main(){ o = place; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** `o` is where this is from the middle, in metres. Its length counts height too, as the damage does. */
const HEAD = /* glsl */ `
  varying vec3 o; uniform float time;
  const vec3 INK = vec3(.007, .009, .027); const vec3 GOLD = vec3(1., .56, .03); const vec3 PALE = vec3(1., .9, .5);
  float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }`;
const TAIL = '\n#include <colorspace_fragment>\n';

/** A picture laid over the ground in tiles, so that it follows a ramp and drops off the side of a deck instead of hanging there. */
class Drape {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private pos: BufferAttribute;
  private place: BufferAttribute;
  private high: Float32Array;
  constructor(parent: Object3D, private radius: number, private n: number, order: number, uniforms: Record<string, IUniform>, fragment: string) {
    const g = new BufferGeometry(), index: number[] = [];
    this.pos = new BufferAttribute(new Float32Array(n * n * 12), 3).setUsage(DynamicDrawUsage) as BufferAttribute;
    this.place = new BufferAttribute(new Float32Array(n * n * 12), 3).setUsage(DynamicDrawUsage) as BufferAttribute;
    this.high = new Float32Array((n + 1) ** 2);
    for (let i = 0; i < n * n; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setAttribute('position', this.pos);
    g.setAttribute('place', this.place);
    g.setIndex(index);
    this.mesh = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -6 - order, polygonOffsetUnits: -6 - order,
      uniforms: { time: { value: 0 }, ...uniforms }, vertexShader: VERTEX, fragmentShader: `${HEAD}${fragment}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
    parent.add(this.mesh);
  }
  protected set(name: string, value: number) { this.mesh.material.uniforms[name].value = value; }
  lay(g: Ground, x: number, y: number, z: number) {
    const { n, radius, high, pos, place } = this, step = 2 * radius / n, at = (i: number) => i * step - radius;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) high[i * (n + 1) + j] = floorUnder(g, x + at(i), y, z + at(j));
    let v = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const a = high[i * (n + 1) + j], b = high[(i + 1) * (n + 1) + j], c = high[(i + 1) * (n + 1) + j + 1], d = high[i * (n + 1) + j + 1];
      // Over an edge a tile lies flat on whichever side its middle is.
      const steep = Math.max(a, b, c, d) - Math.min(a, b, c, d) > .7, mid = steep ? floorUnder(g, x + at(i + .5), y, z + at(j + .5)) : 0;
      for (const [k, l, h] of [[i, j, a], [i, j + 1, d], [i + 1, j + 1, c], [i + 1, j, b]] as const) {
        const up = steep ? mid : h;
        pos.setXYZ(v, x + at(k), up + .07, z + at(l));
        place.setXYZ(v++, at(k), up - y, at(l));
      }
    }
    pos.needsUpdate = place.needsUpdate = true;
  }
  hide() { this.mesh.visible = false; }
}

/** The circle of the cast, running out along the ground to everyone it can reach. */
export class CastRing extends Drape {
  age = 9;
  constructor(parent: Object3D, private reach: number) {
    super(parent, reach, 24, 1, { front: { value: 0 }, fade: { value: 1 } }, /* glsl */ `
      uniform float front; uniform float fade;
      void main() {
        float r = length(o), w = atan(o.x, o.z), back = front - r;
        if (back < 0. || r > ${reach.toFixed(1)}) discard;
        vec3 c = GOLD; float a = 0.;
        // Rays of a drawn sun behind the edge, thinning out towards the middle.
        float ray = step(.5, fract(w * 24. / 6.2831853));
        if (back < 3.4) a = (.22 + .46 * ray) * (1. - back / 3.4);
        if (back < 1.) { c = GOLD; a = .95; }
        if (back < .42) { c = PALE; a = 1.; }
        if (back < .16 || abs(back - .95) < .07) { c = INK; a = .9; }
        a *= fade; if (a < .02) discard;
        gl_FragColor = vec4(c, a);${TAIL}}`);
  }
  open(g: Ground, x: number, y: number, z: number) { this.lay(g, x, y, z); this.age = 0; this.mesh.visible = true; this.set('front', 0); }
  update(dt: number) {
    if (!this.mesh.visible) return;
    const t = (this.age += dt) / .62;
    this.set('front', (this.reach + .3) * (1 - (1 - Math.min(1, t * 1.25)) ** 3));
    this.set('fade', 1 - Math.max(0, t - .55) / .45);
    if (t >= 1) this.hide();
  }
}

/** Where the caster would land. Four open corners that turn while it can be used. Grey, still and crossed out while it cannot. */
export class LandingAim extends Drape {
  constructor(parent: Object3D, reach: number) {
    super(parent, reach + .3, 10, 2, { ready: { value: 1 }, urge: { value: 0 } }, /* glsl */ `
      uniform float ready; uniform float urge;
      void main() {
        float r = length(o), w = atan(o.x, o.z); vec3 c = GOLD; float a = 0.;
        bool on = ready > .5;
        float turn = on ? time * 1.1 : .785;
        // The nearer ring of damage, in small dots, so that it can be laid over somebody.
        float dots = abs(fract(w * 20. / 6.2831853) - .5);
        if (abs(r - ${reach.toFixed(1)}) < .1 && dots < .22) { c = on ? PALE : vec3(.5); a = on ? .85 : .5; }
        vec2 p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * o.xz; vec2 q = abs(p);
        float side = max(q.x, q.y), size = 1.5 + .14 * urge * sin(time * 16.);
        float edge = abs(side - size), corner = min(q.x, q.y);
        if (edge < .24 && corner > .62) { c = INK; a = .95; }
        if (edge < .15 && corner > .71) { c = on ? mix(GOLD, vec3(1.), .25 + .5 * urge) : vec3(.62, .65, .74); a = 1.; }
        if (on) {
          if (r < .36) { c = INK; a = .95; }
          if (r < .25) { c = vec3(1.); a = 1.; }
        } else {
          float cross_ = min(abs(o.x - o.z), abs(o.x + o.z));
          if (r < 1.05 && cross_ < .34) { c = INK; a = .95; }
          if (r < .95 && cross_ < .2) { c = vec3(.62, .65, .74); a = 1.; }
        }
        if (a < .02) discard;
        gl_FragColor = vec4(c, a);${TAIL}}`);
  }
  show(g: Ground, x: number, y: number, z: number, aim: Aim, time: number, urge: number) {
    this.lay(g, x, y, z);
    this.set('ready', Number(aim === 'ready')); this.set('time', time); this.set('urge', urge);
    this.mesh.visible = true;
  }
}

const STILL = .08;
/** The warning that everyone sees. A solid ring for the heavy damage, a broken one for the rest, and one that closes on the middle. */
export class DangerZone extends Drape {
  use = -1;
  /** The middle, as it is drawn, and where that is going. */
  readonly at = { x: 0, y: 0, z: 0 };
  private to = { x: 0, y: 0, z: 0 };
  constructor(parent: Object3D, near: number, far: number) {
    super(parent, far + .3, 18, 2, { close: { value: 0 }, hot: { value: 0 } }, /* glsl */ `
      uniform float close; uniform float hot;
      void main() {
        float r = length(o), w = atan(o.x, o.z), n = ${near.toFixed(1)}, f = ${far.toFixed(1)};
        if (r > f + .2) discard;
        const vec3 RED = vec3(1., .035, .02); const vec3 AMBER = vec3(1., .33, .01);
        vec3 c; float a;
        if (r < n) {
          // Arrows that point at the middle.
          float arrow = fract(r * .62 + abs(fract(w * 8. / 6.2831853) - .5) * .9 + time * 1.7);
          c = arrow < .3 ? vec3(1., .72, .1) : RED; a = arrow < .3 ? .72 : .46 + .16 * hot;
        } else { c = AMBER; a = step(.6, fract((o.x + o.z) * .5)) * .4 + .08; }
        float ring = f + (.5 - f) * close;
        if (abs(r - ring) < .2) { c = INK; a = .85; }
        if (abs(r - ring) < .11) { c = vec3(1.); a = 1.; }
        if (abs(r - n) < .24) { c = INK; a = .95; }
        if (abs(r - n) < .14) { c = vec3(1., .95, .75); a = 1.; }
        float dash = step(.42, fract(w * 28. / 6.2831853));
        if (abs(r - f + .1) < .22 && dash > .5) { c = INK; a = .9; }
        if (abs(r - f + .1) < .12 && dash > .5) { c = vec3(1., .6, .05); a = 1.; }
        if (a < .02) discard;
        gl_FragColor = vec4(c, a);${TAIL}}`);
  }
  put(g: Ground, x: number, y: number, z: number) {
    Object.assign(this.to, { x, y, z });
    Object.assign(this.at, this.to);
    this.lay(g, x, y, z);
  }
  /** Slides to where a push has moved the landing. Less than a hand's width is left alone, so that it never trembles. Onto another level it goes at once. */
  follow(g: Ground, x: number, y: number, z: number, dt: number) {
    const { at, to } = this;
    if (Math.hypot(x - to.x, y - to.y, z - to.z) > STILL) Object.assign(to, { x, y, z });
    const left = Math.hypot(to.x - at.x, to.y - at.y, to.z - at.z);
    if (!left) return;
    if (left < .02 || Math.abs(to.y - at.y) > .7) Object.assign(at, to);
    else {
      const share = damp(35, dt);
      at.x += (to.x - at.x) * share; at.z += (to.z - at.z) * share; at.y = to.y;
    }
    this.lay(g, at.x, at.y, at.z);
  }
  show(close: number, hot: number, time: number) { this.set('close', close); this.set('hot', hot); this.set('time', time); this.mesh.visible = true; }
}

/** Broken ground after a landing. Only paint: nobody drives differently over it. */
export class Cracks extends Drape {
  age = 99;
  static readonly LIFE = 3.2;
  constructor(parent: Object3D, reach: number) {
    super(parent, reach, 10, .5, { grown: { value: 0 }, fade: { value: 1 }, seed: { value: 0 }, heat: { value: 1 } }, /* glsl */ `
      uniform float grown; uniform float fade; uniform float seed; uniform float heat;
      void main() {
        float r = length(o.xz), w = atan(o.x, o.z) / 6.2831853 + .5, R = ${reach.toFixed(1)};
        // Nine cracks. Each bends in straight pieces and stops at a length of its own.
        float cell = w * 9., id = floor(cell), piece = floor(r * 1.5), in_ = fract(r * 1.5);
        float a0 = hash(id * 7. + piece + seed) - .5, a1 = hash(id * 7. + piece + 1. + seed) - .5;
        float off = abs(fract(cell) - .5 - mix(a0, a1, in_) * .5) / 9. * 6.2831853 * r;
        float reach_ = R * (.5 + .48 * hash(id + seed * 3.)) * grown, wide = .34 * (1. - r / max(reach_, .01));
        // And broken rings between them.
        float hoop = abs(r - 1.15 - .22 * a0) , part = step(.45, hash(id + 40. + seed));
        bool crack = r < reach_ && off < wide, joint = hoop < .09 && part > .5 && grown > .5;
        if (!(crack || joint)) discard;
        vec3 c = crack && off < wide * .45 ? mix(INK, vec3(1., .5, .04), heat) : INK;
        gl_FragColor = vec4(c, .85 * fade);${TAIL}}`);
  }
  open(g: Ground, x: number, y: number, z: number, seed: number) { this.lay(g, x, y, z); this.age = 0; this.set('seed', seed % 50); this.mesh.visible = true; }
  update(dt: number) {
    if (!this.mesh.visible) return;
    const t = this.age += dt;
    this.set('grown', Math.min(1, .35 + t * 7)); this.set('heat', Math.max(0, 1 - t / 1.1)); this.set('fade', Math.min(1, (Cracks.LIFE - t) / 1.1));
    if (t >= Cracks.LIFE) this.hide();
  }
}
