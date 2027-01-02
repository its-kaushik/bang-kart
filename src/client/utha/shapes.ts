import { type BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Matrix4, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { plate, quarter, Sculpt, sides } from '../drivers/sculpt';
import { Batch } from '../geometry';

/** Original models for Utha Le Re Baba, in metres. Built on first use and shared by every copy. */
const cache = new Map<string, BufferGeometry>();
const lazy = (key: string, make: () => BufferGeometry) => () => {
  let g = cache.get(key);
  if (!g) cache.set(key, g = make());
  return g;
};
const GOLD = 0xffc21c, AMBER = 0xe88a08, PALE = 0xffed9a, WHITE = 0xffffff, SKY = 0x9fdcff, RED = 0xf03a28;

/** What floats over the caster: a crown, and an arrow under it that points at the kart. About a metre wide, standing on the tip at y = 0. */
export const crown = lazy('crown', () => {
  const b = new Batch();
  b.add(new ConeGeometry(.2, .34, 4).rotateX(Math.PI), RED, 0, .17, 0);
  b.add(new CylinderGeometry(.46, .42, .22, 20), GOLD, 0, .62, 0);
  b.add(new TorusGeometry(.44, .05, 6, 20).rotateX(quarter), AMBER, 0, .52, 0);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, [x, z] = [Math.sin(a) * .4, Math.cos(a) * .4];
    b.add(new ConeGeometry(.15, .4, 4), GOLD, x, .9, z, a);
    b.add(new SphereGeometry(.07, 8, 6), i % 2 ? WHITE : RED, x, 1.12, z);
  }
  return b.build();
});
/** Stroke of light a metre tall, thin at both ends. White, so that each one can have its own tint. */
export const ray = lazy('ray', () => { const b = new Batch(); b.add(new OctahedronGeometry(.5).scale(.1, 1, .1), WHITE); return b.build(); });

/** Seen from behind by its driver: a winged arrow going up through a halo, off a small cloud. */
export function mountedUtha() {
  const b = new Batch(), s = new Sculpt();
  for (const [x, y, z, r] of [[0, .02, 0, .27], [-.27, -.01, .03, .19], [.27, -.01, .03, .19], [-.12, .05, -.2, .18], [.14, .04, -.2, .17], [0, .03, .24, .2]] as const) s.oval(x ? 0xe6f5ff : WHITE, x, y, z, r, r * .72, r);
  b.join(s.build(), new Matrix4());
  b.add(plate([[0, .98], [.36, .56], [.16, .56], [.16, .14], [-.16, .14], [-.16, .56], [-.36, .56]], .16, .03), GOLD);
  b.add(plate([[0, .84], [.2, .62], [.07, .62], [.07, .2], [-.07, .2], [-.07, .62], [-.2, .62]], .25, .01), PALE);
  // Three feathers to each side.
  for (const side of sides) for (let i = 0; i < 3; i++) b.add(new CapsuleGeometry(.055, .24 - i * .05, 3, 8), i % 2 ? SKY : WHITE, side * (.28 + .06 * (2 - i)), .42 - i * .12, -.02, 0, 0, -side * (.75 + i * .28));
  b.add(new TorusGeometry(.33, .045, 8, 28).rotateX(quarter), AMBER, 0, 1.12, 0, 0, .16);
  b.add(new TorusGeometry(.33, .028, 8, 28).rotateX(quarter), PALE, 0, 1.15, 0, 0, .16);
  return b;
}
