import { Quaternion, Vector3 } from 'three';
import { clamp } from '../../shared/math';
import type { KartState } from '../../shared/kart';

/** What the rules know about one kart flying under its own control. */
export interface FlightRules {
  /** How the kart is held, on top of its heading. Identity is level. In kart space, where +X is the driver's left and +Z the nose. */
  attitude: Quaternion;
  /** Rocket thrust in the air now, from 0 to 1. */
  thrust: number;
  /** Where that thrust pushes, as a unit vector in the world. The flames leave the other way. */
  push: Vector3;
  /** Thrust still allowed before landing, from 0 to 1. It is not the fuel. */
  left: number;
  /** Whether the kart levels itself when the keys are let go. Null while the rules have no such choice. */
  auto: boolean | null;
}
/** Null while the rules have no flight at all: everything then looks as it did in Build 04. */
export type ReadFlight = (k: KartState) => FlightRules | null;

/**
 * The fields of the Build 05 rules on `KartState`, in radians and shares. They are read loosely, so that this side
 * also builds and runs without those rules. See phase-3b5/HANDOFF.md.
 */
export interface FlightFields {
  /** Nose up is positive, and right side down is positive. They may wrap at half a turn. */
  pitch: number;
  roll: number;
  /** Thrust left in this flight, from 0 to 1. */
  airThrust: number;
  /** 1 when it levels itself. */
  autoLevel: number;
}

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), q = new Quaternion();

/** Pitch first, then roll about the pitched nose. */
export const attitudeOf = (pitch: number, roll: number, out = new Quaternion()) =>
  out.setFromAxisAngle(X, -pitch).multiply(q.setFromAxisAngle(Z, roll));

/** Where the nose points in the world. */
export const noseOf = (yaw: number, attitude: Quaternion, out = new Vector3()) => out.set(0, 0, 1).applyQuaternion(attitude).applyAxisAngle(Y, yaw);

/** The only link between the flight rules and everything flying looks and sounds like. */
export const readFlight: ReadFlight = (k) => {
  const f = k as KartState & Partial<FlightFields>;
  if (f.pitch === undefined || f.roll === undefined) return null;
  const attitude = attitudeOf(f.pitch, f.roll);
  return {
    // Also while it still boosts on the ground, so that carrying a boost over a jump does not light it again.
    attitude, thrust: k.boosting > 0 ? 1 : 0, push: noseOf(k.yaw, attitude),
    left: clamp(f.airThrust ?? 1, 0, 1), auto: f.autoLevel === undefined ? null : f.autoLevel > 0,
  };
};
