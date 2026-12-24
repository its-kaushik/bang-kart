import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, RingGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, type Material, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Graphics } from '../cel';
import { plate } from '../drivers/sculpt';
import { Batch } from '../geometry';
import { plates, random, type Point } from './cells';
import { EXTRAS, type KartParts } from './hosts';
import { band, decal, sheet, slab, stand, strip, tyre, type Surface } from './surface';

export const WHEELS = [
  { id: 'pole-position', name: 'Pole Position' },
  { id: 'neon-circuit', name: 'Neon Circuit' },
  { id: 'road-spikes', name: 'Road Spikes' },
  { id: 'jelly-pop', name: 'Jelly Pop' },
  { id: 'lava-flow', name: 'Lava Flow' },
  { id: 'donut-drift', name: 'Donut Drift' },
] as const;
export type WheelStyle = typeof WHEELS[number]['id'];

const Q = Math.PI / 2;
const RUBBER = 0x292b37, TREAD = 0x3b3d4b, PIT = 0x15161f, YELLOW = 0xffc814, GOLD = 0xf0c077, RED = 0xef1f30, SILVER = 0xd5dbe6;
const NEON = 0x12ecff, PINK = 0xff62bd, CANDY = 0xff9ad6, TEAL = 0x1fd9cc, ROCK = 0x393643, HOT = 0xff7a12, MAGMA = 0xffc02c;
const DOUGH = 0xf0a245, ICING = 0xff85d4, GRAPE = 0x7a2fc4;
const SPRINKLES = [0xffe03a, 0x2fc4ff, 0xff3f5b, 0x5fe06a, 0xffffff, 0xff8a1f];

/** `solid` gets ink, `marks` is flush artwork without ink, `glow` ignores the lighting. */
class Parts {
  readonly solid = new Batch();
  readonly marks = new Batch();
  readonly glow = new Batch();
}

interface Shape { base: number; profile: number; tread(p: Parts, s: Surface, small: boolean): void; face(p: Parts, r: number, x: number, depth: number, side: number, small: boolean): void }

const spokes = (p: Batch, colour: number, count: number, make: () => BufferGeometry, x: number, side: number, phase = 0) => {
  for (let i = 0; i < count; i++) p.add(make().rotateZ(phase + i / count * 2 * Math.PI).rotateY(side * Q), colour, x);
};
const face = (g: BufferGeometry, side: number) => g.rotateY(side * Q);
/** Flat ring facing outward. */
const annulus = (inner: number, outer: number, side: number, n = 28) => face(new RingGeometry(inner, outer, n), side);
const lip = (r: number, thickness: number, side: number) => face(new TorusGeometry(r, thickness, 6, 28), side);
const cap = (r: number, depth: number, n = 6) => new CylinderGeometry(r, r, depth, n).rotateZ(Q);

