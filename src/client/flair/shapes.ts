import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry, OctahedronGeometry, Path, Shape, SphereGeometry, TorusGeometry, Vector2,
} from 'three';
import { loft, plate, quarter, Sculpt, sides } from '../drivers/sculpt';

/** Original low-poly shapes for the animated cosmetics, in metres unless noted. Built on first use and kept for the page. */
const cache = new Map<string, BufferGeometry>();
const lazy = (key: string, make: () => BufferGeometry) => () => {
  let g = cache.get(key);
  if (!g) cache.set(key, g = make());
  return g;
};
const one = (g: BufferGeometry, color = 0xffffff) => new Sculpt().add(g, color).build();

type Point = [number, number];
export function starPoints(points: number, outer: number, inner: number, jitter: (i: number) => number = () => 1): Point[] {
  return Array.from({ length: points * 2 }, (_, i) => {
    const a = i / points * Math.PI, r = (i % 2 ? inner : outer) * jitter(i);
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
}
/** Uneven spikes that are the same on every visit. */
const ragged = (i: number) => [1, 1, 0.8, 0.95, 1.08, 1.05, 0.76, 0.98, 0.94, 0.9][i % 10];

// Particles

export const puff = lazy('puff', () => {
  const b = new Sculpt();
  for (const [x, y, z, r] of [[0, 0, 0, .36], [.27, .05, .06, .25], [-.26, .02, .1, .27], [.05, .25, -.03, .26], [-.05, -.1, -.25, .25], [.1, -.05, .28, .24]]) {
    b.add(new IcosahedronGeometry(r, 2), 0xffffff, x, y, z);
  }
  return b.build();
});
/** A simpler puff, because a slide leaves so many. */
export const cloud = lazy('cloud', () => {
  const b = new Sculpt();
  for (const [x, y, z, r] of [[0, 0, 0, .36], [.27, .06, .06, .25], [-.25, .02, .1, .27], [.02, .24, -.05, .26]]) b.add(new IcosahedronGeometry(r, 1), 0xffffff, x, y, z);
  return b.build();
});
/** Uneven star, for the hot spot where a wheel meets the road. */
export const flare = lazy('flare', () => one(plate(starPoints(7, .5, .2, ragged), .02, 0)));
/** Sharp printed star for a ram, taller points than the hot spot of a drift. */
export const pow = lazy('pow', () => one(plate(starPoints(9, .5, .27, ragged), .02, 0)));
/** A wavy stroke, as comics draw rising heat. A metre tall, facing +Z. */
export const waft = lazy('waft', () => {
  const at = (i: number) => i / 12, bend = (t: number) => .11 * Math.sin(t * Math.PI * 2.6), thick = (t: number) => .012 + .05 * Math.sin(Math.PI * t);
  const up = Array.from({ length: 13 }, (_, i): Point => [bend(at(i)) + thick(at(i)), at(i) - .5]);
  const down = Array.from({ length: 13 }, (_, i): Point => [bend(at(12 - i)) - thick(at(12 - i)), .5 - at(i)]);
  return one(plate([...up, ...down], .02, 0));
});
/** A curved stroke of wind round the origin, a metre out, facing +Z. It thickens the way it turns, anticlockwise from the front. */
export const gust = lazy('gust', () => {
  const n = 14, at = (i: number, out: number): Point => {
    const t = i / n, a = t * 1.75, r = 1 + out * .085 * Math.sin(Math.PI * t ** 1.8);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  return one(plate([...Array.from({ length: n + 1 }, (_, i) => at(i, 1)), ...Array.from({ length: n - 1 }, (_, i) => at(n - 1 - i, -1))], .03, 0));
});
/** Thin ring facing +Z. */
export const hoop = lazy('hoop', () => one(new TorusGeometry(.5, .035, 4, 32)));
export const flame = lazy('flame', () => one(new LatheGeometry(
  [[.001, 0], [.09, .01], [.15, .1], [.175, .22], [.165, .38], [.12, .58], [.06, .8], [.001, 1]].map(([r, y]) => new Vector2(r, y)), 16).rotateX(quarter)));
export const tongue = lazy('tongue', () => one(new LatheGeometry(
  [[.001, -.5], [.05, -.25], [.13, .05], [.16, .22], [.11, .38], [.001, .46]].map(([r, y]) => new Vector2(r, y)), 10).rotateX(quarter)));
export const bolt = lazy('bolt', () => one(new BoxGeometry(1, 1, 1).translate(0, 0, .5)));
export const spark = lazy('spark', () => one(new OctahedronGeometry(.5).scale(.3, .3, 1)));
export const star = lazy('star', () => one(plate(starPoints(5, .5, .24), .12, .04)));
export const twinkle = lazy('twinkle', () => one(plate(starPoints(4, .55, .13), .1, .03)));
export const cube = lazy('cube', () => one(new BoxGeometry(1, 1, 1)));
export const drop = lazy('drop', () => one(loft([[-.5, .03, .03], [-.3, .16, .16], [0, .3, .3], [.25, .27, .27], [.42, .12, .12]], 10).rotateX(quarter)));
export const bubble = lazy('bubble', () => one(new SphereGeometry(.5, 20, 14)));
export const clod = lazy('clod', () => one(new IcosahedronGeometry(.5, 0)));

const voxels = (rows: string[]) => lazy('voxels:' + rows.join('/'), () => {
  const b = new Sculpt(), w = rows[0].length, h = rows.length, u = 1 / w;
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '.') b.box(c === 'o' ? 0x15132e : 0xffffff, u, u, u * 1.6, (x - (w - 1) / 2) * u, ((h - 1) / 2 - y) * u, 0);
  }));
  return b.build();
});
/** Sprites drawn for this game. */
export const imp = voxels(['.#...#.', '#######', '#o###o#', '#######', '.#####.', '#.#.#.#']);
export const heart = voxels(['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']);

