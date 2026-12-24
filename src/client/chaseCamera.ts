import { PerspectiveCamera, Vector3 } from 'three';
import { segmentHitsBox, type Box } from '../shared/collision';
import { forwardSpeed, sideSpeed, type KartState } from '../shared/kart';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../shared/math';
import { CAMERA as C, HANDLING } from '../shared/tuning';

const STEPS = 20;

/** Third-person camera. Smooths its own heading, never rolls, and stays out of solids. */
export class ChaseCamera {
  readonly camera = new PerspectiveCamera(C.fov, 1, 0.1, 420);
  private yaw = 0;
  private reach = 1;
  private speed = 0;
  private ahead = C.lookAhead;
  private look = new Vector3();

  constructor(private solids: readonly Box[]) {}

  /** Snap behind the kart, with no swoop from the previous position. */
  snap(k: KartState) {
    this.yaw = k.yaw;
    this.speed = 0;
    this.ahead = C.lookAhead;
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

    const target = this.clearReach(k, C.clearance);
    this.reach += (target - this.reach) * damp(target < this.reach ? C.pullInRate : C.restoreRate, dt);
    // Smoothing must never leave the camera inside something.
    this.reach = Math.min(this.reach, this.clearReach(k, C.hardClearance));
    this.place(k);
  }

  private offset(reach: number) {
    const distance = lerp(C.minDistance, C.distance + C.speedDistance * this.speed, reach);
    // Rise while squeezed in, so the kart never fills or leaves the frame.
    const height = lerp(C.closeHeight, C.height, smoothstep(0, 1, reach));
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
    return !this.solids.some((s) => segmentHitsBox(k.x, C.lookHeight, k.z, x, height, z, s, gap));
  }

  private place(k: KartState) {
    const { distance, height } = this.offset(clamp(this.reach, 0, 1));
    const cam = this.camera;
    cam.position.set(k.x - Math.sin(this.yaw) * distance, height, k.z - Math.cos(this.yaw) * distance);
    // Look ahead along a blend of camera and kart heading: shows the exit of a turn without whipping.
    const lookYaw = this.yaw + wrapAngle(k.yaw - this.yaw) * 0.5;
    const ahead = this.ahead * lerp(C.closeLook, 1, this.reach);
    this.look.set(k.x + Math.sin(lookYaw) * ahead, C.lookHeight, k.z + Math.cos(lookYaw) * ahead);
    cam.lookAt(this.look);
    const fov = C.fov + C.fovSpeed * smoothstep(0.3, 1, this.speed);
    if (Math.abs(fov - cam.fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
