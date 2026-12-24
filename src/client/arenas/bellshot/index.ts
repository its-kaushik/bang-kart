import { DirectionalLight, Fog, Group, MeshStandardMaterial, type BufferAttribute, type Scene } from 'three';
import type { ArenaView } from '../../arenaView';
import type { Graphics } from '../../cel';
import { buildHorizon } from './horizon';
import { buildLandmarks } from './landmarks';
import { buildShip } from './ship';
import { buildShore } from './shore';

export interface BayView extends ArenaView {
  /** Swings the bell and makes the crab hop. Call once per confirmed pickup of the deck crate. */
  ring(): void;
  /** `calm` keeps cloth and creatures still, for reduced motion. */
  update(dt: number, calm?: boolean): void;
  /** Rings so far. For tests. */
  readonly rings: number;
}

/** Everything seen in Bellshot Bay. Reads the layout and never changes the simulation. */
export function buildBay(scene: Scene, graphics: Graphics): BayView {
  const root = new Group();
  root.name = 'bellshot-bay';
  scene.add(root);
  scene.fog = new Fog(0x9fe4ff, 140, 760);

  // Same sun as Depot 07, with a shadow frame that fits the island.
  const sun = new DirectionalLight(0xffe6bd, 2.6);
  sun.position.set(-48, 72, 40);
  sun.castShadow = true;
  sun.shadow.radius = 0.7;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -106, right: 106, top: 82, bottom: -82, near: 2, far: 230 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  root.add(sun);

  const painted = new MeshStandardMaterial({ vertexColors: true });
  const water = buildShore(root, graphics);
  const ship = buildShip(root, graphics, painted);
  buildLandmarks(root, graphics, painted);
  const birds = buildHorizon(root, painted);
  graphics.shade(root);

  // Nothing but flags, bell, crab and birds ever moves.
  root.traverse((o) => { o.updateMatrix(); });
  let time = 0;
  let since = 99;
  let rings = 0;
  const crabY = ship.crab.position.y;
  let clothWait = 0;

  return {
    root, sun, centre: new Group(),
    get rings() { return rings; },
    ring() {
      since = 0;
      rings++;
    },
    update(dt, calm = false) {
      time += dt;
      since += dt;
      water(time);
      if (!calm) birds(time);
      // A struck bell: a big first swing that dies away.
      ship.bell.rotation.x = since < 6 ? 0.42 * Math.exp(-since * 0.75) * Math.sin(since * 5.2) : 0;
      const hop = since < 0.9 && !calm ? Math.max(0, Math.sin(since * 7)) * 0.75 * (1 - since / 0.9) : 0;
      ship.crab.position.y = crabY + hop;
      ship.crab.rotation.z = calm ? 0 : Math.sin(time * 1.3) * 0.03;
      ship.claws.forEach((c, i) => {
        const wave = since < 1.6 ? Math.sin(since * 18) * 0.35 * (1 - since / 1.6) : 0;
        c.rotation.z = (i ? -1 : 1) * (0.1 + (calm ? 0 : Math.sin(time * 1.1 + i * 2) * 0.08) + wave);
      });
      // Eyes glance about, holding still between looks.
      const look = calm ? 0 : Math.round(Math.sin(time * 0.6) * 1.4) * 0.45;
      for (const e of ship.eyes) e.rotation.y += (look - e.rotation.y) * Math.min(1, dt * 9);
      if ((clothWait -= dt) > 0 || (calm && time > 1)) return;
      clothWait = 1 / 40;
      for (const f of ship.flags) {
        const p = f.mesh.geometry.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const [x, y] = [f.rest[i * 3], f.rest[i * 3 + 1]];
          if (f.sway === 'fly') {
            const t = x / f.reach;
            p.setZ(i, Math.sin(x * 1.7 - time * 4.6 + f.phase) * 0.34 * t);
            p.setY(i, y + Math.sin(x * 1.3 - time * 3.4 + f.phase) * 0.16 * t - 0.35 * t * t);
          } else {
            const t = -y / f.reach;
            p.setZ(i, Math.sin(time * 1.6 + f.phase + x * 0.8 + y * 0.7) * 0.22 * t + 0.35 * t * t);
          }
        }
        p.needsUpdate = true;
        f.mesh.geometry.computeVertexNormals();
      }
    },
  };
}
