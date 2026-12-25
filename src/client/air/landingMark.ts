import { Mesh, PlaneGeometry, ShaderMaterial, Vector4, type Object3D } from 'three';
import type { ArenaMap, Solid } from '../../shared/map';
import { damp } from '../../shared/math';
import { layFlat } from '../geometry';
import type { AirView } from './view';

/** Wheels this far up show no mark: a kerb or a crest is not a jump. */
const FROM = .35;
type Area = Pick<Solid, 'x' | 'z' | 'yaw' | 'hx' | 'hz'> & { round?: boolean };
type Ground = Pick<ArenaMap, 'relief'> & { solids: readonly Solid[] };
const ANYWHERE: Area = { x: 0, z: 0, yaw: 0, hx: 1e4, hz: 1e4 };

/** The top the mark lies on: the open floor, the deck, or the roof of something. */
function surface({ relief, solids }: Ground, x: number, y: number, z: number): Area {
  if (y < .05) return ANYWHERE;
  const roof = solids.find((s) => Math.abs(s.height - y) < .02 && s.kind !== 'slab' && inBox(s, x, z));
  if (roof?.top) return { x: roof.top.x, z: roof.top.z, yaw: 0, hx: roof.top.rx, hz: roof.top.rz, round: true };
  return roof ?? (relief ? { ...ANYWHERE, hz: relief.deck.halfZ } : ANYWHERE);
}
const inBox = (b: Area, x: number, z: number) => {
  const [dx, dz, c, s] = [x - b.x, z - b.z, Math.cos(b.yaw), Math.sin(b.yaw)];
  return Math.abs(dx * c - dz * s) <= b.hx && Math.abs(dx * s + dz * c) <= b.hz;
};

/** How wide the ring is and how strongly it is drawn at this height. It closes round the kart as the ground comes up. */
export const markLook = (above: number) => ({
  radius: 1.2 + .28 * Math.min(4.5, above),
  alpha: Math.min(1, Math.max(0, (above - FROM) / .5)) * (.85 - .07 * Math.min(4.5, above)),
});

/** A thin ring on the ground straight below your own kart while it is in the air. Everyone else has only a shadow. */
export class LandingMark {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private shown = 0;

  constructor(private parent: Object3D) {
    this.mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      uniforms: { radius: { value: 1 }, alpha: { value: 0 }, edge: { value: new Vector4() }, tilt: { value: 0 }, oval: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 p; varying vec2 w;
        void main() {
          p = position.xz;
          vec4 at = modelMatrix * vec4(position, 1.);
          w = at.xz;
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 p; varying vec2 w; uniform float radius; uniform float alpha; uniform vec4 edge; uniform float tilt; uniform float oval;
        void main() {
          // Never hangs over the side of a deck or a roof.
          vec2 d = w - edge.xy; float c = cos(tilt), s = sin(tilt);
          vec2 on = abs(vec2(d.x * c - d.y * s, d.x * s + d.y * c)) / edge.zw;
          if (oval > .5 ? dot(on, on) > 1. : max(on.x, on.y) > 1.) discard;
          float r = length(p) * radius;
          float turn = fract(atan(p.y, p.x) / 6.2831853 * 4. + .5);
          // Four strokes with gaps, inked on both sides so it reads on sand, planks and asphalt.
          float gap = abs(turn - .5) * radius;
          float stroke = abs(r - (radius - .1));
          if (stroke > .085 || gap > .36 * radius) discard;
          bool ink = stroke > .05 || gap > .36 * radius - .035 * radius;
          gl_FragColor = vec4(ink ? vec3(.08, .09, .18) : vec3(1., .96, .86), alpha * (ink ? .7 : 1.));
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** Once per drawn frame. `k` is where the kart is drawn. */
  update(dt: number, k: { x: number; y: number; z: number }, air: AirView | null, map: Ground) {
    const look = markLook(air?.up ? air.above : 0);
    this.shown += (look.alpha - this.shown) * damp(look.alpha > this.shown ? 14 : 22, dt);
    this.mesh.visible = this.shown > .02 && !!air;
    if (!air || !this.mesh.visible) return;
    const ground = k.y - air.above, { alpha, radius, edge, tilt } = this.mesh.material.uniforms;
    this.mesh.position.set(k.x, ground + .035, k.z);
    layFlat(this.mesh, 0, air.slope);
    this.mesh.scale.setScalar(look.radius);
    radius.value = look.radius;
    alpha.value = this.shown;
    const on = surface(map, k.x, ground, k.z);
    edge.value.set(on.x, on.z, on.hx, on.hz);
    tilt.value = on.yaw;
    this.mesh.material.uniforms.oval.value = Number(!!on.round);
  }

  clear() {
    this.shown = 0;
    this.mesh.visible = false;
  }

  dispose() {
    this.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
