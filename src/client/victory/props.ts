import {
  BoxGeometry, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, TorusGeometry, Color,
} from 'three';
import type { Graphics } from '../cel';
import { Sculpt, box, disc, gold, ink, loft, plate, quarter, ring, sides, white } from '../drivers/sculpt';

/** In centimetres, +Y up and +Z toward the viewer. Ink goes round `solid`, and `glow` ignores the light. */
class Prop {
  readonly solid = new Sculpt();
  readonly marks = new Sculpt();
  readonly glow = new Sculpt();
}

const star = (points: number, outer: number, inner: number) => Array.from({ length: points * 2 }, (_, i): [number, number] => {
  const a = i * Math.PI / points, r = i % 2 ? inner : outer;
  return [Math.sin(a) * r, Math.cos(a) * r];
});

// Five by five capitals, for lettering built from cubes.
const GLYPHS: Record<string, string> = {
  D: '1111010001100011000111110', E: '1111110000111101000011111', A: '0111010001111111000110001', L: '1000010000100001000011111',
  W: '1000110001101011101110001', I: '1111100100001000010011111', T: '1111100100001000010000100', H: '1000110001111111000110001',
  R: '1111010001111101001010001', P: '1111010001111101000010000', '2': '1111000001011101000011111', '1': '0110000100001000010001110',
};
/** Adds letters centred on x = 0 with their feet on `y`. Runs of pixels share one box. */
function write(s: Sculpt, text: string, color: number, cell: number, y: number, z: number, depth: number) {
  const width = (text.length * 6 - 1) * cell;
  for (const [n, letter] of [...text].entries()) {
    for (let row = 0; row < 5; row++) {
      const cells = GLYPHS[letter].slice(row * 5, row * 5 + 5);
      for (const run of cells.matchAll(/1+/g)) {
        const w = run[0].length * cell;
        s.add(new BoxGeometry(w, cell, depth), color, n * 6 * cell - width / 2 + run.index * cell + w / 2, y + (4.5 - row) * cell, z);
      }
    }
  }
}

function trophy({ solid: s, marks: d }: Prop) {
  const deep = 0xd98a06, pale = 0xffe98a;
  s.add(box(44, 15, 34, 3), 0x3a2440, 0, 7.5, 0);
  s.add(box(36, 7, 28, 2.5), 0x5a3560, 0, 18, 0);
  d.add(box(24, 9, 1.4, .6), gold, 0, 8, 17.2);
  write(d, '1', ink, 1.3, 4.8, 18, .8);
  s.add(loft([[21, 13, 13], [25, 6, 6], [33, 5, 5], [36, 9.5, 9.5], [39, 6, 6], [43, 8, 8], [48, 22, 22], [58, 30, 30], [74, 33, 33], [92, 35, 35]], 24), gold);
  s.add(ring(35, 3), deep, 0, 92, 0);
  d.add(disc(32, 1), 0x9a5a04, 0, 93, 0);
  for (const i of sides) {
    s.add(new TorusGeometry(17, 4, 8, 20, Math.PI * 1.25), gold, i * 33, 72, 0, i > 0 ? 0 : Math.PI, 0, -Math.PI * .62);
    s.oval(deep, i * 31, 87, 0, 5, 5, 5);
  }
  s.add(plate(star(5, 17, 8), 4, 1), white, 0, 71, 33.5, 0, -.07);
  d.add(plate(star(5, 12, 5.5), 1, 0), 0xf0182d, 0, 71, 36.9, 0, -.07);
  d.add(plate([[-26, 54], [-21, 52], [-23, 84], [-28, 84]], 1, 0), pale, 0, 0, 22.5, -.72);
}