const STYLES: Record<WheelStyle, Shape> = {
  'pole-position': {
    base: RUBBER, profile: .3,
    tread(p, s) {
      const w = s.half * .19;
      for (const v of [-1, 1]) p.marks.add(sheet(s, v * s.half * .3 - w, v * s.half * .3 + w, s.length * .0025, 44, 1), YELLOW);
    },
    face(p, r, x, depth, side) {
      p.solid.add(lip(r * .93, r * .09, side), GOLD, x);
      spokes(p.solid, GOLD, 6, () => plate([[-r * .11, r * .16], [r * .11, r * .16], [r * .19, r * .9], [-r * .19, r * .9]], depth * .5, 0), x - side * depth * .3, side);
      p.solid.add(cap(r * .25, depth), RED, x);
    },
  },
  'neon-circuit': {
    base: RUBBER, profile: .34,
    tread(p, s, small) {
      const n = small ? 7 : 9, step = s.length / n, w = s.half * .8, arm = Math.min(step * .42, w * .8), thick = step * .36;
      for (let i = 0; i < n; i++) {
        const u = i * step;
        // Points lead in the direction of travel over the top of the wheel.
        p.glow.add(decal(s, [[u, w], [u + arm, 0], [u, -w], [u + thick, -w], [u + thick + arm, 0], [u + thick, w]]as Point[], s.length * .003), NEON);
      }
    },
    face(p, r, x, depth, side) {
      p.glow.add(lip(r * .95, r * .075, side), NEON, x);
      spokes(p.solid, 0x565a70, 7, () => plate([[-r * .07, r * .2], [r * .13, r * .24], [r * .34, r * .8], [r * .02, r * .86]], depth * .3, 0).rotateY(.5), x - side * depth * .4, side);
      p.glow.add(lip(r * .23, r * .06, side), NEON, x);
      p.solid.add(cap(r * .19, depth, 12), PIT, x - side * depth * .1);
    },
  },
  'road-spikes': {
    base: 0x23242e, profile: .36,
    tread(p, s, small) {
      if (s.reach === s.half) {
        // Pads and tracks get low rivets on a red band, so nothing sticks out.
        p.marks.add(sheet(s, -s.half * .72, s.half * .72, .003, 36, 1), RED);
        const count = Math.round(s.length / .115);
        for (let i = 0; i < count; i++) p.solid.add(stand(s, new SphereGeometry(s.half * .36, 7, 4, 0, 2 * Math.PI, 0, Q).scale(1, .6, 1), (i + .5) / count * s.length, 0, .002), SILVER);
        return;
      }
      const n = small ? 8 : 11, step = s.length / n, cone = Math.min(step * .24, s.half * .27), tall = s.length * STUD;
      for (let i = 0; i < n; i++) for (const v of [-1, 1]) {
        const u = (i + (v > 0 ? .5 : 0)) * step;
        p.solid.add(slab(s, [[u - step * .42, v * s.half * .06], [u + step * .42, v * s.half * .06], [u + step * .42, v * s.half * 1.12], [u - step * .42, v * s.half * 1.12]], -tall * .1, tall * .34, step * .07), TREAD);
        p.solid.add(stand(s, new ConeGeometry(cone, tall * .68, 6).translate(0, tall * .34, 0), u, v * s.half * .58, tall * .32), SILVER);
      }
    },
    face(p, r, x, depth, side, small) {
      p.solid.add(face(plateRing(r * .66, r * 1.02, depth * .7), side), RED, x - side * depth * .2);
      const n = small ? 6 : 8;
      for (let i = 0; i < n; i++) {
        const a = i / n * 2 * Math.PI;
        p.solid.add(new SphereGeometry(r * .09, 7, 5), SILVER, x + side * depth * .16, Math.cos(a) * r * .84, Math.sin(a) * r * .84);
      }
      p.solid.add(cap(r * .42, depth * .5, 12), 0x4b4d5d, x - side * depth * .35);
      p.solid.add(cap(r * .22, depth * .8, 8), 0x757a8c, x - side * depth * .2);
    },
  },
  'jelly-pop': {
    base: PINK, profile: .52,
    tread(p, s, small) {
      const lift = s.length * .0025;
      // Fixed highlights stand in for see-through jelly.
      for (const v of [-1, 1]) p.marks.add(sheet(s, v * s.half * .74, v * s.half * .88, lift, 36, 1), CANDY);
      const rand = random(77), n = small ? 10 : 20;
      for (let i = 0; i < n; i++) {
        const r = s.half * (i % 3 ? .13 + rand() * .07 : .25), u = (i + rand() * .5) / n * s.length;
        const v = ((i * 2 % 5) / 4 - .5) * s.half * 1.1;
        const dot = (k: number, du: number, dv: number) => decal(s, Array.from({ length: 10 }, (_, j): Point =>
          [u + du * r + Math.cos(j * Math.PI / 5) * r * k, v + dv * r + Math.sin(j * Math.PI / 5) * r * k]), lift * (k < 1 ? 1.8 : 1), s.length);
        p.marks.add(dot(1, 0, 0), 0xffb4e2);
        p.marks.add(dot(.45, .25, .3), 0xffffff);
      }
      const glints = small ? 3 : 4;
      for (let i = 0; i < glints; i++) for (const v of [-1, 1]) {
        const u = (i + (v > 0 ? .5 : 0)) / glints * s.length;
        p.marks.add(sheet(s, v * s.half * 1.02, v * s.half * 1.2, lift, 6, 1, u, u + s.length * .1), 0xffffff);
      }
    },
    face(p, r, x, depth, side) {
      p.solid.add(lip(r * .94, r * .1, side), TEAL, x);
      spokes(p.solid, TEAL, 6, () => plate([[-r * .13, r * .16], [r * .13, r * .16], [r * .17, r * .9], [-r * .17, r * .9]], depth * .5, 0), x - side * depth * .3, side);
      p.solid.add(cap(r * .29, depth, 14), 0x5ff0e2, x);
    },
  },
  'lava-flow': {
    base: HOT, profile: .5,
    tread(p, s, small) {
      const cols = small ? 7 : 9, gap = s.length / cols * .17, rand = random(small ? 311 : 129), high = s.length * LAVA;
      const wide = s.reach > s.half ? s.half * 1.25 : s.half, rows = s.reach > s.half ? 3 : 2;
      const seeds: Point[] = [];
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) seeds.push([
        (i + (j % 2) * .5 + (rand() - .5) * .5) * s.length / cols, ((j + .5) / rows * 2 - 1) * wide * .92 + (rand() - .5) * wide * .3]);
      const around: Point[] = [...seeds, ...seeds.map(([u, v]): Point => [u - s.length, v]), ...seeds.map(([u, v]): Point => [u + s.length, v])];
      for (const [i, cell] of plates(around, [-s.length, -wide, s.length * 2, wide], gap, seeds.length).entries())
        if (cell.length > 2) p.solid.add(slab(s, cell, -high * .3, high, gap * .5), i % 3 ? ROCK : 0x4c4856);
      if (s.reach === s.half) return;
      const n = small ? 7 : 9;
      for (const v of [-1, 1]) for (let i = 0; i < n; i++) {
        const u = (i + (v > 0 ? .3 : 0)) * s.length / n, w = s.length / n;
        const cell: Point[] = [[u + gap * .8, wide + gap * .7], [u + w - gap * .8, wide + gap * .7], [u + w - gap * 1.7, s.reach * .97], [u + gap * 1.7, s.reach * .97]];
        p.solid.add(slab(s, cell.map(([a, b]): Point => [a, b * v]), -high * .2, high * .6, gap * .3), i % 3 ? ROCK : 0x4c4856);
      }
    },
    face(p, r, x, depth, side) {
      p.glow.add(annulus(0, r * .96, side), 0xff6a0c, x - side * depth * .82);
      p.glow.add(lip(r * .97, r * .055, side), MAGMA, x - side * depth * .3);
      spokes(p.solid, ROCK, 6, () => plate([[-r * .12, r * .3], [r * .12, r * .3], [r * .3, r * .78], [r * .16, r * .9], [-r * .2, r * .88], [-r * .28, r * .74]], depth * .5, 0), x - side * depth * .4, side);
      p.solid.add(lip(r * .27, r * .1, side), ROCK, x - side * depth * .15);
      p.glow.add(cap(r * .24, depth * .7, 14), MAGMA, x - side * depth * .12);
    },
  },
  'donut-drift': {
    base: DOUGH, profile: .72,
    tread(p, s, small) {
      const lift = s.length * ICED;
      const round = s.reach > s.half, n = small ? 7 : 9;
      const drip = (u: number, phase: number) => {
        // Uneven runs of icing, each with a rounded end.
        const a = u / s.length * n + phase, k = Math.floor(a), f = a - k;
        const long = .35 + .65 * (((((k % n) + n) % n) * 5 + 2) % n) / (n - 1);
        return Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)) * long;
      };
      const base = round ? s.half * .98 : s.half * .3, run = round ? Math.min(s.half * .75, (s.reach - s.half) * .8) : s.half * .55;
      const hi = (u: number) => round ? base + run * drip(u, 0) : s.half;
      const lo = (u: number) => -base - run * drip(u, .5);
      p.solid.add(sheet(s, lo, hi, lift, n * 8, round ? 8 : 2), ICING);
      const rand = random(53), count = small ? 14 : 24;
      for (let i = 0; i < count; i++) {
        const size = Math.min(s.length * .011, s.half * .1);
        const v = round ? ((i * 3 % 7) / 6 - .5) * 2 * s.half * .92 : s.half * (.1 + .6 * (i % 2));
        p.marks.add(stand(s, new CapsuleGeometry(size, size * 2.9, 2, 6).rotateX(Q), (i + rand() * .4) / count * s.length, v, lift + size * .2, rand() * Math.PI), SPRINKLES[i % 6]);
      }
    },
    face(p, r, x, depth, side, small) {
      p.solid.add(lip(r * .92, r * .13, side), GRAPE, x - side * depth * .1);
      p.solid.add(annulus(0, r * .9, side), 0x4a1a86, x - side * depth * .5);
      p.solid.add(lip(r * .34, r * .1, side), GRAPE, x - side * depth * .3);
      const n = small ? 5 : 6;
      for (let i = 0; i < n; i++) {
        const a = i / n * 2 * Math.PI;
        p.solid.add(new SphereGeometry(r * .115, 7, 5), SILVER, x - side * depth * .3, Math.cos(a) * r * .63, Math.sin(a) * r * .63);
      }
    },
  },
};

