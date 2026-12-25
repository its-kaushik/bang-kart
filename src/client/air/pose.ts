import { Quaternion, Vector3 } from 'three';
import { clamp, damp } from '../../shared/math';
import { rideOf, type Ride } from './ride';
import { landingForce, type AirView, type Flip } from './view';
import type { AirCue } from './watch';

const TAU = Math.PI * 2;
/** Middle of the kart with its driver, in metres above the wheels. Everything turns about this. */
export const PIVOT = .75;
/** Half width, half length and height of kart, driver and hat, for keeping a turned kart out of the ground. */
const HULL = { x: .95, z: 1.15, top: 1.95 } as const;
/** In kart space, where +X is the driver's left. A turn about each axis follows the right-hand rule. */
export const AXIS: Record<Flip, Vector3> = {
  front: new Vector3(1, 0, 0), back: new Vector3(-1, 0, 0), left: new Vector3(0, 0, -1), right: new Vector3(0, 0, 1),
};
/** Metres drawn above the real path at the middle of the turn. The backflip hangs highest. */
const FLOAT: Record<Flip, number> = { front: .1, back: .34, left: .16, right: .16 };
/** Radians per second at which a flip that was cut short finds its feet: in the air, and on the ground, where it is urgent. */
const RECOVER = { air: 9, ground: 17 };
/**
 * Controlled flight. The drawn kart keeps to the rules' own attitude. Anything faster than `most`, in radians per second,
 * is a correction, a reset or a hand-over, and is taken up and eased away at `settle` instead of being shown as a snap.
 * On the ground it goes at `landed`.
 */
const HOLD = { most: 13, settle: 9, landed: 16 } as const;
/** Turned less than this, a flip that is cut short goes back the way it came. */
const POINT_OF_RETURN = 2.4;

/** Share of the turn done after this share of the time. Leaves at once and arrives gently. */
export const swing = (p: number) => 1 - (1 - clamp(p, 0, 1)) ** 1.6;

/** Speed that sinks this spring by one metre, whatever its damper takes away. */
const speedFor = ({ spring, damper }: Ride) => {
  const w = Math.sqrt(spring), z = Math.min(.95, damper / (2 * w));
  return w * Math.exp(z / Math.sqrt(1 - z * z) * Math.acos(z));
};

const UP = new Quaternion(), X = new Vector3(1, 0, 0), q = new Quaternion(), r = new Quaternion(), pivot = new Vector3(0, PIVOT, 0);

/** Height of the lowest corner of a kart turned by `r` about its middle, measured from where its wheels would be. */
export function lowest({ x, y, z, w }: Quaternion) {
  const [side, up, along] = [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)];
  return PIVOT - Math.abs(side) * HULL.x - Math.abs(along) * HULL.z + Math.min(-up * PIVOT, up * (HULL.top - PIVOT));
}

/**
 * How one kart holds itself in the air and on touchdown: flips, tilt, springs, tyres and driver. It follows the
 * rules' own clock and never moves the kart anywhere the rules did not, apart from a little height while it turns.
 */
export class AirPose {
  /** One turn and shift for the kart, its driver and everything they wear. */
  readonly turn = new Quaternion();
  readonly shift = new Vector3();
  /** False when `turn` and `shift` do nothing. */
  moved = false;
  /** Metres the chassis sits above its usual place over the wheels. */
  ride = 0;
  /** Tyres: share of their height given up. */
  squash = 0;
  /** Trolley wheels: how far they are turned now. Basket: how far it sways. In radians. */
  shimmy = 0;
  sway = 0;
  /** Driver: metres out of the seat, and radians the head nods forward. */
  seat = 0;
  nod = 0;
  /** The flip being drawn and how far round it is, in radians. */
  flip: Flip | null = null;
  angle = 0;

  /** The controlled attitude as it is drawn, without the flip. */
  readonly held = new Quaternion();
  private goalHeld = new Quaternion();
  /** What the drawing still owes the rules after a jump in their attitude. */
  private owed = new Quaternion();

  private p = 0;
  private goal: number | null = null;
  /** What was left of an earlier turn when the next began. */
  private rest = new Quaternion();
  private tilt = 0;
  private rideSpeed = 0;
  private press = 0;
  private shake = 0;
  private time = 0;

  cue(c: AirCue, body: string, calm: boolean) {
    const ride = rideOf(body), soft = calm ? .45 : 1, kick = speedFor(ride) * soft;
    if (c.kind === 'land') {
      const f = landingForce(c.fall);
      this.rideSpeed -= kick * (ride.down * 1.2 + ride.up * .4) * f;
      this.press = Math.max(this.press, f);
      this.shake = Math.max(this.shake, f * ride.wobble * soft);
      this.seat -= .07 * f * soft;
      this.nod += .3 * f * soft;
      return;
    }
    // Drawn while the kart is already on its way up, so it never holds the jump back.
    this.rideSpeed -= kick * ride.down * (c.kind === 'jump' ? .9 : .5);
    if (c.kind === 'jump') this.press = Math.max(this.press, .75);
    this.seat -= .03 * soft;
  }

