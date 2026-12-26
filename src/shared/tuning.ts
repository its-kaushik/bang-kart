/**
 * Every number that affects how the game feels lives here.
 * Units are metres, seconds and radians. Edit, save, and the page reloads.
 */

export const SIM = {
  tickRate: 60,
  dt: 1 / 60,
  /** Longest stall that is caught up. Anything beyond this is dropped. */
  maxCatchUp: 0.1,
} as const;

export const HANDLING = {
  // Straight line
  topSpeed: 22,
  /** Backing up is as quick as driving forwards, and builds speed the same way. */
  reverseSpeed: 22,
  /** Fastest a blast, bat or horn can throw a kart backwards, unless it is reversing already. */
  thrownBack: 8,
  /** Acceleration at standstill, fading linearly to accelAtTop. Gives ~1.8 s to top speed. */
  accelAtRest: 16,
  accelAtTop: 9,
  /** 22 m/s to zero in 0.7 s. */
  brakeDecel: 31.5,
  coastDecel: 7,
  /** Below this forward speed, the brake key starts reversing. */
  reverseThreshold: 0.4,

  // Steering
  /** Seconds-ish for the steering to reach a pressed key: higher is snappier. */
  steerRate: 18,
  /** How quickly the kart's rotation follows the steering. */
  yawResponse: 20,
  /** Tightest turning circle at walking pace. */
  minTurnRadius: 3,
  /** Maximum turn rate at low speed and at top speed. */
  yawRateSlow: 2.7,
  yawRateFast: 1.95,

  // Grip
  /** Sideways speed removed per second (exponential). Higher is more planted. */
  grip: 9.5,
  /** Share of scrubbed sideways speed handed back as forward speed. */
  gripCarry: 0.72,

  // Handbrake
  handbrakeGrip: 2.3,
  handbrakeYaw: 1.6,
  handbrakeDrag: 6,
  /** Share of engine power available while sliding. */
  handbrakePower: 0.65,
  /** How fast grip returns after releasing Shift. */
  gripRecovery: 5,
  /** Slide angle at which the kart stops rotating further, so it cannot spin. */
  slipSoft: 0.5,
  slipMax: 0.95,

  // Collision
  radius: 1.05,
  wallBounce: 0.22,
  /** Impacts softer than this do not bounce, so wall slides stay smooth. */
  bounceThreshold: 4,
  wallFriction: 0.12,
  /** Turn rate that points the nose along a wall when brushing it. */
  wallAlign: 2.8,
} as const;

/** The manual rocket boost. Fuel is counted in units, and a full tank burns for four seconds. */
export const BOOST = {
  tank: 100,
  /** Units per second while firing, and while coming back. */
  burn: 25,
  recover: 5,
  /** Seconds on the ground without firing before fuel starts to come back. */
  recoverDelay: 2,
  /** Fuel only comes back while driving: faster than this, in m/s. */
  recoverSpeed: 1,
  topSpeed: HANDLING.topSpeed * 1.5,
  /** Acceleration while firing, from standstill to the boosted top speed. */
  accelAtRest: 20,
  accelAtTop: 10,
  /** Share of the normal turn rate left while firing. */
  steering: 0.9,
  /** Seconds to ease from the boosted top speed back to the normal one. Must be shorter than recoverDelay. */
  settle: 1,
} as const;

/** The drift boost: hold Shift through a slide, let go for a free burst. It shares the rocket's thrust and top speed. */
export const DRIFT = {
  /** Seconds of sliding that earn each tier, and seconds of free boost it pays. Only the highest one earned is paid. */
  tiers: [
    { charge: 0.6, boost: 0.5 },
    { charge: 1.2, boost: 1 },
    { charge: 2, boost: 1.8 },
  ],
  /** A tick counts only at this speed or faster, and while still moving forwards at `forward`, in m/s. */
  speed: 8,
  forward: 4,
  /** Smallest angle between nose and travel. Hard cornering without Shift stays near 0.2, a held slide near 0.7. */
  slip: 0.26,
  /** Smallest share of full steering lock. */
  steer: 0.25,
  /** Seconds between taps of the steering that still count as steering. */
  steerGap: 0.2,
  /** Seconds the charge is kept once the slide has ended, and once the wheels have left the ground. */
  rest: 0.5,
  airGap: 0.1,
  /** Hitting anything at this speed, or being shoved this hard, loses the charge. In m/s. */
  crash: 4,
} as const;

/** Emergency thrust. When a held boost empties the tank it carries on for a moment, at the price of heat. Same thrust and top speed as the rocket. */
export const OVERBOOST = {
  /** Seconds from cold to full heat, which is the longest it can run. */
  seconds: 2,
  /** Heat is counted up to this. */
  full: 100,
  /** Seconds to cool from full heat to none. */
  cool: 5,
  /** Seconds without any thrust, from the rocket or a drift, after reaching full heat. */
  lockout: 5,
  /** The tank must get back to this much fuel before running dry can start it again. */
  rearm: 20,
} as const;

