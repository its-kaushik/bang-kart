import { Color, LinearFilter, Mesh, BufferGeometry, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, Vector2, type CanvasTexture, type Material } from 'three';
import type { Graphics } from '../cel';
import { FINISHES, SHEET, sheetTexture, type PaintId } from './finishes';

/** Colours offered for both the primary and the secondary part of any paint. */
export const COLOURS = [
  { id: 'red', name: 'Red', hex: 0xe5262f },
  { id: 'orange', name: 'Orange', hex: 0xff7a14 },
  { id: 'yellow', name: 'Yellow', hex: 0xffc814 },
  { id: 'green', name: 'Green', hex: 0x35b34a },
  { id: 'teal', name: 'Teal', hex: 0x12c4b4 },
  { id: 'blue', name: 'Blue', hex: 0x2b6be0 },
  { id: 'purple', name: 'Purple', hex: 0x7a35d0 },
  { id: 'pink', name: 'Pink', hex: 0xff5bb5 },
  { id: 'white', name: 'White', hex: 0xf4f1ea },
  { id: 'black', name: 'Black', hex: 0x2b2d38 },
] as const;
/** Keeps a paint's own colour. */
export const FACTORY = 'factory';
export const hexOf = (id: string) => COLOURS.find((c) => c.id === id)?.hex ?? null;

/** Which ink on a finish's sheet is its primary and which its secondary colour. The first of each is the reference. */
interface Parts { primary: string[]; secondary: string[]; /** Never recoloured. */ other: string[]; /** Inks that shine or twinkle. */ glow: string[]; move: number }
const PARTS: Record<PaintId, Parts> = {
  'carbon-phantom': { move: 1, primary: ['#3a3c48', '#2b2c37', '#4b4e5d'], secondary: ['#dfe4ee', '#8b91a4'], other: [], glow: [] },
  'liquid-chrome': {
    move: 2, primary: ['#6fa0e2', '#356fc6', '#b4d3f7', '#8ba3c4', '#2b3c60', '#566c91', '#a5b4c9', '#8fa3bf'],
    secondary: ['#d99a62'], other: ['#ffffff', '#f1f5fa'], glow: [],
  },
  'neon-tokyo': {
    move: 3, primary: ['#3a1488', '#2a1166', '#5a1ca0', '#4a1a9a'], secondary: ['#1cecff'],
    other: ['#ff2bb0', '#ff5bc8', '#ff1496'], glow: ['#1cecff', '#ff2bb0'],
  },
  'molten-core': {
    move: 4, primary: ['#3b3542', '#322d3a', '#474050', '#1d1822', '#5b5363'], secondary: ['#ff6a0c', '#ffd23a'], other: [], glow: ['#ff6a0c', '#ffd23a'],
  },
  galaxy: {
    move: 5, primary: ['#1b1a6b', '#33229a', '#3a22a0'], secondary: ['#b04df0', '#6a2fd0', '#ffb0f6', '#ff9df4', '#ffc0f8'],
    other: ['#ffffff', '#8fd4ff', '#fff4ff'], glow: ['#ffffff', '#8fd4ff'],
  },
  'comic-chaos': { move: 6, primary: ['#f0202e'], secondary: ['#ffd61a', '#ff8a1f'], other: ['#15131f', '#1cc4f0', '#fffaf0'], glow: [] },
};
/** The colours a finish has out of the box, for its swatches. */
export const inksOf = (id: PaintId) => ({ primary: parse(PARTS[id].primary[0]), secondary: parse(PARTS[id].secondary[0]) });
const parse = (css: string) => parseInt(css.slice(1), 16);

