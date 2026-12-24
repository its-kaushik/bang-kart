import { BoxGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry } from 'three';
import { plate, Sculpt } from '../drivers/sculpt';

/** Original low-poly shapes for the boost pads, in metres. Lying shapes face up. Built on first use and shared by both views. */
const cache = new Map<string, BufferGeometry>();
const lazy = (key: string, make: () => BufferGeometry) => () => {
  let g = cache.get(key);
  if (!g) cache.set(key, g = make());
  return g;
};

/** Half the width of each pad's platform. */
export const REACH = { small: 1.35, large: 2.15 } as const;
/** Half the width of the lit part. */
export const LIT = { small: 1.02, large: 1.62 } as const;

const STEEL = 0x353a52, DEEP = 0x1f2338, EDGE = 0x596080, GOLD = 0xffc21c, CREAM = 0xfff1d6;
/** A flat collar, bevelled so a kart can roll over it. */
const collar = (inner: number, outer: number, height: number) => new LatheGeometry(
  [[outer, 0], [outer - .14, height], [inner + .05, height], [inner, height * .8], [inner, 0]].map(([r, y]) => new Vector2(r, y)), 40);

const base = (size: 'small' | 'large') => lazy('base:' + size, () => {
  const b = new Sculpt(), out = REACH[size], inn = LIT[size], big = size === 'large', height = big ? .1 : .07;
  b.add(new CylinderGeometry(inn + .02, inn + .02, .02, 40), DEEP, 0, .01, 0);
  b.add(collar(inn, out, height), STEEL);
  b.add(new TorusGeometry(inn + .02, .028, 5, 40).rotateX(Math.PI / 2), GOLD, 0, height * .85, 0);
  const n = big ? 12 : 8;
  for (let i = 0; i < n; i++) {
    const a = (i + .5) / n * Math.PI * 2, r = (inn + out) / 2 + .02;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    // Clamps and lamps by turns.
    if (i % 2) b.add(new BoxGeometry(big ? .34 : .26, .05, out - inn - .1), EDGE, x, height + .015, z, a);
    else b.add(new BoxGeometry(big ? .22 : .16, .035, .13), big ? CREAM : GOLD, x, height + .01, z, a);
  }
  // Four prongs mark the big one out, and point at what floats above.
  if (big) for (let i = 0; i < 4; i++) {
    const a = (i + .5) / 4 * Math.PI * 2, r = out - .12;
    b.add(new BoxGeometry(.44, .2, .3), EDGE, Math.sin(a) * r, .1, Math.cos(a) * r, a);
    b.add(new BoxGeometry(.2, .1, .34), GOLD, Math.sin(a) * r, .22, Math.cos(a) * r, a);
  }
  return b.build();
});
export const BASES = { small: base('small'), large: base('large') };

/** About a metre tall, facing +Z, centred. */
export const lightning = lazy('lightning', () => new Sculpt().add(
  plate([[.1, .52], [-.34, -.06], [-.05, -.06], [-.17, -.54], [.34, .12], [.05, .12], [.3, .52]], .13, .03), 0xffffff).build());
export const orb = lazy('orb', () => new Sculpt().add(new SphereGeometry(.5, 20, 14), 0xffffff).build());
/** Three arcs of a ring one metre across, lying flat. */
export const segments = lazy('segments', () => {
  const b = new Sculpt();
  for (let i = 0; i < 3; i++) b.add(new TorusGeometry(.5, .04, 6, 12, Math.PI * .5).rotateZ(i * Math.PI * 2 / 3).rotateX(Math.PI / 2), 0xffffff);
  return b.build();
});
