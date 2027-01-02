import { SIM } from '../tuning';

/**
 * Goes up whenever controls, snapshots or driving rules change, so a page from before an update is told to reload
 * instead of misreading the match. 2 added the rocket boost, 3 the drift boost and pads, 4 ramming and overboost, 5 jumping, 6 flying,
 * 7 thrust that comes back over time.
 * 8 added bots, 9 respawning on a key press, 10 the chappal and the parcel, 11 swapped steering and the airstrike,
 * 12 the tow and Maaro, 13 Ruko and Paisa Double, 14 the lift and its slam,
 * 15 hiding and doubles.
 * Pages from before 2 send no number at all.
 */
export const PROTOCOL = 15;

/** Every network and match number lives here. Times are in seconds unless a name says otherwise. */
export const NET = {
  /**
   * The server runs the same 60 Hz step as practice, because weapon timing (a 0.1 s bat window, a 0.1 s
   * machine-gun interval) and prediction both depend on it. Snapshots go out 30 times a second.
   * A tick costs about 0.05 ms with eight players, and the extra ten snapshots shorten every wait for the server.
   */
  snapshotTicks: SIM.tickRate / 30,
  /** Input ticks gathered into one message. */
  sendTicks: 2,
  /** Input ticks the server likes to have waiting. Grows by itself on a jittery line. */
  minLead: 2,
  maxLead: 12,
  /** Most the client may speed up or slow down its clock to keep that many waiting. */
  maxDrift: 0.06,
  /** The same, when it is far too early: other players' shots would show late until it slows down. */
  maxBrake: 0.15,
  /** Late reports in a row before the clock jumps. One resent packet delays about eight, and is better waited out. */
  lateRuns: 12,
  /** Inputs further ahead of the server than this are refused. */
  maxAheadTicks: 60,
  /** With no input for this long, the controls are let go. */
  inputTimeout: 0.35,
  /** Other karts are projected no further than this past the newest snapshot. */
  maxProjection: 0.4,
  /** Ticks past the newest snapshot that another player's turn is assumed to go on. */
  steerHold: 4,
  /** How fast a correction is blended away, per second, for the local kart and for others. */
  ownSmoothing: 12,
  otherSmoothing: 9,
  /** A correction larger than this many metres is shown at once instead of blended. */
  snapDistance: 4,
  otherSnapDistance: 8,
  /** Corrections smaller than this many metres are not counted. */
  noticeable: 0.05,
  pingEvery: 2,
} as const;

export const ROOM = {
  maxPlayers: 8,
  minPlayers: 2,
  codeLength: 6,
  /** How long a dropped player's place is kept. */
  grace: 30,
  /** A dropped kart stays in play, and can be hit, for this long. Then it is taken off the track. */
  parkAfter: 3,
  maxRooms: 200,
  /** Closed codes are remembered this long, to tell "closed" from "never existed". */
  rememberClosed: 600,
} as const;

export const MATCH = {
  countdown: 3,
  duration: 300,
} as const;

export const NAME = { min: 2, max: 16 } as const;
