import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, ShaderMaterial, type Object3D } from 'three';
import type { Spot } from './view';

const MOST = 32;
const VERTEX = 'attribute vec2 place; varying vec2 p; varying float deep; void main(){ p = place; vec4 c = viewMatrix * vec4(position, 1.); deep = -c.z; gl_Position = projectionMatrix * c; }';

/** Leaves out what lies right under the lens, where it would only cover the road. */
const NEAR = 'varying float deep;\nvoid main() {\n  if (deep < 4.5) discard;';

/** A flat strip along a path, `half` metres to either side. The place in it is in metres: along, then across. */
class Strip {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private pos = new BufferAttribute(new Float32Array(MOST * 6), 3).setUsage(DynamicDrawUsage) as BufferAttribute;
  private place = new BufferAttribute(new Float32Array(MOST * 4), 2).setUsage(DynamicDrawUsage) as BufferAttribute;
  constructor(parent: Object3D, fragment: string, uniforms: ShaderMaterial['uniforms']) {
    const g = new BufferGeometry(), index: number[] = [];
    for (let i = 0; i < MOST - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', this.pos);
    g.setAttribute('place', this.place);
    g.setIndex(index);
    this.mesh = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: { ...uniforms, time: { value: 0 }, reach: { value: 1 } }, vertexShader: VERTEX, fragmentShader: fragment.replace('void main() {', NEAR) }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    parent.add(this.mesh);
  }
  /** Returns its length. */
  lay(path: readonly Spot[], half: number, lift: number) {
    const n = Math.min(MOST, path.length), { pos, place } = this;
    let far = 0;
    for (let i = 0; i < n; i++) {
      // A long path is thinned out, and keeps both of its ends.
      const at = (k: number) => path[Math.round(Math.min(n - 1, Math.max(0, k)) / Math.max(1, n - 1) * (path.length - 1))];
      const q = at(i), from = at(i - 1), to = at(i + 1), [dx, dz] = [to.x - from.x, to.z - from.z], d = Math.hypot(dx, dz) || 1;
      if (i) far += Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z);
      const [sx, sz] = [dz / d * half, -dx / d * half];
      pos.setXYZ(i * 2, q.x + sx, q.y + lift, q.z + sz);
      pos.setXYZ(i * 2 + 1, q.x - sx, q.y + lift, q.z - sz);
      place.setXY(i * 2, far, half);
      place.setXY(i * 2 + 1, far, -half);
    }
    pos.needsUpdate = place.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, n - 1) * 6);
    this.mesh.material.uniforms.reach.value = far;
    this.mesh.visible = n > 1 && far > .3;
    return far;
  }
  hide() { this.mesh.visible = false; }
}

const INK = 'vec3(.007, .009, .027)';
/** Arrow from the captive the way they would fly, and dots on to whatever is in the way. */
export class LaunchArrow {
  private strip: Strip;
  constructor(parent: Object3D) {
    this.strip = new Strip(parent, /* glsl */ `
      varying vec2 p; uniform float time; uniform float reach; uniform float head; uniform float power; uniform float blocked;
      void main() {
        float v = abs(p.y), neck = head - 1.7, s = p.x;
        // Distance inside the arrow: a shaft that widens towards a big head.
        float in_ = s < neck ? min(.26 + .2 * s / neck - v, s - .9) : min((head - s) * .62 - v, s - neck);
        if (s < head && in_ > 0.) {
          vec3 hot = mix(vec3(1., .72, .02), vec3(1., .06, .03), power);
          float run = step(.5, fract(s * .8 + v * .8 - time * (2. + 4. * power)));
          vec3 c = in_ < .09 ? ${INK} : in_ < .15 ? vec3(1.) : s > neck ? hot : mix(hot, vec3(1., .93, .5), run * .8);
          gl_FragColor = vec4(c, .96);
        } else {
          // Dots the rest of the way, and a cross where it ends early.
          float end = reach - s;
          if (blocked > .5 && end < 1.6) {
            vec2 q = vec2(end - .8, p.y);
            float x = min(abs(q.x + q.y), abs(q.x - q.y));
            if (x > .28 || length(q) > .85) discard;
            gl_FragColor = vec4(x > .17 ? ${INK} : vec3(1., .05, .03), .96);
          } else {
            vec2 q = vec2(fract((s - head) / 1.1 - time * .9) * 1.1 - .55, p.y);
            if (s < head + .2 || length(q) > .22) discard;
            gl_FragColor = vec4(length(q) > .14 ? ${INK} : vec3(1.), .9);
          }
        }
        #include <colorspace_fragment>
      }`, { head: { value: 5 }, power: { value: 0 }, blocked: { value: 0 } });
  }
  draw(path: readonly Spot[], power: number, blocked: boolean, time: number) {
    const far = this.strip.lay(path, 1.05, .15), u = this.strip.mesh.material.uniforms;
    u.head.value = Math.min(far, 4.2 + 3 * power);
    u.power.value = power; u.blocked.value = Number(blocked); u.time.value = time % 100;
  }
  get visible() { return this.strip.mesh.visible; }
  hide() { this.strip.hide(); }
}

/** The lane the blast will fill. Only its edges are solid, so the road stays in view. */
export class BeamGuide {
  private strip: Strip;
  private ends: Spot[] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
  constructor(parent: Object3D) {
    this.strip = new Strip(parent, /* glsl */ `
      varying vec2 p; uniform float time; uniform float reach; uniform float half_; uniform float charge;
      void main() {
        float v = abs(p.y), edge = half_ - v, end = reach - p.x;
        vec3 hot = mix(vec3(1., .75, .03), vec3(1., .04, .32), charge);
        vec3 c = hot; float a = 0.;
        if (edge < .17 || end < .2) { c = edge < .05 || end < .06 ? ${INK} : hot; a = .95; }
        else if (step(.76, fract(p.x * .42 + v * .3 - time * 2.6)) > .5) a = .42;
        else a = .07;
        if (p.x < 1.4) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`, { half_: { value: 1.5 }, charge: { value: 0 } });
  }
  draw(from: Spot, to: Spot, width: number, charge: number, time: number) {
    Object.assign(this.ends[0], from);
    Object.assign(this.ends[1], to);
    this.strip.lay(this.ends, width / 2, -.45);
    const u = this.strip.mesh.material.uniforms;
    u.half_.value = width / 2; u.charge.value = charge; u.time.value = time % 100;
  }
  get visible() { return this.strip.mesh.visible; }
  hide() { this.strip.hide(); }
}
