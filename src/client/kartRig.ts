import { Vector3 } from 'three';
import { clamp } from '../shared/math';
import type { FlairKit, PoolId } from './flair/kit';
import type { Mote } from './flair/pool';
import type { Sparker } from './flair/trails';

/** The drawn kart. `KartState` fits. */
export interface RigPose { x: number; y: number; z: number; yaw: number; vx: number; vz: number; air: number }

/** Someone else's effects thin out with distance from the camera, in metres, and stop at the last. */
const FAR = { full: 14, thin: 40, gone: 62 } as const;
/** Share of an effect to draw this far from the camera. */
export const thinned = (far: number) => (far < FAR.gone ? clamp(1 - .75 * (far - FAR.full) / (FAR.thin - FAR.full), .25, 1) : 0);

/** Places the particles of one kart, and owns everything it has in the air. */
export class KartRig implements Sparker {
  readonly owner = this;
  floor = 0;
  slope = 0;
  /** Share of the full effect to draw. */
  share = 1;
  pose: RigPose = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, air: 0 };
  readonly due = new Map<string, number>();
  constructor(readonly kit: FlairKit, readonly id: number) {}

  /** Call once per drawn frame, before adding anything. */
  place(pose: RigPose, slope: number, mine: boolean) {
    const { eye } = this.kit;
    this.share = mine ? 1 : .7 * thinned(Math.hypot(pose.x - eye.x, pose.z - eye.z));
    this.pose = pose;
    this.floor = pose.y;
    this.slope = slope;
  }

  /** Kart metres to world. Heights are from the road under that spot. */
  world(out: Vector3, x: number, y: number, z: number) {
    const [sn, c] = [Math.sin(this.pose.yaw), Math.cos(this.pose.yaw)];
    const dx = x * c + z * sn;
    return out.set(this.pose.x + dx, y + dx * this.slope, this.pose.z - x * sn + z * c);
  }

  /** World velocity: a share of the kart's own, plus `side`, `up` and `back` in kart space. */
  push(keep: number, side: number, rise: number, back: number) {
    const { yaw, vx, vz } = this.pose, [sn, c] = [Math.sin(yaw), Math.cos(yaw)];
    return { vx: vx * keep + side * c - back * sn, vy: rise, vz: vz * keep - side * sn - back * c };
  }

  /** Runs `make` about `rate` times a second. */
  each(key: string, rate: number, dt: number, make: () => void) {
    const due = (this.due.get(key) ?? this.kit.random()) + rate * this.share * dt * (this.kit.calm ? .45 : 1);
    const n = Math.floor(due);
    this.due.set(key, due - n);
    for (let i = 0; i < n; i++) make();
  }

  add(pool: PoolId, o: Partial<Mote>) { this.kit.pool(pool).add(this, o); }
}