function plateRing(inner: number, outer: number, depth: number) {
  const n = 28, at = (r: number, z: number, i: number) => [Math.cos(i / n * 2 * Math.PI) * r, Math.sin(i / n * 2 * Math.PI) * r, z];
  const pos: number[] = [];
  for (let i = 0; i < n; i++) for (const [r0, z0, r1, z1] of [[inner, depth / 2, outer, depth / 2], [outer, depth / 2, outer, -depth / 2], [inner, -depth / 2, inner, depth / 2]]) {
    const a = at(r0, z0, i), b = at(r1, z1, i), c = at(r1, z1, i + 1), d = at(r0, z0, i + 1);
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Heights as fractions of the circumference. Tyres shrink by them, so nothing passes the stock radius. */
const STUD = .034, LAVA = .009, ICED = .007;
const RAISED: Record<WheelStyle, number> = {
  'pole-position': .0025, 'neon-circuit': .003, 'road-spikes': STUD, 'jelly-pop': .0045, 'lava-flow': LAVA, 'donut-drift': .0205,
};

interface Baked { all: BufferGeometry; hull: BufferGeometry; glow: BufferGeometry | null }
function bake(p: Parts): Baked {
  const hull = p.solid.build();
  return {
    hull, all: p.marks.empty ? hull : mergeGeometries([hull, p.marks.build()]),
    glow: p.glow.empty ? null : p.glow.build(),
  };
}

/** Complete wheel with its axle along X, inside the given radius and overall width. */
function wheel(style: WheelStyle, radius: number, width: number, closed: boolean) {
  const look = STYLES[style], p = new Parts(), small = radius < .24;
  // The highest point of each style lands just inside the stock radius.
  const r = radius * .995 / (1 + 2 * Math.PI * RAISED[style]);
  const half = width / 2 * .93, rim = r * .62;
  const s = tyre(r, half, rim, look.profile);
  (style === 'lava-flow' ? p.glow : p.solid).add(sheet(s, -s.reach, s.reach, 0, small ? 24 : 32, small ? 10 : 14), look.base);
  if (style === 'lava-flow') p.solid.add(new CylinderGeometry(rim, rim, half * 1.8, 20, 1, true).rotateZ(Q), ROCK);
  look.tread(p, s, small);
  const depth = closed ? width * .05 : width * .16;
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - depth / 2);
    p.solid.add(annulus(0, rim * 1.02, side), PIT, x - side * depth);
    look.face(p, rim * .93, x, depth, side, small);
  }
  const made = bake(p);
  const shapes = new Set([made.all, made.hull, made.glow]);
  // Hub details on a shallow face can stand a few millimetres proud. Ease them back inside.
  const over = Math.max(...[...shapes].map(g => g ? size(g).width : 0)) / width;
  if (over > 1) for (const g of shapes) g?.scale(1 / over, 1, 1);
  return made;
}