/** One unit per pixel, 22 wide. The lenses hang from y = 2 and the back touches z = 0. */
function glasses({ solid: s, marks: d }: Prop) {
  const rows = ['1111111111111111111111', '0112211111001122111110', '0111221111001112211110', '0011111110000111111100', '0001111100000011111000'];
  for (const [y, row] of rows.entries()) for (const run of row.matchAll(/1[12]*/g)) {
    s.add(new BoxGeometry(run[0].length, 1, 1.5), 0x0c0d18, run.index + run[0].length / 2 - 11, 1.5 - y, .75);
  }
  for (const [y, row] of rows.entries()) for (const run of row.matchAll(/2+/g)) {
    d.add(new BoxGeometry(run[0].length, 1, .4), white, run.index + run[0].length / 2 - 11, 1.5 - y, 1.62);
  }
  for (const i of sides) s.add(new BoxGeometry(1, 1, 9), 0x0c0d18, i * 10.5, 1.5, -4);
}

function tombstone({ solid: s, marks: d }: Prop) {
  const stone = 0x9aa3bd, dark = 0x6c7596, moss = 0x74a83a;
  const arch: [number, number][] = [[-32, 0], [32, 0], [32, 62]];
  for (let i = 0; i <= 12; i++) arch.push([Math.cos(i * Math.PI / 12) * 32, 62 + Math.sin(i * Math.PI / 12) * 28]);
  s.add(plate(arch, 17, 2), stone, 0, 8, 0);
  s.add(box(82, 13, 32, 3), dark, 0, 6, 0);
  write(d, 'RIP', 0x343a5c, 2.9, 62, 10.6, 1.4);
  write(d, 'P2', 0x343a5c, 3.3, 36, 10.6, 1.4);
  d.add(plate([[-24, 28], [-14, 30], [-9, 22], [-2, 25], [-3, 22], [-10, 18], [-15, 26], [-24, 25]], 1, 0), dark, 0, 0, 10.8);
  s.oval(moss, -27, 14, 9, 9, 5, 6);
  s.oval(moss, 23, 92, 2, 10, 5, 10, -.5);
  s.oval(moss, 30, 12, 10, 6, 3.4, 5);
}

function mound({ solid: s, marks: d }: Prop) {
  s.oval(0x7a4a2c, 0, 0, 0, 62, 13, 36);
  for (const [x, z, r] of [[-44, 20, 8], [38, 24, 9], [52, 4, 7], [-55, -2, 7], [8, 31, 6]]) s.oval(0x935d38, x, 2, z, r, r * .8, r);
  d.oval(0x935d38, -16, 9, 12, 13, 3, 7);
  d.oval(0x935d38, 18, 9, 10, 9, 2.6, 6);
}

function flowers({ solid: s, marks: d }: Prop) {
  for (const [x, z, lean, color] of [[-7, 0, .3, 0xff4d7a], [0, 3, 0, 0xfff3df], [7, 0, -.3, 0xffba12]]) {
    s.add(disc(1.2, 22), 0x3f8f36, x * .6, 10, z, 0, 0, lean);
    for (let i = 0; i < 5; i++) s.oval(color, x * 1.35 + Math.cos(i * 1.257) * 4, 22 + Math.sin(i * 1.257) * 4, z, 3, 3, 2.2);
    d.oval(0x8a341c, x * 1.35, 22, z + 1.6, 2.2, 2.2, 1.6);
  }
}

function ghost({ solid: s, marks: d }: Prop) {
  const pale = 0xe9f4ff;
  s.add(loft([[0, 15, 13], [6, 20, 17], [22, 21, 18], [38, 20, 18], [50, 14, 13], [55, 5, 5]], 18), pale);
  for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7; s.oval(pale, Math.sin(a) * 14, 1, Math.cos(a) * 12, 6.4, 7, 6.4); }
  for (const i of sides) {
    s.oval(pale, i * 24, 26, 7, 9, 5.4, 5.4, i * .7);
    d.oval(ink, i * 7.4, 36, 16.4, 3.6, 5.4, 2.4);
    d.oval(white, i * 6.4, 38.4, 18.2, 1.2, 1.5, .8);
    // Cross eyebrows: he did not enjoy coming second.
    d.add(box(10, 2.6, 2, .8), ink, i * 7.8, 44, 16.4, 0, 0, i * .42);
    d.oval(0xffa9c4, i * 12.5, 29, 15, 3.2, 2, 1.4);
  }
  d.oval(ink, 0, 25.5, 18, 4.2, 3.2, 1.4);
}