/** Boost ramming. It adds to the ordinary bump between equal masses, and never does damage. Speeds are in m/s. */
export const RAM = {
  /** Slowest relative speed along the line between the karts that counts, and how much of it the attacker must bring. */
  closing: 10,
  attack: 14,
  /** Closing speed at which the knock stops growing. Two boosting karts meet at 66. */
  hardest: 40,
  /** Widest angle between the attacker's nose and the target. */
  facing: 0.9,
  /** Within this angle of the target's tail it is a rear hit, and of its nose a front hit. Between them, a side hit. */
  quarter: Math.PI / 4,
  /** Speed added to the target, from the weakest ram to the hardest. In a mutual ram each kart gets `recoil` instead. */
  knock: [3, 9],
  recoil: [4, 10],
  /** Turn rate given to a kart hit on its side, in rad/s. The steering takes it back within a fifth of a second. */
  spin: [3, 7],
  /** Seconds a rammed kart may go faster than its own engine allows, easing off. Never above the boosted top speed. */
  carry: 0.6,
  /** The same for being thrown backwards. */
  backwards: 16,
  /** The two karts must stay this far apart, centre to centre, for `rest` seconds before they can ram each other again. */
  clear: 3,
  rest: 0.6,
} as const;

/** Jumping, with Q. Gravity is RELIEF.gravity. Speeds are upwards, in m/s. */
export const JUMP = {
  /** Lifts the wheels 1.5 m. */
  speed: 8.1,
  /** What a second jump in the air sets the upward speed to. Taken at the top of the first, it reaches 3 m. */
  second: 8.1,
  /**
   * Share of the speed a kart is climbing a ramp at that is added to its jump. At 0 every jump rises 1.5 m, but the ramp
   * rises almost as fast: a boosted kart would clear it by 7 cm. At 1 it clears the ramp by 1.5 m, and flies 4.7 m up off the crest.
   */
  climb: 0.5,
  /** Seconds on the ground after any landing before the next jump. */
  cooldown: 0.2,
} as const;

/** A flip: Q in the air with a direction held. It uses up the second jump. */
export const FLIP = {
  /** Speed added in the direction of the flip, and the most a flip can bring a kart up to. A faster kart keeps its speed. */
  push: 6,
  topSpeed: HANDLING.topSpeed + 4,
  /** Upward speed it starts with at least. Enough for a whole turn before coming back to the same height. */
  lift: 5,
  /** Seconds for a full turn. */
  seconds: 0.45,
  /** W is usually held anyway, so it only aims a flip for this many seconds after a fresh press in the air. */
  forwardWindow: 0.2,
} as const;

/** Flying: E in the air pushes along the nose. What that costs, and for how long it lasts, is in balance.ts. Gravity is RELIEF.gravity. Speeds are in m/s, turning in rad/s. */
export const FLIGHT = {
  /** Push along the nose, in m/s². Holding a height takes the nose 43 degrees up. */
  accel: 32,
  /** Thrust speeds a kart up no further than this: across, upwards and downwards. A faster kart keeps its speed. */
  topSpeed: BOOST.topSpeed,
  climb: 9,
  dive: 20,
  /** Highest the wheels can get, above the highest ground on the map. Low enough to stay below the top of every canopy. */
  ceiling: 4.5,
  /** Fastest turn with a key held. A whole loop takes about 1.5 seconds, and a roll 1.1. */
  pitchRate: 4.5,
  rollRate: 6.5,
  yawRate: 2.6,
  /** How quickly turning follows a key, and how quickly it stops without one. */
  response: 9,
  settle: 6,
  /** Levelling with the keys let go: turn rate per radian of tilt, and its limit. */
  level: 3,
  levelRate: 2.5,
} as const;

/** What makes a trick count when the wheels come down. The fuel it pays is in ADRENALINE, in combat/config.ts, less what balance.ts takes off. */
export const STUNT = {
  /** Shortest flight, in seconds, and the least distance from takeoff to landing, in metres. */
  air: 0.5,
  travel: 6,
  /** A turn may be this much short of a full circle, in radians. */
  slack: 0.2,
  /** Furthest from level, in pitch or roll, that a landing still counts, and that it is a clean one. */
  upright: 0.8,
  clean: 0.3,
} as const;

export const CAMERA = {
  distance: 6,
  height: 3.5,
  /** Extra pull-back at top speed. */
  speedDistance: 0.9,
  /** Rotation smoothing. Higher follows the kart more tightly. */
  yawFollow: 6.5,
  /** How much the camera turns toward the direction of travel in a slide (0..1). */
  driftFollow: 0.35,
  /** Point the camera looks at: ahead of the kart, further at speed. */
  lookAhead: 2.6,
  lookAheadSpeed: 0.13,
  lookHeight: 0.95,
  lookSmooth: 8,
  fov: 62,
  fovSpeed: 8,
  // Obstruction handling
  /** Must stay below kart radius minus clearance: that spot can never be inside a solid. */
  minDistance: 0.65,
  /** Camera height when squeezed all the way in. */
  closeHeight: 4.6,
  /** Share of the look-ahead kept when squeezed in. Higher shows more exit, less kart. */
  closeLook: 0.7,
  /** Preferred gap to solids, and the gap that smoothing may never eat into. */
  clearance: 0.35,
  hardClearance: 0.2,
  pullInRate: 20,
  restoreRate: 3.5,
} as const;
