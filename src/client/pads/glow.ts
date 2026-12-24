import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type BufferAttribute, type Object3D } from 'three';

const NOISE = 'varying vec2 p; varying vec4 vState; uniform float time;';
const DISC = /* glsl */ `
  ${NOISE}
  void main() {
    float r = length(p);
    if (r > 1.) discard;
    float charge = vState.x, flash = vState.y, big = vState.z, t = time * (big > .5 ? .8 : 1.1) + vState.w;
    float turn = atan(p.x, -p.y) / 6.2831853 + .5;
    vec3 c;
    if (charge >= 1.) {
      // Bands of flat light, brightest in the middle, with a slow drawn pulse.
      float pulse = .03 * step(.5, fract(t * .9));
      c = r < .34 + pulse ? vec3(1., .97, .72) : r < .62 + pulse ? vec3(1., .82, .16) : vec3(1., .66, .04);
      // Arrowheads on spokes, running inwards.
      float spokes = big > .5 ? 6. : 4.;
      float off = abs(fract(turn * spokes) - .5) * 2.;
      float wide = off * r * 3.14159 / spokes;
      float run = fract(r * 2.8 - wide * 2.6 + t * 1.1);
      if (r > .38 && r < .95 && wide < .24 && run < .42) c = vec3(.22, .09, .03);
    } else {
      // Off: a dark plate, with a dial that fills block by block.
      c = r < .3 ? vec3(.10, .10, .17) : vec3(.045, .05, .1);
      float blocks = big > .5 ? 20. : 12.;
      float ring = step(.68, r) * step(r, .92) * step(.14, fract(turn * blocks));
      float lit = step((floor(turn * blocks) + 1.) / blocks, charge + .0001);
      float edge = step(floor(turn * blocks) / blocks, charge) * (1. - lit) * step(.5, fract(time * 2.));
      c = mix(c, vec3(.13, .14, .23), ring);
      c = mix(c, vec3(.86, .5, .07), ring * max(lit, edge * .6));
    }
    c = mix(c, vec3(1., .99, .88), flash * step(r, 1.15 - .3 * flash));
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`;
/** Light above a large pad: arrowheads climbing towards the orb and past it. */
const SHAFT = /* glsl */ `
  ${NOISE}
  void main() {
    float y = p.y * .5 + .5, x = abs(p.x);
    float body = step(x, .8 - .3 * y) * .55 + step(x, .42 - .16 * y) * .45;
    float rise = step(fract(y * 4.2 + x * .55 - time * .7), .3) * step(x, .66 - .24 * y);
    float a = (body * .3 + rise * .55) * (1. - y) * vState.x;
    if (a < .01) discard;
    gl_FragColor = vec4(mix(vec3(1., .58, .03), vec3(1., .86, .3), rise), a);
    #include <colorspace_fragment>
  }`;

const m = new Matrix4(), at = new Vector3(), size = new Vector3();

/** Flat light on or above every pad. One draw call however many there are. */
export class Glow {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private state: InstancedBufferAttribute;
  private n = 0;

  constructor(private parent: Object3D, readonly count: number, kind: 'disc' | 'shaft') {
    const shape = new PlaneGeometry(2, 2);
    if (kind === 'disc') shape.rotateX(-Math.PI / 2);
    this.state = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    shape.setAttribute('state', this.state);
    const flat = kind === 'disc';
    this.mesh = new InstancedMesh(shape, new ShaderMaterial({
      uniforms: { time: { value: 0 } },
      ...(flat ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : { transparent: true, depthWrite: false, side: 2 }),
      vertexShader: /* glsl */ `
        attribute vec4 state; varying vec2 p; varying vec4 vState;
        void main() { p = position.${flat ? 'xz' : 'xy'}; vState = state; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
      fragmentShader: flat ? DISC : SHAFT,
    }), count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    parent.add(this.mesh);
  }

  /** One copy for the coming frame. */
  draw(x: number, y: number, z: number, turn: Quaternion, width: number, height: number, state: readonly [number, number, number, number]) {
    if (this.n >= this.count) return;
    m.compose(at.set(x, y, z), turn, size.set(width, height, width));
    m.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    this.state.setXYZW(this.n++, ...state);
  }

  /** Shows what was drawn since the last call. */
  flush(time: number) {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.material.uniforms.time.value = time;
    if (this.n) for (const a of [this.mesh.instanceMatrix, this.state] as BufferAttribute[]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
    this.n = 0;
  }

  dispose() {
    this.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
