import { Group, Mesh, ShaderMaterial, Vector3, CylinderGeometry, type BufferGeometry, type Object3D } from 'three';
import { ball } from './shapes';

const PASS = 'varying vec3 n; varying vec3 e; varying vec3 q;';
/** From calm to about to burst. */
const HEAT = /* glsl */ `
  vec3 heat(float c) {
    return c < .34 ? mix(vec3(.05, .62, 1.), vec3(.1, .9, .55), c / .34) : c < .67 ? mix(vec3(1., .72, .03), vec3(1., .3, .02), (c - .34) / .33) : mix(vec3(1., .12, .1), vec3(1., .04, .42), (c - .67) / .33);
  }`;

/** The balloon round someone who banks damage: a cross puffer fish that grows spikes. Its face looks where the kart does. */
export class Balloon {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor(parent: Object3D) {
    this.mesh = new Mesh(ball(), new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { charge: { value: 0 }, wobble: { value: 0 }, time: { value: 0 }, clear: { value: 0 }, end: { value: 0 } },
      vertexShader: /* glsl */ `
        ${PASS} uniform float charge; uniform float wobble; uniform float time;
        void main() {
          q = position;
          float spike = sin(position.x * 8.) * sin(position.y * 8. + 1.57) * sin(position.z * 8.);
          float jelly = sin(position.y * 6. + time * 34.) * sin(position.x * 4. - time * 27.);
          vec3 at = position * (1. + .055 * sin(time * 5. + position.y * 3.) * (.3 + charge) + .17 * wobble * jelly + .62 * smoothstep(.3, .95, charge) * spike * spike * step(0., spike));
          vec4 c = modelViewMatrix * vec4(at, 1.);
          n = normalize(normalMatrix * normal); e = normalize(-c.xyz);
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        ${PASS} uniform float charge; uniform float clear; uniform float end; uniform float time;
        ${HEAT}
        void main() {
          float rim = 1. - abs(dot(normalize(n), normalize(e)));
          vec3 hot = heat(charge), c = hot; float a;
          if (rim > .93) { c = vec3(.01, .01, .04); a = 1.; }
          else if (rim > .74 - .12 * charge) { c = rim > .84 ? hot * .8 : hot * 1.1; a = .95; }
          else {
            // Printed dots, denser with every hit it has swallowed. The driver has to stay visible.
            vec2 g = gl_FragCoord.xy / 7.; g = fract(vec2(g.x + g.y, g.x - g.y) * .5) - .5;
            a = length(g) < .12 + .3 * charge * smoothstep(.1, .7, rim) ? .75 : .1 + .16 * charge;
            if (dot(normalize(n), normalize(vec3(-.45, .75, .6))) > .955) { c = vec3(1.); a = .95; }
          }
          a *= mix(1., rim > .74 ? .7 : .16, clear);
          if (q.z > 0. && clear < .5) {
            vec2 f = vec2(abs(q.x), q.y);
            float open = .13 + .1 * charge;
            float eye = length(f - vec2(.36, .3)), brow = abs(f.y - .5 - .55 * (f.x - .3));
            if (eye < open + .035) { a = 1.; c = eye > open ? vec3(.01, .01, .04) : length(f - vec2(.33, .28)) < .06 ? vec3(.01, .01, .04) : vec3(1.); }
            if (f.x > .14 && f.x < .62 && brow < .035 && f.y > .4) { c = vec3(.01, .01, .04); a = 1.; }
            // Cheeks and a mouth pressed shut.
            if (length((f - vec2(.58, -.06)) * vec2(1., 1.3)) < .1 + .13 * charge) { c = vec3(1., .12, .3); a = .9; }
            float m = length(q.xy - vec2(0., -.14));
            if (m < .13) { c = m < .045 ? vec3(.01, .01, .04) : m < .1 ? vec3(1., .2, .12) : vec3(.01, .01, .04); a = 1.; }
          }
          // It goes white, once, as it is about to open by itself.
          c = mix(c, vec3(1.), end * .85); a = max(a, end * .35 * (1. - clear * .6));
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    parent.add(this.mesh);
  }
}

/** Energy gathering at the nose. Rivals can see it from any side. */
export class Core {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor(parent: Object3D) {
    this.mesh = new Mesh(ball(), new ShaderMaterial({
      uniforms: { charge: { value: 0 }, time: { value: 0 } },
      vertexShader: /* glsl */ `
        ${PASS} uniform float time;
        void main() {
          q = position;
          float lick = sin(position.x * 7. + time * 23.) * sin(position.y * 6. - time * 31.) * sin(position.z * 7. + time * 19.);
          vec4 c = modelViewMatrix * vec4(position * (1. + .3 * lick), 1.);
          n = normalize(normalMatrix * normal); e = normalize(-c.xyz); gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        ${PASS} uniform float charge;
        ${HEAT}
        void main() {
          float rim = 1. - abs(dot(normalize(n), normalize(e)));
          vec3 c = rim < .3 ? vec3(1.) : rim < .55 ? vec3(1., .93, .45) : rim < .84 ? heat(charge) : vec3(.06, .01, .16);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.visible = false;
    parent.add(this.mesh);
  }
}

const LONG = 60;
const pipe = new CylinderGeometry(1, 1, 1, 26, LONG, true).rotateX(Math.PI / 2).translate(0, 0, .5);
const DIR = new Vector3(), AHEAD = new Vector3(0, 0, 1);
/** The directional discharge: a torn column of light with a white heart. One unit long, one in radius, along +Z. */
export class Lance {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  age = 9;
  life = .5;
  private radius = 1;
  constructor(parent: Object3D) {
    this.mesh = new Mesh(pipe, new ShaderMaterial({
      side: 2, uniforms: { t: { value: 0 }, charge: { value: 1 }, far: { value: 22 }, time: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 n; varying vec3 e; varying vec3 axis; varying float s; varying float w; uniform float t; uniform float far; uniform float time;
        void main() {
          s = position.z * far; w = atan(position.y, position.x);
          // Bulges race away from the nose, and it narrows at both ends.
          float wave = .16 * sin(s * 2.1 - time * 62.) + .08 * sin(s * 4.7 - time * 95. + w * 3.);
          float shape = smoothstep(0., .07, position.z) * .55 + .45 + wave;
          vec4 c = modelViewMatrix * vec4(position.xy * shape, position.z, 1.);
          axis = normalize((modelViewMatrix * vec4(0., 0., 1., 0.)).xyz);
          n = normalize(normalMatrix * vec3(position.xy, 0.)); e = normalize(-c.xyz);
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 n; varying vec3 e; varying vec3 axis; varying float s; varying float w; uniform float t; uniform float charge; uniform float far; uniform float time;
        ${HEAT}
        void main() {
          float front = t * 9. * far;
          if (s > front) discard;
          // Measured across the beam, so that it has the same bands from the side and from right behind.
          vec3 a = normalize(axis), v = normalize(e);
          float rim = 1. - abs(dot(normalize(n), normalize(v - a * dot(v, a) + vec3(1e-4))));
          // It comes apart from the outside in long ragged strokes.
          float torn = .5 + .5 * sin(w * 5. + s * .9 - time * 21.) * sin(w * 3. - s * 1.7 + time * 13.);
          if (torn < (t - .3) * 1.5) discard;
          vec3 c = rim < .1 - t * .08 ? vec3(1.) : rim < .25 - t * .12 ? vec3(1., .95, .4) : rim < .74 ? heat(charge) : vec3(.1, .01, .22);
          if (front - s < 1.3) c = vec3(1.);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  fire(x: number, y: number, z: number, to: { x: number; y: number; z: number }, radius: number, charge: number, life: number) {
    const u = this.mesh.material.uniforms, far = Math.max(.5, DIR.set(to.x - x, to.y - y, to.z - z).length());
    this.mesh.position.set(x, y, z);
    this.mesh.quaternion.setFromUnitVectors(AHEAD, DIR.divideScalar(far));
    this.mesh.scale.set(radius, radius, far);
    Object.assign(this, { age: 0, life, radius });
    u.far.value = far; u.charge.value = charge; u.t.value = 0;
    this.mesh.visible = true;
  }
  update(dt: number, time: number) {
    if (!this.mesh.visible) return;
    this.age += dt;
    const t = this.age / this.life, u = this.mesh.material.uniforms;
    u.t.value = t; u.time.value = time % 100;
    // Slams open, then is squeezed to a thread.
    const wide = this.radius * (t < .12 ? .5 + 6 * t : t < .2 ? 1.22 - (t - .12) * 2.75 : 1 - ((t - .2) / .8) ** 2);
    this.mesh.scale.x = this.mesh.scale.y = Math.max(.01, wide);
    if (t >= 1) this.mesh.visible = false;
  }
}

/** The radial discharge: a wall of air that rolls out along the ground and never covers the sky. Its edge is where the damage ends. */
export class Wall {
  readonly root = new Group();
  private mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private disc: Mesh<BufferGeometry, ShaderMaterial>;
  age = 9;
  private radius = 8;
  private tall = 2;
  constructor(parent: Object3D) {
    const u = { t: { value: 0 }, charge: { value: 1 }, time: { value: 0 } };
    this.mesh = new Mesh(new CylinderGeometry(1, 1, 1, 56, 6, true).translate(0, .5, 0), new ShaderMaterial({
      side: 2, uniforms: u,
      vertexShader: /* glsl */ `
        varying vec2 p; varying float deep; uniform float time; uniform float t;
        void main() {
          float w = atan(position.x, position.z); p = vec2(w, position.y);
          // Crests of a drawn wave, curling outwards.
          float crest = 1. + .3 * sin(w * 9. + time * 6.) + .2 * sin(w * 17. - time * 9.);
          float out_ = 1. - .13 * (1. - position.y) * (1. - position.y);
          vec4 c = modelViewMatrix * vec4(position.x * out_, position.y * crest, position.z * out_, 1.);
          deep = -c.z;
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 p; varying float deep; uniform float t; uniform float charge; uniform float time;
        ${HEAT}
        void main() {
          // The side that rolls over the camera would hide the road.
          if (deep < 7.5) discard;
          float torn = .5 + .5 * sin(p.x * 13. + p.y * 5.) * sin(p.x * 7. - p.y * 9. + time * 8.);
          if (torn < (t - .4) * 1.8) discard;
          vec3 c = p.y > .93 ? vec3(.06, .01, .16) : p.y > .66 ? vec3(1.) : p.y > .4 ? vec3(1., .9, .3) : heat(charge);
          // Speed lines let you see through it.
          if (p.y < .4 && fract(p.x * 14.) > .5) discard;
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.disc = new Mesh(new CylinderGeometry(1, 1, .001, 56, 1), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: u,
      vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float t; uniform float charge;
        ${HEAT}
        void main() {
          float r = length(p), ray = step(.55, fract(atan(p.x, p.y) * 24. / 6.2832));
          if (r < t * 1.05) discard;
          gl_FragColor = vec4(r > .95 ? vec3(1.) : ray > .5 ? vec3(1., .93, .5) : heat(charge), (r > .95 ? .95 : .72) * (1. - t * .5));
          #include <colorspace_fragment>
        }`,
    }));
    this.root.add(this.mesh, this.disc);
    this.root.visible = false;
    parent.add(this.root);
  }
  open(x: number, y: number, z: number, radius: number, charge: number) {
    this.root.position.set(x, y + .06, z);
    Object.assign(this, { age: 0, radius, tall: .8 + 2 * charge });
    this.mesh.material.uniforms.charge.value = charge;
    this.root.visible = true;
  }
  update(dt: number, time: number) {
    if (!this.root.visible) return;
    this.age += dt;
    const t = this.age / .55, u = this.mesh.material.uniforms;
    u.t.value = t; u.time.value = time % 100;
    const out = this.radius * (1 - (1 - Math.min(1, t * 1.25)) ** 3);
    this.mesh.scale.set(out, Math.max(.01, this.tall * Math.sin(Math.PI * Math.min(1, .14 + t * .86))), out);
    this.disc.scale.set(out, 1, out);
    if (t >= 1) this.root.visible = false;
  }
}
