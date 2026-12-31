import { Fog, PerspectiveCamera, Quaternion, Vector3, type Scene } from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math';

export const SKY = {
  fov: 34,
  /** Leans this far back from straight down, so that containers keep a face and "up" on screen has a heading. */
  tilt: .2,
  /** Seconds to rise, and to come back to the wheel. */
  rise: .34, fall: .26,
  /** Kept free of map, in pixels: the clock above, the controls below. */
  top: 62, bottom: 92, side: 24,
  /** At the bottom of a window so narrow that the controls sit above the weapon card. */
  narrow: 256,
} as const;

const p = new Vector3(), ray = new Vector3(), right = new Vector3(), up = new Vector3();

/**
 * The view from above while a strike is aimed. It borrows the chase camera after that has done its work, so names, sounds
 * and effects follow without knowing. Hand it back with `release` before the chase camera next moves.
 */
export class SkyView {
  /** Where it is going: over the whole map, and steady, so aim never swims. */
  readonly goal = new PerspectiveCamera(SKY.fov, 1, 1, 900);
  private t = 0;
  private on = false;
  private borrowed: { at: Vector3; turn: Quaternion; near: number; fov: number; fog: { near: number; far: number } | null } | null = null;
  private fog: Fog | null = null;

  /** 0 behind the kart, 1 fully above. */
  get share() { return smoothstep(0, 1, this.t); }
  get open() { return this.on; }

  /** `yaw` picks which way round the map is shown, so that driving on is upwards as nearly as can be. `half` is half the size of the map. */
  aim(half: { x: number; z: number }, yaw: number, width: number, height: number) {
    this.on = true;
    this.fit(half, yaw, width, height);
  }
  /** Fits the whole map between the HUD. */
  fit(half: { x: number; z: number }, yaw: number, width: number, height: number) {
    const { goal } = this, aspect = width / height, wide = aspect >= 1;
    // The longer side of the map lies along the longer side of the screen. When in doubt, the way round in which signs can be read.
    const north = wide ? { x: 0, z: Math.cos(yaw) > .4 ? 1 : -1 } : { x: Math.sin(yaw) > .4 ? 1 : -1, z: 0 };
    goal.aspect = aspect;
    goal.updateProjectionMatrix();
    const [sin, cos] = [Math.sin(SKY.tilt), Math.cos(SKY.tilt)];
    const look = p.set(north.x * sin, -cos, north.z * sin).clone();
    goal.up.set(north.x, 0, north.z);
    goal.position.set(0, 0, 0);
    goal.lookAt(look);
    goal.updateMatrixWorld();
    const under = width <= 640 ? SKY.narrow : SKY.bottom, lo = { x: -1 + 2 * SKY.side / width, y: -1 + 2 * under / height }, hi = { x: 1 - 2 * SKY.side / width, y: 1 - 2 * SKY.top / height };
    const middle = new Vector3(), e = goal.matrixWorld.elements;
    right.set(e[0], e[1], e[2]);
    up.set(north.x, 0, north.z);
    let far = 200;
    // A few rounds of "how big does it look, and how far off the middle is it" settle to well under a pixel.
    for (let i = 0; i < 24; i++) {
      goal.position.copy(middle).addScaledVector(look, -far);
      goal.updateMatrixWorld();
      const box = { l: Infinity, r: -Infinity, b: Infinity, t: -Infinity };
      for (const x of [-half.x, half.x]) for (const z of [-half.z, half.z]) for (const y of [0, 3]) {
        p.set(x, y, z).project(goal);
        box.l = Math.min(box.l, p.x); box.r = Math.max(box.r, p.x); box.b = Math.min(box.b, p.y); box.t = Math.max(box.t, p.y);
      }
      const size = Math.max((box.r - box.l) / (hi.x - lo.x), (box.t - box.b) / (hi.y - lo.y)), metres = far * Math.tan(SKY.fov * Math.PI / 360);
      far = clamp(far * size, 20, 800);
      middle.addScaledVector(right, ((box.l + box.r) / 2 - (lo.x + hi.x) / 2) * metres * aspect).addScaledVector(up, ((box.b + box.t) / 2 - (lo.y + hi.y) / 2) * metres);
    }
    goal.updateMatrixWorld();
  }
  leave() { this.on = false; }
  /** At once, for a respawn, a new round or leaving. */
  cut() { this.on = false; this.t = 0; }

  /** Gives the camera back as the chase camera left it. */
  release(camera: PerspectiveCamera) {
    const b = this.borrowed;
    if (!b) return;
    this.borrowed = null;
    camera.position.copy(b.at);
    camera.quaternion.copy(b.turn);
    Object.assign(camera, { near: b.near, fov: b.fov });
    camera.updateProjectionMatrix();
    if (b.fog && this.fog) Object.assign(this.fog, b.fog);
  }

  /** Once per drawn frame, after the chase camera has moved. */
  apply(camera: PerspectiveCamera, dt: number, calm: boolean, scene: Scene | null) {
    this.t = calm ? Number(this.on) : clamp(this.t + (this.on ? dt / SKY.rise : -dt / SKY.fall), 0, 1);
    if (this.t <= 0) return;
    this.release(camera);
    this.fog = scene?.fog instanceof Fog ? scene.fog : null;
    this.borrowed = { at: camera.position.clone(), turn: camera.quaternion.clone(), near: camera.near, fov: camera.fov, fog: this.fog && { near: this.fog.near, far: this.fog.far } };
    const s = this.share, { goal } = this;
    // Climbs first and turns over as it goes.
    camera.position.lerp(goal.position, s ** 1.6);
    camera.quaternion.slerp(goal.quaternion, s);
    camera.fov = lerp(camera.fov, goal.fov, s);
    // From up here the usual near plane would make flat paint shimmer.
    camera.near = Math.max(camera.near, (camera.position.y - 25) * .5);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Haze is measured from the camera, and would hide the ground.
    const high = Math.max(0, camera.position.y - 10);
    if (this.fog) { this.fog.near += high * 1.6; this.fog.far += high * 2.4; }
  }

  /** The place on the map under a point of the screen, from -1 to 1 across and up. `top` is the height of whatever is there. */
  under(x: number, y: number, top: (x: number, z: number) => number) {
    const { goal } = this;
    ray.set(x, y, .5).unproject(goal).sub(goal.position).normalize();
    let level = 0, out = { x: 0, z: 0 };
    for (let i = 0; i < 3; i++) {
      const t = (level - goal.position.y) / Math.min(-.05, ray.y);
      out = { x: goal.position.x + ray.x * t, z: goal.position.z + ray.z * t };
      level = top(out.x, out.z);
    }
    return out;
  }
  /** Screen right and up as directions on the map, for the arrow keys. */
  get axes() {
    const e = this.goal.matrixWorld.elements;
    return { right: { x: e[0], z: e[2] }, up: { x: this.goal.up.x, z: this.goal.up.z } };
  }
}
