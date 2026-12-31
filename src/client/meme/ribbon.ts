import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, type Object3D } from 'three';

const MOST = 40;
const side = new Vector3(), along = new Vector3(), eyeward = new Vector3();

const shader = {
  vertexShader: /* glsl */ `
    #include <fog_pars_vertex>
    attribute vec2 place; varying vec2 vPlace;
    void main() {
      vPlace = place;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #include <fog_pars_fragment>
    uniform vec3 edge; uniform vec3 core; uniform float dash; uniform float time;
    varying vec2 vPlace;
    void main() {
      // x runs from 0 at the head to 1 at the tail, y from -1 to 1 across. Hard shapes only, like a drawn swoosh.
      float t = vPlace.x, v = abs(vPlace.y);
      if (dash > .5 && fract(t * 5. - v * .35 - time * 5.) > .62) discard;
      if (v > 1. - .3 * t * (1. + sin(t * 40.))) discard;
      gl_FragColor = vec4(v < .5 - .3 * t ? core : edge, 1.);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
};

export interface Swoosh { edge: number; core: number; /** Width at the head, in metres. */ width: number; /** Seconds it hangs in the air. */ hang: number; /** Broken into chevrons. */ dash: boolean }

/** A flat stroke left behind by something that moves. It always turns its flat side to the camera. One draw call. */
export class Ribbon {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private points = Array.from({ length: MOST }, () => ({ x: 0, y: 0, z: 0, age: 0 }));
  private count = 0;
  private pos = new BufferAttribute(new Float32Array(MOST * 6), 3).setUsage(DynamicDrawUsage) as BufferAttribute;
  private place = new BufferAttribute(new Float32Array(MOST * 4), 2).setUsage(DynamicDrawUsage) as BufferAttribute;

  constructor(parent: Object3D) {
    const g = new BufferGeometry(), index: number[] = [];
    for (let i = 0; i < MOST - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', this.pos);
    g.setAttribute('place', this.place);
    g.setIndex(index);
    this.mesh = new Mesh(g, new ShaderMaterial({
      ...shader, side: 2, fog: true,
      uniforms: { ...UniformsUtils.clone(UniformsLib.fog), edge: { value: new Color() }, core: { value: new Color() }, dash: { value: 0 }, time: { value: 0 } },
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** Moves the head to (x, y, z). Leave the place out to let the rest fade away. */
  update(dt: number, eye: Vector3, look: Swoosh, x?: number, y = 0, z = 0) {
    const { points } = this;
    for (let i = 0; i < this.count; i++) points[i].age += dt;
    while (this.count && points[this.count - 1].age > look.hang) this.count--;
    if (x !== undefined) {
      // The oldest point goes round to the front.
      const p = points.pop()!;
      Object.assign(p, { x, y, z, age: 0 });
      points.unshift(p);
      this.count = Math.min(MOST, this.count + 1);
    }
    this.mesh.visible = this.count > 1;
    if (this.count < 2) return;
    const u = this.mesh.material.uniforms;
    u.edge.value.setHex(look.edge);
    u.core.value.setHex(look.core);
    u.dash.value = Number(look.dash);
    u.time.value = (u.time.value + dt) % 10;
    for (let i = 0; i < this.count; i++) {
      const p = points[i], a = points[Math.max(0, i - 1)], b = points[Math.min(this.count - 1, i + 1)], t = Math.min(1, p.age / look.hang);
      along.set(a.x - b.x, a.y - b.y, a.z - b.z);
      side.crossVectors(along, eyeward.set(eye.x - p.x, eye.y - p.y, eye.z - p.z));
      const n = side.length();
      // Straight at the camera there is no side to speak of.
      if (n > 1e-6) side.multiplyScalar(look.width / 2 * (1 - t) ** .8 / n);
      else side.set(0, 0, 0);
      this.pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z);
      this.pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      this.place.setXY(i * 2, t, 1);
      this.place.setXY(i * 2 + 1, t, -1);
    }
    this.mesh.geometry.setDrawRange(0, (this.count - 1) * 6);
    for (const [a, n] of [[this.pos, 6], [this.place, 4]] as const) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * n);
      a.needsUpdate = true;
    }
  }

  clear() {
    this.count = 0;
    this.mesh.visible = false;
  }
}
