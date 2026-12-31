import { stepBoost } from './boost';
import { circleVsBox, type Box, type Contact } from './collision';
import { chargeDrift } from './drift';
import { flightCeiling, restThrust, stepFlight, takeOff } from './flight';
import { stepFlip, stepJump, touchDown } from './jump';
import { collide, NO_INPUT, stepKart, type KartEvents, type KartInput, type KartState } from './kart';
import { isGround, roofOf, type Dome, type Solid } from './map';
import { BOOST, HANDLING } from './tuning';

/**
 * A raised surface above the flat floor: a deck with a ramp at each end. Ramps run along x.
 * Only maps that have one pay for any of this. A flat map takes exactly the path it always did.
 */
export interface Relief {
  /** Whether the raised surface covers this spot. */
  over(x: number, z: number): boolean;
  /** Its height there. Only means anything where `over` is true. */
  height(x: number): number;
  /** Rise per metre towards +x. */
  slope(x: number): number;
  /** The part that can be driven under, from the middle to each side, and the planks above it. */
  deck: { flat: number; halfZ: number; top: number; soffit: number };
}
export interface Ground {
  solids: readonly Solid[];
  relief?: Relief;
  overhead?: readonly Solid[];
  airspace?: readonly Solid[];
  domes?: readonly Dome[];
}

export const RELIEF = {
  /** For every kart that is not in a lift. See `gravityAt` in combat/lift.ts. */
  gravity: 22,
  /** Tall enough for the highest driver and hat. */
  clearance: 2.4,
  /** Largest gap between wheels and ramp that still counts as standing on it. */
  step: 0.4,
  /** On top of something it cannot stand on, a kart slides off at this speed. */
  lip: 5,
  /** Coming down half over an edge, it is eased clear of the side at this speed, so it is not thrown aside in one tick. */
  ease: 9,
  /** Wheels this little below the top of something are over it, not beside it. */
  edge: 0.1,
  /** Things this far apart in height do not touch: karts, crates, pads and bats. */
  level: 1.7,
  /** How fast a mine drops when there is nothing under it. */
  mineFall: 14,
} as const;

/** Height at which a mine at `y` slides. On a deck or a roof it must clear what it lies on. */
export const mineLift = (g: { relief?: Relief }, y: number): number => (g.relief || y > 0 ? 0.4 : 0.2);

export const sameLevel = (a: number, b: number) => Math.abs(a - b) < RELIEF.level;

/** Height of the floor that something at this height would come to rest on. */
export function floorAt({ relief }: { relief?: Relief }, x: number, y: number, z: number): number {
  if (!relief?.over(x, z)) return 0;
  const h = relief.height(x);
  return y >= h - 0.3 ? h : 0;
}

/** Rise per metre towards +x of that floor. */
export const slopeAt = (g: { relief?: Relief }, x: number, y: number, z: number): number =>
  (floorAt(g, x, y, z) > 0 ? g.relief!.slope(x) : 0);

/** New height for a shot that keeps `height` above whatever it runs along. Off an edge it stays level. */
export function hug(g: { relief?: Relief }, x: number, y: number, z: number, height: number): number {
  if (!g.relief) return y;
  const floor = floorAt(g, x, y - height, z);
  return Math.abs(y - height - floor) < 0.6 ? floor + height : y;
}

export const fallTo = (g: Ground, x: number, y: number, z: number, dt: number): number =>
  (y > 0 || g.relief ? Math.max(groundBelow(g, x, y, z), y - RELIEF.mineFall * dt) : y);

const inFootprint = (b: Box, x: number, z: number): boolean => {
  const [dx, dz, c, s] = [x - b.x, z - b.z, Math.cos(b.yaw), Math.sin(b.yaw)];
  return Math.abs(dx * c - dz * s) <= b.hx && Math.abs(dx * s + dz * c) <= b.hz;
};
const inDome = (d: Dome, x: number, z: number): boolean => ((x - d.x) / d.rx) ** 2 + ((z - d.z) / d.rz) ** 2 <= 1;

