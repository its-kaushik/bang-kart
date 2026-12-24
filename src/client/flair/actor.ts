import { BackSide, Group, Mesh, ShaderMaterial, type Material, type Object3D } from 'three';
import type { KartView } from '../kartView';

/** Children to copy, without the ones that are hidden. */
function copy(source: Object3D, skip?: Object3D): Object3D {
  const out = source.clone(false);
  out.visible = true;
  for (const child of source.children) if (child.visible && child !== skip) out.add(copy(child));
  return out;
}

/**
 * The equipped kart and driver as they looked at the knockout. The copy shares every shape, texture and
 * material, so there is nothing to dispose of. Leaves out the weapon, shield and health bar.
 */
export function copyKart(kart: KartView): Group {
  // The fatal hit has just turned everything white. This is KartView's public way to undo that.
  kart.debris();
  const out = new Group();
  const chassis = kart.mount.parent!;
  // Groups are the chassis and running gear. Loose meshes are the ground shadow and combat extras.
  for (const o of kart.root.children) if (o.type === 'Group') out.add(copy(o, o === chassis ? kart.mount : undefined));
  return out;
}

/** The driver alone, hat included. */
export function copyDriver(kart: KartView): Group {
  kart.debris();
  const chassis = kart.mount.parent!;
  const all = [...kart.root.children, ...chassis.children];
  const before = all.map((o) => o.visible);
  kart.reveal(true, false);
  const out = new Group();
  for (const o of chassis.children) if (o.visible) out.add(copy(o));
  all.forEach((o, i) => { o.visible = before[i]; });
  return out;
}

/** Pale, see-through version of the vertex-coloured models, with a bright rim. */
export const ghostMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, vertexColors: true,
  uniforms: { fade: { value: 1 }, time: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec3 vTint; varying vec3 vN; varying vec3 vE; varying float vY;
    void main() {
      vTint = color;
      vec4 world = modelMatrix * vec4(position, 1.);
      vY = world.y;
      vN = normalMatrix * normal;
      vE = -(viewMatrix * world).xyz;
      // Same sum as the depth pass, so the two land on exactly the same depth.
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vTint; varying vec3 vN; varying vec3 vE; varying float vY;
    uniform float fade; uniform float time;
    void main() {
      float facing = abs(dot(normalize(vN), normalize(vE)));
      float light = dot(vTint, vec3(.3, .59, .11));
      // Enough of the driver's own colour stays to tell who it is.
      vec3 c = mix(mix(vec3(.04, .2, .5), vec3(.5, .9, 1.), smoothstep(.0, .45, light)), vTint, .38);
      float rim = 1. - smoothstep(.34, .4, facing);
      c *= mix(.8, 1.12, step(.62, facing));
      c = mix(c, vec3(.9, 1., 1.), rim * .9);
      float band = .06 * step(.5, fract(vY * 3. - time * .8));
      gl_FragColor = vec4(c + band, mix(.8, .97, rim) * fade);
      #include <colorspace_fragment>
    }`,
});
/** Fading outline for the ghost, sized like the kart's own ink. */
export const ghostInk = () => new ShaderMaterial({
  side: BackSide, transparent: true, depthWrite: false, uniforms: { fade: { value: 1 } },
  vertexShader: /* glsl */ `
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.);
      float size = .007 * clamp(-p.z / projectionMatrix[1][1], .7, 24.);
      p.xy += normalize(normalMatrix * normal).xy * size;
      p.z -= size * .65;
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: /* glsl */ `
    uniform float fade;
    void main() {
      gl_FragColor = vec4(.03, .2, .52, .85 * fade);
      #include <colorspace_fragment>
    }`,
});
const unseen = new ShaderMaterial({ visible: false });
const depthOnly = new ShaderMaterial({
  colorWrite: false, transparent: true,
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
});

/** Turns a copied model into a ghost. Only its nearest surface shows, so nothing overlaps inside it. */
export function haunt(model: Object3D, material: ShaderMaterial, line: ShaderMaterial) {
  const solid: Mesh[] = [];
  model.traverse((o) => { if (o instanceof Mesh) solid.push(o); });
  for (const mesh of solid) {
    mesh.castShadow = mesh.receiveShadow = false;
    if (!mesh.geometry.getAttribute('color')) {
      // After the body, whose depth then keeps the line to its edges.
      mesh.material = line;
      mesh.renderOrder = 7;
      continue;
    }
    // The goldfish bowl is painted on its inside. Its outline alone makes a see-through bowl.
    if ((mesh.material as Material).side === BackSide) { mesh.material = unseen; continue; }
    mesh.material = material;
    mesh.renderOrder = 6;
    const depth = new Mesh(mesh.geometry, depthOnly);
    depth.renderOrder = 5;
    mesh.add(depth);
  }
}