/** Sleeve and top disc for a hover pad, centred on the sleeve with its axis upright. */
function pad(style: WheelStyle, radius: number, height: number) {
  const look = STYLES[style], p = new Parts();
  const s = band(radius, height);
  (style === 'lava-flow' ? p.glow : p.solid).add(sheet(s, -height / 2, height / 2, 0, 36, 1), look.base);
  look.tread(p, s, false);
  const inner = radius * .6;
  // Same hub as the road wheels, laid flat round the pad's own centre cap.
  const top = plateRing(inner, radius, height * .1).rotateX(-Q);
  p.solid.add(top, style === 'lava-flow' ? ROCK : look.base, 0, height * .46);
  const accent: Record<WheelStyle, [number, keyof Parts]> = {
    'pole-position': [GOLD, 'solid'], 'neon-circuit': [NEON, 'glow'], 'road-spikes': [RED, 'solid'],
    'jelly-pop': [TEAL, 'solid'], 'lava-flow': [MAGMA, 'glow'], 'donut-drift': [GRAPE, 'solid'],
  };
  const [colour, layer] = accent[style];
  p[layer].add(new TorusGeometry(radius * .7, radius * .055, 6, 28).rotateX(Q), colour, 0, height * .5);
  return bake(p);
}

/** Flat run of tread for the outside of a track, facing +X. */
function trim(style: WheelStyle, length: number, height: number) {
  const look = STYLES[style], p = new Parts(), s = strip(length, height);
  (style === 'lava-flow' ? p.glow : p.solid).add(new BoxGeometry(.012, height, length), look.base, -.006);
  look.tread(p, s, true);
  return bake(p);
}