/** Height of whatever is straight below a point: the floor, a deck, a roof, or the top of a barrier or a rock. For shadows and things that fall. */
export function groundBelow(g: Ground, x: number, y: number, z: number): number {
  let top = floorAt(g, x, y, z);
  if (y <= 0) return top;
  for (const s of g.solids) if (s.height > top && y >= s.height - 0.3 && s.kind !== 'slab' && inFootprint(s, x, z)) top = s.height;
  for (const d of g.domes ?? []) if (d.height > top && y >= d.height - 0.3 && inDome(d, x, z)) top = d.height;
  return top;
}

const SAMPLES = 24;
/** Whether a line passes through the inside of a ramp, which is solid under its slope. The deck itself is a solid. */
export function inRamp(r: Relief, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  if (Math.min(ay, by) > r.deck.top) return false;
  for (let i = 1; i < SAMPLES; i++) {
    const t = i / SAMPLES;
    const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
    if (Math.abs(x) > r.deck.flat && r.over(x, z) && ay + (by - ay) * t < r.height(x) - 0.05) return true;
  }
  return false;
}

/** Whether a kart is at the height of a solid. On the ground, planks are driven on, never into. */
export function meetsKart(s: Solid, k: KartState): boolean {
  if (s.kind === 'slab' && !k.air) return false;
  // A kart with its roof against the underside is below it.
  if (s.base !== undefined && k.y + RELIEF.clearance <= s.base + 0.01) return false;
  return k.y < s.height - RELIEF.edge || roofOf(s) === 'sky';
}

/** Lowest underside a jumping kart can touch. The ribs of the ship hang lower than the kart is tall, and are only decoration at ground level. */
const soffit = (s: Solid) => Math.max(s.base!, RELIEF.clearance);

const near: Solid[] = [];
const REACH = HANDLING.radius + 0.6;
const close = (k: KartState, s: Box) => {
  const reach = Math.hypot(s.hx, s.hz) + REACH;
  return Math.abs(k.x - s.x) < reach && Math.abs(k.z - s.z) < reach;
};
const contact: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };

/**
 * Advances one kart by one tick: what Q does, whether the rocket fires, then the move itself, then what the slide has earned.
 * With `reversed`, left and right are swapped for everything but the direction of a flip, which Q takes from the keys as they are.
 * `gravity` is what pulls this kart down on this tick.
 */
export function driveKart(k: KartState, raw: KartInput, ground: Ground, dt: number, ev: KartEvents, recover?: number, reversed = false, towed = false, gravity: number = RELIEF.gravity) {
  stepJump(k, raw, ev);
  const input = reversed ? { ...raw, steer: -raw.steer } : raw;
  restThrust(k);
  stepBoost(k, input, !k.air, recover);
  move(k, input, ground, dt, ev, towed, gravity);
  chargeDrift(k, input, ev);
}

/**
 * All steering, power, grip and wall response on the ground come from `stepKart`.
 * This only decides which solids are at the kart's height, and moves it up and down.
 */
function move(k: KartState, input: KartInput, ground: Ground, dt: number, ev: KartEvents, towed: boolean, gravity: number) {
  if (k.air) return fly(k, input, ground, dt, ev, gravity);
  const { solids, relief } = ground;
  // Most driving is on a flat floor, where everything is at the kart's height.
  if (!relief && k.y === 0) return stepKart(k, input, solids, dt, ev, towed);
  near.length = 0;
  for (const s of solids) if (close(k, s) && meetsKart(s, k)) near.push(s);

  const onTop = isOnTop(k, ground);
  stepKart(k, input, near, dt, ev, towed);
  followGround(k, ground, onTop, dt);
}

const isOnTop = (k: KartState, { relief }: Ground) => !!relief?.over(k.x, k.z) && k.y >= relief.height(k.x) - RELIEF.step;

