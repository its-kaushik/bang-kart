import {
  Color, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Vector3,
  type Object3D, type Scene, type WebGLRenderer,
} from 'three';
import { createKart } from '../../shared/kart';
import { clamp } from '../../shared/math';
import type { ArenaView } from '../arenaView';
import { BODIES, type BodyId } from '../bodies';
import type { Graphics } from '../cel';
import { createWheel, PLAIN, type Style } from '../cosmetics';
import { DRIVERS, type DriverId } from '../drivers';
import { FloorPaint } from '../geometry';
import { KartView } from '../kartView';

/** Metres above the floor, and out from the kart's centre. */
export const HAT = { top: 2.2, reach: 0.75 } as const;

/** Every framing number for the preview. Angles are in degrees. */
const VIEW = {
  fov: 54,
  /** Camera height above the kart, as an angle. */
  pitch: 13.5,
  /** Direction the camera looks: 0 is north (-Z), positive turns east. */
  heading: 3,
  /** Kart angle on arrival: nose toward the lower left of the picture. */
  yaw: -36,
  portraitYaw: -28,
  lookHeight: 0.8,
  ink: 1.35,
  introSeconds: 0.3,
  /** The tallest hats on the tallest drivers. `cosmetics.test.ts` checks that every pair stays inside. */
  hat: { top: HAT.top, reach: HAT.reach },
} as const;
const RING = { inner: 1.45, outer: 1.54, colour: 0xf6b820 } as const;
const STILL = { throttle: false, brake: false, steer: 0, handbrake: false };
const LEVELS = 10;
const SLICES = 24;

export interface Look extends Style { driver: DriverId; body: BodyId }
/** One tile picture. Hats are shown on a driver and paint on a kart, so those need a host as well. */
export type Portrait = { driver: DriverId; headgear?: string } | { body: BodyId; paint?: string } | { wheels: string };
/** `above` is clear space over the area that a tall hat may use. */
export interface Area { left: number; top: number; width: number; height: number; above: number }

/**
 * The parked kart, shown in the live arena scene with a camera of its own.
 * Purely visual: nothing here touches the simulation or the chase camera.
 */