function rocket({ solid: s, marks: d }: Prop) {
  const red = 0xf0182d;
  s.add(disc(15, 76), red, 0, 60, 0);
  s.add(loft([[98, 15, 15], [108, 13.4, 13.4], [120, 9, 9], [130, 3.6, 3.6], [133, 1, 1]], 18), gold);
  s.add(ring(15.6, 2.2), white, 0, 98, 0);
  for (const y of [40, 78]) s.add(disc(16.2, 9), white, 0, y, 0);
  s.add(disc(14.5, 14, 9.5), 0x393a4a, 0, 15, 0);
  for (let i = 0; i < 4; i++) {
    s.add(plate([[13, 46], [31, 22], [31, 8], [13, 22]], 4, .8), gold, 0, 0, 0, i * quarter + quarter / 2);
  }
  // A cheerful skull-free warning, on the front and back.
  for (const z of sides) {
    d.add(plate([[0, 9], [9, -7], [-9, -7]], 1, 0), gold, 0, 59, z * 15.3);
    d.add(plate([[-1.2, 5], [1.2, 5], [.8, -1], [-.8, -1]], .6, 0), ink, 0, 58, z * 16);
    d.oval(ink, 0, 54.6, z * 16, 1.3, 1.3, .5);
  }
}

function fuse({ solid: s }: Prop) { s.line(0xd8c39a, 1.6, [0, 9, 0], [0, 2, 6], [0, 0, 14], [0, 5, 20]); }
function strap({ solid: s, marks: d }: Prop) {
  s.add(box(120, 7, 6, 2), 0x393a4a, 0, 0, 0);
  for (const x of [-44, -15, 15, 44]) d.add(plate([[x - 7, -3], [x - 1, -3], [x + 7, 3], [x + 1, 3]], .8, 0), gold, 0, 0, -3.4);
}

function flame({ glow }: Prop) {
  // Tip down, so it can be stretched from the nozzle.
  for (const [top, end, r, tip, color] of [[2, 14, 11, 16, 0xfffbe0], [14, 34, 16, 13, 0xffe04a], [34, 56, 13, 8, 0xff9a1f], [56, 84, 8, .4, 0xf0441a]]) {
    glow.add(disc(tip, end - top, r), color, 0, -(top + end) / 2, 0);
  }
}
function spark({ glow }: Prop) {
  glow.add(plate(star(4, 16, 3), 1, 0), 0xffffff);
  glow.add(plate(star(4, 8, 2.2), 1.6, 0), 0xfff3b0, 0, 0, 0, 0, 0, Math.PI / 4);
}
function dizzy({ solid: s }: Prop) { s.add(plate(star(5, 8, 3.8), 3, 1), 0xffd21c); }

/** Wad of notes held in one hand. */
function wad({ solid: s, marks: d }: Prop) {
  s.add(box(26, 9, 14, 1), 0x3fbf5a, 0, 0, 0);
  for (const y of [-2.4, 0, 2.4]) d.box(0x1f7a3d, 26.3, .7, 14.3, 0, y, 0);
  s.add(box(7, 10.4, 15.4, 1), white, 0, 0, 0);
}

const PROPS = { trophy, glasses, tombstone, mound, flowers, ghost, rocket, fuse, strap, flame, spark, dizzy, wad } as const;
type Name = keyof typeof PROPS | `letter:${string}` | `jaw:${number}`;

function make(name: Name) {
  const p = new Prop();
  const [kind, value] = name.split(':');
  if (kind === 'letter') write(p.solid, value, white, 5.4, 0, 0, 9);
  else if (kind === 'jaw') {
    // A cliff of a chin. The origin is the bottom of the face, at the front.
    const skin = Number(value);
    p.solid.add(loft([[-17, 8, 5, 4], [-14, 13, 8, 3], [-6, 16.5, 10, 0], [2, 21, 12, -5], [8, 23, 12, -9]], 16, .4), skin);
    for (const i of sides) p.solid.oval(skin, i * 5.4, -11, 8.4, 6, 5.6, 5);
    p.marks.line(0x10132c, .8, [0, -6, 12.6], [0, -11, 13], [0, -15.4, 11]);
  } else PROPS[kind as keyof typeof PROPS](p);
  const solid = p.solid.empty ? null : p.solid.build();
  return { solid, marks: p.marks.empty ? null : p.marks.build(), glow: p.glow.empty ? null : p.glow.build() };
}

