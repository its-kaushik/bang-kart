import { Vector3 } from 'three';
import { BEATS } from '../beats';
import { chance, line, mix, ramp, wobble, type V3 } from '../ease';
import { blend, stand } from '../rig';
import { eachGlint, glint, type Act } from './shared';

const B = BEATS['money-rain'];
/** Seconds between flicks of the hand. */
const FLICK = .26;
const RAIN = 84, SHOTS = 30, COINS = 26;

/** Dealing notes off a wad from the top of the kart while more pour from the sky, then basking in it. */
export const moneyRain: Act = stage => {
  const { size, view } = stage;
  const wad = stage.prop('wad');
  const rain = stage.flock('note', RAIN), shots = stage.flock('note', SHOTS), coins = stage.flock('coin', COINS);
  const stars = [0, 1, 2].map(() => stage.prop('spark'));
  const hand = new Vector3();
  const wide = Math.max(48, size.half + 14);
  const gone = B.back + .2;
  const dealt = B.wide - B.rain;

  return t => {
    const p = stand();
    p.at = stage.perch;
    p.yaw = view * .8;
    const beat = (t - B.rain) / FLICK, w = beat - Math.floor(beat);
    const dealing = ramp(t, B.rain - .2, B.rain) * (1 - ramp(t, B.wide - .1, B.wide + .15));
    // The far hand holds the wad, the near one skims notes off it.
    const flick: V3 = mix([4, 25, 33], [wide - 4, 40, 30], w < .55 ? ramp(w, 0, .45) : 1 - ramp(w, .6, 1));
    const groove = Math.sin(t * Math.PI / FLICK / 1);
    blend(p, { hands: [flick, [2, 20, 30]], elbows: [[1, -.6, 0], [1, -.7, 0]], body: [-.04, .14 * groove, 0], feet: [[14, 0, 3], [14, 0, -3]] }, dealing);
    p.hips[0] += 4 * groove * dealing;
    p.hips[1] -= 3 * Math.abs(Math.cos(t * Math.PI / FLICK)) * dealing;
    p.head[2] += .1 * groove * dealing;
    // Arms out, face up, turning on the spot.
    const bask = ramp(t, B.wide, B.wide + .25) * (1 - ramp(t, B.back - .2, B.back));
    const sway = Math.sin((t - B.wide) * 5);
    blend(p, { hands: [[wide, 46 + 5 * sway, 8], [wide, 46 - 5 * sway, 8]], elbows: [[1, -1, 0], [1, -1, 0]], body: [-.13, 0, .09 * sway], head: [-.34, 0, -.1 * sway], hips: [3 * sway, -1.5, 0] }, bask);
    p.yaw += .32 * sway * bask;
    const up = stage.outing(t, p, B.out, B.out + .35, B.back, B.back + .4, .35);
    const bounce = Math.sin(t * Math.PI * 2 / FLICK / 2);
    stage.tilt({ squash: 1 + .05 * wobble(t, B.out, .5, 1.5) + .02 * bounce * dealing, turn: [0, 0, .02 * groove * dealing] });

    wad.visible = up && t > B.out + .3 && t < B.wide + .1;
    if (wad.visible) {
      stage.rig.hand(1, hand);
      wad.position.copy(hand).add({ x: 0, y: .07, z: .02 });
      wad.rotation.set(.35, view + .3, .1);
      wad.scale.setScalar(1 - ramp(t, B.wide - .15, B.wide + .1) || 1e-3);
    }

    rain.each(i => {
      const start = B.rain - .25 + chance(i, 1) * 2.9, age = t - start;
      if (age < 0) return null;
      const a = i * 2.4, body = i % 4 === 0;
      // Most fall round the kart and lie there. One in four comes down over it and slips off the side.
      const r = body ? .5 + .6 * chance(i, 2) : stage.half + .25 + 1.25 * chance(i, 2);
      const drop = (1.25 + .5 * chance(i, 3)) * age, high = 3.7 + .5 * chance(i, 4), rest = .02 + (i % 7) * .004;
      const y = high - drop, low = body ? 1.35 : rest;
      if (body && y < low) return null;
      const down = y <= rest, swing = down ? 0 : 1;
      const f = age * 3.4 + i, stop = Math.min(age, (high - rest) / (1.25 + .5 * chance(i, 3)));
      return {
        at: [Math.cos(a) * r * 1.02 + swing * .16 * Math.sin(f), Math.max(rest, y), Math.sin(a) * r * 1.12 + swing * .1 * Math.cos(f)],
        turn: [swing * .7 * Math.cos(f), i + stop * 1.3, swing * .8 * Math.sin(f)],
        size: Math.min(1, age * 5) * (body ? Math.min(1, (y - low) * 4) : 1) * (1 - ramp(t, gone - .35, gone)) * 1.12,
      };
    });
    const dir = stage.spot(1, .5);
    shots.each(i => {
      const n = i % 10, start = B.rain + (n + .3) * FLICK + Math.floor(i / 10) * .035, age = t - start;
      if (start > B.rain + dealt || age < 0 || age > 1.5) return null;
      const speed = 1.7 + chance(i, 1) * 1.3, k = 1 - Math.exp(-age * 2.4);
      const side = (chance(i, 2) - .5) * 1.2;
      return {
        at: [stage.perch[0] + dir[0] * (.4 + speed * k * .8) + dir[2] * side * k, 1.5 + (1.4 + chance(i, 3)) * k - 1.15 * age * age, stage.perch[2] + dir[2] * (.4 + speed * k * .8) - dir[0] * side * k],
        turn: [age * 9, view + i, age * (6 + 5 * chance(i, 4))], size: Math.min(1, age * 9) * (1 - line(age, 1.2, 1.5)),
      };
    });
    coins.each(i => {
      const start = B.rain + chance(i, 1) * 2.6, age = t - start;
      if (age < 0) return null;
      const a = i * 1.7 + .4, r = stage.half + .35 + .9 * chance(i, 2), fall = Math.sqrt(2 * 3.4 / 7);
      // One bounce, a second small one, then flat on the ground.
      const b1 = age - fall, b2 = b1 - .5;
      const y = age < fall ? 3.4 - 3.5 * age * age : b1 < .5 ? 2.1 * b1 - 4.2 * b1 * b1 : b2 < .26 ? 1.1 * b2 - 4.2 * b2 * b2 : 0;
      const still = b2 > .26, roll = Math.min(age, fall + .76);
      return { at: [Math.cos(a) * (r + roll * .1), Math.max(0, y) + (still ? .015 : .07), Math.sin(a) * (r + roll * .1)],
        turn: still ? [Math.PI / 2, 0, i] : [roll * 9, i + roll * 4, 0], size: 1.25 * (1 - ramp(t, gone - .3, gone)) };
    });
    for (const [i, star] of stars.entries()) {
      const at = stage.spot([-.75, .8, .1][i], .5, [1.9, 1.7, 2.35][i]);
      glint(star, stage, at, t > B.wide && t < B.back ? eachGlint((t - B.wide + 3 - i * .3) % .9, 0, .5) : 0, [1.3, 1.6, 1.1][i]);
    }
  };
};