  update(dt: number, v: AirView | null, body: string, calm: boolean) {
    const ride = rideOf(body);
    this.time += dt;
    this.follow(dt, v);
    this.hold(dt, v);
    const up = !!v?.up, rise = up ? v!.rise : 0;

    // A kart that is being flown shows its own nose, not the path.
    const flown = 1 - Math.min(1, this.held.angleTo(UP) / .5);
    const lean = up ? clamp(-rise * .015, -.13, .13) * (calm ? .5 : 1) * (v!.flight?.thrust ? 0 : flown) : 0;
    this.tilt += (lean - this.tilt) * damp(up ? 7 : 16, dt);
    // A kerb does not let the wheels hang.
    this.springs(dt, up ? ride.up * Math.min(1, v!.above / .7) : 0, ride);
    this.press *= Math.exp(-11 * dt);
    if (this.press < .004) this.press = 0;
    this.squash = ride.squash * this.press;
    this.shake *= Math.exp(-4.5 * dt);
    if (this.shake < .004) this.shake = 0;
    this.shimmy = .5 * this.shake * Math.sin(this.time * 41);
    this.sway = .075 * this.shake * Math.sin(this.time * 23);
    this.seat += ((up ? clamp(-rise * .007, -.03, .055) : 0) - this.seat) * damp(12, dt);
    if (!up && Math.abs(this.seat) < 1e-4) this.seat = 0;
    this.nod += ((this.flip ? .28 : up ? clamp(-rise * .022, -.12, .18) : 0) - this.nod) * damp(10, dt);

    // Turn: the tilt of the flight path outside the flip itself.
    this.turn.setFromAxisAngle(X, this.tilt).multiply(this.held);
    if (this.flip) this.turn.multiply(q.setFromAxisAngle(AXIS[this.flip], this.angle));
    this.rest.slerp(UP, damp(14, dt));
    this.turn.multiply(this.rest);
    const above = v?.above ?? 0, half = Math.sin(this.angle / 2);
    let lift = this.flip ? FLOAT[this.flip] * half * Math.min(1, above / .9) : 0;
    // Near the ground a turned kart rises just enough to clear it.
    lift = Math.max(lift, -lowest(this.turn) - above);
    if (ride.hover) lift += Math.max(-.075, this.ride);
    this.moved = Math.abs(this.tilt) > 1e-4 || !!this.flip || Math.abs(lift) > 1e-4 || Math.abs(this.rest.w) < .99999 || Math.abs(this.held.w) < .999999;
    this.shift.copy(pivot).applyQuaternion(this.turn).negate().add(pivot);
    this.shift.y += lift;
  }

  /** Anything at all is off its resting place. */
  get busy() { return this.moved || this.ride !== 0 || this.squash > 0 || this.shake > 0 || Math.abs(this.seat) > 0; }

  /** Follows the rules' attitude at once, and hides whatever no kart could have turned in one frame. */
  private hold(dt: number, v: AirView | null) {
    if (dt <= 0) return;
    // Back on its wheels the rules are level at once. The drawing takes a moment.
    q.copy(v?.up && v.flight ? v.flight.attitude : UP);
    const jump = this.goalHeld.angleTo(q), most = HOLD.most * Math.min(dt, .1) + .02;
    // The drawing stays where it was, and the difference is owed.
    if (jump > most) this.owed.copy(this.held).multiply(r.copy(q).invert());
    this.goalHeld.copy(q);
    this.owed.slerp(UP, damp(v?.up ? HOLD.settle : HOLD.landed, dt));
    if (this.owed.angleTo(UP) < .002) this.owed.identity();
    this.held.copy(this.owed).multiply(this.goalHeld);
  }

  /** Keeps to the rules' progress, smoothly between ticks and through corrections. */
  private follow(dt: number, v: AirView | null) {
    if (v?.up && v.flip) {
      if (v.flip !== this.flip || this.goal !== null) this.begin(v.flip);
      const was = this.p, next = was + dt / v.seconds, off = v.turn - next;
      const p = next + off * damp(Math.abs(off) > .2 ? 20 : 9, dt);
      // Turning back a little would look like a stumble. Only a large correction may.
      this.p = clamp(off > -.25 ? Math.max(was, p) : p, 0, 1);
      this.angle = TAU * swing(this.p);
      return;
    }
    if (!this.flip) return;
    this.goal ??= this.angle < POINT_OF_RETURN ? 0 : TAU;
    const step = RECOVER[v?.up ? 'air' : 'ground'] * dt;
    this.angle = this.goal ? Math.min(TAU, this.angle + step) : Math.max(0, this.angle - step);
    if (this.angle === this.goal) this.end();
  }

  private begin(flip: Flip) {
    if (this.flip) this.rest.premultiply(q.setFromAxisAngle(AXIS[this.flip], this.angle));
    this.end();
    this.flip = flip;
  }
  private end() {
    this.flip = this.goal = null;
    this.p = this.angle = 0;
  }

  private springs(dt: number, goal: number, r: Ride) {
    for (let left = Math.min(dt, .1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.rideSpeed += ((goal - this.ride) * r.spring - this.rideSpeed * r.damper) * h;
      this.ride = clamp(this.ride + this.rideSpeed * h, -r.down * 1.15, r.up * 1.5);
    }
    if (!goal && Math.abs(this.ride) + Math.abs(this.rideSpeed) < 1e-3) this.ride = this.rideSpeed = 0;
  }

  reset() {
    this.end();
    this.held.identity();
    this.goalHeld.identity();
    this.owed.identity();
    this.rest.identity();
    this.turn.identity();
    this.shift.set(0, 0, 0);
    this.moved = false;
    this.ride = this.rideSpeed = this.squash = this.shimmy = this.sway = this.seat = this.nod = 0;
    this.tilt = this.press = this.shake = 0;
  }
}