/** Puts a kart that has just rolled on along the ground at its new height, or lets it go over an edge. `onTop` is where it was before. */
function followGround(k: KartState, { solids, relief }: Ground, onTop: boolean, dt: number) {
  const under = relief?.over(k.x, k.z) ? relief.height(k.x) : 0;
  if (onTop && under > 0) {
    k.vy = (under - k.y) / dt;
    k.y = under;
  } else if (onRoof(k, solids)) {
    k.vy = 0;
  } else if (k.y > RELIEF.step) {
    takeOff(k);
    k.vy = 0;
  } else {
    // On the sand, or rolling on at the toe of a ramp.
    k.y = under <= RELIEF.step ? under : 0;
    k.vy = 0;
  }
}

const onRoof = (k: KartState, solids: readonly Solid[]): boolean =>
  k.y > 0 && solids.some((s) => Math.abs(k.y - s.height) < 0.01 && isGround(s) && inFootprint(s, k.x, k.z));

/**
 * Nothing to push against in the air: speed is kept, and only the rocket, gravity and what the kart touches act.
 * Up and down come first, then across, then what is underfoot, then walls. At the fastest a kart can go, one tick is
 * 0.55 m across and under 0.4 m down. Both are less than what they are tested against, so nothing is passed through.
 */
function fly(k: KartState, input: KartInput, g: Ground, dt: number, ev: KartEvents, gravity: number) {
  ev.impact = ev.scrape = 0;
  if (k.shoved) k.shoved--;
  stepFlip(k);
  const over = Math.hypot(k.vx, k.vz) / BOOST.topSpeed;
  if (over > 1) {
    k.vx /= over;
    k.vz /= over;
  }

  stepFlight(k, input, dt);
  // Never faster upwards than what gravity stops at the ceiling, so a kart eases up to it.
  k.vy = Math.min(k.vy, Math.sqrt(2 * gravity * Math.max(0, flightCeiling(g) - k.y)));

  const from = k.y;
  const rising = k.vy;
  k.vy -= gravity * dt;
  k.y += ((rising + k.vy) / 2) * dt;
  if (k.y > from) bumpHead(k, g, from);
  const slope = g.relief?.over(k.x, k.z) ? g.relief.height(k.x) : Infinity;
  k.x += k.vx * dt;
  k.z += k.vz * dt;

  if (!settle(k, g, from, slope, ev)) brush(k, g, dt, ev);
}

/** Longest step of a dive, in metres. Everything a kart is tested against is thicker. */
const STRIDE = 0.2;

/**
 * One tick of a slam instead of `driveKart`: hanging in the air with `down` 0, or going down at that speed. No key does anything.
 * It keeps its speed across, up to `across`. The tick is taken in short steps, each with the usual tests for
 * what is underneath and at the sides, so that nothing is passed through at any speed.
 * Returns whether something holds it up, be it ground or a top it slides off.
 */
export function plungeKart(k: KartState, raw: KartInput, g: Ground, dt: number, ev: KartEvents, down: number, across: number): boolean {
  ev.impact = ev.scrape = ev.leap = ev.landed = ev.trick = ev.clean = 0;
  // Keys that are down all through it are no fresh press afterwards.
  k.jumpHeld = Number(!!raw.jump || !!raw.dropped);
  k.aim = 15;
  k.lean = k.dive = 0;
  if (k.shoved) k.shoved--;
  stepBoost(k, NO_INPUT, false);
  stepFlight(k, NO_INPUT, dt);
  const over = Math.hypot(k.vx, k.vz) / across;
  if (over > 1) {
    k.vx /= over;
    k.vz /= over;
  }
  k.vy = down ? -down : 0;
  const steps = Math.max(1, Math.ceil((Math.max(down, Math.hypot(k.vx, k.vz)) * dt) / STRIDE));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const from = k.y;
    const slope = g.relief?.over(k.x, k.z) ? g.relief.height(k.x) : Infinity;
    k.y -= down * h;
    k.x += k.vx * h;
    k.z += k.vz * h;
    // On a top it slides off, `settle` only stops the fall.
    if (settle(k, g, from, slope, ev) || (down > 0 && k.vy === 0)) return true;
    brush(k, g, h, ev);
  }
  return false;
}

