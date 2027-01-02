import { Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { smoothstep } from '../../shared/math';

/** Seconds from the old kart to the new one. */
export const GLIDE = .34;
/** Metres it rises on the way, and the distance beyond which it cuts instead: nobody can follow a flight across the map. */
const LIFT = 1.6, FAR = 70;

/**
 * Carries the view from one kart to the other after a swap. It borrows the chase camera after that has done its work,
 * like SkyView, so names, sounds and effects follow without knowing. The heading turns the short way and the
 * controls are the new kart's from the first frame.
 */
export class SwapCamera {
  private left = 0;
  private at = new Vector3();
  private turn = new Quaternion();
  private borrowed: { at: Vector3; turn: Quaternion } | null = null;

  /** Call as the driver changes places, before the chase camera snaps to the new kart. */
  begin(camera: PerspectiveCamera, calm: boolean, metres: number) {
    this.release(camera);
    // A cut makes nobody ill. A swoop might.
    if (calm || metres > FAR) { this.left = 0; return; }
    this.at.copy(camera.position);
    this.turn.copy(camera.quaternion);
    this.left = GLIDE;
  }
  get gliding() { return this.left > 0; }

  /** Gives the camera back as the chase camera left it. Call before that next moves. */
  release(camera: PerspectiveCamera) {
    const b = this.borrowed;
    if (!b) return;
    this.borrowed = null;
    camera.position.copy(b.at);
    camera.quaternion.copy(b.turn);
    camera.updateMatrixWorld();
  }
  /** Once per drawn frame, after the chase camera has moved. */
  apply(camera: PerspectiveCamera, dt: number) {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) return;
    this.borrowed = { at: camera.position.clone(), turn: camera.quaternion.clone() };
    const t = 1 - this.left / GLIDE, s = smoothstep(0, 1, t);
    camera.position.lerpVectors(this.at, camera.position, s);
    camera.position.y += Math.sin(Math.PI * t) * LIFT;
    camera.quaternion.slerpQuaternions(this.turn, this.borrowed.turn, s);
    camera.updateMatrixWorld();
  }
  cut(camera: PerspectiveCamera) { this.release(camera); this.left = 0; }
}
