import { CapsuleGeometry, Group, Mesh, PlaneGeometry, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, TorusGeometry, type Material } from 'three';
import { forwardSpeed, sideSpeed, type KartInput, type KartState } from '../shared/kart';
import { clamp, damp } from '../shared/math';
import { AirPose } from './air/pose';
import { rideOf } from './air/ride';
import type { AirView } from './air/view';
import type { AirCue } from './air/watch';
import { contactShadowMaterial } from './arenaView';
import type { Graphics } from './cel';
import { createDriver } from './drivers';
import { rookieNod } from './drivers/gestures';
import { Batch, layFlat } from './geometry';
import { contactPatch } from './textures';
import { findBody, type BodyId } from './bodies';
import { Cloth } from './stealth/cloth';
import type { Veil } from './stealth/veils';
import { cleanLook, DEFAULT_LOOK, type Flair, type Look } from '../shared/net/looks';
import { applyPaint, cleanStyle, hexOf, mountHeadgear, mountWheels, PLAIN, type Style } from './cosmetics';
import { Body, CREAM, DARK, QUARTER, STEEL, YELLOW, glossPaint, mattPaint, mesh, rounded, shared } from './bodies/parts';

export { frontWheel, rearWheel } from './bodies/apex';
export { mattPaint, glossPaint } from './bodies/parts';

const FLASH = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
const FLASH_TIME = 0.07;
const HEAD_Y = 1.13, BLOB_Y = 0.02, BLOB_SIZE = 0.83;
const flat = new Object3D(), back = new Quaternion();

/** One driver and one interchangeable body. Faces +Z. */
export class KartView {
  readonly root = new Group();
  /** Rear wheel contact points in kart space, for skid marks and smoke. */
  static readonly REAR = [{ x: 0.66, z: -0.64 }, { x: -0.66, z: -0.64 }] as const;

  private chassis = new Group();
  private head = new Group();
  private driver: Mesh;
  /** Replaces the built-in Rookie while set. */
  private rider: ReturnType<typeof createDriver> = null;
  private steering = new Group();
  private body: Body;
  private current: BodyId;
  private worn: Style = { ...PLAIN };
  /** Animated cosmetics this kart has equipped. It only remembers them. */
  flair: Readonly<Flair> = DEFAULT_LOOK;
  private hat: ReturnType<typeof mountHeadgear> = null;
  private tyres: ReturnType<typeof mountWheels> = null;
  private coat: ReturnType<typeof applyPaint> = null;
  /** Holds cosmetics still, for reduced motion. */
  calm = false;
  /** Allows the moves that only suit a parked kart. */
  showroom = false;
  private roll = 0;
  private pitch = 0;
  private bump = 0;
  private bumpSpeed = 0;
  /** Lean away from a ram, on springs of its own: roll, then pitch, each with its speed. */
  private lurch = [0, 0];
  private lurchSpeed = [0, 0];
  private heading = 0;
  /** Where the kart is in a jump, or null for a kart that never leaves the ground. Set it before `update`. */
  air: AirView | null = null;
  private airPose = new AirPose();
  private rode = false;
  private blob: Mesh;
  /** How hard the engine shakes the kart, from 0 to 1. Set it before `update`. */
  rattle = 0;
  /** Blows the bodywork up like a balloon: 0 is its own shape. Only the panels. The driver, the weapon and the wheels' places stay. Set it before `update`. */
  puff = 0;
  private puffed = false;
  private lastFwd = 0;
  private turn = 0;
  private skin: Mesh[];
  private bodySkin: Mesh[] = [];
  private flashed: { mesh: Mesh; material: Material | Material[] }[] = [];
  private flashLeft = 0;
  private flashWait = 0;
  /** Mr. India's cloth, made the first time it is needed. */
  private cloth: Cloth | null = null;
  /** Equipped weapon models hang here, above the right rear wheel, and lean with the chassis. */
  readonly mount = new Group();
  static readonly MOUNT = { x: -0.66, y: 1.05, z: -0.42 } as const;