/**
 * One tick of a dash instead of `driveKart`: along (nx, ny, nz) at `speed`, in the same short steps as a slam. On the
 * ground it follows ramps and goes over edges, and in the air it keeps to its line. No key and no gravity does anything.
 * It ends at the first thing it runs into, be that a side, an underside or the floor. Anything less than `graze` of
 * head-on is only brushed along. Returns whether something has stopped it.
 */
export function dashKart(k: KartState, raw: KartInput, g: Ground, dt: number, ev: KartEvents, nx: number, ny: number, nz: number, speed: number, graze: number): boolean {
  ev.impact = ev.scrape = ev.leap = ev.landed = ev.trick = ev.clean = 0;
  k.jumpHeld = Number(!!raw.jump || !!raw.dropped);
  k.aim = 15;
  k.lean = k.dive = k.yawRate = k.pitchRate = k.rollRate = 0;
  if (k.shoved) k.shoved--;
  stepBoost(k, NO_INPUT, false);
  const [x, y, z] = [k.x, k.y, k.z];
  const steps = Math.max(1, Math.ceil((speed * dt) / STRIDE));
  const go = (speed * dt) / steps;
  let stopped = false;
  for (let i = 0; i < steps && !stopped; i++) {
    const from = k.y;
    const slope = g.relief?.over(k.x, k.z) ? g.relief.height(k.x) : Infinity;
    const onTop = isOnTop(k, g);
    k.x += nx * go;
    k.z += nz * go;
    if (k.air) {
      k.vy = ny * speed;
      // The top of the sky is no wall.
      k.y = Math.min(k.y + ny * go, Math.max(from, flightCeiling(g)));
      if (k.y > from) {
        bumpHead(k, g, from);
        stopped = k.vy !== ny * speed;
      }
      const rise = g.relief?.over(k.x, k.z) ? g.relief.slope(k.x) * nx : 0;
      if (settle(k, g, from, slope, ev)) stopped ||= rise - ny > graze;
      else if (ny < 0 && k.vy === 0) stopped = true;
    } else followGround(k, g, onTop, dt);
    beside(k, g);
    for (const s of near) {
      if (!circleVsBox(k.x, k.z, HANDLING.radius, s, contact)) continue;
      k.x += contact.nx * contact.depth;
      k.z += contact.nz * contact.depth;
      const into = -(nx * contact.nx + nz * contact.nz);
      if (into <= graze) continue;
      stopped = true;
      Object.assign(ev, { impact: into * speed, px: contact.px, pz: contact.pz, nx: contact.nx, nz: contact.nz });
    }
  }
  // What it really did, for everything that works out where a kart has come from.
  k.vx = (k.x - x) / dt;
  k.vz = (k.z - z) / dt;
  k.vy = k.air || g.relief ? (k.y - y) / dt : 0;
  return stopped;
}

/** Keeps a kart in the air out of everything at its height. */
function brush(k: KartState, g: Ground, dt: number, ev: KartEvents) {
  beside(k, g);
  if (near.length) collide(k, near, dt, ev, RELIEF.ease);
}

/** Lists everything solid at the height of a kart and close to it. */
function beside(k: KartState, g: Ground) {
  near.length = 0;
  for (const s of g.solids) if (close(k, s) && meetsKart(s, k)) near.push(s);
  if (k.air) for (const list of [g.overhead, g.airspace]) for (const s of list ?? []) {
    if (close(k, s) && k.y + RELIEF.clearance > soffit(s) + 0.01 && k.y < s.height) near.push(s);
  }
}

/** Whether a kart could be right here: at this height, and not inside anything by more than `slack`. */
export function fitsAt(k: KartState, g: Ground, slack = 0): boolean {
  if (k.y < floorAt(g, k.x, k.y, k.z) - RELIEF.edge) return false;
  beside(k, g);
  return !near.some((s) => circleVsBox(k.x, k.z, HANDLING.radius, s, contact) && contact.depth > slack);
}

