import { Group, Vector3, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';
import type { FlairKit } from '../flair/kit';
import { ChappalFx } from './chappalFx';
import type { MemeHud } from './hud';
import { ParcelFx, type ParcelScene } from './parcelFx';
import { Once, type MemeNews, type MemeView } from './view';
import { Words } from './words';

const p = new Vector3();

/** Both weapons on screen, for one place to call. It reads and never decides. */
export class MemeShow {
  private once = new Once();
  private root = new Group();
  readonly chappals: ChappalFx;
  readonly parcels: ParcelFx;

  constructor(parent: Object3D, kit: FlairKit, private hud: MemeHud, private name: (id: number) => string) {
    parent.add(this.root);
    this.chappals = new ChappalFx(this.root, kit, new Words(this.root));
    this.parcels = new ParcelFx(this.root, kit);
  }

  /** Builds the shaders before play, so the first throw does not stall. */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    const hidden: Object3D[] = [];
    this.root.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    renderer.compile(this.root, camera, scene);
    for (const o of hidden) o.visible = false;
  }

  /** Something happened. Returns false when it was shown before. */
  play(e: MemeNews, scene: ParcelScene) {
    if (!this.once.first(e)) return false;
    this.chappals.play(e, scene);
    this.parcels.play(e, scene);
    this.hud.play(e, scene.me, this.name);
    return true;
  }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. `back` is how far behind the last tick the picture is. */
  update(dt: number, now: MemeView, back: number, scene: ParcelScene) {
    this.chappals.update(dt, now.chappals, back, scene);
    this.parcels.update(dt, now.parcels, now.shots, back, scene);
  }

  /** Once per drawn frame, after the camera has moved. */
  frame(dt: number, now: MemeView, camera: Camera, me: number, alive: boolean) {
    const chappal = alive ? now.chappals.find((c) => c.thrower === me && c.leg !== 'batted') ?? null : null;
    let at = null;
    if (chappal) {
      camera.updateMatrixWorld();
      p.set(chappal.x, chappal.y, chappal.z).applyMatrix4(camera.matrixWorldInverse);
      const behind = p.z > -.1;
      p.applyMatrix4(camera.projectionMatrix);
      at = { x: p.x, y: p.y, behind };
    }
    this.hud.update({ chappal, at, bomb: (alive && now.parcels.find((o) => o.carrier === me)?.left) || null }, dt);
  }

  /** A kart respawned or left. */
  drop(fighter: number) { this.chappals.drop(fighter); }

  clear() {
    this.once.clear();
    this.chappals.clear();
    this.parcels.clear();
    this.hud.reset();
  }
}