  /** `accent` colours the wider rear fairings. */
  constructor(private paint: number, private graphics: Graphics, private accent = paint, id?: string) {
    const matt = mattPaint();
    const gloss = glossPaint();
    // Driver.
    const driver = new Batch();
    driver.add(rounded(0.4, 0.46, 0.3, 0.12), 0x31507d, 0, 0.8, -0.24, 0, -0.1);
    driver.add(rounded(0.42, 0.09, 0.31, 0.04), YELLOW, 0, 0.84, -0.24, 0, -0.1);
    for (const s of [1, -1]) {
      driver.add(new CapsuleGeometry(0.065, 0.32, 3, 8).rotateX(QUARTER), 0x31507d, s * 0.2, 0.86, 0, -s * 0.18, 0.12);
      driver.add(new SphereGeometry(0.08, 10, 8), DARK, s * 0.15, 0.83, 0.19);
    }
    const helmet = new Batch();
    helmet.add(new SphereGeometry(0.235, 20, 16), 0x2b62c9, 0, 0.12, 0);
    helmet.add(new TorusGeometry(0.232, 0.022, 8, 28).rotateY(QUARTER), CREAM, 0, 0.12, 0);
    helmet.add(new SphereGeometry(0.215, 18, 12, 0, Math.PI, 1.05, 0.72), 0x16202c, 0, 0.12, 0.034);
    helmet.add(rounded(0.09, 0.05, 0.42, 0.02), YELLOW, 0, 0.345, -0.02);
    helmet.add(rounded(0.3, 0.1, 0.16, 0.04), CREAM, 0, -0.02, 0.14);

    this.head.position.set(0, HEAD_Y, -0.24);
    this.head.scale.setScalar(1.39);
    this.head.add(mesh('helmet', helmet, gloss));
    this.steering.position.set(0, 0.8, 0.24);
    this.steering.rotation.x = -0.75;
    const rim = new Batch().add(new TorusGeometry(0.14, 0.025, 8, 20), DARK).box(STEEL, 0.26, 0.03, 0.02, 0, 0, 0);
    this.steering.add(mesh('rim', rim, matt));
    this.driver = mesh('driver', driver, matt);
    this.chassis.add(this.driver, this.head, this.steering);

    this.blob = new Mesh(
      shared('blob', () => new PlaneGeometry(2.5, 3.1).rotateX(-QUARTER)), shared('patch', () => {
        const m = contactShadowMaterial(contactPatch());
        m.opacity = .56;
        m.color.setHex(0x191632);
        return m;
      }),
    );
    this.blob.position.y = BLOB_Y;
    this.blob.scale.setScalar(BLOB_SIZE);
    this.root.add(this.chassis, this.blob);

    this.skin = this.prepare(this.chassis);
    this.mount.position.set(KartView.MOUNT.x, KartView.MOUNT.y, KartView.MOUNT.z);
    this.chassis.add(this.mount);
    const entry = findBody(id);
    this.current = entry.id;
    this.body = this.attach(entry);
  }

  private prepare(group: Group) {
    const skin: Mesh[] = [];
    group.traverse(obj => {
      if (obj instanceof Mesh) skin.push(obj);
    });
    // Only the painted number plate has a texture instead of an ink hull.
    for (const mesh of skin) {
      if (mesh.material instanceof MeshStandardMaterial && !mesh.material.map) this.graphics.outline(mesh, mesh.geometry);
    }
    this.graphics.shade(group);
    return skin;
  }

  private attach(entry: ReturnType<typeof findBody>) {
    const body = entry.create(this.paint, this.accent);
    this.bodySkin = [...this.prepare(body.shell), ...this.prepare(body.base)];
    this.chassis.add(body.shell);
    this.root.add(body.base);
    return body;
  }

  get bodyId() { return this.current; }

  setBody(id?: string) {
    const entry = findBody(id);
    if (entry.id === this.current) return;
    this.bare();
    this.strip();
    this.body.release();
    this.current = entry.id;
    this.body = this.attach(entry);
    this.fitTyres();
    this.fitCoat();
  }

  get style(): Readonly<Style> { return this.worn; }

  /** The whole look as plain IDs. Setting it changes only the slots that differ. */
  get look(): Look {
    return cleanLook({ driver: this.driverId, body: this.current, ...this.worn, trail: this.flair.trail, elimination: this.flair.elimination, victory: this.flair.victory });
  }
  setLook({ driver, body, trail, elimination, victory, ...style }: Look) {
    this.flair = { trail, elimination, victory };
    this.setBody(body);
    this.setDriver(driver);
    this.dress(style);
  }

