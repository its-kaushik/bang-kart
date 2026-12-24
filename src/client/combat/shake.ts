import type { PerspectiveCamera } from 'three';

const MAX = 0.02;

/**
 * Small camera kicks. Rotation only, so shaking can never push the camera through a wall.
 * Apply after the chase camera, which rebuilds its pose every frame.
 */
export class CameraShake {
  private energy = 0;
  private time = 0;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  add(amount: number) {
    this.energy = Math.min(1, this.energy + amount);
  }

  clear() {
    this.energy = 0;
  }

  apply(camera: PerspectiveCamera, dt: number) {
    if (this.energy <= 0) return;
    this.time += dt;
    this.energy = Math.max(0, this.energy - dt * 2.4);
    if (this.calm.matches) return;
    const size = MAX * this.energy * this.energy;
    const t = this.time;
    camera.rotateX(size * Math.sin(t * 71) * Math.cos(t * 23));
    camera.rotateY(size * Math.sin(t * 59 + 1.7) * Math.cos(t * 31));
    camera.rotateZ(size * 0.6 * Math.sin(t * 47 + 0.6));
  }
}
