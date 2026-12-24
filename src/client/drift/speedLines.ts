import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Object3D } from 'three';
import { damp } from '../../shared/math';
import { LOOKS } from './driftFx';
import type { DriftView } from './view';

const MOST = [0, .3, .42, .55] as const;

/** Drawn speed lines at the edges of the picture during a free boost. The middle, where you aim, stays clear. Off with reduced motion. */
export class SpeedLines {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private power = 0;

  constructor(private parent: Object3D) {
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { power: { value: 0 }, time: { value: 0 }, tint: { value: new Color() } },
      vertexShader: /* glsl */ `
        varying vec2 p;
        void main() {
          // Lengths are in halves of the picture's height, so lines keep their thickness on any screen.
          p = vec2(position.x * projectionMatrix[1][1] / projectionMatrix[0][0], position.y);
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float power; uniform float time; uniform vec3 tint;
        float hash(float n) { return fract(sin(n * 78.233) * 43758.5453); }
        void main() {
          vec2 c = p - vec2(0., .06);
          float r = length(c);
          if (r < .72) discard;
          float beat = floor(time * 14.);
          float turn = (atan(c.y, c.x) / 6.2831853 + .5) * 72.;
          float line = floor(turn);
          float h = hash(line + beat * 7.3);
          if (h > .34) discard;
          float from = .86 + .5 * hash(line * 1.7 + beat);
          // A wedge that sharpens towards the middle.
          float width = clamp((r - from) * .55, 0., .3);
          if (abs(fract(turn) - .5) > width) discard;
          gl_FragColor = vec4(h < .11 ? tint : vec3(1.), power);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** Your own drift only, once per drawn frame. */
  update(dt: number, drift: DriftView | null, calm: boolean) {
    const tier = drift?.firing ? drift.burst : 0;
    if (tier) this.mesh.material.uniforms.tint.value.set(LOOKS[tier].colors[1]);
    // Eases out with the boost, so nothing snaps off.
    const goal = calm || !drift ? 0 : MOST[tier] * Math.min(1, drift.left * 3);
    this.power += (goal - this.power) * damp(goal > this.power ? 16 : 9, dt);
    this.mesh.visible = !calm && this.power > .02;
    this.mesh.material.uniforms.power.value = this.power;
    this.mesh.material.uniforms.time.value += dt;
  }

  clear() {
    this.power = 0;
    this.mesh.visible = false;
  }

  dispose() {
    this.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