  /** Headgear, wheels and paint. Only slots that change are touched, and an unknown ID clears just its own slot. */
  dress(style: Partial<Record<keyof Style, string>>) {
    const next = cleanStyle(style);
    const was = this.worn;
    const [hat, tyres, coat] = [next.headgear !== was.headgear, next.wheels !== was.wheels,
      next.paint !== was.paint || next.primary !== was.primary || next.secondary !== was.secondary];
    if (!hat && !tyres && !coat) return;
    // A flash remembers materials, so it has to end before any of them change.
    this.bare();
    this.worn = next;
    if (hat) this.fitHat();
    if (tyres) this.fitTyres();
    if (coat) this.fitCoat();
  }

  private fitHat() {
    this.hat?.release();
    this.hat = mountHeadgear(this.worn.headgear, this.driverId, this.rider?.head ?? this.head, this.graphics);
  }

  private fitTyres() {
    this.tyres?.release();
    this.tyres = mountWheels(this.worn.wheels, this.current, this.body, this.graphics);
  }

  private fitCoat() {
    const { paint, primary, secondary } = this.worn;
    this.coat?.release();
    this.coat = applyPaint(paint, this.current, this.body, this.graphics, [this.paint, this.accent],
      { primary: hexOf(primary), secondary: hexOf(secondary) });
  }

  /** Takes styled wheels and paint off the body. The choices stay. */
  private strip() {
    this.tyres?.release();
    this.coat?.release();
    this.tyres = this.coat = null;
  }

  /** Copies of styled running gear and the finish on the panels, for a knockout. Null where factory parts apply. */
  debris() {
    // The fatal hit has just turned everything white, and may have found it hidden.
    this.bare();
    return {
      wheels: this.tyres && this.body.wheels.map(({ pivot, spin }) => ({ at: pivot.position, model: spin.clone() })),
      pads: this.tyres?.pads.map((pad) => ({ at: pad.position, model: pad.clone() })) ?? [],
      paint: this.coat?.material ?? null,
    };
  }

  /** Drop the view after release. Geometry, textures, materials and ink are shared. */
  release() {
    this.bare();
    this.cloth?.dispose();
    this.cloth = null;
    this.strip();
    this.hat?.release();
    this.hat = null;
    this.root.removeFromParent();
    this.body.release();
    this.rider?.release();
    this.rider = null;
    this.skin.length = this.bodySkin.length = 0;
  }

  /** Swaps only the seated driver. The kart, its pose and its weapon stay as they are. */
  setDriver(id: string) {
    if (id === this.driverId) return;
    this.bare();
    // The hat hangs on the old head and may have hidden part of it.
    this.hat?.release();
    this.rider?.release();
    this.rider = createDriver(id, this.graphics);
    this.driver.visible = this.head.visible = !this.rider;
    if (this.rider) {
      this.rider.head.rotation.copy(this.head.rotation);
      this.chassis.add(this.rider.root);
    }
    this.fitHat();
  }

  get riderRoot() {
    return this.rider?.root;
  }

  get driverId() {
    return this.rider?.root.name ?? 'rookie';
  }

  hit(speed: number) {
    this.bumpSpeed += Math.min(speed, 14) * 0.13;
    if (speed < 1) return;
    this.hat?.jolt();
    this.coat?.jolt();
  }

  /** Rocks the kart on its suspension, away from a ram. `x` and `z` are the way it was shoved, and `strength` runs from 0 to 1. */
  jolt(x: number, z: number, strength: number) {
    const [s, c] = [Math.sin(this.heading), Math.cos(this.heading)];
    const force = 4.2 * clamp(strength, 0, 1) * (this.calm ? 0.35 : 1);
    this.lurchSpeed[0] += (x * c - z * s) * force;
    this.lurchSpeed[1] += (x * s + z * c) * force;
    this.hit(3 + 6 * strength);
  }

  /** A jump, a second action or a landing, once each. */
  airCue(cue: AirCue) {
    this.airPose.cue(cue, this.current, this.calm);
    if (cue.kind !== 'land' || cue.fall < 4) return;
    this.hat?.jolt();
    this.coat?.jolt();
  }

  /** The flip being drawn and how far round it is, in radians. */
  get spin() { return this.airPose; }

