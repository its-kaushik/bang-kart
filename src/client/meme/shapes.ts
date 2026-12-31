import { BoxGeometry, type BufferGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { plate, quarter, Sculpt, sides } from '../drivers/sculpt';
import { starPoints } from '../flair/shapes';
import { Batch } from '../geometry';

/** Original models for the chappal and the parcel, in metres. Built on first use and shared by every copy. */
const cache = new Map<string, BufferGeometry>();
const lazy = (key: string, make: () => BufferGeometry) => () => {
  let g = cache.get(key);
  if (!g) cache.set(key, g = make());
  return g;
};

type Point = [number, number];
/** Foot-shaped, toe up: broad at the ball of the foot, narrow at the arch. A little fatter than a real one. */
const FOOT: Point[] = [[.03, .62], [.18, .57], [.275, .4], [.27, .17], [.195, -.06], [.185, -.28], [.215, -.45], [.13, -.59], [0, -.63], [-.13, -.59], [-.215, -.45], [-.195, -.26], [-.205, -.04], [-.27, .17], [-.275, .37], [-.16, .56]];
/** The outline moved in or out by `by` metres. */
function sole(by = 0): Point[] {
  const curve = new CatmullRomCurve3(FOOT.map(([x, y]) => new Vector3(x, y, 0)), true);
  const n = 34, points = curve.getPoints(n).slice(0, n);
  return points.map((p, i) => {
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n], long = Math.hypot(b.x - a.x, b.y - a.y);
    // The outline runs clockwise, so out is to its left.
    return [p.x - (b.y - a.y) / long * by, p.y + (b.x - a.x) / long * by];
  });
}
/** Lying flat, toe towards +Z. */
const slab = (by: number, thick: number, bevel: number) => plate(sole(by), thick, bevel).rotateX(quarter);

interface Rubber { tread: number; groove: number; sole: number; line: number; upper: number; print: number; strap: number; shine: number }
const BLUE: Rubber = { tread: 0x0f62b8, groove: 0x0a3f86, sole: 0x12b4dc, line: 0xfff6e3, upper: 0xfff3d6, print: 0x8fdcf0, strap: 0x1c4fe0, shine: 0xffffff };
const GILT: Rubber = { tread: 0xd97a06, groove: 0x9c4a04, sole: 0xffb80a, line: 0xfff3b0, upper: 0xffdf4a, print: 0xff9f0a, strap: 0xff7a0a, shine: 0xffffff };

function slipper(c: Rubber, gold: boolean) {
  const b = new Sculpt();
  // Three layers of rubber, with a pale line between the lower two.
  b.add(slab(0, .07, .012), c.tread, 0, -.105, 0);
  b.add(slab(.006, .022, .004), c.line, 0, -.055, 0);
  b.add(slab(.004, .1, .018), c.sole, 0, .01, 0);
  b.add(slab(-.042, .045, .012), c.upper, 0, .075, 0);
  // Ribs under the sole, seen whenever it turns over.
  for (const [z, w] of [[.46, .3], [.34, .42], [.22, .44], [.1, .38], [-.02, .3], [-.24, .29], [-.36, .32], [-.48, .28]]) b.box(c.groove, w, .035, .055, 0, -.158, z);
  // Pressed into the upper: ridges at the toes and a star at the heel.
  for (const [z, w] of [[.5, .16], [.445, .24]]) b.box(c.print, w, .014, .022, 0, .11, z);
  b.add(plate(starPoints(5, .1, .045), .014, 0).rotateX(quarter), c.print, 0, .109, -.38);
  // The strap: one post between the toes, then a broad band to each side.
  b.oval(c.strap, 0, .125, .33, .055, .05, .055);
  b.line(c.strap, .05, [0, .1, .33], [0, .2, .3], [0, .245, .235]);
  for (const s of sides) {
    for (const [lift, back] of [[0, 0], [.012, .036], [.004, .072]]) {
      b.line(c.strap, .044, [0, .24 + lift, .25 - back], [s * .105, .245 + lift, .13 - back], [s * .19, .175 + lift, .0 - back], [s * .225, .06, -.09 - back]);
    }
    b.oval(c.strap, s * .222, .06, -.13, .035, .05, .085);
    // Cartoon highlights.
    b.oval(c.shine, s * .12, .29, .105, .035, .012, .016, 0, s * .85, 0);
    b.oval(c.shine, s * .297, .02, .3, .006, .02, .085);
  }
  b.oval(c.shine, 0, .298, .235, .024, .012, .022);
  if (gold) {
    b.add(new ConeGeometry(.075, .1, 6), 0xff2f5a, 0, .335, .24);
    b.add(new ConeGeometry(.075, .05, 6).rotateX(Math.PI), 0xff2f5a, 0, .26, .24);
    // Wings, so that gold also reads by its outline.
    for (const s of sides) for (const [i, [long, tilt]] of ([[.36, .95], [.31, .55], [.24, .15]] as const).entries()) {
      const reach = long * .5 + .2;
      b.oval(i % 2 ? 0xfff3b0 : 0xffffff, s * (.06 + Math.cos(tilt) * reach), .06 + Math.sin(tilt) * reach, -.2 - i * .05, long * .56, .055, .085, s * tilt, s * .35, 0);
    }
  }
  return b;
}
/** Centred, toe towards +Z, straps up. About 1.25 m long at size 1. */
export const chappal = lazy('chappal', () => slipper(BLUE, false).build());
export const goldChappal = lazy('goldChappal', () => slipper(GILT, true).build());
/** A plain, fatter chappal, drawn inside out as a coloured rim. */
export const chappalRim = lazy('chappalRim', () => new Sculpt().add(slab(.075, .34, 0), 0xffffff, 0, .05, 0).build());