export class Stage {
  readonly camera = new PerspectiveCamera(VIEW.fov, 1, 0.1, 420);
  /** Kart angle in radians. */
  yaw = MathUtils.degToRad(VIEW.yaw);
  private kart: KartView;
  /** Sits for the tile pictures, so the kart on show is never disturbed. */
  private sitter: KartView;
  private root = new Group();
  private still = createKart(0, 0, 0);
  private hidden: Object3D[] = [];
  /** Widest radius of the kart at a set of heights, so one fit holds for every angle. */
  private envelope: { y: number; r: number }[] | null = null;
  private distance = 4;
  /** Every portrait is drawn here in turn, then kept as an image. */
  private easel = document.createElement('canvas');
  private time = 0;
  private intro = 1;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private renderer: WebGLRenderer, private scene: Scene, private arena: ArenaView, private graphics: Graphics,
    livery: { paint: number; accent: number },
  ) {
    this.kart = new KartView(livery.paint, graphics, livery.accent);
    this.kart.showroom = true;
    this.sitter = new KartView(livery.paint, graphics, livery.accent);
    this.sitter.root.visible = false;
    const paint = new FloorPaint();
    const at = (r: number, i: number): [number, number] => [Math.cos((i / 96) * Math.PI * 2) * r, Math.sin((i / 96) * Math.PI * 2) * r];
    for (let i = 0; i < 96; i++) paint.quad(RING.colour, [at(RING.outer, i), at(RING.outer, i + 1), at(RING.inner, i + 1), at(RING.inner, i)]);
    const ring = new Mesh(paint.build(), new MeshStandardMaterial({
      vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    ring.position.y = 0.012;
    ring.receiveShadow = true;
    this.root.add(this.kart.root, this.sitter.root, ring);
    graphics.shade(this.root);
    this.root.visible = false;
    scene.add(this.root);
  }

  get look() {
    return { body: this.kart.bodyId, driver: this.kart.driverId, ...this.kart.style };
  }

  /** A body change leaves the driver's idle loop and the orbit alone. */
  setLook({ driver, body, ...style }: Look) {
    this.kart.setBody(body);
    this.kart.dress(style);
    if (driver === this.kart.driverId) return;
    this.kart.setDriver(driver);
    this.time = 0;
    this.pose(0);
  }

  show() {
    // Karts, crates, pickups and effects all sit beside the arena in the scene.
    for (const o of [...this.scene.children, this.arena.centre]) {
      if (o === this.arena.root || o === this.root || !o.visible) continue;
      o.visible = false;
      this.hidden.push(o);
    }
    this.root.visible = true;
    this.graphics.setInk(VIEW.ink);
    this.yaw = MathUtils.degToRad(VIEW.yaw);
    this.time = 0;
    this.intro = this.calm.matches ? 1 : 0;
    this.pose(0);
  }

  hide() {
    for (const o of this.hidden) o.visible = true;
    this.hidden.length = 0;
    this.root.visible = false;
    this.graphics.setInk(1);
  }

  frame(dt: number) {
    this.time += dt;
    this.intro = Math.min(1, this.intro + dt / VIEW.introSeconds);
    this.pose(dt);
    this.place();
  }

  private pose(dt: number) {
    this.still.yaw = this.yaw;
    const calm = this.kart.calm = this.calm.matches;
    // The engine shake, slowed until it reads as breathing. The wheels never move.
    this.kart.update(this.still, STILL, dt, calm ? 0 : this.time * 0.045);
    if (calm) return this.kart.glance(0, 0);
    // A look to one side, then the other, with long rests between.
    const t = this.time % 9;
    const look = (from: number, length: number) => Math.sin(clamp((t - from) / length, 0, 1) * Math.PI) ** 2;
    this.kart.glance(0.3 * look(3, 1.8) - 0.24 * look(6.6, 1.5), 0.05 * look(3, 1.8), t);
  }

  /** Fits the kart into `area` of a `width` by `height` page, whichever way it is turned. */
  fit(width: number, height: number, area: Area) {
    const cam = this.camera;
    cam.aspect = width / height;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    let near = 2;
    let far = 40;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      const b = this.bounds(mid, width, height);
      if (b.right - b.left > area.width || b.bottom - b.top > area.height || b.bottom - b.hat > area.height + area.above) near = mid;
      else far = mid;
    }
    this.distance = far;
    const b = this.bounds(far, width, height);
    // Centred, but never so high that a hat would leave the space above.
    const down = Math.max(area.top + area.height / 2 - (b.top + b.bottom) / 2, area.top - area.above - b.hat);
    // Slide the picture sideways instead of turning the camera, so the kart keeps its shape.
    cam.setViewOffset(width, height,
      (b.left + b.right) / 2 - (area.left + area.width / 2), -down, width, height);
    this.place();
  }

  private place(distance = this.distance) {
    const left = (1 - this.intro) ** 3;
    const far = distance * (1 + 0.16 * left);
    const pitch = MathUtils.degToRad(VIEW.pitch + 5 * left);
    const heading = MathUtils.degToRad(VIEW.heading);
    this.camera.position.set(
      -Math.sin(heading) * Math.cos(pitch) * far, VIEW.lookHeight + Math.sin(pitch) * far, Math.cos(heading) * Math.cos(pitch) * far,
    );
    this.camera.lookAt(0, VIEW.lookHeight, 0);
    this.camera.updateMatrixWorld();
  }

  /** Page rectangle, before any slide, that holds the kart at every angle. */
  private bounds(distance: number, width: number, height: number) {
    const { intro } = this;
    this.intro = 1;
    this.place(distance);
    this.intro = intro;
    const b = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity, hat: Infinity };
    const p = new Vector3();
    for (let i = 0; i < SLICES; i++) {
      const a = (i / SLICES) * Math.PI * 2;
      p.set(Math.cos(a) * VIEW.hat.reach, VIEW.hat.top, Math.sin(a) * VIEW.hat.reach).project(this.camera);
      b.hat = Math.min(b.hat, (1 - p.y) / 2 * height);
    }
    for (const { y, r } of (this.envelope ??= this.measure())) for (let i = 0; i < SLICES; i++) {
      const a = (i / SLICES) * Math.PI * 2;
      p.set(Math.cos(a) * r, y, Math.sin(a) * r).project(this.camera);
      const [x, down] = [(p.x + 1) / 2 * width, (1 - p.y) / 2 * height];
      b.left = Math.min(b.left, x);
      b.right = Math.max(b.right, x);
      b.top = Math.min(b.top, down);
      b.bottom = Math.max(b.bottom, down);
    }
    return b;
  }

  /** One fit for every orbit. Bodies and drivers share a seat, so measure each just once. */
  private measure() {
    const { sitter } = this;
    const points: { y: number; r: number }[] = [];
    const collect = (root: Object3D) => {
      sitter.root.updateMatrixWorld(true);
      eachPoint(root, (p) => points.push({ y: p.y, r: Math.hypot(p.x, p.z) }));
    };
    sitter.dress(PLAIN);
    sitter.setDriver('rookie');
    sitter.root.visible = true;
    for (const { id } of BODIES) {
      sitter.setBody(id);
      sitter.reveal(true, true);
      collect(sitter.root);
    }
    for (const { id } of DRIVERS) {
      sitter.setDriver(id);
      if (sitter.riderRoot) collect(sitter.riderRoot);
    }
    sitter.root.visible = false;
    return envelope(points);
  }

  /** Page rectangle around the kart as it stands now. For tests. */
  outline(width: number, height: number) {
    const b = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    this.root.updateMatrixWorld(true);
    eachPoint(this.kart.root, (p) => {
      p.project(this.camera);
      const [x, down] = [(p.x + 1) / 2 * width, (1 - p.y) / 2 * height];
      b.left = Math.min(b.left, x);
      b.right = Math.max(b.right, x);
      b.top = Math.min(b.top, down);
      b.bottom = Math.max(b.bottom, down);
    });
    return b;
  }

  /** A picture of the real model on a clear background, before any colours of the player's own. */
  portrait(subject: Portrait) {
    const { sitter, renderer, arena } = this;
    const others = [...arena.root.children.filter((o) => o !== arena.sun), ...this.root.children].filter((o) => o.visible);
    for (const o of others) o.visible = false;
    const old = { clear: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha() };
    const cam = new PerspectiveCamera(17.5, 4 / 3, 0.1, 50);
    const aim = (fov: number, from: readonly [number, number, number], y: number) => {
      cam.fov = fov;
      cam.updateProjectionMatrix();
      cam.position.set(...from);
      cam.lookAt(0, y, 0);
    };
    let wheel: Object3D | null = null;
    let width = 480;
    if ('wheels' in subject) {
      width = 320;
      wheel = createWheel(subject.wheels, this.graphics)!;
      // Turned to show the face and the tread together.
      wheel.rotation.y = MathUtils.degToRad(-48);
      wheel.position.y = 1;
      this.root.add(wheel);
      aim(12, [0, 1.75, 4.2], 1);
    } else {
      const driver = 'driver' in subject;
      if (driver) sitter.setDriver(subject.driver);
      else sitter.setBody(subject.body);
      sitter.dress({ headgear: driver ? subject.headgear : undefined, paint: driver ? undefined : subject.paint });
      this.still.yaw = MathUtils.degToRad(driver ? VIEW.portraitYaw : VIEW.yaw);
      sitter.update(this.still, STILL, 0, 0);
      sitter.glance(0, 0);
      sitter.reveal(driver, !driver);
      sitter.root.visible = true;
      if (!driver) aim(17.5, [0, 3.3, 7.4], 0.6);
      else if (subject.headgear) {
        width = 320;
        aim(12, [0, 2, 5.2], 1.62);
      } else aim(10.6, [0, 1.8, 5], 1.345);
      if (!driver && subject.paint) width = 320;
    }
    this.graphics.setInk(1.9);
    const picture = this.capture(cam, width);
    wheel?.removeFromParent();
    sitter.root.visible = false;
    this.graphics.setInk(VIEW.ink);
    renderer.setClearColor(old.clear, old.alpha);
    for (const o of others) o.visible = true;
    return picture;
  }

  /** Draws over black and over white in the game's own canvas. The difference gives exact transparency. */
  private capture(cam: PerspectiveCamera, width: number) {
    const { renderer } = this;
    const view = renderer.domElement;
    const w = Math.floor(Math.min(width, view.width, (view.height * 4) / 3));
    const h = Math.floor((w * 3) / 4);
    const ratio = renderer.getPixelRatio();
    const out = this.easel;
    out.width = w;
    out.height = h;
    const g = out.getContext('2d', { willReadFrequently: true })!;
    const shoot = (background: number) => {
      renderer.setClearColor(background, 1);
      renderer.render(this.scene, cam);
      g.drawImage(view, 0, view.height - h, w, h, 0, 0, w, h);
      return g.getImageData(0, 0, w, h);
    };
    renderer.setViewport(0, 0, w / ratio, h / ratio);
    renderer.setScissor(0, 0, w / ratio, h / ratio);
    renderer.setScissorTest(true);
    const black = shoot(0x000000);
    const white = shoot(0xffffff);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, view.width / ratio, view.height / ratio);
    for (let i = 0; i < black.data.length; i += 4) {
      const alpha = 255 - (white.data[i + 1] - black.data[i + 1]);
      for (let c = 0; c < 3; c++) black.data[i + c] = alpha ? Math.min(255, (black.data[i + c] * 255) / alpha) : 0;
      black.data[i + 3] = alpha;
    }
    g.putImageData(black, 0, 0);
    return out.toDataURL();
  }
}

/** Visits every point of the solid model. Skips the ink hulls and the soft contact shadow. */
function eachPoint(root: Object3D, visit: (p: Vector3) => void) {
  const p = new Vector3();
  root.traverseVisible((o) => {
    if (!(o instanceof Mesh) || o.material instanceof MeshBasicMaterial || !o.geometry.getAttribute('normal')) return;
    const points = o.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) visit(p.fromBufferAttribute(points, i).applyMatrix4(o.matrixWorld));
  });
}

function envelope(points: { y: number; r: number }[]) {
  const top = points.reduce((m, p) => Math.max(m, p.y), 0);
  const rings = Array.from({ length: LEVELS }, () => ({ low: top, high: 0, r: 0 }));
  for (const { y, r } of points) {
    const ring = rings[Math.min(LEVELS - 1, Math.floor((clamp(y, 0, top) / top) * LEVELS))];
    ring.low = Math.min(ring.low, y);
    ring.high = Math.max(ring.high, y);
    ring.r = Math.max(ring.r, r);
  }
  return rings.flatMap(({ low, high, r }) => (high < low ? [] : [low, high].map((y) => ({ y, r }))));
}