const paint = new MeshStandardMaterial({ vertexColors: true });
const bright = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const paper = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide });
const shapes = new Map<Name, ReturnType<typeof make>>();

/** A new instance of a shared model, one unit to the centimetre at scale 1. Drop it by removing it from its parent. */
export function createProp(name: Name, graphics: Graphics) {
  let shape = shapes.get(name);
  if (!shape) shapes.set(name, shape = make(name));
  const root = new Group();
  root.name = 'victory:' + name;
  const inner = new Group();
  inner.scale.setScalar(.01);
  root.add(inner);
  for (const [geometry, material] of [[shape.solid, paint], [shape.marks, paint], [shape.glow, bright]] as const) {
    if (!geometry) continue;
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = material === paint;
    inner.add(mesh);
    if (geometry === shape.solid) graphics.outline(mesh, geometry);
  }
  graphics.shade(root);
  return root;
}

// Pieces that are drawn by the dozen. Metres, no ink: their dark edge is part of the model.

const tint = new Color();
/** A banknote made of coloured cells and gently curled, so it reads from both sides without a texture. */
function note() {
  const art = [
    'kkkkkkkkkkkkkkkkkk', 'kccccccccccccccccK', 'kcggggggddggggggcK', 'kcgyggddccddggygcK', 'kcggggdcyycdggggcK',
    'kcggggdcyycdggggcK', 'kcgyggddccddggygcK', 'kcggggggddggggggcK', 'kccccccccccccccccK', 'kkkkkkkkkkkkkkkkkk'];
  const colors: Record<string, number> = { k: 0x14523a, K: 0x14523a, c: 0xdcffd0, g: 0x46c763, d: 0x1c8a48, y: 0xffd21c };
  const [cols, rows, w, h] = [art[0].length, art.length, .3, .16];
  const pos: number[] = [], col: number[] = [];
  const at = (x: number, y: number) => [(x / cols - .5) * w, .022 * Math.sin(x / cols * Math.PI * 1.6), (y / rows - .5) * h];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const [a, b, c, d] = [at(x, y), at(x, y + 1), at(x + 1, y + 1), at(x + 1, y)];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    tint.setHex(colors[art[y][x]]);
    for (let i = 0; i < 6; i++) col.push(tint.r, tint.g, tint.b);
  }
  return finish(pos, col);
}
function finish(pos: number[], col: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function plain(source: BufferGeometry) {
  const g = source.index ? source.toNonIndexed() : source;
  g.deleteAttribute('uv');
  g.setAttribute('color', new Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  return g;
}
const coin = () => new Sculpt().add(disc(7, 2.2).rotateX(quarter), 0xd98a06).add(disc(5.4, 2.8).rotateX(quarter), 0xffd21c)
  .add(plate(star(5, 3.6, 1.7), 3.6, 0), 0xffefa0).build().scale(.01, .01, .01);

export const BITS = {
  note: { make: note, material: paper },
  coin: { make: coin, material: paint },
  /** White, coloured per piece. */
  confetti: { make: () => plain(new BoxGeometry(.05, .012, .075)), material: paint },
  puff: { make: () => plain(new IcosahedronGeometry(1, 2)), material: paint },
  ember: { make: () => plain(new IcosahedronGeometry(1, 0)), material: bright },
} as const;
const bits = new Map<string, BufferGeometry>();
export function bit(kind: keyof typeof BITS) {
  let g = bits.get(kind);
  if (!g) bits.set(kind, g = BITS[kind].make());
  return { geometry: g, material: BITS[kind].material };
}
