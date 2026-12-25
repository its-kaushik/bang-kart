import type { Dome, Roof, Solid } from '../../map';
import { floor, mound, pit, solid, type Oval } from './shapes';

/**
 * What is solid in the four landmarks, in metres. It follows the models in `client/arenas/bellshot/landmarks.ts`, so a kart
 * in the air meets what it sees. Change both together. On the ground each is still one closed ellipse.
 * Other palms, bushes, ropes and mooring posts are only decoration.
 *
 * Where a low box meets a taller one it reaches deep into it, and a gap too narrow for a kart is filled. Otherwise the two
 * could push a kart that falls between them opposite ways, and hold it there.
 */
export interface Landmark { solids: Solid[]; domes?: Dome[] }

/** Sides of the outer line. The same for all four, so driving along them has not changed. */
const SIDES = 28;

/** Boxes given from the middle of a landmark: x, z, half sizes, top, and the underside of anything that hangs. */
const at = (o: Oval, roof: Roof) => (x: number, z: number, hx: number, hz: number, height: number, base?: number, yaw = 0): Solid =>
  ({ ...solid('cover', o.x + x, o.z + z, yaw, hx, hz, height, base), roof });

export function lighthouse(o: Oval): Landmark {
  const none = at(o, 'none');
  // Low boulders all round, and the crag that the tower stands on.
  const [foot, crag] = [mound(o, SIDES, 2.2), mound({ x: o.x + 0.5, z: o.z, rx: 8, rz: 4.4 }, 16, 4.8)];
  return {
    // The tower is round: three boxes across each other. It goes far higher than anyone can fly.
    solids: [...foot.solids, ...crag.solids, ...[0, 1, 2].map((i) => none(-1, 0, 2.7, 1.5, 25, undefined, (i * Math.PI) / 3))],
    domes: [foot.dome, crag.dome],
  };
}

export function palmFort(o: Oval): Landmark {
  const slide = at(o, 'slide');
  return {
    solids: [
      // The palisade is taller at both ends. The sand inside it is flat.
      ...pit(o, SIDES, 0.9, (along) => 4.7 + 1.5 * Math.abs(along) ** 3, 3),
      // Watch hut, and its thatch, which reaches out over the sand.
      at(o, 'none')(-2.6, 0, 2.3, 2, 6.4),
      slide(-2.6, 0, 3.1, 3.1, 7.3, 6.35),
      slide(-2.6, 0, 1.5, 1.5, 8.3, 6.35),
      // Cannons. The one on the north side reaches the palm next to it.
      slide(6.2, 4.9, 0.45, 1.4, 4.7),
      slide(6.2, -3.95, 0.45, 2.35, 4.7),
      // Trunks of the two palms, which lean over further up.
      ...[[5.2, -1.6, 0.8, 0.3], [2.4, 1.4, 0.8, -0.3]].flatMap(([x, z, dx, dz]) => [
        slide(x, z, 0.5, 0.5, 6.5), at(o, 'none')(x + dx, z + dz, 0.45, 0.45, 12, 6.3),
      ]),
    ],
  };
}

export function fishMarket(o: Oval): Landmark {
  const slide = at(o, 'slide');
  return {
    solids: [
      ...floor(o, SIDES, 1.3),
      // Awnings over the stalls: a row along each face, and one that stands out in the middle.
      slide(0, 0, 10.4, 4.35, 4.4),
      slide(0, 0, 3, 5.55, 4.4),
      // The loft, and the fish signs on its roof.
      slide(0, 0, 6.1, 2.3, 7),
      slide(0, 0, 3.3, 2.4, 8.7),
      // Baskets and barrels.
      slide(0, 0, 12.3, 2.2, 3.2),
      ...[-1, 1].map((s) => slide(s * 2.2, s * -2.8, 2.25, 2.85, 2.4)),
    ],
  };
}

export function dryDock(o: Oval): Landmark {
  const [slide, none] = [at(o, 'slide'), at(o, 'none')];
  /** Top of the planks. */
  const y = 1.65;
  return {
    solids: [
      ...floor(o, SIDES, y),
      // Crane: the tower, the cab on top, and the low end of the jib. The rest of the jib is out of reach.
      none(4.6, 0, 1.65, 1.65, 10.2),
      none(5.6, 0, 2.55, 1.5, 13.1, 10.2),
      none(1.6, 0, 1.7, 0.8, 14, 11.2),
      // The little boat in its slings, and the cradle under it.
      slide(-6.1, 0, 3.45, 1.2, 6.7, 5.25),
      slide(-6.1, 0, 1.9, 1.7, 3.65),
      // Boat shed, and the gap between it and the crane.
      slide(9.4, 0, 2, 2.6, 6.4),
      slide(7, 0, 2.4, 1.65, 4),
      // Cargo on both sides, and two barrels against the shed.
      slide(0.2, 4.6, 2.15, 0.8, y + 1.2),
      slide(-0.4, -4.7, 1.95, 0.65, y + 1.2),
      slide(7.6, 2.3, 0.5, 1.8, y + 1.25),
      slide(7, -2.4, 0.5, 1.8, y + 1.25),
    ],
  };
}

/** By the names in `layout.json`. */
export const LANDMARKS: Readonly<Record<string, (o: Oval) => Landmark>> = {
  Lighthouse: lighthouse, 'Palm fort': palmFort, 'Fish market': fishMarket, 'Dry dock': dryDock,
};