const cache = new Map<string, Baked>();
function cached(key: string, make: () => Baked) {
  let shape = cache.get(key);
  if (!shape) cache.set(key, shape = make());
  return shape;
}

const matt = new MeshStandardMaterial({ vertexColors: true });
const glossy = new MeshPhysicalMaterial({ vertexColors: true });
const bright = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const finish = (style: WheelStyle) => style === 'jelly-pop' || style === 'donut-drift' ? glossy : matt;

/** Radius to ask for so the tyre itself, under any studs or icing, reaches `radius`. */
const cover = (style: WheelStyle, radius: number) => style === 'road-spikes' ? radius * 1.14 : radius * (1 + 2 * Math.PI * RAISED[style]) / .995;

function toonOf(source: MeshStandardMaterial, graphics: Graphics) {
  const probe = new Mesh(new BufferGeometry(), source as Material);
  graphics.shade(probe);
  return probe.material;
}

function size(g: BufferGeometry) {
  // From the vertices, so a stock tread block that sticks out still counts.
  const p = g.attributes.position;
  let radius = 0, half = 0;
  for (let i = 0; i < p.count; i++) {
    radius = Math.max(radius, Math.hypot(p.getY(i), p.getZ(i)));
    half = Math.max(half, Math.abs(p.getX(i)));
  }
  return { radius, width: half * 2 };
}

/** One wheel on its own, for thumbnails and close-ups. */
export function createWheel(id: string, graphics: Graphics, radius = .38, width = .36) {
  if (!Object.hasOwn(STYLES, id)) return null;
  const style = id as WheelStyle;
  const root = new Group();
  add(root, cached(`${style}:${radius}:${width}`, () => wheel(style, radius, width, false)), style, graphics);
  return root;
}

