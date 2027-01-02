import { BackSide, Mesh, ShaderMaterial, Vector3, type Material, type Object3D } from 'three';

/** Matches the sun in arenaView. The three tones fall where those of cel.ts do. */
const SUN = new Vector3(-48, 72, 40).normalize();
/** Height of a kart with its driver, and the tallest hat. */
const TALL = 2.1;

const cloth = () => new ShaderMaterial({
  transparent: true, vertexColors: true,
  uniforms: { sun: { value: SUN }, floor: { value: 0 }, on: { value: 0 }, body: { value: 0 }, shade: { value: 0 }, time: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec3 vTint; varying vec3 vN; varying vec3 vE; varying vec3 vW; varying vec3 vWorldN;
    void main() {
      vTint = color;
      vec4 world = modelMatrix * vec4(position, 1.);
      vW = world.xyz;
      vN = normalMatrix * normal;
      vWorldN = mat3(modelMatrix) * normal;
      vE = -(viewMatrix * world).xyz;
      // Same sum as the depth pass, so the two land on exactly the same depth.
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vTint; varying vec3 vN; varying vec3 vE; varying vec3 vW; varying vec3 vWorldN;
    uniform vec3 sun; uniform float floor; uniform float on; uniform float body; uniform float shade; uniform float time;
    void main() {
      float facing = abs(dot(normalize(vN), normalize(vE)));
      float rim = 1. - smoothstep(.3, .38, facing);
      vec4 c;
      if (shade > .5) {
        // A glimpse: a flat dark shape with a cold edge, printed in dots so that it reads as a flicker and not as the kart.
        vec2 d = fract(gl_FragCoord.xy / 5.) - .5;
        if (rim < .5 && dot(d, d) > .16) discard;
        c = vec4(mix(vec3(.05, .04, .17), vec3(.45, .95, 1.), rim), 1.);
      } else {
        // The cloth is drawn up from the wheels. A bright torn edge runs ahead of it.
        float high = (vW.y - floor) / ${TALL.toFixed(1)} + .035 * sin(vW.x * 9. + time * 14.) + .03 * sin(vW.z * 11. - time * 9.);
        float edge = on * 1.16 - .08 - high;
        if (edge < 0.) {
          // Not its own paint: finishes are mixed in the kart's own shaders, and a near miss would look like a fault.
          float d = dot(normalize(vWorldN), sun), light = dot(vTint, vec3(.3, .59, .11));
          vec3 tone = d > .56 ? vec3(.62, 1., 1.) : d > -.14 ? vec3(.12, .74, .95) : vec3(.04, .36, .66);
          c = vec4(mix(tone * (.6 + .7 * light), vec3(1.), rim), 1.);
        } else if (edge < .075 && on < 1.) c = vec4(edge < .04 ? vec3(1.) : vec3(.18, .9, 1.), 1.);
        else {
          if (body < .01) discard;
          float band = step(.82, fract(vW.y * 2.4 - time * .55));
          vec3 tint = mix(vec3(.05, .42, .62), vTint, .3);
          c = vec4(mix(tint, vec3(.5, .98, 1.), rim), (.2 + .72 * rim + .13 * band) * body);
        }
      }
      gl_FragColor = c;
      #include <colorspace_fragment>
    }`,
});
const line = () => new ShaderMaterial({
  side: BackSide, transparent: true, depthWrite: false, uniforms: { alpha: { value: 1 } },
  vertexShader: /* glsl */ `
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.);
      float size = .006 * clamp(-p.z / projectionMatrix[1][1], .7, 24.);
      p.xy += normalize(normalMatrix * normal).xy * size;
      p.z -= size * .65;
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: 'uniform float alpha; void main() { gl_FragColor = vec4(.03, .3, .46, alpha); \n#include <colorspace_fragment>\n }',
});
const unseen = new ShaderMaterial({ visible: false });
const depthOnly = new ShaderMaterial({
  colorWrite: false, transparent: true,
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
});

/** Every material of it, for building the shaders before play. */
export const clothMaterials = (): Material[] => [cloth(), line(), depthOnly];

/** How far a kart is covered. `on` runs from 0, bare, to 1. */
export interface Drape { on: number; /** See-through instead of nothing at all. */ ghost: boolean; shade: boolean }

/**
 * Something thrown over a kart that is already on screen. It borrows the kart's own meshes, so hats, wheels and paint
 * come along and every pose stays live, and hands their materials back when it comes off.
 */
export class Cloth {
  private stuff = cloth();
  private ink = line();
  private worn: { mesh: Mesh; material: Material | Material[]; shadow: boolean; order: number }[] = [];
  private depths: Mesh[] = [];
  private spare: Mesh[] = [];

  get on() { return this.worn.length > 0; }

  put(roots: readonly Object3D[], skip: Object3D) {
    if (this.on) return;
    const found: Mesh[] = [], walk = (o: Object3D) => { if (o === skip) return; if (o instanceof Mesh) found.push(o); for (const c of o.children) walk(c); };
    for (const r of roots) walk(r);
    for (const mesh of found) {
      this.worn.push({ mesh, material: mesh.material, shadow: mesh.castShadow, order: mesh.renderOrder });
      mesh.castShadow = false;
      // Hulls have no colours of their own.
      if (!mesh.geometry.getAttribute('color')) { mesh.material = this.ink; mesh.renderOrder = 7; continue; }
      // The goldfish bowl is painted on its inside. Its outline alone makes a see-through bowl.
      if ((mesh.material as Material).side === BackSide) { mesh.material = unseen; continue; }
      mesh.material = this.stuff;
      mesh.renderOrder = 6;
      const depth = this.spare.pop() ?? new Mesh();
      depth.geometry = mesh.geometry;
      depth.material = depthOnly;
      depth.renderOrder = 5;
      mesh.add(depth);
      this.depths.push(depth);
    }
  }

  set({ on, ghost, shade }: Drape, floor: number, time: number, strength = 1) {
    const u = this.stuff.uniforms;
    u.floor.value = floor;
    u.time.value = time % 100;
    u.on.value = on;
    u.shade.value = Number(shade);
    u.body.value = ghost ? strength : 0;
    this.ink.uniforms.alpha.value = shade ? .9 : ghost ? .16 + .8 * (1 - on) : 1 - on;
    this.stuff.depthWrite = !ghost;
    // Only what can be seen through needs its nearest surface settled first.
    for (const d of this.depths) d.visible = ghost && !shade;
  }

  off() {
    for (const { mesh, material, shadow, order } of this.worn.splice(0)) {
      mesh.material = material;
      mesh.castShadow = shadow;
      mesh.renderOrder = order;
    }
    for (const d of this.depths.splice(0)) { d.removeFromParent(); this.spare.push(d); }
  }

  dispose() { this.off(); this.stuff.dispose(); this.ink.dispose(); }
}