const MASK = SHEET / 2;
/** Red marks the primary colour, green the secondary, blue whatever shines. Read back from the finished artwork. */
function maskTexture(id: PaintId) {
  const { primary, secondary, other, glow } = PARTS[id];
  const inks = [...primary, ...secondary, ...other].map((css, i) => {
    const hex = parse(css);
    return {
      r: hex >> 16, g: (hex >> 8) & 255, b: hex & 255, shine: glow.includes(css) ? 255 : 0,
      first: i < primary.length ? 255 : 0, second: i >= primary.length && i < primary.length + secondary.length ? 255 : 0,
    };
  });
  const texture: CanvasTexture = sheetTexture(FINISHES[id].draw, MASK);
  const g = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const image = g.getImageData(0, 0, MASK, MASK);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    let near = inks[0], best = Infinity;
    for (const ink of inks) {
      const d = (data[i] - ink.r) ** 2 + (data[i + 1] - ink.g) ** 2 + (data[i + 2] - ink.b) ** 2;
      if (d < best) [best, near] = [d, ink];
    }
    data[i] = near.first;
    data[i + 1] = near.second;
    data[i + 2] = near.shine;
    data[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  texture.colorSpace = NoColorSpace;
  texture.magFilter = LinearFilter;
  return texture;
}

const VERTEX = /* glsl */ `
  attribute float zone;
  varying vec3 vCoat;
  varying float vZone;
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 coatA, coatB;
  uniform vec2 coatOn, coatRef;
  uniform float coatTime, coatSurge;
  uniform int coatMove;
  #ifdef USE_MAP
    uniform sampler2D coatMask;
  #endif
  varying vec3 vCoat;
  varying float vZone;
  // Keeps the artwork's own light and dark steps in the new colour.
  vec3 repaint(vec3 was, vec3 want, float ref) {
    float k = dot(was, vec3(.2126, .7152, .0722)) / ref;
    return k < 1. ? want * k : mix(want, vec3(1.), .8 * (1. - 1. / k) * (1. - 1. / k));
  }
  float gleam(float at, float width) {
    float f = fract(at);
    float e = max(fwidth(at), .002);
    // Skips the pixel where the pattern wraps round.
    return e > .4 ? 0. : smoothstep(0., e, f) * (1. - smoothstep(width, width + e, f));
  }
`;
const COLOUR = /* glsl */ `
  #ifdef USE_MAP
    vec3 part = texture2D(coatMask, vMapUv).rgb;
  #else
    vec3 part = vec3(1. - step(.5, vZone), step(.5, vZone), 0.);
  #endif
  {
    vec3 was = diffuseColor.rgb;
    diffuseColor.rgb = mix(diffuseColor.rgb, repaint(was, coatA, coatRef.x), part.r * coatOn.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, repaint(was, coatB, coatRef.y), part.g * coatOn.y);
  }
`;
const LIGHT = /* glsl */ `
  if (coatMove == 1) {
    totalEmissiveRadiance += (.05 + .1 * coatSurge) * gleam(vCoat.z * .3 + vCoat.y * .35 - vCoat.x * .12 + coatTime * .11, .16) * part.r;
  } else if (coatMove == 2) {
    float at = vCoat.z * .42 + vCoat.y * .5 + vCoat.x * .1 + coatTime * .13;
    totalEmissiveRadiance += (.2 + .3 * coatSurge) * (gleam(at, .1) + .6 * gleam(at + .82, .035));
  } else if (coatMove == 3) {
    float run = smoothstep(.55, .95, sin(vCoat.z * 4.6 + coatTime * 2.4));
    totalEmissiveRadiance += diffuseColor.rgb * part.b * (.36 + .4 * run + .5 * coatSurge);
  } else if (coatMove == 4) {
    float heat = sin(coatTime * 1.2 + vCoat.x * 3.5 + 1.8 * sin(vCoat.z * 4. + coatTime * .5));
    // Burns in the deeper of the two seam colours, so yellow cores do not wash out.
    vec3 ember = mix(vec3(1., .195, .005), coatB, coatOn.y);
    totalEmissiveRadiance += ember * part.b * (.46 + .24 * heat + .6 * coatSurge);
  } else if (coatMove == 5) {
    #ifdef USE_MAP
      float seed = fract(sin(dot(floor(vMapUv * 22.), vec2(12.99, 78.23))) * 43758.55);
      totalEmissiveRadiance += part.b * .55 * (.5 + .5 * sin(coatTime * 1.5 + seed * 6.283));
    #endif
    float drift = .5 + .5 * sin(vCoat.z * 3.4 + vCoat.x * 1.6 + coatTime * .9);
    totalEmissiveRadiance += diffuseColor.rgb * part.g * (.3 * drift + .4 * coatSurge);
  } else if (coatMove == 6) {
    // Moves in steps, like frames of a cartoon.
    float at = vCoat.z * .4 + vCoat.x * .3 + floor(coatTime * 6.) / 6. * .22;
    totalEmissiveRadiance += (.16 + .2 * coatSurge) * gleam(at, .14) * (part.g + part.r);
  }
`;

/** One kart's paint material, with colours and motion of its own. */
interface Coat { material: Material; uniforms: ReturnType<typeof uniformsFor> }
const uniformsFor = (mask: CanvasTexture | null, move: number) => ({
  coatA: { value: new Color() }, coatB: { value: new Color() }, coatOn: { value: new Vector2() }, coatRef: { value: new Vector2(1, 1) },
  coatTime: { value: 0 }, coatSurge: { value: 0 }, coatMove: { value: move }, coatMask: { value: mask },
});

const sheets = new Map<PaintId, { map: CanvasTexture; mask: CanvasTexture }>();

function make(id: PaintId | null, lacquer: boolean, graphics: Graphics): Coat {
  let sheet = id && sheets.get(id);
  if (id && !sheet) sheets.set(id, sheet = { map: sheetTexture(FINISHES[id].draw), mask: maskTexture(id) });
  const setup = sheet ? { map: sheet.map } : { vertexColors: true };
  const probe = new Mesh<BufferGeometry, Material>(new BufferGeometry(), lacquer ? new MeshPhysicalMaterial(setup) : new MeshStandardMaterial(setup));
  graphics.shade(probe);
  const { material } = probe;
  const uniforms = uniformsFor(sheet ? sheet.mask : null, id ? PARTS[id].move : 0);
  const toon = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    toon.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = position;\nvZone = zone;');
    shader.fragmentShader = FRAGMENT + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOUR)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + LIGHT);
  };
  material.customProgramCacheKey = () => 'coat';
  return { material, uniforms };
}

