import {
  BackSide, BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, MeshToonMaterial,
  ShaderMaterial, UniformsLib, UniformsUtils, type Object3D, type Texture,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep Three's map, fog, vertex colour and shadow handling. Depot 07 has one sun.
// Narrow derivative-width transitions keep moving highlights from sparkling.
const lighting = /* glsl */ `
  vec3 L = directionalLights[0].direction;
  float d = dot(normal, L);
  float aa = clamp(fwidth(d) * .55, .004, .055);
  float sun = smoothstep(.28, .72, getShadowMask());
  float mid = smoothstep(-.14-aa, -.14+aa, d) * sun;
  float light = smoothstep(.56-aa, .56+aa, d) * sun;
  vec3 ramp = mix(vec3(.47,.52,.73), vec3(.86,.91,1.04), mid);
  ramp = mix(ramp, vec3(1.29,1.22,1.13), light);
  vec3 base = diffuseColor.rgb;
  #ifdef USE_COLOR
    base = max(vec3(0.), base * 1.22 - min(base.r,min(base.g,base.b)) * .12);
  #endif
  vec3 outgoingLight = base * ramp + totalEmissiveRadiance;
  #ifdef LACQUER
    vec3 V = normalize(vViewPosition);
    float h = dot(normal, normalize(L + V));
    float glint = smoothstep(.965, .975, h) + .45 * smoothstep(.988, .994, h);
    float edge = 1. - smoothstep(.19, .26, dot(normal,V));
    outgoingLight += sun * (vec3(.64,.76,.89) * glint + vec3(.27,.39,.52) * edge * mid);
  #endif
`;

function toon(source: MeshStandardMaterial, map: Texture | null) {
  const m = new MeshToonMaterial({
    color: source.color, map, vertexColors: source.vertexColors, side: source.side,
    emissive: source.emissive, emissiveIntensity: source.emissiveIntensity,
    transparent: source.transparent, opacity: source.opacity, depthWrite: source.depthWrite,
    polygonOffset: source.polygonOffset, polygonOffsetFactor: source.polygonOffsetFactor,
    polygonOffsetUnits: source.polygonOffsetUnits, toneMapped: false,
  });
  if (source.type === 'MeshPhysicalMaterial') m.defines = { ...m.defines, LACQUER: 1 };
  m.onBeforeCompile = shader => {
    // Match shader chunks, since the npm distribution strips GLSL comments.
    if (!shader.fragmentShader.includes('#include <lights_toon_fragment>')) {
      throw new Error('Three.js toon lighting hook changed');
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace(/#include <lights_toon_fragment>[\s\S]*?#include <opaque_fragment>/, lighting + '\n#include <opaque_fragment>');
  };
  return m;
}

// Weld only the hull. The visible model keeps its sharp face normals and decals.
function hull(source: BufferGeometry) {
  const points = new BufferGeometry();
  points.setAttribute('position', source.getAttribute('position'));
  points.setIndex(source.index);
  const g = mergeVertices(points);
  // Give each face equal weight, even on long, thin boxes. Area weighting
  // would pull the corner normals flat and erase the ink along the long sides.
  const index = g.index!;
  const normals = new Float32Array(g.attributes.position.count * 3);
  const face = source.getAttribute('normal');
  for (let i = 0; i < index.count; i++) {
    const j = index.getX(i)*3;
    const k = source.index ? source.index.getX(i) : i;
    normals[j] += face.getX(k);
    normals[j+1] += face.getY(k);
    normals[j+2] += face.getZ(k);
  }
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  g.normalizeNormals();
  return g;
}

function ink(width: number, color: number) {
  return new ShaderMaterial({
    side: BackSide, fog: true,
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ink: { value: new Color(color) }, width: { value: width } },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float width;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        vec3 n = normalize(normalMatrix * normal);
        // Approximately constant screen width, capped in world space at distance.
        float size = width * clamp(-mvPosition.z / projectionMatrix[1][1], .7, 24.);
        mvPosition.xy += n.xy * size;
        mvPosition.z -= size * .65;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Build both looks once. A switch changes references on the same animated scene. */
export class Graphics {
  private swaps: ((cel: boolean) => void)[] = [];
  private materials = new Map<MeshStandardMaterial, MeshToonMaterial>();
  private hulls = new Map<BufferGeometry, BufferGeometry>();
  private heavy = ink(.006, 0x10132c);
  private fine = ink(.0048, 0x202441);
  cel = true;

  bind(swap: (cel: boolean) => void) {
    this.swaps.push(swap);
  }

  only(object: Object3D) {
    this.bind(on => { object.visible = on; });
  }

  shade(root: Object3D, floor?: Mesh, road?: Texture) {
    root.traverse(obj => {
      if (!(obj instanceof Mesh && obj.material instanceof MeshStandardMaterial)) return;
      const original = obj.material;
      let material = this.materials.get(original);
      if (!material) {
        material = toon(original, obj === floor && road ? road : original.map);
        this.materials.set(original, material);
      }
      const cel = material;
      this.bind(on => { obj.material = on ? cel : original; });
    });
  }

  outline(parent: Object3D, shape: BufferGeometry, heavy = true) {
    let geometry = this.hulls.get(shape);
    if (!geometry) {
      geometry = hull(shape);
      this.hulls.set(shape, geometry);
    }
    const line = new Mesh(geometry, heavy ? this.heavy : this.fine);
    parent.add(line);
    this.only(line);
  }

  set(cel: boolean) {
    this.cel = cel;
    for (const swap of this.swaps) swap(cel);
  }
}
