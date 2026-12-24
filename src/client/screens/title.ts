import { CatmullRomCurve3, Group, Vector3 } from 'three';
import { NO_COMBAT_INPUT } from '../../shared/combat/world';
import { createKart } from '../../shared/kart';
import type { ArenaMap } from '../../shared/map';
import { DEPOT_07 } from '../../shared/map';
import { BAY, BELLSHOT_BAY } from '../../shared/arenas/bellshot/layout';
import { cleanLook } from '../../shared/net/looks';
import { floorAt, slopeAt } from '../../shared/relief';
import type { Graphics } from '../cel';
import { KartView } from '../kartView';
import { seatOf } from './colours';

/** Where your kart waits on the title screen, and the ways past it. */
export interface TitleSpot {
  map: ArenaMap;
  x: number; y: number; z: number;
  /** Direction from the kart to the camera. */
  yaw: number;
  /** Ground points rivals drive through, one list per lane. */
  lanes: [number, number][][];
}

const TOP = BAY.deck.top;
export const TITLE_SPOTS: Record<string, TitleSpot> = {
  // On the main straight, with the start line and the gantry behind.
  [DEPOT_07.id]: {
    map: DEPOT_07, x: -17, y: 0, z: 31.4, yaw: 1.24,
    lanes: [
      [[-44, -22], [-44, 6], [-43, 24], [-36, 34], [-24, 36], [0, 36], [30, 35]],
      [[-44, -22], [-44, 4], [-42, 18], [-35, 26], [-26, 27.5], [0, 27.5], [30, 27]],
    ],
  },
  // On the ship's deck, under the bell.
  [BELLSHOT_BAY.id]: {
    map: BELLSHOT_BAY, x: 1.5, y: TOP, z: 0.3, yaw: 1.4,
    lanes: [
      [[-78, 6], [-58, 5.2], [-30, 5.4], [0, 5.4], [19, 5.2]],
      [[-78, -6], [-58, -5], [-30, -4.6], [0, -4.4], [19, -5]],
    ],
  },
};

const RIVALS = [
  cleanLook({ body: 'viper', driver: 'shark', wheels: 'neon-circuit' }),
  cleanLook({ body: 'bunker', driver: 'frog', headgear: 'crooked-crown' }),
  cleanLook({ body: 'phantom', driver: 'skull-rider', wheels: 'lava-flow' }),
];

/** Other karts that tear past yours while you choose. Scenery only: nothing here touches the simulation. */
export class Traffic {
  readonly root = new Group();
  private karts: { view: KartView; lane: number; at: number; wait: number; speed: number }[] = [];
  private curves: CatmullRomCurve3[] = [];
  private spot: TitleSpot | null = null;
  private point = new Vector3();
  private ahead = new Vector3();

  constructor(private graphics: Graphics) {}

  use(spot: TitleSpot | null) {
    this.root.visible = !!spot;
    if (!spot || spot === this.spot) return;
    this.spot = spot;
    this.curves = spot.lanes.map((lane) => new CatmullRomCurve3(lane.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal'));
    if (!this.karts.length) {
      this.karts = RIVALS.map((look, i) => {
        const { paint, accent } = seatOf(i + 1);
        const view = new KartView(paint, this.graphics, accent);
        view.setLook(look);
        this.root.add(view.root);
        return { view, lane: 0, at: 0, wait: 0, speed: 0 };
      });
    }
    this.karts.forEach((k, i) => this.send(k, i, 1 + i * 2.6));
  }

  private send(k: Traffic['karts'][number], lane: number, wait: number) {
    Object.assign(k, { lane: lane % this.curves.length, at: 0, wait, speed: 19 + Math.random() * 3 });
    k.view.root.visible = false;
  }

  frame(dt: number, time: number, calm: boolean) {
    if (!this.spot) return;
    for (const k of this.karts) {
      if (calm) {
        k.view.root.visible = false;
        continue;
      }
      if ((k.wait -= dt) > 0) continue;
      const curve = this.curves[k.lane];
      k.at += (k.speed * dt) / curve.getLength();
      if (k.at >= 1) {
        this.send(k, k.lane + 1, 1.5 + Math.random() * 3.5);
        continue;
      }
      curve.getPointAt(k.at, this.point);
      curve.getTangentAt(k.at, this.ahead);
      const { x, z } = this.point;
      const y = floorAt(this.spot.map, x, 99, z);
      const kart = createKart(x, z, Math.atan2(this.ahead.x, this.ahead.z), y);
      kart.vx = this.ahead.x * k.speed;
      kart.vz = this.ahead.z * k.speed;
      k.view.calm = false;
      k.view.update(kart, NO_COMBAT_INPUT, dt, time, slopeAt(this.spot.map, x, 99, z));
      k.view.root.visible = true;
    }
  }
}