/** These appear by the dozen, so small parts get few faces. */
class Toy extends Sculpt {
  override oval(color: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, roll = 0, yaw = 0, pitch = 0) {
    const r = Math.max(rx, ry, rz), n = r >= .2 ? 14 : r >= .08 ? 9 : 6;
    this.add(new SphereGeometry(1, n, Math.round(n * .65)).scale(rx, ry, rz), color, x, y, z, yaw, pitch, roll);
  }
}

/** About a metre long, facing +Z, with its centre near the waterline. */
export const duck = lazy('duck', () => {
  const b = new Toy(), yellow = 0xffd21c, deep = 0xffb30a;
  b.oval(yellow, 0, -.1, -.05, .36, .27, .43);
  b.oval(yellow, 0, .07, -.42, .16, .13, .19, 0, 0, .6);
  b.oval(yellow, 0, .32, .16, .245, .24, .24);
  for (const s of sides) {
    b.oval(deep, s * .33, -.03, -.08, .07, .15, .25, s * .25);
    b.oval(0xffffff, s * .11, .39, .355, .065, .08, .04);
    b.oval(0x15132e, s * .1, .39, .387, .038, .052, .025);
  }
  b.oval(0xff7418, 0, .27, .42, .135, .05, .14);
  b.oval(0xe85a08, 0, .235, .4, .1, .035, .1);
  return b.build();
});

/** About a metre tall, facing +Z. Wings are separate so they can flap. */
export const chicken = lazy('chicken', () => {
  const b = new Toy(), white = 0xfff8ea, red = 0xf0303a, orange = 0xffa114;
  b.oval(white, 0, -.02, -.02, .31, .3, .36);
  b.oval(white, 0, .26, .17, .2, .25, .19);
  b.oval(white, 0, .4, .2, .19, .18, .18);
  for (const [y, z, r] of [[.6, .1, .075], [.64, .2, .09], [.59, .3, .07]]) b.oval(red, 0, y, z, .045, r, r);
  b.add(new CylinderGeometry(.001, .075, .17, 6).rotateX(quarter), orange, 0, .38, .44);
  b.oval(red, 0, .26, .385, .045, .08, .04);
  for (const s of sides) {
    // Wide, startled eyes.
    b.oval(0xffffff, s * .105, .45, .335, .075, .09, .05);
    b.oval(0x15132e, s * .105, .45, .378, .03, .036, .02);
    b.add(new CylinderGeometry(.022, .022, .24, 6), orange, s * .12, -.38, .02);
    for (const a of [-.5, 0, .5]) b.box(orange, .03, .03, .15, s * .12 + Math.sin(a) * .06, -.5, .08, a);
  }
  for (const a of [-.4, 0, .4]) b.oval(white, a * .28, .17, -.37, .06, .2, .1, -a, 0, -.55);
  return b.build();
});
/** Hinged at the origin, reaching along +X. */
export const wing = lazy('wing', () => {
  const b = new Toy();
  b.oval(0xfff8ea, .17, 0, 0, .19, .05, .17);
  for (const [x, z, r] of [[.34, .08, .13], [.37, -.03, .13], [.32, -.14, .12]]) b.oval(0xf6e6cf, x, 0, z, r, .035, .06);
  return b.build();
});
export const feather = lazy('feather', () => one(plate([[0, -.5], [.07, -.3], [.15, -.05], [.13, .25], [.02, .5], [-.1, .28], [-.13, -.02], [-.05, -.3]], .03, .012)));

