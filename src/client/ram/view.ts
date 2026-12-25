import { clamp } from '../../shared/math';

/** One boosted ram, as the rules reported it. Ordinary bumps never come through here. */
export interface RamView {
  attacker: number; target: number;
  /** Where the karts met, on the ground. */
  x: number; y: number; z: number;
  /** Unit direction from the attacker to the target. */
  nx: number; nz: number;
  /** Closing speed in m/s. */
  speed: number;
  /** Both were boosting, so both are thrown back. */
  mutual: boolean;
  /** The attacker was in emergency thrust. */
  over: boolean;
}

/** How big a ram looks and sounds, from 0 to 1. Only for show: damage and shoves are up to the rules. */
export const severityOf = ({ speed, mutual, over }: RamView) =>
  clamp((speed - 10) / 28 * .75 + (over ? .2 : 0) + (mutual ? .1 : 0), .12, 1);

/** Energy for the camera shake: gentle when you are in it, and fading out within 22 m when you are not. */
export const shakeOf = (ram: RamView, me: number, distance: number) => {
  const s = severityOf(ram);
  if (me === ram.target || me === ram.attacker) return (me === ram.target || ram.mutual ? .42 : .34) + .34 * s;
  return (.2 + .25 * s) * clamp(1 - distance / 22, 0, 1);
};
