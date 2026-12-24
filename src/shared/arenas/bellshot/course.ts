import type { Course } from '../../combat/practice';
import type { Spawn } from '../../map';
import { BAY } from './layout';

const EAST = Math.PI / 2;
const facing = (x: number, z: number, tx: number, tz: number): Spawn => ({ x, z, yaw: Math.atan2(tx - x, tz - z) });
const circle: [number, number][] = [[-20, -12.4], [-11, -12.4], [-11, -20.6], [-20, -20.6]];
const lap = Array.from({ length: 24 }, (_, i): [number, number] => {
  const a = EAST - ((i + 1) * Math.PI) / 12;
  return [Math.cos(a) * BAY.rx * 0.9, Math.sin(a) * BAY.rz * 0.87];
});

/** Practice in Bellshot Bay. The same five dummies and the same drills as Depot 07, in places that suit them. */
export const BELLSHOT_COURSE: Course = {
  dummies: [
    { name: 'Dummy 1', x: 8, y: BAY.deck.top, z: 3, yaw: -EAST },
    { name: 'Dummy 2', x: -3, z: 13, yaw: 0.6 },
    { name: 'Dummy 3', x: 0, z: BAY.rz * 0.87, yaw: EAST, speed: 13, route: lap },
    // Over the deck and back along the south side of the ship.
    { name: 'Dummy 4', x: -62, z: 0, yaw: EAST, speed: 9, route: [[0, 0], [62, 0], [54, 12], [36, 16], [-36, 16], [-54, 12], [-64, 3]] },
    // Through the Tide Cut and round the dry dock.
    { name: 'Dummy 5', x: 2, z: -20, yaw: 0, speed: 9, route: [[0, 14], [0, 36], [20, 43], [38, 43], [56, 33], [52, 21], [36, 16], [12, 16], [2, 4], [0, -20], [4, -26], [6, -16]] },
  ],
  drills: {
    /** The lane north of the ship. */
    lane: { player: { x: -26, z: -16, yaw: EAST }, dummies: [{ index: 0, at: facing(4, -16, -26, -16) }, { index: 1, at: facing(-12, -13, -26, -16) }] },
    /** One dummy in the open, one behind the reef, and an armed mine. */
    cover: {
      player: facing(-14.4, 37, -14.4, 45),
      dummies: [{ index: 0, at: facing(-20.5, 43.5, -14.4, 37) }, { index: 1, at: facing(-14.4, 50.2, -14.4, 37) }],
      mine: { x: -10, z: 42 },
    },
    fire: {
      player: { x: -28, z: -16.4, yaw: EAST },
      dummies: [
        { index: 0, at: { x: -20, z: -16.4, yaw: 0 }, speed: 7, route: circle },
        { index: 1, at: { x: -20, z: -20.6, yaw: 0 }, speed: 7, route: circle },
      ],
    },
  },
};
