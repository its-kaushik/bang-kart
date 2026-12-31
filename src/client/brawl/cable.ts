import { BackSide, BufferAttribute, BufferGeometry, Color, Group, Mesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, type Object3D } from 'three';

const ALONG = 56, ROUND = 7;
/** One tube for every cable. A point is only (share of the way, angle): the shader bends it, so nothing is built while playing. */
const tube = (() => {
  const g = new BufferGeometry(), p: number[] = [], index: number[] = [];
  for (let i = 0; i <= ALONG; i++) for (let j = 0; j <= ROUND; j++) {
    p.push(i / ALONG, j / ROUND * Math.PI * 2, 0);
    if (i < ALONG && j < ROUND) { const a = i * (ROUND + 1) + j, b = a + ROUND + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(index);
  return g;
})();

const VERTEX = /* glsl */ `
  #include <fog_pars_vertex>
  uniform vec3 a; uniform vec3 b; uniform float sag; uniform float buzz; uniform float coil; uniform float fat; uniform float tension; uniform float time; uniform float far; uniform float outline;
  varying vec3 vN; varying float vS; varying float vA; varying float vD;
  vec3 path(float t) {
    float env = sin(3.14159 * t);
    vec3 d = b - a, side = normalize(cross(d + vec3(1e-4, 0., 0.), vec3(0., 1., 0.)) + vec3(1e-5));
    vec3 p = a + d * t;
    p.y -= sag * 4. * t * (1. - t);
    // Plucked like a string while taut, and thrown into loops once it is let go.
    p += (side * sin(t * 18.85 - time * 9.) + vec3(0., 1., 0.) * sin(t * 25.1 + time * 71.) * .7) * buzz * env;
    float w = t * 25. - time * 14.;
    return p + (side * cos(w) + vec3(0., 1., 0.) * sin(w)) * coil * env;
  }
  void main() {
    float t = position.x;
    vec3 p = path(t), along = normalize(path(t + .008) - path(t - .008) + vec3(0., 0., 1e-5));
    vec3 u = normalize(cross(along, abs(along.y) > .98 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), v = cross(u, along);
    vN = u * cos(position.y) + v * sin(position.y);
    vS = t * far; vA = position.y;
    // Fat links while slack. Under load it is pulled thin in the middle.
    float r = fat * (1. + .3 * sin(vS * 15.) * (1. - tension)) * (1. - .42 * tension * sin(3.14159 * t));
    vec4 mvPosition = viewMatrix * vec4(p + vN * r, 1.);
    if (outline > 0.) {
      float size = outline * clamp(-mvPosition.z / projectionMatrix[1][1], .7, 24.);
      mvPosition.xy += normalize((viewMatrix * vec4(vN, 0.)).xy + vec2(1e-5)) * size;
      mvPosition.z -= size * .65;
    }
    vD = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAGMENT = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float tension; uniform float outline; uniform vec3 hot; uniform float time;
  varying vec3 vN; varying float vS; varying float vA; varying float vD;
  void main() {
    // Never a black pipe across the lens.
    if (vD < 2.4) discard;
    vec3 c = vec3(.007, .009, .027);
    if (outline <= 0.) {
      // Hazard stripes wound round it. The yellow heats up with the load.
      float stripe = step(.42, fract(vS * 1.15 + vA / 6.2832));
      c = stripe > .5 ? mix(vec3(1., .62, .012), hot, smoothstep(.45, .95, tension)) : vec3(.018, .02, .05);
      float d = dot(normalize(vN), normalize(vec3(-48., 72., 40.)));
      c *= d > .5 ? 1.22 : d > -.14 ? 1. : .62;
    }
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** A fat striped cable between two points. Two draw calls. */
export class Cable {
  readonly root = new Group();
  readonly a = new Vector3();
  readonly b = new Vector3();
  private u: ShaderMaterial['uniforms'];
  constructor(parent: Object3D) {
    const u = this.u = {
      ...UniformsUtils.clone(UniformsLib.fog), a: { value: this.a }, b: { value: this.b }, sag: { value: 0 }, buzz: { value: 0 }, coil: { value: 0 }, fat: { value: .1 },
      tension: { value: 0 }, time: { value: 0 }, far: { value: 1 }, hot: { value: new Color(0xff2410) },
    };
    for (const [outline, side] of [[0, 0], [.006, BackSide]] as const) {
      const mesh = new Mesh(tube, new ShaderMaterial({ fog: true, side, uniforms: { ...u, outline: { value: outline } }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    this.root.visible = false;
    parent.add(this.root);
  }
  /** Set `a` and `b` first. `spare` is how much longer the cable is than the gap, in metres. */
  draw(time: number, { tension = 0, sag = 0, buzz = 0, coil = 0, fat = .1 }: { tension?: number; sag?: number; buzz?: number; coil?: number; fat?: number }) {
    const { u } = this;
    u.time.value = time % 100;
    u.tension.value = tension; u.sag.value = sag; u.buzz.value = buzz; u.coil.value = coil; u.fat.value = fat;
    u.far.value = this.a.distanceTo(this.b);
    this.root.visible = u.far.value > .05 && fat > .004;
  }
  hide() { this.root.visible = false; }
}
