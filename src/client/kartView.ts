import {
  CapsuleGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry,
  Shape, SphereGeometry, TorusGeometry, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { forwardSpeed, sideSpeed, type KartInput, type KartState } from '../shared/kart';
import { clamp, damp } from '../shared/math';
import { contactShadowMaterial } from './arenaView';
import type { Graphics } from './cel';
import { Batch } from './geometry';
import { contactPatch, sign } from './textures';

const DARK = 0x252b34;
const STEEL = 0xaeb8c2;
const YELLOW = 0xf6b820;
const CREAM = 0xfff1d6;
const QUARTER = Math.PI / 2;

const rounded = (w: number, h: number, d: number, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);

function wheel(radius: number, width: number) {
  const b = new Batch();
  b.add(new CylinderGeometry(radius * 0.97, radius * 0.97, width * 0.78, 20).rotateZ(QUARTER), DARK);
  b.add(new CylinderGeometry(radius * 0.86, radius * 0.86, width, 20).rotateZ(QUARTER), 0x323944);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.box(0x1b2028, width * 0.86, 0.05, radius * 0.24, 0, Math.cos(a) * radius * 0.97, Math.sin(a) * radius * 0.97, 0, a);
  }
  b.add(new CylinderGeometry(radius * 0.56, radius * 0.56, width * 1.04, 16).rotateZ(QUARTER), YELLOW);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.box(DARK, width * 1.08, radius * 0.2, radius * 0.2, 0, Math.cos(a) * radius * 0.34, Math.sin(a) * radius * 0.34, 0, a);
  }
  return b.build();
}

/** An original depot runabout: wedge nose, tall roll hoop, amber beacon and chunky tyres. Faces +Z. */
export class KartView {
  readonly root = new Group();
  /** Rear wheel contact points in kart space, for skid marks and smoke. */
  static readonly REAR = [{ x: 0.66, z: -0.64 }, { x: -0.66, z: -0.64 }] as const;

  private chassis = new Group();
  private head = new Group();
  private steering = new Group();
  private front: { pivot: Group; spin: Mesh }[] = [];
  private rear: Mesh[] = [];
  private roll = 0;
  private pitch = 0;
  private bump = 0;
  private bumpSpeed = 0;
  private lastFwd = 0;
  private turn = 0;

