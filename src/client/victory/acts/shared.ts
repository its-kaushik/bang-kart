import { Vector3 } from 'three';
import { chance, line, ramp, spread, type V3 } from '../ease';
import type { Flock } from '../flock';
import type { Pose } from '../rig';
import type { Stage } from '../stage';

/** Draws one moment of an act, in any order. Never keeps state between calls. */
export type Act = (stage: Stage) => (t: number) => void;

export const PARTY = [0xff3d5a, 0xffd21c, 0x23c8ff, 0x46d86a, 0xb768ff, 0xffffff] as const;

/** Paper thrown up from `from` at time `at`. It drifts down, lies on the ground and shrinks away by `gone`. */
export function burst(flock: Flock, t: number, at: number, from: V3, power: number, gone: number, floor = .012) {
  flock.each(i => {
    const age = t - at - chance(i, 9) * .12;
    if (age < 0) return null;
    const a = chance(i, 1) * Math.PI * 2, out = power * (.25 + .75 * chance(i, 2)) * .5, up = power * (.75 + .5 * chance(i, 3));
    // Quick up, then air drag holds it to a slow fall.
    const drag = 1 - Math.exp(-age * 2.6), fall = .95 + .5 * chance(i, 4);
    const y = from[1] + (up + fall) / 2.6 * drag - fall * age;
    const down = y <= floor;
    const flutter = down ? 0 : Math.sin(age * 5 + i) * .05;
    const spin = Math.min(age, 1.7 + chance(i, 5));
    return {
      at: [from[0] + Math.cos(a) * out * drag + flutter, Math.max(floor, y), from[2] + Math.sin(a) * out * drag + flutter],
      turn: down ? [0, i, 0] : [spin * (4 + 5 * chance(i, 6)), i + spin * 3, spin * (3 + 4 * chance(i, 7))],
      size: (1 + chance(i, 8) * .6) * (1 - ramp(t, gone - .3, gone)),
    };
  });
}

/** A low ring of dust, thrown outward when something heavy lands. */
export function thud(flock: Flock, t: number, at: number, centre: V3, reach: number, size = .16, life = .75) {
  flock.each(i => {
    const age = (t - at) / (life * (.7 + .3 * chance(i, 3)));
    if (age <= 0 || age >= 1) return null;
    const a = (i + chance(i, 1) * .7) / flock.count * Math.PI * 2, r = reach * (.35 + .65 * (1 - (1 - age) ** 3)) * (.85 + .3 * chance(i, 2));
    return { at: [centre[0] + Math.cos(a) * r, centre[1] + .06 + age * .22 * chance(i, 4), centre[2] + Math.sin(a) * r], turn: [i, age * 2, 0],
      size: size * (.6 + .8 * chance(i, 5)) * Math.sin(Math.min(1, age * 3) * Math.PI / 2) * (1 - age) ** .7 };
  });
}

/** Weight shift and breathing, so nobody ever stands frozen. */
export function sway(p: Pose, t: number, amount = 1) {
  p.hips[1] -= 1.1 * amount * (1 + Math.sin(t * 7));
  p.body[2] += .03 * amount * Math.sin(t * 3.5);
  p.head[2] += .04 * amount * Math.sin(t * 3.5 + .7);
}

/** Places a flat glint so that it faces the viewer, a little toward them. `w` runs 0 to 1. */
export function glint(star: import('three').Object3D, stage: Stage, at: Vector3 | V3, w: number, size: number) {
  star.visible = w > 0 && w < 1;
  if (!star.visible) return;
  const [x, y, z] = at instanceof Vector3 ? at.toArray() : at;
  star.position.set(x + Math.sin(stage.view) * .12, y, z + Math.cos(stage.view) * .12);
  star.rotation.set(-.25, stage.view, w * 1.4, 'YXZ');
  star.scale.setScalar(Math.max(1e-3, Math.sin(w * Math.PI) ** .7 * size));
}

export const eachGlint = (t: number, from: number, length: number) => line(t, from, from + length);
export { spread };
