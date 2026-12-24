import { Color, ConeGeometry, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D } from 'three';
import { FLAMETHROWER, ticks } from '../../shared/combat/config';
import type { Fire } from '../../shared/combat/types';

const TONGUES = 4;
const COUNT = FLAMETHROWER.trail.max * TONGUES;
const LIFE = ticks(FLAMETHROWER.trail.life);

/** One tongue of flame: yellow at the root, then orange, then red at the tip, in hard cel steps. */
function tongue() {
  const g = new ConeGeometry(0.3, 1, 7, 5).translate(0, 0.5, 0).toNonIndexed();
  const y = g.getAttribute('position');
  const paint = new Float32Array(y.count * 3);
  const bands = [new Color(0xffe45c), new Color(0xff9a1f), new Color(0xf0441a)];
  for (let i = 0; i < y.count; i += 3) {
    const middle = (y.getY(i) + y.getY(i + 1) + y.getY(i + 2)) / 3;
    const band = bands[middle < 0.3 ? 0 : middle < 0.6 ? 1 : 2];
    for (let j = i; j < i + 3; j++) band.toArray(paint, j * 3);
  }
  return g.setAttribute('color', new Float32BufferAttribute(paint, 3));
}

/** Burning floor: flickering flames in one draw call, a few per patch of fire. */
export class Blaze {
  private mesh = new InstancedMesh(tongue(), new MeshBasicMaterial({ vertexColors: true, toneMapped: false }), COUNT);
  private m = new Matrix4();

  constructor(scene: Object3D) {
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  update(fires: readonly Fire[], time: number) {
    let n = 0;
    for (const f of fires) {
      const age = f.age / LIFE;
      const grow = Math.min(1, age * 10) * Math.min(1, (1 - age) * 3);
      for (let i = 0; i < TONGUES && n < COUNT; i++) {
        // A fixed scatter per patch, so flames stay put while they flicker.
        const seed = f.id * 2.4 + i * 1.57;
        const reach = i ? 0.42 : 0;
        const tall = (0.75 + 0.3 * Math.sin(time * 17 + seed * 5)) * (i ? 0.8 : 1.15) * grow;
        const wide = (0.9 + 0.15 * Math.sin(time * 13 + seed)) * grow;
        this.m.makeScale(Math.max(0.01, wide), Math.max(0.01, tall), Math.max(0.01, wide));
        // Leans with the flicker, so tongues lick rather than stand.
        this.m.elements[4] = tall * 0.3 * Math.sin(time * 9 + seed * 3);
        this.m.elements[6] = tall * 0.3 * Math.cos(time * 7 + seed * 2);
        this.m.setPosition(f.x + Math.cos(seed) * reach, f.y, f.z + Math.sin(seed) * reach);
        this.mesh.setMatrixAt(n++, this.m);
      }
    }
    if (n || this.mesh.count) this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.count = n;
  }
}
