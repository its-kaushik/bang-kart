import type { Fog, FogExp2, Scene } from 'three';
import { DEPOT_07 } from '../shared/map';
import { BELLSHOT_BAY } from '../shared/arenas/bellshot/layout';
import { buildBay, type BayView } from './arenas/bellshot';
import { buildArena, type ArenaView } from './arenaView';
import type { Graphics } from './cel';

interface Place { view: ArenaView; fog: Fog | FogExp2 | null; far: number }

/** Every map's scenery, built when first needed, with exactly one of them on show. */
export class Scenery {
  /** Behind the menus and the garage, whatever map is being played. */
  readonly depot: ArenaView;
  private places = new Map<string, Place>();
  private bay: BayView | null = null;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  current = DEPOT_07.id;

  constructor(private scene: Scene, private graphics: Graphics) {
    this.depot = buildArena(scene, DEPOT_07, graphics);
    this.places.set(DEPOT_07.id, { view: this.depot, fog: scene.fog, far: 420 });
  }

  /** Builds a map without showing it. Returns whether there was anything to do. */
  prepare(id: string): boolean {
    if (this.places.has(id) || id !== BELLSHOT_BAY.id) return false;
    const { scene } = this;
    const { fog } = scene;
    this.bay = buildBay(scene, this.graphics);
    this.bay.root.visible = false;
    this.places.set(id, { view: this.bay, fog: scene.fog, far: 760 });
    scene.fog = fog;
    return true;
  }

  show(id: string) {
    this.prepare(id);
    if (!this.places.has(id)) id = DEPOT_07.id;
    this.current = id;
    for (const [key, { view }] of this.places) view.root.visible = key === id;
    this.scene.fog = this.places.get(id)!.fog;
  }

  /** How far the camera must see on the map on show. */
  get far() {
    return this.places.get(this.current)!.far;
  }

  /** The deck crate was taken. Call once per confirmed pickup. */
  ring() {
    this.bay?.ring();
  }
  get rings() {
    return this.bay?.rings ?? 0;
  }

  frame(dt: number) {
    if (this.current === BELLSHOT_BAY.id) this.bay?.update(dt, this.calm.matches);
  }
}