function add(parent: Object3D, shape: Baked, style: WheelStyle, graphics: Graphics) {
  const mesh = new Mesh(shape.all, toonOf(finish(style), graphics));
  mesh.castShadow = true;
  parent.add(mesh);
  graphics.outline(mesh, shape.hull);
  const skin = [mesh as Mesh];
  if (shape.glow) {
    const glow = new Mesh(shape.glow, bright);
    mesh.add(glow);
    skin.push(glow);
  }
  return skin;
}

/**
 * Dresses a kart's running gear. The host's own wheel nodes keep turning and steering; only what
 * they draw changes. Null for Stock and unknown IDs, which leave the kart untouched.
 */
export function mountWheels(id: string, bodyId: string, body: KartParts, graphics: Graphics) {
  if (!Object.hasOwn(STYLES, id)) return null;
  const style = id as WheelStyle;
  const skin: Mesh[] = [], added: Object3D[] = [], pads: Group[] = [];
  const stock: { spin: Mesh; geometry: BufferGeometry; material: Material | Material[]; ink: Object3D[] }[] = [];

  for (const { spin } of body.wheels) {
    const { x, y } = spin.scale;
    const { radius, width } = size(spin.geometry);
    const r = radius * y, w = width * x;
    // Bunker's belts cover all but the outermost slice of its rollers, so their hubs sit flush.
    const flush = bodyId === 'bunker';
    const shape = cached(`${style}:${r.toFixed(3)}:${w.toFixed(3)}:${x}:${y}:${flush}`, () => {
      const made = wheel(style, r, w, flush);
      // Undo the host's stretch, so hubs stay round and sprinkles keep their shape.
      for (const g of new Set([made.all, made.hull, made.glow])) g?.scale(1 / x, 1 / y, 1 / y);
      return made;
    });
    const ink = spin.children.filter(o => o instanceof Mesh && o.material instanceof ShaderMaterial && o.visible);
    stock.push({ spin, geometry: spin.geometry, material: spin.material, ink });
    for (const o of ink) o.visible = false;
    spin.geometry = shape.all;
    spin.material = toonOf(finish(style), graphics);
    const before = spin.children.length;
    graphics.outline(spin, shape.hull);
    if (shape.glow) {
      const glow = new Mesh(shape.glow, bright);
      spin.add(glow);
      skin.push(glow);
    }
    added.push(...spin.children.slice(before));
  }

  const extras = Object.hasOwn(EXTRAS, bodyId) ? EXTRAS[bodyId] : [];
  for (const e of extras) {
    const holder = new Group();
    holder.position.set(...e.at);
    holder.rotation.set(...(e.turn ?? [0, 0, 0]));
    const key = `${style}:${e.kind}:${e.radius}:${e.width}`;
    const shape = cached(key, () => e.kind === 'pad' ? pad(style, e.radius, e.width)
      : e.kind === 'trim' ? trim(style, e.radius, e.width) : wheel(style, cover(style, e.radius), e.width, true));
    skin.push(...add(holder, shape, style, graphics));
    body[e.on].add(holder);
    if (e.kind === 'pad') pads.push(holder);
    added.push(holder);
  }

  let released = false;
  return {
    id: style,
    /** Extra meshes to include in a damage flash. The host's own wheel meshes are not repeated here. */
    skin,
    /** Hover pad sleeves, on the one body that has pads instead of wheels. */
    pads,
    /** Puts the original wheels back. Safe to call twice. */
    release() {
      if (released) return;
      released = true;
      for (const o of added) o.removeFromParent();
      for (const { spin, geometry, material, ink } of stock) {
        spin.geometry = geometry;
        spin.material = material;
        for (const o of ink) o.visible = true;
      }
    },
  };
}