  /** Back on its wheels at once, for whatever copies the kart next. */
  level() {
    this.airPose.reset();
    this.air = null;
    if (!this.rode) return;
    this.chassis.position.set(0, 0, 0);
    this.chassis.rotation.set(0, 0, 0);
    this.rideAlong();
  }

  /** Turns the whole kart white for an instant. Sustained damage makes it flicker rather than stay white. */
  flash() {
    if (this.flashLeft > 0 || this.flashWait > 0) return;
    this.flashLeft = FLASH_TIME;
    this.flashWait = FLASH_TIME * 2.2;
    for (const mesh of [...this.skin, ...this.bodySkin, ...(this.rider?.skin ?? []), ...(this.hat?.skin ?? []), ...(this.tyres?.skin ?? [])]) {
      this.flashed.push({ mesh, material: mesh.material });
      mesh.material = FLASH;
    }
  }

  private unflash() {
    this.flashLeft = 0;
    // A graphics switch may already have replaced the white material. Leave that alone.
    for (const { mesh, material } of this.flashed) if (mesh.material === FLASH) mesh.material = material;
    this.flashed.length = 0;
  }

  /** Its own materials again, for whatever is about to change or copy them. */
  private bare() {
    this.unflash();
    if (!this.cloth?.on) return;
    this.cloth.off();
    this.blob.visible = true;
  }

  /** Draws the kart under a cloth, as far as that is on. Null takes it off. Call it once per drawn frame, after `update`. */
  cover(veil: Veil | null, time: number) {
    if (!veil || veil.on <= 0) {
      if (this.cloth?.on) this.bare();
      return;
    }
    const cloth = this.cloth ??= new Cloth(), ghost = veil.look === 'ghost', shade = veil.look === 'shade';
    if (!cloth.on) {
      this.unflash();
      cloth.put([this.chassis, this.body.base], this.mount);
    }
    cloth.set({ on: veil.on, ghost, shade }, this.root.position.y, time, veil.strength);
    // Their own shadow still tells the driver how high they are.
    this.blob.visible = ghost || (!shade && veil.on < 0.5);
  }

  settle(k: KartState) {
    this.bare();
    this.roll = this.pitch = this.bump = this.bumpSpeed = this.turn = this.rattle = this.puff = 0;
    this.inflate();
    this.lurch.fill(0);
    this.lurchSpeed.fill(0);
    this.level();
    this.lastFwd = forwardSpeed(k);
  }

  /** `slope` is the rise per metre towards +x of whatever it stands on. */
  update(k: KartState, input: KartInput, dt: number, time: number, slope = 0) {
    this.root.position.set(k.x, k.y, k.z);
    this.heading = k.yaw;
    layFlat(this.root, k.yaw, slope);
    if (dt <= 0) return;
    this.flashWait -= dt;
    if (this.flashLeft > 0 && (this.flashLeft -= dt) <= 0) this.unflash();

    const fwd = forwardSpeed(k);
    const accel = clamp((fwd - this.lastFwd) / dt, -35, 20);
    this.lastFwd = fwd;
    const lean = clamp(k.yawRate * fwd * 0.0032 + sideSpeed(k) * 0.006, -0.13, 0.13);
    this.roll += (lean - this.roll) * damp(9, dt);
    this.pitch += (-accel * 0.0038 - this.pitch) * damp(8, dt);

    // Small damped spring for wall hits, in fixed substeps so it is stable at any frame rate.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.bumpSpeed += (-this.bump * 260 - this.bumpSpeed * 16) * h;
      this.bump += this.bumpSpeed * h;
      for (const i of [0, 1]) {
        this.lurchSpeed[i] += (-this.lurch[i] * 190 - this.lurchSpeed[i] * 11) * h;
        this.lurch[i] = clamp(this.lurch[i] + this.lurchSpeed[i] * h, -0.24, 0.24);
      }
    }
    const idle = Math.sin(time * 46) * 0.004 * (1 - Math.min(1, Math.abs(fwd) / 8));
    const shake = this.calm ? 0 : clamp(this.rattle, 0, 1);
    this.chassis.position.set(0.014 * shake * Math.sin(time * 83), Math.max(-0.05, this.bump) + idle + 0.016 * shake * Math.sin(time * 109 + 1), 0);
    this.chassis.rotation.set(this.pitch + this.lurch[1], 0, -this.roll - this.lurch[0] + 0.02 * shake * Math.sin(time * 71));