  constructor(paint: number, disc: Texture, graphics: Graphics) {
    const matt = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
    const gloss = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 });

    const profile = new Shape();
    profile.moveTo(1.02, 0.2);
    profile.lineTo(1.06, 0.34);
    profile.quadraticCurveTo(0.7, 0.62, 0.28, 0.64);
    profile.lineTo(0.2, 0.44);
    profile.lineTo(-0.5, 0.44);
    profile.lineTo(-0.5, 0.2);
    const nose = new ExtrudeGeometry(profile, { depth: 0.52, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 });
    nose.translate(0, 0, -0.26).rotateY(-QUARTER);

    const body = new Batch();
    body.add(nose, paint);
    for (const s of [1, -1]) {
      body.add(rounded(0.3, 0.27, 0.74, 0.1), paint, s * 0.5, 0.4, 0.02);
      body.add(rounded(0.31, 0.06, 0.5, 0.03), CREAM, s * 0.5, 0.52, 0.02);
      body.add(rounded(0.34, 0.09, 0.62, 0.04), paint, s * 0.6, 0.82, -0.66, 0, -0.06);
    }
    body.add(rounded(0.17, 0.02, 0.72, 0.01), CREAM, 0, 0.625, 0.66, 0, 0.37);
    body.add(rounded(0.62, 0.34, 0.42, 0.09), paint, 0, 0.52, -0.82);

    const trim = new Batch();
    trim.add(rounded(1.16, 0.1, 1.7, 0.05), DARK, 0, 0.22, -0.06);
    trim.add(new CapsuleGeometry(0.085, 0.98, 4, 10).rotateZ(QUARTER), YELLOW, 0, 0.3, 1.09);
    trim.add(new CapsuleGeometry(0.075, 0.98, 4, 10).rotateZ(QUARTER), DARK, 0, 0.36, -1.1);
    for (const s of [1, -1]) {
      trim.add(new CylinderGeometry(0.09, 0.09, 0.06, 14).rotateX(QUARTER - 0.3), 0xfff3c4, s * 0.2, 0.47, 0.99);
      trim.add(new CylinderGeometry(0.03, 0.03, 0.3, 8).rotateX(QUARTER), STEEL, s * 0.3, 0.3, 0.98);
      // Exhaust stacks, kicked outward.
      trim.add(new CylinderGeometry(0.075, 0.06, 0.52, 12), STEEL, s * 0.23, 0.84, -0.98, 0, -0.45, -s * 0.22);
      trim.add(new CylinderGeometry(0.055, 0.055, 0.02, 12), 0x14181e, s * 0.286, 1.07, -1.093, 0, -0.45, -s * 0.22);
      trim.add(new CylinderGeometry(0.035, 0.035, 0.95, 8), DARK, s * 0.31, 0.98, -0.6, 0, 0, s * 0.07);
      trim.box(0xd9402b, 0.16, 0.07, 0.04, s * 0.22, 0.52, -1.035);
    }
    trim.add(new CapsuleGeometry(0.035, 0.52, 3, 8).rotateZ(QUARTER), DARK, 0, 1.46, -0.6);
    trim.add(new CylinderGeometry(0.08, 0.09, 0.05, 12), DARK, 0, 1.51, -0.6);
    trim.add(rounded(0.46, 0.56, 0.12, 0.05), DARK, 0, 0.78, -0.5, 0, -0.18);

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

    const mesh = (g: Batch, m: MeshStandardMaterial) => {
      const out = new Mesh(g.build(), m);
      out.castShadow = true;
      out.receiveShadow = true;
      return out;
    };
    this.head.position.set(0, 1.08, -0.24);
    this.head.add(mesh(helmet, gloss));
    this.steering.position.set(0, 0.8, 0.24);
    this.steering.rotation.x = -0.75;
    const rim = new Batch().add(new TorusGeometry(0.14, 0.025, 8, 20), DARK).box(STEEL, 0.26, 0.03, 0.02, 0, 0, 0);
    this.steering.add(mesh(rim, matt));
    const beacon = new Mesh(new CapsuleGeometry(0.06, 0.05, 4, 12), new MeshStandardMaterial({ color: 0xff9d1c, emissive: 0xff7a00, emissiveIntensity: 1.6 }));
    beacon.position.set(0, 1.58, -0.6);
    const plate = new Mesh(new PlaneGeometry(0.42, 0.16), new MeshStandardMaterial({
      map: sign(2.6, { fg: '#1d2733', bg: '#f6b820', border: '#1d2733', lines: [{ text: 'डिपो ०७', size: 0.8 }] }, 128),
    }));
    plate.position.set(0, 0.66, -1.036);
    plate.rotation.y = Math.PI;
    this.chassis.add(mesh(body, gloss), mesh(trim, matt), mesh(driver, matt), this.head, this.steering, beacon, plate);

    const frontWheel = wheel(0.3, 0.27);
    const rearWheel = wheel(0.38, 0.36);
    for (const s of [1, -1]) {
      const pivot = new Group();
      pivot.position.set(s * 0.6, 0.3, 0.7);
      const spin = new Mesh(frontWheel, matt);
      spin.castShadow = true;
      pivot.add(spin);
      this.front.push({ pivot, spin });
      const back = new Mesh(rearWheel, matt);
      back.position.set(s * 0.66, 0.38, -0.64);
      back.castShadow = true;
      this.rear.push(back);
      this.root.add(pivot, back);
    }

    const blob = new Mesh(new PlaneGeometry(2.5, 3.1).rotateX(-QUARTER), contactShadowMaterial(disc));
    blob.position.y = 0.02;
    this.root.add(this.chassis, blob);

    // Wider rear fairings, cream pinstripes, inset tail lamps and stack rims.
    const fairing = new Batch();
    for (const side of [-1, 1]) {
      const x = side * .64;
      fairing.add(rounded(.51,.16,.9,.078), 0xff3024, x,.876,-.64,0,-.07);
      fairing.add(rounded(.095,.025,.79,.012), CREAM, x,.953,-.64,0,-.07);
      fairing.add(rounded(.34,.108,.08,.04), DARK, x,.84,-1.065);
      fairing.add(rounded(.26,.063,.06,.03), 0xff4827, x,.842,-1.09);
      fairing.add(new TorusGeometry(.072,.016,6,16), YELLOW, side*.286,1.07,-1.093,0,QUARTER-.45,-side*.22);
    }
    fairing.add(rounded(1.14,.14,.19,.065), paint,0,.405,-1.105);
    fairing.add(rounded(.56,.045,.04,.02), CREAM,0,.408,-1.187);
    const shell = mesh(fairing, gloss);
    this.chassis.add(shell);
    graphics.only(shell);
    const originalShadow = blob.material;
    const patch = contactShadowMaterial(contactPatch());
    patch.opacity = .56;
    patch.color.setHex(0x191632);
    graphics.bind(on => {
      this.head.scale.setScalar(on ? 1.39 : 1);
      this.head.position.y = on ? 1.13 : 1.08;
      for (const wheel of this.rear) {
        wheel.scale.set(on ? 1.31 : 1, on ? 1.09 : 1, on ? 1.09 : 1);
        wheel.position.y = on ? .41 : .38;
      }
      for (const { spin } of this.front) spin.scale.x = on ? 1.26 : 1;
      blob.scale.setScalar(on ? .83 : 1);
      blob.material = on ? patch : originalShadow;
    });
    this.root.traverse(obj => {
      if (obj instanceof Mesh && (obj.material === gloss || obj.material === matt || obj === beacon)) {
        graphics.outline(obj, obj.geometry);
      }
    });
    graphics.shade(this.root);
  }

  hit(speed: number) {
    this.bumpSpeed += Math.min(speed, 14) * 0.13;
  }

  settle(k: KartState) {
    this.roll = this.pitch = this.bump = this.bumpSpeed = this.turn = 0;
    this.lastFwd = forwardSpeed(k);
  }

  update(k: KartState, input: KartInput, dt: number, time: number) {
    this.root.position.set(k.x, 0, k.z);
    this.root.rotation.y = k.yaw;
    if (dt <= 0) return;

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
    }
    const idle = Math.sin(time * 46) * 0.004 * (1 - Math.min(1, Math.abs(fwd) / 8));
    this.chassis.position.y = Math.max(-0.05, this.bump) + idle;
    this.chassis.rotation.set(this.pitch, 0, -this.roll);

    this.turn += (input.steer - this.turn) * damp(16, dt);
    for (const { pivot, spin } of this.front) {
      pivot.rotation.y = -this.turn * 0.45;
      spin.rotation.x += (fwd / 0.3) * dt;
    }
    const locked = input.handbrake && Math.abs(fwd) > 3 ? 0.25 : 1;
    for (const w of this.rear) w.rotation.x += (fwd / 0.38) * dt * locked;
    this.steering.rotation.z = this.turn * 1.1;
    this.head.rotation.set(0, -this.turn * 0.35, this.roll * 1.4);
  }

}
