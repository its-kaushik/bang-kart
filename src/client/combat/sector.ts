import { CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, Object3D, ShaderMaterial } from 'three';
import { BAT, HORN } from '../../shared/combat/config';
import { layFlat } from '../geometry';

/** Flat shape in kart space: +Z is ahead. `angle` is measured from there. */
const flat = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const vertexShader = 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const flags = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 } as const;

/** The white (or gold) sweep the bat leaves, so its reach and timing can be read after the fact. */
export class SwingArc {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private gold = 0;

  constructor() {
    this.mesh = new Mesh(flat, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, vertexShader,
      uniforms: { t: { value: 9 }, gold: { value: 0 }, halfArc: { value: BAT.halfArc } },
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float t; uniform float gold; uniform float halfArc;
        void main() {
          float r = length(p);
          float a = atan(p.x, p.y);
          if (r > 1. || r < .42 || abs(a) > halfArc) discard;
          // Right to left, with a tail that thins out behind the blade.
          float head = mix(-halfArc, halfArc, clamp(t, 0., 1.));
          float behind = (head - a) / (halfArc * 1.5);
          float fade = 1. - smoothstep(1., 1.7, t);
          if (behind < 0. || behind > 1. || r < .42 + behind * .4 || fade <= 0.) discard;
          vec3 c = mix(vec3(1.), vec3(1., .6, .04), gold);
          c = r > .93 ? c * .75 : c;
          gl_FragColor = vec4(c, (behind < .3 ? .85 : behind < .65 ? .55 : .3) * fade);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.position.y = 1;
    this.mesh.scale.setScalar(BAT.reach);
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  begin() {
    this.gold = 0;
  }

  struck(perfect: boolean) {
    if (perfect) this.gold = 1;
  }

  /** `t` is time since the swing in active windows: 0 at the press, 1 when the bat stops connecting. */
  update(t: number) {
    this.mesh.visible = t < 1.7;
    this.mesh.material.uniforms.t.value = t;
    this.mesh.material.uniforms.gold.value = this.gold;
  }
}

/** Dashed floor outline of what the equipped bat or horn can reach. */
export class ReachMarker {
  readonly mesh = new Mesh(flat, new ShaderMaterial({
    ...flags, vertexShader,
    uniforms: { reach: { value: 1 }, halfAngle: { value: 1 } },
    fragmentShader: /* glsl */ `
      varying vec2 p; uniform float reach; uniform float halfAngle;
      void main() {
        float r = length(p) * reach;
        float a = abs(atan(p.x, p.y));
        if (r > reach || a > halfAngle || r < 1.2) discard;
        float rim = step(reach - .13, r) * step(.35, fract(atan(p.x, p.y) * reach * .9));
        float side = step((halfAngle - a) * r, .09) * step(.4, fract(r * .9));
        float alpha = max(max(rim, side) * .9, .09);
        gl_FragColor = vec4(1., .82, .25, alpha);
        #include <colorspace_fragment>
      }`,
  }));

  constructor() {
    this.mesh.position.y = 0.045;
    this.mesh.visible = false;
  }

  place(k: { x: number; y: number; z: number; yaw: number }, reach: number, halfAngle: number, slope: number) {
    this.mesh.position.set(k.x, k.y + 0.045, k.z);
    layFlat(this.mesh, k.yaw, slope);
    this.mesh.scale.setScalar(reach);
    this.mesh.material.uniforms.reach.value = reach;
    this.mesh.material.uniforms.halfAngle.value = halfAngle;
  }
}

const LIFE = 0.42;
const WALL_HEIGHT = 1.9;

interface Wave { root: Group; floor: Mesh<PlaneGeometry, ShaderMaterial>; wall: Mesh<CylinderGeometry, ShaderMaterial>; age: number }

/** The horn's pressure ring: a curved wall of air racing outward with rings on the floor behind it. */
export class Shockwaves {
  private waves: Wave[];
  private next = 0;

  constructor(scene: Object3D) {
    // A cylinder's own angle also starts at +Z, so the arc is centred by starting half of it early.
    const curve = new CylinderGeometry(1, 1, 1, 28, 1, true, -HORN.halfAngle, HORN.halfAngle * 2).translate(0, 0.5, 0);
    this.waves = Array.from({ length: 3 }, () => {
      const age = { value: 0 };
      const floor = new Mesh(flat, new ShaderMaterial({
        ...flags, vertexShader, uniforms: { age, halfAngle: { value: HORN.halfAngle } },
        fragmentShader: /* glsl */ `
          varying vec2 p; uniform float age; uniform float halfAngle;
          void main() {
            float r = length(p);
            if (r > 1. || abs(atan(p.x, p.y)) > halfAngle) discard;
            float front = 1. - pow(1. - age, 2.2);
            float d = front - r;
            float a = step(0., d) * (step(d, .1) + step(.16, d) * step(d, .21) * .7 + step(.28, d) * step(d, .31) * .5);
            if (a <= 0.) discard;
            gl_FragColor = vec4(mix(vec3(1.), vec3(1., .78, .15), step(.05, d)), a * (1. - age * .75));
            #include <colorspace_fragment>
          }`,
      }));
      floor.position.y = 0.05;
      floor.scale.setScalar(HORN.range);
      const wall = new Mesh(curve, new ShaderMaterial({
        transparent: true, depthWrite: false, side: DoubleSide, uniforms: { age },
        vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: /* glsl */ `
          varying vec2 q; uniform float age;
          void main() {
            float ends = smoothstep(0., .12, q.x) * smoothstep(1., .88, q.x);
            float band = q.y > .9 ? .8 : .3 + .25 * step(.5, fract(q.y * 4.));
            gl_FragColor = vec4(mix(vec3(1.), vec3(1., .85, .4), step(q.y, .9)), band * ends * (1. - age));
            #include <colorspace_fragment>
          }`,
      }));
      wall.renderOrder = 3;
      const root = new Group();
      root.add(floor, wall);
      root.visible = false;
      scene.add(root);
      return { root, floor, wall, age: 1 };
    });
  }

  blast(x: number, y: number, z: number, yaw: number, slope: number) {
    const w = this.waves[this.next];
    this.next = (this.next + 1) % this.waves.length;
    w.root.position.set(x, y, z);
    layFlat(w.root, yaw, slope);
    w.root.visible = true;
    w.age = 0;
  }

  update(dt: number) {
    for (const w of this.waves) {
      if (!w.root.visible) continue;
      w.age += dt / LIFE;
      if (w.age >= 1) {
        w.root.visible = false;
        continue;
      }
      // Both parts share this uniform.
      w.floor.material.uniforms.age.value = w.age;
      const front = Math.max(0.05, HORN.range * (1 - (1 - w.age) ** 2.2));
      w.wall.scale.set(front, WALL_HEIGHT * (1 - w.age * 0.5), front);
    }
  }

  clear() {
    for (const w of this.waves) w.root.visible = false;
  }
}