    this.turn += (input.steer - this.turn) * damp(16, dt);
    const air = this.airPose;
    air.update(dt, this.air, this.current, this.calm);
    const locked = input.handbrake && !k.air && Math.abs(fwd) > 3 ? 0.25 : 1;
    this.body.update(this.turn, fwd * dt, locked);
    this.rideAlong();
    this.inflate();
    this.steering.rotation.z = this.turn * 1.1;
    this.head.rotation.set(air.nod, -this.turn * 0.35, this.roll * 1.4);
    this.rider?.head.rotation.copy(this.head.rotation);
    const motion = { speed: fwd, still: this.calm, garage: this.showroom };
    this.hat?.update(dt, motion);
    this.coat?.update(dt, motion);
  }

  private inflate() {
    // At rest nothing is written, because victory acts move the same parts.
    if (!this.puff && !this.puffed) return;
    this.puffed = this.puff > 0;
    const { shell, wheels } = this.body, p = this.puff, tall = 1 + 0.42 * p;
    shell.scale.set(1 + 0.62 * p, tall, 1 + 0.24 * p);
    // Swells upwards from the axles, not down through the road.
    shell.position.y = 0.3 * (1 - tall);
    for (const { pivot } of wheels) pivot.scale.x = 1 + 0.7 * p;
  }

  /** Lays the jump over the pose of the chassis: springs and driver first, then one turn for everything together. */
  private rideAlong() {
    const { chassis, body, blob, airPose: a, root } = this, { hover, belts } = rideOf(this.current);
    const riding = a.busy || (this.air?.above ?? 0) >= 0.02;
    // At rest nothing is written, because victory acts move the same parts.
    if (!riding && !this.rode) return;
    this.rode = riding;
    // Hover pads sink with the kart, so its shell only adds a little.
    chassis.position.y += a.ride * (hover ? 0.3 : 1);
    if (a.sway) chassis.rotation.z += a.sway;
    this.driver.position.y = a.seat;
    this.head.position.y = HEAD_Y + a.seat;
    if (this.rider) this.rider.root.position.y = a.seat;
    body.give(belts ? 0 : a.squash, a.shimmy);
    body.base.scale.y = belts ? 1 - a.squash : 1;
    body.base.position.set(0, 0, 0);
    body.base.quaternion.identity();
    if (a.moved) {
      chassis.position.applyQuaternion(a.turn).add(a.shift);
      chassis.quaternion.premultiply(a.turn);
      body.base.position.copy(a.shift);
      body.base.quaternion.copy(a.turn);
    }
    // The shadow stays on the ground under the kart, and shrinks as the kart climbs.
    const above = this.air?.above ?? 0;
    if (above < 0.02) {
      blob.position.set(0, BLOB_Y, 0);
      blob.quaternion.identity();
      blob.scale.setScalar(BLOB_SIZE);
      return;
    }
    back.copy(root.quaternion).invert();
    blob.position.set(0, BLOB_Y - above, 0).applyQuaternion(back);
    layFlat(flat, this.heading, this.air!.slope);
    blob.quaternion.multiplyQuaternions(back, flat.quaternion);
    blob.scale.setScalar(BLOB_SIZE * (1 - 0.4 * Math.min(1, above / 4)));
  }

  /**
   * Turns the head on top of the last update, for a parked driver looking around.
   * `t` is the time in the driver's own idle loop. Null keeps still.
   */
  glance(yaw: number, pitch: number, t: number | null = null) {
    this.head.rotation.set(pitch + (this.rider || t === null ? 0 : rookieNod(t)), yaw, 0);
    this.rider?.head.rotation.copy(this.head.rotation);
    this.rider?.idle(t);
  }

  /** Shows the driver, the kart or both. For portraits. */
  reveal(driver: boolean, kart: boolean) {
    for (const o of [...this.root.children, ...this.chassis.children]) {
      if (o === this.chassis) continue;
      if (o === this.driver || o === this.head) o.visible = driver && !this.rider;
      else o.visible = o === this.rider?.root ? driver : kart;
    }
  }
}
