import {
  Box3, Color, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Vector3,
  type Object3D, type Scene, type WebGLRenderer,
} from 'three';
import { createKart } from '../../shared/kart';
import { clamp, damp, lerp, wrapAngle } from '../../shared/math';
import type { ArenaView } from '../arenaView';
import { BODIES, type BodyId } from '../bodies';
import type { Graphics } from '../cel';
import type { FlairSlot, Look } from '../../shared/net/looks';
import type { AudioManager } from '../audio/manager';
import { createWheel, PLAIN } from '../cosmetics';
import { DRIVERS, type DriverId } from '../drivers';
import { FloorPaint } from '../geometry';
import { FlairKit, isTrail } from '../flair';
import { KartView } from '../kartView';
import { playVictory, VICTORIES } from '../victory';
import { Showcase, Treadmill, YAWS } from './showcase';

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

/** A camera set-up. `box` is what must stay in the picture, in metres round the kart, with x to the viewer's right. */
interface Shot { pitch: number; look: number; box: Box3 }
const shot = (pitch: number, look: number, low: [number, number, number], high: [number, number, number]): Shot =>
  ({ pitch, look, box: new Box3(new Vector3(...low), new Vector3(...high)) });
/** Animated cosmetics reach further than the kart, so each kind is framed for itself. */
const SHOTS: Record<FlairSlot | 'launch', Shot> = {
  trail: shot(17, 0.8, [-1.4, 0, -1.5], [3.4, 1.9, 1.7]),
  elimination: shot(9, 1.7, [-1.75, 0, -1], [1.75, 4, 1]),
  victory: shot(11, 1.2, [-1.75, 0, -0.9], [2.45, 3.15, 0.9]),
  // This one leaves the ground.
  launch: shot(9, 1.9, [-1.75, 0, -0.9], [1.9, 5.2, 0.9]),
};
/** Slow move during a victory animation: it starts wide and to one side, and ends close. */
const DOLLY = { wide: 1.1, close: 0.97, from: -7, to: 4 } as const;
/** How quickly the camera and the kart move between set-ups, per second. */
const MOVE = { camera: 4.2, kart: 4.5 } as const;
/** Moment each knockout effect is at its fullest, in seconds, for its picture. */
const FULLEST: Record<string, number> = { 'comic-boom': 0.6, rip: 1.1, 'alien-abduction': 0.85, 'chicken-burst': 0.55, 'black-hole': 0.72, 'soul-departure': 0.95 };
/** Lens angle and height for each knockout picture. Some are much smaller than others. */
const CLOSE: Record<string, [number, number]> = { rip: [21, 0.95], 'chicken-burst': [31, 1.4], 'soul-departure': [23, 1.75] };
/** Where the camera is. `x` and `y` slide the picture, in pixels. */
interface Pose { distance: number; x: number; y: number; pitch: number; look: number; heading: number }