/** Stops a rising kart at the underside of whatever it is beneath. */
function bumpHead(k: KartState, g: Ground, from: number) {
  for (const list of [g.solids, g.overhead, g.airspace]) for (const s of list ?? []) {
    if (s.base === undefined) continue;
    const most = soffit(s) - RELIEF.clearance;
    if (from > most + 0.01 || k.y <= most || !circleVsBox(k.x, k.z, HANDLING.radius, s, contact)) continue;
    k.y = Math.max(from, most);
    k.vy = Math.min(0, k.vy);
    // No tricks off a ceiling.
    k.spoilt = 1;
  }
}

/**
 * Finds what the middle of the kart came down on this tick. `from` is the height it was at, and `slope` the height of the
 * ramp or deck where it was. Only something it was above counts, so nothing lifts a kart up from below.
 * Returns whether it is on it.
 */
function settle(k: KartState, g: Ground, from: number, slope: number, ev: KartEvents): boolean {
  let top = 0;
  let rise = 0;
  let slide: Solid | Dome | null = null;
  // A ramp can rise faster than the kart does, so this counts on the way up too.
  if (g.relief?.over(k.x, k.z)) {
    const h = g.relief.height(k.x);
    if (from >= Math.min(h, slope) - RELIEF.edge) {
      top = h;
      rise = g.relief.slope(k.x) * k.vx;
    }
  }
  if (k.vy <= 0) {
    for (const s of g.solids) {
      if (s.height <= top || k.y > s.height || from < s.height - RELIEF.edge) continue;
      const slides = roofOf(s) === 'slide';
      if ((!slides && !isGround(s)) || !inFootprint(s, k.x, k.z)) continue;
      top = s.height;
      rise = 0;
      slide = slides ? s : null;
    }
    for (const d of g.domes ?? []) {
      if (d.height <= top || k.y > d.height || from < d.height - RELIEF.edge || !inDome(d, k.x, k.z)) continue;
      top = d.height;
      slide = d;
    }
  }
  if (k.y > top) return false;
  k.y = top;
  if (!slide) {
    touchDown(k, ev, rise);
    return true;
  }
  // Held up, but still in the air: no engine, and no jump back.
  k.vy = 0;
  if (Math.hypot(k.vx, k.vz) < RELIEF.lip) {
    const [nx, nz] = 'rx' in slide ? offDome(slide, k) : offBox(slide, k, g.solids);
    k.vx = nx * RELIEF.lip;
    k.vz = nz * RELIEF.lip;
  }
  return false;
}

function offDome(d: Dome, k: KartState): [number, number] {
  const [nx, nz] = [(k.x - d.x) / d.rx ** 2, (k.z - d.z) / d.rz ** 2];
  const n = Math.hypot(nx, nz);
  return n > 1e-6 ? [nx / n, nz / n] : [Math.sin(k.yaw), Math.cos(k.yaw)];
}

/** The way to the nearest side of a box with room for a kart next to it, or just the nearest when none has. */
function offBox(b: Solid, k: KartState, solids: readonly Solid[]): [number, number] {
  const [c, s] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const [dx, dz] = [k.x - b.x, k.z - b.z];
  const [lx, lz] = [dx * c - dz * s, dx * s + dz * c];
  const ways = [
    { d: b.hx - lx, n: [c, -s] }, { d: b.hx + lx, n: [-c, s] },
    { d: b.hz - lz, n: [s, c] }, { d: b.hz + lz, n: [-s, -c] },
  ].sort((p, q) => p.d - q.d);
  const free = ways.find(({ d, n }) => {
    const out = d + HANDLING.radius + 0.05;
    return !solids.some((o) => o !== b && o.kind !== 'slab' && meetsKart(o, { ...k, y: b.height - 0.2 }) && circleVsBox(k.x + n[0] * out, k.z + n[1] * out, HANDLING.radius, o, contact));
  });
  const [nx, nz] = (free ?? ways[0]).n;
  return [nx, nz];
}