// Lettering. Drawn as solid shapes, so nothing depends on a font.

const poly = (points: Point[], ...holes: Point[][]) => {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  shape.holes.push(...holes.map((h) => new Path(h.map(([x, y]) => new Vector2(x, y)))));
  return shape;
};
const GLYPHS: Record<string, () => Shape> = {
  B: () => poly([[-.42, -.5], [.2, -.5], [.42, -.32], [.42, -.1], [.27, .03], [.38, .16], [.38, .34], [.18, .5], [-.42, .5]],
    [[-.13, .13], [-.13, .28], [.08, .28], [.13, .2], [.08, .13]], [[-.13, -.27], [-.13, -.1], [.11, -.1], [.16, -.19], [.11, -.27]]),
  O: () => poly([[-.2, -.5], [.2, -.5], [.45, -.25], [.45, .25], [.2, .5], [-.2, .5], [-.45, .25], [-.45, -.25]],
    [[-.08, -.24], [-.16, -.14], [-.16, .14], [-.08, .24], [.08, .24], [.16, .14], [.16, -.14], [.08, -.24]]),
  M: () => poly([[-.54, -.5], [-.25, -.5], [-.25, .04], [0, -.26], [.25, .04], [.25, -.5], [.54, -.5], [.54, .5], [.27, .5], [0, .16], [-.27, .5], [-.54, .5]]),
  R: () => poly([[-.4, -.5], [-.13, -.5], [-.13, -.16], [.1, -.5], [.44, -.5], [.17, -.1], [.38, .06], [.38, .32], [.18, .5], [-.4, .5]],
    [[-.13, .08], [-.13, .27], [.08, .27], [.13, .18], [.08, .08]]),
  I: () => poly([[-.15, -.5], [.15, -.5], [.15, .5], [-.15, .5]]),
  P: () => poly([[-.4, -.5], [-.12, -.5], [-.12, -.13], [.18, -.13], [.4, .06], [.4, .32], [.2, .5], [-.4, .5]],
    [[-.12, .1], [-.12, .27], [.09, .27], [.14, .18], [.09, .1]]),
};
const glyph = (letter: string, depth: number, bevel: number) =>
  new ExtrudeGeometry(GLYPHS[letter](), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }).translate(0, 0, -depth / 2);
/** Red block with a yellow face. */
const letter = (l: string) => lazy('letter:' + l, () => new Sculpt().add(glyph(l, .22, .05), 0xe0162b).add(glyph(l, .04, 0), 0xffe12e, 0, 0, .175).build());
export const LETTERS = { B: letter('B'), O: letter('O'), M: letter('M') };

/** Burst behind the word: one flat star per layer, and printed dots on the last. */
const burst = (key: string, scale: number, color: number, dots = 0) => lazy(key, () => {
  const b = new Sculpt().add(plate(starPoints(13, 1.75 * scale, 1.16 * scale, ragged), .06, .02), color);
  if (dots) for (let y = -4; y <= 4; y++) for (let x = -5; x <= 5; x++) {
    const px = (x + (y % 2 ? .5 : 0)) * .22, py = y * .2, r = Math.hypot(px, py);
    // Dots shrink towards the middle, as in halftone print.
    if (r > .35 && r < .86) b.add(new CylinderGeometry(.012 + r * .06, .012 + r * .06, .02, 10).rotateX(quarter), dots, px, py, .05);
  }
  return b.build();
});
export const BURSTS = [burst('burst:outer', 1.12, 0xe0162b), burst('burst:mid', .92, 0xff8a14), burst('burst:inner', .7, 0xfff3c8, 0xffc42a)];

