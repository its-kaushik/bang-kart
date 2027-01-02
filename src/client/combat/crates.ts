import { AdditiveBlending, Color, Group, Mesh, PlaneGeometry, Object3D, ShaderMaterial } from 'three';
import { PICKUPS, ticks } from '../../shared/combat/config';
import type { Pickup } from '../../shared/combat/types';
import type { Graphics } from '../cel';
import { crateModel } from './models';

const HOVER = 1.15;
const COLLECT = 0.3;

/** Floor marker: a bright ring while ready, and a filling dial while the crate is away. */
const marker = () => new ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
  uniforms: { filled: { value: 1 }, time: { value: 0 }, gold: { value: new Color(0xffd23a) }, violet: { value: new Color(0x8a4dff) } },
  vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */ `
    varying vec2 p; uniform float filled; uniform float time; uniform vec3 gold; uniform vec3 violet;
    void main() {
      float r = length(p);
      float turn = atan(p.x, -p.y) / 6.2831853 + .5;
      float ready = step(1., filled);
      float line = step(.8, r) * step(r, .92);
      float pulse = ready * step(abs(r - fract(time * .7) * .8), .025);
      float disc = step(r, .8) * .26;
      float dash = ready > .5 ? 1. : step(turn, filled);
      float a = max(max(line * mix(.25, 1., dash), disc), pulse * .7);
      if (a < .01) discard;
      gl_FragColor = vec4(line > .5 && dash > .5 ? gold : violet, a);
      #include <colorspace_fragment>
    }`,
});

/** Soft column of light, so a crate can be spotted across the yard. */
const beam = new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2,
  uniforms: { tint: { value: new Color(0xa56bff) } },
  vertexShader: /* glsl */ `
    varying vec2 p;
    void main() {
      p = vec2(position.x, position.y);
      vec4 base = modelViewMatrix * vec4(0., position.y, 0., 1.);
      gl_Position = projectionMatrix * (base + vec4(position.x, 0., 0., 0.));
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 p; uniform vec3 tint;
    void main() {
      float side = 1. - abs(p.x) / .62;
      float bands = step(.12, side) * .5 + step(.5, side) * .5;
      gl_FragColor = vec4(tint, bands * .3 * (1. - p.y / 4.2));
      #include <colorspace_fragment>
    }`,
});

interface CrateView { root: Group; box: Mesh; mark: ShaderMaterial; light: Mesh; ready: boolean; since: number; toX: number; toZ: number; /** Seconds for which it is only pretending to be gone. */ feigned: number }

export class Crates {
  private views: CrateView[] = [];
  private make: () => Mesh;
  private floor = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private column = new PlaneGeometry(1.24, 4.2).translate(0, 2.1, 0);

  constructor(private scene: Object3D, pickups: readonly Pickup[], graphics: Graphics) {
    this.make = crateModel(graphics);
    this.place(pickups);
  }

  /** Sets out the crates of a map in place of any before them. */
  place(pickups: readonly Pickup[]) {
    const { scene, make, floor, column } = this;
    for (const v of this.views) {
      v.root.removeFromParent();
      v.mark.dispose();
    }
    this.views = pickups.map((p) => {
      const root = new Group();
      root.position.set(p.x, p.y, p.z);
      const box = make();
      const mark = marker();
      const ground = new Mesh(floor, mark);
      ground.position.y = 0.03;
      ground.scale.setScalar(PICKUPS.radius * 0.8);
      const light = new Mesh(column, beam);
      root.add(box, ground, light);
      scene.add(root);
      return { root, box, mark, light, ready: true, since: 9, toX: 0, toZ: 0, feigned: 0 };
    });
  }

  /** The crate leaps toward whoever took it. */
  collect(id: number, x: number, z: number) {
    const v = this.views[id];
    Object.assign(v, { ready: false, since: 0, toX: x - v.root.position.x, toZ: z - v.root.position.z });
  }

  /** A double pretends to take it. It leaps like any other, and is back in a moment, because it never left. */
  feign(x: number, z: number) {
    let near: CrateView | null = null, far = 4;
    for (const v of this.views) { const d = Math.hypot(v.root.position.x - x, v.root.position.z - z); if (v.ready && d < far) [near, far] = [v, d]; }
    if (near) Object.assign(near, { ready: false, since: 0, feigned: COLLECT + .3, toX: x - near.root.position.x, toZ: z - near.root.position.z });
  }

  /** Takes one away at once, marker and all, without disturbing the others. */
  hide(id: number) { this.views[id].root.visible = false; }

  update(pickups: readonly Pickup[], dt: number, time: number) {
    this.views.forEach((v, i) => {
      v.feigned = Math.max(0, v.feigned - dt);
      // Somebody may really take it in the meantime.
      const ready = pickups[i].wait === 0 && !v.feigned;
      if (ready && !v.ready) v.since = 0;
      v.ready = ready;
      v.since += dt;
      v.mark.uniforms.filled.value = pickups[i].wait === 0 ? Number(!v.feigned) : 1 - pickups[i].wait / ticks(PICKUPS.respawn);
      v.mark.uniforms.time.value = time + i * 0.37;
      v.light.visible = ready;
      const { box, since } = v;
      const bob = Math.sin(time * 2.4 + i) * 0.13;
      if (ready) {
        box.visible = true;
        // Pops in with a small overshoot.
        const t = Math.min(1, since / 0.4);
        box.scale.setScalar(Math.max(0.01, 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2));
        box.position.set(0, HOVER + bob, 0);
        box.rotation.set(0.16 * Math.sin(time * 1.3 + i), time * 1.5 + i, 0.16);
      } else if (since < COLLECT) {
        const t = since / COLLECT;
        box.scale.setScalar(t < 0.3 ? 1 + t : Math.max(0.01, 1.3 * (1 - (t - 0.3) / 0.7)));
        box.position.set(v.toX * t, HOVER + t * 0.9, v.toZ * t);
        box.rotation.y += dt * 26;
      } else box.visible = false;
    });
  }
}
