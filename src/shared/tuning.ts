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
  /** The same as forwards, but slower to reach. */
  reverseSpeed: 22,
  /** Acceleration at standstill, fading linearly to accelAtTop. Gives ~1.8 s to top speed. */
  accelAtRest: 16,
  accelAtTop: 9,
  /** The same for reversing. Gives ~2.3 s to top speed, so driving forwards stays the better choice. */
  reverseAccelAtRest: 14,
  reverseAccelAtTop: 6,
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
