import { type BufferGeometry, CapsuleGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, OctahedronGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { box, loft, plate, quarter, Sculpt, sides } from '../drivers/sculpt';
import { Batch } from '../geometry';

/** Original models for Ruko Zara and Paisa Double, in metres. Built on first use and shared by every copy. */
const cache = new Map<string, BufferGeometry>();
const lazy = (key: string, make: () => BufferGeometry) => () => {
  let g = cache.get(key);
  if (!g) cache.set(key, g = make());
  return g;
};
const INK = 0x1b1d2e, WHITE = 0xffffff, ICE = 0x8fe6ff, DEEP = 0x1f8fe0, GOLD = 0xffc21c, PALE = 0xffed9a, AMBER = 0xe88a08, RED = 0xf03a28;
const NOTE = 0x5fc77a, NOTE_DARK = 0x1f7a4a, CREAM = 0xfff1d6, BROWN = 0x9a5a2c;

const V = (size: number) => new Vector3(size, size, size);

/** Lump of clear ice round a held shot. Its shader does the drawing. */
export const lump = lazy('lump', () => new IcosahedronGeometry(1, 1));
/** Splinter of ice, a metre long. White, so that each one can have its own tint. */
export const splinter = lazy('splinter', () => { const b = new Batch(); b.add(new OctahedronGeometry(.5).scale(.34, .34, 1), WHITE); return b.build(); });
/** Shell of the freezing pulse. */
export const dome = lazy('dome', () => new SphereGeometry(1, 40, 24));

/** Bank note of no country: a green slip, waved a little, with a gold seal. A metre wide, face up. */
export const note = lazy('note', () => {
  const b = new Batch(), n = 4;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) / n, up = .05 * Math.sin(i * 1.9), tip = (i % 2 ? -1 : 1) * .24;
    b.box(CREAM, 1 / n + .02, .018, .52, x, up, 0, 0, 0, tip);
    b.box(NOTE, 1 / n + .02, .034, .43, x, up, 0, 0, 0, tip);
  }
  b.add(new CylinderGeometry(.13, .13, .13, 12), GOLD, 0, .01, 0);
  for (const s of sides) b.box(NOTE_DARK, .1, .11, .2, s * .33, .01, 0);
  return b.build();
});
/** Gold coin, half a metre across, facing +Z. */
export const coin = lazy('coin', () => {
  const b = new Batch();
  b.add(new CylinderGeometry(.25, .25, .06, 16).rotateX(quarter), GOLD);
  b.add(new TorusGeometry(.23, .035, 5, 16), AMBER);
  b.box(PALE, .06, .24, .09, 0, 0, 0);
  return b.build();
});
/** Brick of notes in a paper band, about a metre wide, standing on y = 0. */
export const wad = lazy('wad', () => {
  const b = new Batch();
  for (let i = 0; i < 4; i++) b.box(i % 2 ? CREAM : NOTE, 1 - (i % 2) * .03, .065, .5, (i % 2) * .02, .035 + i * .065, 0);
  b.box(GOLD, .24, .275, .53, 0, .133, 0);
  b.add(new CylinderGeometry(.09, .09, .29, 10), RED, 0, .134, 0);
  return b.build();
});

/** The money, leaving. A sack with a grin and two quick legs, about a metre tall, running towards +Z. */
export const runaway = lazy('runaway', () => {
  const b = new Sculpt();
  b.add(loft([[.2, .24, .22], [.3, .4, .36], [.52, .44, .4], [.74, .3, .27], [.86, .14, .13]], 16), BROWN);
  b.add(new TorusGeometry(.14, .045, 6, 14).rotateX(quarter), GOLD, 0, .87, 0);
  b.add(loft([[.88, .11, .1], [1.06, .24, .2]], 10), BROWN);
  for (const s of sides) {
    b.oval(WHITE, .14 * s, .66, .3, .1, .12, .07);
    b.oval(INK, .12 * s, .66, .36, .04, .055, .03);
    b.box(INK, .17, .04, .05, .15 * s, .8, .3, 0, 0, -.35 * s);
  }
  b.line(INK, .025, [-.2, .47, .36], [-.08, .39, .4], [.08, .39, .4], [.2, .47, .36]);
  return b.build();
});
/** One leg of it, hanging from the origin. */
export const leg = lazy('leg', () => {
  const b = new Batch();
  b.add(new CapsuleGeometry(.05, .2, 3, 8), INK, 0, -.13, 0);
  b.add(box(.13, .09, .25, .03), RED, 0, -.29, .05);
  return b.build();
});

