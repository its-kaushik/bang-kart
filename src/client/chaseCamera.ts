import { PerspectiveCamera, Vector3 } from 'three';
import { segmentHitsBox, type Box } from '../shared/collision';
import type { ArenaMap } from '../shared/map';
import { slopeAt, type Relief } from '../shared/relief';
import { forwardSpeed, sideSpeed, type KartState } from '../shared/kart';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../shared/math';
import { CAMERA as C, HANDLING } from '../shared/tuning';
import { BoostFeel } from './boost/feel';
import type { Tier } from './drift/view';

const STEPS = 20;
/** Solids further from the kart than this never touch the boom. */
const BOOM = C.distance + C.speedDistance + 2;

/** Third-person camera. Smooths its own heading, never rolls, and stays out of solids. */
export class ChaseCamera {
  readonly camera = new PerspectiveCamera(C.fov, 1, 0.1, 420);
  private yaw = 0;
  private reach = 1;
  private speed = 0;
  private ahead = C.lookAhead;
  private look = new Vector3();
  relief: Relief | undefined;
  private near: Box[] = [];
  /** Height of the ground the camera belongs to. It trails the kart a little, so a drop can be felt. */
  private floor = 0;
  /** A short nod on touchdown. */
  private dip = 0;
  private dipSpeed = 0;
  /** Rise per metre in the direction of view, so a climb shows the crest and a descent what is below. */
  private tilt = 0;
  /** How hard the followed kart is boosting, from 0 to 1. Only widens the view. Set it before `update`. */
  boost = 0;
  /** Tier of the free drift boost it is firing, or 0. Higher ones widen the view a little more. */
  burst: Tier = 0;
  private feel = new BoostFeel();
  private calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  constructor(private solids: readonly Box[]) {}

  /** Moves to another map. Call `snap` next. */
  use(map: ArenaMap) {
    this.solids = [...map.solids, ...(map.overhead ?? [])];
    this.relief = map.relief;
  }

  land(speed: number) {
    this.dipSpeed -= Math.min(speed, 18) * 0.16;
  }

  private rise(k: KartState) {
    return this.relief && k.air === 0 ? slopeAt(this, k.x, k.y, k.z) * Math.sin(this.yaw) : 0;
  }

  /** Snap behind the kart, with no swoop from the previous position. */
  snap(k: KartState) {
    this.yaw = k.yaw;
    this.speed = 0;
    this.ahead = C.lookAhead;
    this.floor = k.y;
    this.dip = this.dipSpeed = 0;
    this.feel.reset();
    this.tilt = this.rise(k);
    this.gather(k);
    this.reach = this.clearReach(k, C.clearance);
    this.place(k);
  }

  update(k: KartState, dt: number) {
    const fwd = forwardSpeed(k);
    this.speed += (Math.max(0, fwd) / HANDLING.topSpeed - this.speed) * damp(4, dt);

    // Follow the nose, leaning toward the direction of travel in a slide.
    const slip = fwd > 4 ? Math.atan2(sideSpeed(k), fwd) : 0;
    const heading = k.yaw + slip * C.driftFollow;
    this.yaw += wrapAngle(heading - this.yaw) * damp(C.yawFollow, dt);
    this.ahead += (C.lookAhead + Math.max(0, fwd) * C.lookAheadSpeed - this.ahead) * damp(C.lookSmooth, dt);

    this.feel.update(dt, this.boost, this.calm?.matches ?? false, this.burst);

    if (this.relief) this.followGround(k, dt);
    this.gather(k);
    const target = this.clearReach(k, C.clearance);
    this.reach += (target - this.reach) * damp(target < this.reach ? C.pullInRate : C.restoreRate, dt);
    // Smoothing must never leave the camera inside something.
    this.reach = Math.min(this.reach, this.clearReach(k, C.hardClearance));
    this.place(k);
  }

  private followGround(k: KartState, dt: number) {
    this.floor += (k.y - this.floor) * damp(k.air > 0 ? 9 : 14, dt);
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.dipSpeed += (-this.dip * 170 - this.dipSpeed * 17) * h;
      this.dip += this.dipSpeed * h;
    }
    this.tilt += (this.rise(k) - this.tilt) * damp(5, dt);
  }

  private gather(k: KartState) {
    this.near = this.solids.filter((s) => {
      const reach = s.hx + s.hz + BOOM;
      return Math.abs(s.x - k.x) < reach && Math.abs(s.z - k.z) < reach;
    });
  }

  private offset(reach: number) {
    const distance = lerp(C.minDistance, C.distance + C.speedDistance * this.speed, reach);
    // Rise while squeezed in, so the kart never fills or leaves the frame.
    const height = lerp(C.closeHeight, C.height - this.tilt * 3, smoothstep(0, 1, reach));
    return { distance, height };
  }

  /** How far out (0..1) the camera can go with every spot on the way in clear view of the kart. */
  private clearReach(k: KartState, gap: number) {
    let clear = 0;
    let blocked = 1;
    for (let i = 1; ; i++) {
      if (i > STEPS) return 1;
      if (!this.sees(k, i / STEPS, gap)) {
        blocked = i / STEPS;
        break;
      }
      clear = i / STEPS;
    }
    // Refine, so the camera glides instead of moving in steps.
    for (let i = 0; i < 6; i++) {
      const mid = (clear + blocked) / 2;
      if (this.sees(k, mid, gap)) clear = mid;
      else blocked = mid;
    }
    return clear;
  }

  private sees(k: KartState, reach: number, gap: number) {
    const { distance, height } = this.offset(reach);
    const x = k.x - Math.sin(this.yaw) * distance;
    const z = k.z - Math.cos(this.yaw) * distance;
    return !this.near.some((s) => segmentHitsBox(k.x, k.y + C.lookHeight, k.z, x, this.floor + height, z, s, gap));
  }

  private place(k: KartState) {
    const { distance, height } = this.offset(clamp(this.reach, 0, 1));
    const cam = this.camera;
    const y = this.floor + this.dip;
    cam.position.set(k.x - Math.sin(this.yaw) * distance, y + height, k.z - Math.cos(this.yaw) * distance);
    // Look ahead along a blend of camera and kart heading: shows the exit of a turn without whipping.
    const lookYaw = this.yaw + wrapAngle(k.yaw - this.yaw) * 0.5;
    const ahead = this.ahead * lerp(C.closeLook, 1, this.reach);
    this.look.set(k.x + Math.sin(lookYaw) * ahead, y + C.lookHeight + this.tilt * ahead * 1.9, k.z + Math.cos(lookYaw) * ahead);
    cam.lookAt(this.look);
    const fov = C.fov + C.fovSpeed * smoothstep(0.3, 1, this.speed) + this.feel.fov;
    if (Math.abs(fov - cam.fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