/**
 * Coats waiting for a kart. Each kart needs its own colours, so materials are lent out and come back
 * on release. The pool only grows to the number of karts ever painted alike at the same moment.
 */
const pools = new WeakMap<Graphics, Map<string, Coat[]>>();

export interface Tint { hex: number | null; /** The colour being replaced, which sets how light the new one looks. */ ref: number }

const light = new Color();
const luminance = (hex: number) => {
  light.set(hex);
  return .2126 * light.r + .7152 * light.g + .0722 * light.b;
};

/** Borrows a coat. Null for `id` recolours the factory paint. */
export function takeCoat(id: PaintId | null, lacquer: boolean, graphics: Graphics, primary: Tint, secondary: Tint) {
  let pool = pools.get(graphics);
  if (!pool) pools.set(graphics, pool = new Map());
  const key = `${id}:${lacquer}`;
  let free = pool.get(key);
  if (!free) pool.set(key, free = []);
  const coat = free.pop() ?? make(id, lacquer, graphics);
  const u = coat.uniforms;
  u.coatTime.value = u.coatSurge.value = 0;
  u.coatA.value.set(primary.hex ?? 0);
  u.coatB.value.set(secondary.hex ?? 0);
  u.coatOn.value.set(primary.hex === null ? 0 : 1, secondary.hex === null ? 0 : 1);
  u.coatRef.value.set(luminance(primary.ref), luminance(secondary.ref));
  return { ...coat, giveBack: () => { free.push(coat); } };
}