// Memorial

export const tombstone = lazy('tombstone', () => {
  const b = new Sculpt(), stone = 0xa9b2c8, dark = 0x6d7590, cut = 0x3a4060;
  const arch: Point[] = [[-.52, 0], [.52, 0], [.52, .82]];
  for (let i = 1; i < 12; i++) arch.push([Math.cos(i / 12 * Math.PI) * .52, .82 + Math.sin(i / 12 * Math.PI) * .46]);
  arch.push([-.52, .82]);
  b.add(plate(arch, .24, .035), stone);
  b.add(plate([[-.68, -.02], [.68, -.02], [.64, .18], [-.64, .18]], .46, .03), dark);
  ['R', 'I', 'P'].forEach((l, i) => b.add(glyph(l, .03, 0).scale(.34, .4, 1), cut, [-.3, 0, .27][i], .82, .165));
  b.box(cut, .56, .035, .02, 0, .5, .165).box(cut, .36, .035, .02, 0, .4, .165);
  // Chips and a crack.
  b.add(plate([[-.5, .42], [-.36, .36], [-.4, .28], [-.24, .2], [-.37, .24], [-.33, .33], [-.5, .37]], .015, 0), cut, 0, 0, .162);
  return b.build();
});
/** Rooted at the origin, so it can grow and sway. */
export const flower = lazy('flower', () => {
  const b = new Sculpt();
  b.line(0x2f9e3f, .022, [0, 0, 0], [.03, .2, .01], [0, .42, .03]);
  b.oval(0x43c04f, .09, .15, .01, .1, .025, .045, .5);
  b.oval(0x43c04f, -.08, .23, .01, .09, .025, .04, -.6);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    b.oval(0xff5fa8, Math.cos(a) * .115, .46 + Math.sin(a) * .115, .05, .075, .055, .03, a);
  }
  b.oval(0xffd52e, 0, .46, .07, .07, .07, .045);
  return b.build();
});
export const mound = lazy('mound', () => {
  const b = new Sculpt();
  b.oval(0x7a4b35, 0, 0, .02, .92, .16, .52);
  for (const [x, z, r] of [[-.7, .3, .13], [.62, .4, .15], [.8, -.1, .11], [-.86, -.05, .12], [-.2, .5, .1]]) b.add(new IcosahedronGeometry(r, 0), 0x91593d, x, .05, z);
  return b.build();
});

// Abduction

export const saucer = lazy('saucer', () => {
  const b = new Sculpt();
  b.add(loft([[-.2, .34, .34], [-.12, .6, .6], [0, 1.2, 1.2], [.07, 1.17, 1.17], [.2, .66, .66], [.25, .5, .5]], 28), 0xb9c4dc);
  b.add(new TorusGeometry(1.17, .055, 6, 32).rotateX(quarter), 0x8a56e8, 0, .03, 0);
  b.add(new CylinderGeometry(.36, .3, .06, 20), 0x54f58a, 0, -.215, 0);
  // Pilot under the dome.
  b.oval(0x6fe04a, 0, .43, .03, .17, .19, .16);
  for (const s of sides) b.oval(0x15132e, s * .07, .45, .165, .05, .075, .035, s * .4);
  return b.build();
});
export const dome = lazy('dome', () => one(new SphereGeometry(.5, 20, 8, 0, Math.PI * 2, 0, quarter).scale(1, .95, 1)));
export const lamp = lazy('lamp', () => one(new SphereGeometry(.09, 10, 8)));
export const beam = lazy('beam', () => one(new CylinderGeometry(.3, 1.35, 1, 28, 1, true).translate(0, -.5, 0)));

// Vortex

export const orb = lazy('orb', () => one(new SphereGeometry(1, 28, 20)));

// Ghost

/** Trailing robe in centimetres, to match the drivers. Hangs from the waist. */
export const robe = lazy('robe', () => {
  const g = loft([[-62, 1, 1, -30], [-46, 6, 6, -25], [-28, 13, 12, -19], [-10, 19, 16, -15], [6, 21, 17, -14], [16, 17, 14, -14]], 18);
  return new Sculpt().add(g, 0xffffff, 0, 72, -10).build();
});
export const halo = lazy('halo', () => one(new TorusGeometry(.2, .03, 8, 28).rotateX(quarter), 0xffe14a));