export type { Look };
/** One tile picture. Hats are shown on a driver and paint on a kart, so those need a host as well. */
export type Portrait = { driver: DriverId; headgear?: string } | { body: BodyId; paint?: string } | { wheels: string }
  | { flair: FlairSlot; id: string; driver: DriverId; body: BodyId };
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
  private input = { ...STILL };
  private hidden: Object3D[] = [];
  /** Widest radius of the kart at a set of heights, so one fit holds for every angle. */
  private envelope: { y: number; r: number }[] | null = null;
  /** Set-ups worked out for the present page size. */
  private poses = new Map<keyof typeof SHOTS | 'parked', Pose>();
  private page: { width: number; height: number; area: Area } | null = null;
  private at: Pose | null = null;
  readonly showcase: Showcase;
  /** Effects for the tile pictures, apart from the ones on show. Same seed, same pictures. */
  private studio: FlairKit | null = null;
  /** The angle from before a preview, to go back to. Null once the player has turned the kart themselves. */
  private rest: number | null = null;
  /** Every portrait is drawn here in turn, then kept as an image. */
  private easel = document.createElement('canvas');
  private time = 0;
  private intro = 1;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private renderer: WebGLRenderer, private scene: Scene, private arena: ArenaView, private graphics: Graphics,
    livery: { paint: number; accent: number }, audio: AudioManager,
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
    this.showcase = new Showcase(this.kart, graphics, livery.accent, audio);
    this.root.add(this.showcase.root);
    this.root.visible = false;
    scene.add(this.root);
  }

  get look() {
    return this.kart.look;
  }

  /** A body change leaves the driver's idle loop and the orbit alone. */
  setLook(look: Look) {
    // A preview borrows parts of the kart, so it ends before anything is swapped.
    this.endPreview();
    const { driverId } = this.kart;
    this.kart.setLook(look);
    if (look.driver === driverId) return;
    this.time = 0;
    this.pose(0);
  }

  /** Plays an animated cosmetic on the kart, from the start. */
  preview(slot: FlairSlot, id: string) {
    this.rest ??= this.yaw;
    this.byHand = false;
    this.showcase.play(slot, id, MathUtils.degToRad(-VIEW.heading - YAWS.front));
  }

  /** Back to the parked kart and the usual camera. */
  endPreview() {
    this.showcase.stop();
  }

  /** The player turns the kart. From then on it stays where they leave it. */
  turn(by: number) {
    this.yaw += by;
    this.rest = null;
    this.byHand = true;
    this.turning = false;
  }
  private byHand = false;
  /** True while the kart is turning by itself. */
  turning = false;

  /** Turns the kart to face the right way for what is on, and back again afterwards. */
  private face(dt: number) {
    const { facing, slot } = this.showcase;
    if (!slot) this.byHand = false;
    const goal = this.byHand ? null : facing === null ? this.rest : MathUtils.degToRad(facing);
    this.turning = false;
    if (goal === null) return;
    const left = wrapAngle(goal - this.yaw);
    if (Math.abs(left) > 0.004 && !this.calm.matches) {
      this.yaw += left * damp(MOVE.kart, dt);
      this.turning = true;
      return;
    }
    this.yaw += left;
    if (!slot) this.rest = null;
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
    this.rest = this.at = null;
    this.time = 0;
    this.intro = this.calm.matches ? 1 : 0;
    this.pose(0);
  }

  hide() {
    this.showcase.stop();
    for (const o of this.hidden) o.visible = true;
    this.hidden.length = 0;
    this.root.visible = false;
    this.graphics.setInk(1);
  }

  frame(dt: number) {
    this.time += dt;
    this.intro = Math.min(1, this.intro + dt / VIEW.introSeconds);
    this.face(dt);
    this.pose(dt);
    this.showcase.update(this.still, dt, this.camera.position);
    this.move(dt);
  }

  /** Eases the camera toward the set-up for what is on now. */
  private move(dt: number) {
    if (!this.page) return;
    const { shot, progress } = this.showcase;
    const to = { ...this.aim(shot ?? 'parked') };
    if ((shot === 'victory' || shot === 'launch') && !this.calm.matches) {
      const t = progress * progress * (3 - 2 * progress);
      to.distance *= lerp(DOLLY.wide, DOLLY.close, t);
      to.heading += lerp(DOLLY.from, DOLLY.to, t);
    }
    const { at } = this;
    if (!at || this.calm.matches) this.at = to;
    else {
      const k = damp(MOVE.camera, dt);
      let off = 0;
      for (const key of Object.keys(to) as (keyof Pose)[]) {
        const left = to[key] - at[key];
        at[key] += left * k;
        off = Math.max(off, Math.abs(left) / (key === 'x' || key === 'y' ? 100 : 1));
      }
      // Ends exactly on the mark instead of creeping toward it for ever.
      if (off < 0.002) this.at = to;
    }
    this.place(this.at!);
  }

  private pose(dt: number) {
    this.still.yaw = this.yaw;
    this.showcase.drive(this.still, this.input, dt);
    const calm = this.kart.calm = this.calm.matches;
    // The engine shake, slowed until it reads as breathing. The wheels only turn behind a trail.
    this.kart.update(this.still, this.input, dt, calm ? 0 : this.time * 0.045);
    if (calm) return this.kart.glance(0, 0);
    // A look to one side, then the other, with long rests between.
    const t = this.time % 9;
    const look = (from: number, length: number) => Math.sin(clamp((t - from) / length, 0, 1) * Math.PI) ** 2;
    this.kart.glance(0.3 * look(3, 1.8) - 0.24 * look(6.6, 1.5), 0.05 * look(3, 1.8), t);
  }

  /** Fits everything into `area` of a `width` by `height` page, whichever way the kart is turned. */
  fit(width: number, height: number, area: Area) {
    this.camera.aspect = width / height;
    this.page = { width, height, area };
    this.poses.clear();
    this.at = { ...this.aim(this.showcase.shot ?? 'parked') };
    this.place(this.at);
  }

  /** Where the camera has to be for one set-up. */
  private aim(name: keyof typeof SHOTS | 'parked'): Pose {
    const ready = this.poses.get(name);
    if (ready) return ready;
    const { width, height, area } = this.page!;
    const cam = this.camera;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    const special = name === 'parked' ? null : SHOTS[name];
    const pose: Pose = { distance: 4, x: 0, y: 0, pitch: special?.pitch ?? VIEW.pitch, look: special?.look ?? VIEW.lookHeight, heading: VIEW.heading };
    // Only hats may use the space above. Animations are taller, so they get all of it.
    const top = special ? area.top - area.above : area.top;
    const tall = special ? area.height + area.above : area.height;
    let near = 2;
    let far = 40;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      const b = this.bounds({ ...pose, distance: mid }, special, width, height);
      if (b.right - b.left > area.width || b.bottom - b.top > tall || b.bottom - b.hat > area.height + area.above) near = mid;
      else far = mid;
    }
    pose.distance = far;
    const b = this.bounds(pose, special, width, height);
    // Centred, but never so high that a hat would leave the space above.
    const down = Math.max(top + tall / 2 - (b.top + b.bottom) / 2, area.top - area.above - b.hat);
    // Slide the picture sideways instead of turning the camera, so the kart keeps its shape.
    pose.x = (b.left + b.right) / 2 - (area.left + area.width / 2);
    pose.y = -down;
    this.poses.set(name, pose);
    return pose;
  }

  private place(pose: Pose) {
    const { width, height } = this.page!;
    this.camera.setViewOffset(width, height, pose.x, pose.y, width, height);
    this.stand(pose, (1 - this.intro) ** 3);
  }

  private stand(pose: Pose, left = 0) {
    const far = pose.distance * (1 + 0.16 * left);
    const pitch = MathUtils.degToRad(pose.pitch + 5 * left);
    const heading = MathUtils.degToRad(pose.heading);
    this.camera.position.set(
      -Math.sin(heading) * Math.cos(pitch) * far, pose.look + Math.sin(pitch) * far, Math.cos(heading) * Math.cos(pitch) * far,
    );
    this.camera.lookAt(0, pose.look, 0);
    this.camera.updateMatrixWorld();
  }

  /** Page rectangle, before any slide, that holds the set-up. Without one, it holds the kart at every angle. */
  private bounds(pose: Pose, special: Shot | null, width: number, height: number) {
    this.stand(pose);
    const b = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity, hat: Infinity };
    const p = new Vector3();
    const include = () => {
      p.project(this.camera);
      const [x, down] = [(p.x + 1) / 2 * width, (1 - p.y) / 2 * height];
      b.left = Math.min(b.left, x);
      b.right = Math.max(b.right, x);
      b.top = Math.min(b.top, down);
      b.bottom = Math.max(b.bottom, down);
    };
    if (special) {
      const { min, max } = special.box;
      for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
        p.set(x, y, z);
        include();
      }
      b.hat = b.top;
      return b;
    }
    for (let i = 0; i < SLICES; i++) {
      const a = (i / SLICES) * Math.PI * 2;
      p.set(Math.cos(a) * VIEW.hat.reach, VIEW.hat.top, Math.sin(a) * VIEW.hat.reach).project(this.camera);
      b.hat = Math.min(b.hat, (1 - p.y) / 2 * height);
    }
    for (const { y, r } of (this.envelope ??= this.measure())) for (let i = 0; i < SLICES; i++) {
      const a = (i / SLICES) * Math.PI * 2;
      p.set(Math.cos(a) * r, y, Math.sin(a) * r);
      include();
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
    const aim = (fov: number, from: readonly [number, number, number], y: number, x = 0) => {
      cam.fov = fov;
      cam.updateProjectionMatrix();
      cam.position.set(...from);
      cam.lookAt(x, y, 0);
    };
    let wheel: Object3D | null = null;
    let clean: (() => void) | null = null;
    let width = 480;
    if ('flair' in subject) {
      width = 320;
      clean = this.perform(subject, aim, cam);
    } else if ('wheels' in subject) {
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
    clean?.();
    sitter.root.visible = false;
    this.graphics.setInk(VIEW.ink);
    renderer.setClearColor(old.clear, old.alpha);
    for (const o of others) o.visible = true;
    return picture;
  }

  /** Sets up an animated cosmetic at its best moment. Returns what puts everything away again. */
  private perform({ flair, id, driver, body }: Extract<Portrait, { flair: FlairSlot }>, aim: (fov: number, from: readonly [number, number, number], y: number, x?: number) => void, cam: PerspectiveCamera) {
    const { sitter } = this;
    const studio = this.studio ??= new FlairKit(this.root, this.graphics, { seed: 7 });
    studio.root.visible = true;
    sitter.setBody(body);
    sitter.setDriver(driver);
    sitter.dress(PLAIN);
    sitter.reveal(true, true);
    const kart = createKart(0, 0, 0);
    let end = () => undefined as void;
    if (flair === 'victory') {
      sitter.update(kart, STILL, 0, 0);
      sitter.glance(0, 0);
      const act = playVictory(id, sitter, this.graphics, { view: 0.6 })!;
      act.seek(VICTORIES.find((v) => v.id === id)!.hero);
      end = act.release;
      aim(33, [Math.sin(0.6) * 6.6 + 0.3, 2.7, Math.cos(0.6) * 6.6], 1.2, 0.35);
      sitter.root.visible = true;
    } else {
      const trail = isTrail(id) ? studio.trail(id, body) : null;
      const belt = new Treadmill(studio);
      if (trail) {
        kart.yaw = MathUtils.degToRad(-128);
        kart.vx = Math.sin(kart.yaw) * 16;
        kart.vz = Math.cos(kart.yaw) * 16;
        aim(25, [1.1, 3, 6.9], 0.75, 0.85);
      } else aim(CLOSE[id]?.[0] ?? 36, [2.6, 2.6, 7.2], CLOSE[id]?.[1] ?? 1.75);
      sitter.update(kart, STILL, 0, 0);
      sitter.glance(0, 0);
      belt.roll(trail, kart, 1, 0, cam.position);
      if (!trail) studio.eliminate(id, { x: 0, z: 0, yaw: kart.yaw, kart: sitter, own: true });
      for (let t = trail ? 0.8 : FULLEST[id] ?? 0; t > 0; t -= 1 / 60) belt.roll(trail, kart, 1, 1 / 60, cam.position);
      sitter.root.visible = !!trail;
      end = () => {
        trail?.release();
        belt.reset();
      };
    }
    return () => {
      end();
      studio.clear();
      studio.root.visible = false;
    };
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
