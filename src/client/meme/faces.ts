import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { HUES, stageOf } from './panic';
import { PANEL } from './shapes';

/** Seven glowing bars for each digit, worked out in the shader so the number can change every frame for nothing. */
const DIGITS = /* glsl */ `
  uniform float value; uniform vec3 hue; uniform float glow;
  float bar(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
  /** 1 on a lit bar, .1 on an unlit one. p runs from -.5 to .5 across and -1 to 1 up. 10 is a dash. */
  float digit(vec2 p, int n) {
    p.x -= p.y * .1;
    const int bits[11] = int[11](119, 36, 93, 109, 46, 107, 123, 37, 127, 111, 8);
    float lit = 0.;
    int on = bits[n];
    vec2 a[7] = vec2[7](vec2(-.28, .84), vec2(-.4, .72), vec2(.4, .72), vec2(-.28, 0.), vec2(-.4, -.12), vec2(.4, -.12), vec2(-.28, -.84));
    vec2 b[7] = vec2[7](vec2(.28, .84), vec2(-.4, .12), vec2(.4, .12), vec2(.28, 0.), vec2(-.4, -.72), vec2(.4, -.72), vec2(.28, -.84));
    for (int i = 0; i < 7; i++) if (bar(p, a[i], b[i]) < .135) lit = max(lit, (on >> i & 1) == 1 ? 1. : .1);
    return lit;
  }
  /** "7.4" in a box two wide and one high. Below zero it shows dashes. */
  float readout(vec2 p) {
    float t = max(0., ceil(value * 10. - .0001));
    int whole = value < 0. ? 10 : int(min(9., floor(t / 10.))), part = value < 0. ? 10 : int(mod(t, 10.));
    float lit = max(abs(p.x + .55) < .56 ? digit(vec2(p.x + .58, p.y), whole) : 0., abs(p.x - .62) < .56 ? digit(vec2(p.x - .62, p.y), part) : 0.);
    if (value >= 0. && length(p - vec2(.02, -.84)) < .15) lit = 1.;
    return lit;
  }`;

const uniforms = () => ({ value: { value: -1 }, hue: { value: new Color(HUES[0]) }, glow: { value: 1 }, rise: { value: 0 } });
type Face = Mesh<PlaneGeometry, ShaderMaterial>;

const panelShape = new PlaneGeometry(PANEL.w, PANEL.h);
/** The display on the bomb itself. */
export function panel(): Face {
  const mesh = new Mesh(panelShape, new ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: 'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 p; ${DIGITS}
      void main() {
        float lit = readout(p * vec2(1.62, 1.28));
        vec3 dark = vec3(.02, .012, .03);
        gl_FragColor = vec4(lit > .5 ? mix(hue, vec3(1.), .12 + .16 * glow) : mix(dark, hue, lit * .9), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.position.set(0, PANEL.y, PANEL.z);
  return mesh;
}

const tagShape = new PlaneGeometry(1, 1);
/** The same number on a card over a rival's kart, large enough to read from far away. Hidden by walls, so it gives no one away. */
export function tag(): Face {
  const mesh = new Mesh(tagShape, new ShaderMaterial({
    uniforms: uniforms(), transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 p; uniform float rise;
      void main() {
        p = uv * 2. - 1.;
        vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
        float k = clamp(-c.z / 11., .72, 3.4);
        gl_Position = projectionMatrix * (c + vec4(position.x * 1.7 * k, (position.y + .5) * .74 * k, 0., 0.));
        // Clear of the name under it, whose size on screen never changes.
        gl_Position.y += rise * gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 p; ${DIGITS}
      float card(vec2 q, vec2 half_, float r) { vec2 d = abs(q) - half_ + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
      void main() {
        vec2 q = p * vec2(1.7, .74) * .5;
        // A card with a point that shows whose it is.
        float d = card(q - vec2(0., .055), vec2(.83, .3), .13);
        float point_ = max(abs(q.x) - (q.y + .36) * .9, -q.y - .36);
        d = min(d, max(point_, q.y + .2));
        if (d > 0.) discard;
        vec3 c = hue;
        if (d > -.055) c = vec3(.007, .009, .027);
        else {
          vec2 b = q - vec2(-.49, .03);
          float round_ = length(b);
          if (round_ < .165) c = length(b - vec2(-.05, .06)) < .045 ? vec3(1.) : vec3(.012, .014, .04);
          if (abs(b.x - .05) < .03 && b.y > .13 && b.y < .24) c = vec3(.012, .014, .04);
          if (length(b - vec2(.1, .225)) < .055) c = vec3(1., .95, .6);
          vec2 n = (q - vec2(.2, .055)) / vec2(.225, .185);
          if (abs(n.x) < 1.3 && abs(n.y) < 1.05 && readout(n) > .5) c = vec3(.007, .009, .027);
        }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Shows this many seconds, or dashes for a parcel that is not ticking yet. */
export function setFace(face: Face, left: number | null, glow: number) {
  const u = face.material.uniforms;
  u.value.value = left ?? -1;
  u.glow.value = glow;
  u.hue.value.setHex(HUES[left === null ? 0 : stageOf(left)]);
}