/** The chappal on its rack: toe up, straps towards the camera behind. */
export function mountedChappal(gold = false) {
  const b = new Batch();
  b.join((gold ? goldChappal : chappal)(), new Matrix4().makeRotationX(-1.12).multiply(new Matrix4().makeScale(.86, .86, .86)).setPosition(0, .5, .02));
  b.add(new BoxGeometry(.34, .1, .42), 0x2a303c, 0, -.05, 0);
  b.box(0xffc928, .36, .05, .1, 0, .01, .14).box(0xb8c2cf, .08, .3, .08, 0, .12, .13, 0, -.3);
  return b;
}

/** Radius of the bomb at size 1. */
export const BOMB = .4;
const BLACK = 0x2b2f4a, YELLOW = 0xffc928, STEEL = 0xb8c2cf;
function shell(b: Sculpt) {
  const y = BOMB;
  b.add(new SphereGeometry(BOMB, 26, 18), BLACK, 0, y, 0);
  // Warning stripes round the belly, below the display.
  for (let i = 0; i < 14; i++) b.add(new SphereGeometry(BOMB * 1.018, 2, 2, i / 7 * Math.PI, Math.PI / 7, 1.98, .36), i % 2 ? YELLOW : 0x15172b, 0, y, 0);
  // Neck, with a rivet on each side.
  b.add(new CylinderGeometry(.13, .16, .13, 14), STEEL, .07, y + BOMB * .98, 0, 0, 0, -.18);
  b.add(new TorusGeometry(.135, .03, 6, 18).rotateX(quarter), 0x59657a, .08, y + BOMB * 1.12, 0, 0, 0, -.18);
  // Two printed highlights.
  b.oval(0xffffff, -.2, y + .235, .225, .085, .05, .03, .7, -.6, -.55);
  b.oval(0xffffff, -.285, y + .13, .235, .028, .028, .02, 0, -.8, -.3);
  // Three claws that hold on to whatever it lands on.
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 3, [s, c] = [Math.sin(a), Math.cos(a)];
    b.line(0xf03a28, .045, [s * .3, .2, c * .3], [s * .42, .1, c * .42], [s * .36, -.05, c * .36]);
  }
  return b;
}
/** Stands on the origin and grows up from it. The display goes at `PANEL`, facing +Z. */
export const bomb = lazy('bomb', () => {
  const b = shell(new Sculpt());
  b.add(new BoxGeometry(.6, .36, .16), 0x15172b, 0, BOMB + .03, BOMB * .88);
  b.add(new BoxGeometry(.66, .05, .17), 0x59657a, 0, BOMB + .225, BOMB * .88);
  b.add(new BoxGeometry(.66, .05, .17), 0x59657a, 0, BOMB - .165, BOMB * .88);
  return b.build();
});
export const PANEL = { y: BOMB + .03, z: BOMB * .88 + .083, w: .56, h: .32 } as const;
/** Burning fuse, rooted at the origin. Shortened from the top as time runs out. */
export const fuse = lazy('fuse', () => {
  const b = new Sculpt();
  b.line(0xf2e2bd, .032, [0, 0, 0], [.03, .12, 0], [.1, .22, .01], [.19, .27, 0]);
  return b.build();
});
export const FUSE = { root: [.1, BOMB * 2.17, 0], tip: [.19, .27, 0] } as const;
export const bombRim = lazy('bombRim', () => new Sculpt().add(new SphereGeometry(BOMB * 1.13, 24, 16), 0xffffff, 0, BOMB, 0).build());

/** The parcel in a sprung cup, ready to be flung. Its stripes and fuse show from every side. */
export function mountedParcel() {
  const b = new Batch();
  b.add(new CylinderGeometry(.33, .22, .2, 16), 0x6a37d8, 0, .1, .02);
  b.add(new TorusGeometry(.33, .05, 8, 22).rotateX(quarter), YELLOW, 0, .2, .02);
  b.add(new CylinderGeometry(.11, .11, .16, 10), 0xb8c2cf, 0, -.05, .02).box(0x2a303c, .42, .1, .42, 0, -.12, .02);
  b.join(shell(new Sculpt()).build(), new Matrix4().makeRotationX(.12).multiply(new Matrix4().makeScale(.8, .8, .8)).setPosition(0, .12, .02));
  b.join(fuse(), new Matrix4().makeScale(.85, .85, .85).setPosition(.07, .82, .1));
  return b;
}