/** The share price: a fat red zigzag with its point at the origin, pointing down. About 3 m tall, and flat towards +Z. */
export const plunge = lazy('plunge', () => {
  const b = new Batch();
  b.add(plate([[0, 0], [.75, .85], [.34, .85], [.62, 1.75], [.1, 1.6], [.42, 2.9], [-.2, 2.9], [-.46, 1.15], [0, 1.3], [-.2, .85], [-.75, .85]], .26, .05), 0xff2418);
  return b.build();
});

/** A stopwatch that has had enough, with a traffic hand up in front of it. */
export function mountedRuko() {
  const b = new Batch(), s = new Sculpt();
  // The watch, seen from behind by its driver: a snowflake on the back.
  b.add(new CylinderGeometry(.44, .44, .2, 24).rotateX(quarter), DEEP, 0, .34, -.04);
  b.add(new TorusGeometry(.43, .06, 8, 26), WHITE, 0, .34, .06);
  b.add(new TorusGeometry(.43, .06, 8, 26), ICE, 0, .34, -.14);
  b.add(new CylinderGeometry(.36, .36, .03, 22).rotateX(quarter), WHITE, 0, .34, .075);
  b.add(new CylinderGeometry(.07, .07, .16, 10), GOLD, 0, .86, -.04);
  b.add(new CylinderGeometry(.12, .12, .08, 12), RED, 0, .96, -.04);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI;
    b.box(WHITE, .055, .64, .05, 0, .34, -.155, 0, 0, a);
    for (const d of sides) for (const t of sides) {
      const [x, y] = [-Math.sin(a) * .2 * d, Math.cos(a) * .2 * d];
      b.box(WHITE, .045, .15, .05, x, .34 + y, -.155, 0, 0, a + t * .85);
    }
  }
  // The hand. Five fingers, all of them saying no.
  s.oval(0xffa62b, 0, .24, .3, .2, .22, .09);
  for (const [x, y, tall, lean] of [[-.15, .47, .13, .16], [-.05, .53, .17, .05], [.055, .53, .16, -.06], [.15, .47, .12, -.18]] as const) s.add(new CapsuleGeometry(.052, tall, 4, 8), 0xffa62b, x, y, .3, 0, 0, lean);
  s.add(new CapsuleGeometry(.055, .12, 4, 8), 0xffa62b, .23, .3, .3, 0, 0, -.95);
  s.add(new CylinderGeometry(.15, .17, .13, 12), WHITE, 0, .02, .28);
  b.join(s.build(), new Matrix4());
  b.add(new CylinderGeometry(.26, .34, .1, 16), 0x4c5a78, 0, -.1, 0);
  return b;
}

/** A briefcase that will not close, and a coin that promises the world. */
export function mountedPaisa() {
  const b = new Batch();
  b.add(box(.86, .26, .56, .05), BROWN, 0, .05, 0);
  for (const s of sides) { b.add(box(.1, .3, .6, .03), GOLD, s * .34, .05, 0); b.box(GOLD, .1, .1, .06, s * .16, .1, .3); }
  // The lid stands open towards the front, so that the driver sees the money.
  b.add(box(.86, .1, .52, .04), BROWN, 0, .37, .34, 0, -1.15);
  b.add(box(.7, .04, .4, .01), 0xd8344a, 0, .37, .29, 0, -1.15);
  const pile = (x: number, y: number, z: number, yaw: number, size = .36) => b.join(wad(), new Matrix4().makeRotationY(yaw).scale(V(size)).setPosition(x, y, z));
  pile(-.2, .17, -.06, .1); pile(.2, .17, -.04, -.15); pile(-.17, .27, -.05, -.2); pile(.21, .27, -.08, .2); pile(.02, .37, -.05, .5);
  b.join(coin(), new Matrix4().makeRotationY(.35).scale(V(1.05)).setPosition(0, .74, -.06));
  b.join(coin(), new Matrix4().makeRotationY(-.35).scale(V(.8)).setPosition(.27, .56, -.12));
  return b;
}
