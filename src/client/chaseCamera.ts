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
/** Share of a jump's height that the camera climbs too, and the degrees of view it adds at the top. */
const JUMP_FOLLOW = 0.6, JUMP_FOV = 2;
/** Room kept under a roof, in metres. */
const ROOF_GAP = 0.4;
/** Ducking under something low: how far ahead it looks, in seconds, and how fast the camera goes down and comes back up. */
const DUCK_AHEAD = 0.45, DUCK_RATE = 7, RISE_RATE = 4;
/** Room it keeps under that: enough that the last of the way down does not cost it its distance. */
const DUCK_GAP = 0.5;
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
  /** Things that hang lower than the camera rides: the ribs at the ends of the ship's underpass. */
  private hanging: readonly Box[] = [];
  /** Most height the camera may have on its way under one of them, or Infinity. */
  private duck = Infinity;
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
  /** The followed kart is turning over. The view then keeps its heading instead of leaning into the sideways push. */
  flipping = false;
  /** Height of the wheels when they last touched the ground. */
  private takeoff = 0;
  /** Lowest thing hanging over the camera or where the kart is heading, or Infinity. */
  private roof = Infinity;
  /** How far the view has opened for a jump, from 0 to 1. */
  private open = 0;
  private feel = new BoostFeel();
  private calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  constructor(private solids: readonly Box[]) {}

  /** Moves to another map. Call `snap` next. */
  use(map: ArenaMap) {
    this.solids = [...map.solids, ...(map.overhead ?? [])];
    this.hanging = map.overhead ?? [];
    this.relief = map.relief;
  }

  /** A short nod for a touchdown at this speed, in m/s. Left out with reduced motion. */
  land(speed: number) {
    if (this.calm?.matches) return;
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
    this.floor = this.takeoff = k.y;
    this.open = 0;
    this.roof = Infinity;
    this.duck = this.lowest(k, 0.5) - DUCK_GAP;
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
    const slip = fwd > 4 && !this.flipping ? Math.atan2(sideSpeed(k), fwd) : 0;
    const heading = k.yaw + slip * C.driftFollow;
    this.yaw += wrapAngle(heading - this.yaw) * damp(C.yawFollow, dt);
    this.ahead += (C.lookAhead + Math.max(0, fwd) * C.lookAheadSpeed - this.ahead) * damp(C.lookSmooth, dt);

    this.feel.update(dt, this.boost, this.calm?.matches ?? false, this.burst);

    this.gather(k);
    this.findRoof(k);
    this.followGround(k, dt);
    this.stoop(k, dt);
    const target = this.clearReach(k, C.clearance);
    this.reach += (target - this.reach) * damp(target < this.reach ? C.pullInRate : C.restoreRate, dt);
    // Smoothing must never leave the camera inside something.
    this.reach = Math.min(this.reach, this.clearReach(k, C.hardClearance));
    this.place(k);
  }

  private followGround(k: KartState, dt: number) {
    if (!k.air) this.takeoff = k.y;
    // Goes only part of the way up with a jump, so the kart rises in the picture and the road stays in it. Going down
    // past where it took off, the view follows all the way.
    const over = Math.max(0, k.y - this.takeoff), room = Math.max(0, this.roof - ROOF_GAP - C.height - this.takeoff);
    this.floor += (k.y - over + Math.min(over * JUMP_FOLLOW, room) - this.floor) * damp(k.air > 0 ? 9 : 14, dt);
    const open = k.air && !this.calm?.matches ? Math.min(1, over / 1.2) : 0;
    this.open += (open - this.open) * damp(open > this.open ? 6 : 4, dt);
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.dipSpeed += (-this.dip * 170 - this.dipSpeed * 17) * h;
      this.dip += this.dipSpeed * h;
    }
    this.tilt += (this.rise(k) - this.tilt) * damp(5, dt);
  }

  /** Under a deck there is no room to climb with a jump. Only what the camera is still below counts. */
  private findRoof(k: KartState) {
    const { y } = this.camera.position, [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)], back = C.distance + C.speedDistance + 0.5;
    this.roof = Infinity;
    for (const s of this.near) {
      if (s.base === undefined || s.base < y || s.base >= this.roof) continue;
      const at = s.base + 0.01;
      if (segmentHitsBox(k.x - sin * back, at, k.z - cos * back, k.x + k.vx * 0.35, at, k.z + k.vz * 0.35, s, 0.5)) this.roof = s.base;
    }
  }

  /** Underside of the lowest hanging thing between the camera and where the kart is heading, or Infinity. Nothing the kart is on top of counts. */
  private lowest(k: KartState, gap: number) {
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)], back = C.distance + C.speedDistance + 0.5;
    let low = Infinity;
    for (const s of this.hanging) {
      if (s.base === undefined || s.base >= low || k.y + C.lookHeight > s.base) continue;
      const at = s.base + 0.01;
      // Behind and ahead apart: a kart thrown back by a wall is heading for its own camera.
      if (segmentHitsBox(k.x, at, k.z, k.x - sin * back, at, k.z - cos * back, s, gap)
        || segmentHitsBox(k.x, at, k.z, k.x + k.vx * DUCK_AHEAD, at, k.z + k.vz * DUCK_AHEAD, s, gap)) low = s.base;
    }
    return low;
  }

  /** Goes low before the kart is under a rib, and back up once the camera is out as well. */
  private stoop(k: KartState, dt: number) {
    const low = this.lowest(k, 0.8) - DUCK_GAP, free = this.floor + this.offset(this.reach).height;
    if (low < free) this.duck = Math.min(this.duck, free) + (low - Math.min(this.duck, free)) * damp(DUCK_RATE, dt);
    else if (this.duck < free - 0.02) this.duck += (free - this.duck) * damp(RISE_RATE, dt);
    else this.duck = Infinity;
  }

  /** Height of the camera when it hangs this far above its floor. A jump never takes it through a roof. */
  private heightOf(up: number) {
    return Math.min(this.floor + up, Math.max(this.roof - ROOF_GAP, this.takeoff + up), this.duck);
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
    return !this.near.some((s) => segmentHitsBox(k.x, k.y + C.lookHeight, k.z, x, this.heightOf(height), z, s, gap));
  }

  private place(k: KartState) {
    const { distance, height } = this.offset(clamp(this.reach, 0, 1));
    const cam = this.camera;
    const y = this.floor + this.dip;
    cam.position.set(k.x - Math.sin(this.yaw) * distance, this.heightOf(height) + this.dip, k.z - Math.cos(this.yaw) * distance);
    // Look ahead along a blend of camera and kart heading: shows the exit of a turn without whipping.
    const lookYaw = this.yaw + wrapAngle(k.yaw - this.yaw) * 0.5;
    const ahead = this.ahead * lerp(C.closeLook, 1, this.reach);
    this.look.set(k.x + Math.sin(lookYaw) * ahead, y + C.lookHeight + this.tilt * ahead * 1.9, k.z + Math.cos(lookYaw) * ahead);
    cam.lookAt(this.look);
    const fov = C.fov + C.fovSpeed * smoothstep(0.3, 1, this.speed) + this.feel.fov + JUMP_FOV * this.open;
    if (Math.abs(fov - cam.fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
