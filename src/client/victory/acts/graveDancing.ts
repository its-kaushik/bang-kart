import { BEATS, TEMPO } from '../beats';
import { hold, pop, ramp, wobble, type V3 } from '../ease';
import { blend, stand } from '../rig';
import { burst, thud, type Act } from './shared';

const B = BEATS['grave-dancing'];

/** Second place gets a headstone. The winner gets a dance floor. */
export const graveDancing: Act = stage => {
  const { size, view } = stage;
  const [mx, , mz] = stage.beside;
  const floor = .115;
  const mark: V3 = [mx + .06, floor, mz + .06];
  const off = (right: number, near: number, y = 0): V3 => { const [x, , z] = stage.spot(right, near); return [mark[0] + x, y, mark[2] + z]; };
  const stone = stage.prop('tombstone'), hill = stage.prop('mound'), posy = stage.prop('flowers'), spook = stage.prop('ghost');
  const dirt = stage.flock('puff', 26, [0x935d38, 0x7a4a2c, 0xb98a5e]);
  const kicked = stage.flock('puff', 14, [0x935d38, 0xc7a27a]);
  const confetti = stage.flock('confetti', 60, [0xff3d5a, 0xffd21c, 0x23c8ff, 0xffffff]);
  const wide = Math.max(44, size.half + 10);
  // The stone stands clear of this head, and peeks out behind it.
  const stoneAt = off((size.half + 44) / 100, -.3);

  return t => {
    const beat = (t - B.dance) * TEMPO, count = Math.floor(beat), w = beat - count, side = count % 2 ? -1 : 1;
    const snap = ramp(w, 0, .55), bounce = Math.abs(Math.sin(beat * Math.PI));
    const p = stand();
    p.at = [...mark];
    p.yaw = view;
    const on = ramp(t, B.dance - .05, B.dance + .1);
    // Floss: straight arms swing one way while the hips go the other.
    const swing = side * (2 * snap - 1);
    const front = count % 4 < 2 ? 1 : -1;
    blend(p, {
      hands: [[8 + 30 * swing, -4 + 5 * Math.abs(swing), 21 * front], [8 - 30 * swing, -4 + 5 * Math.abs(swing), -21 * front]],
      elbows: [[1, 0, -.2], [1, 0, -.2]], hips: [-9 * swing, -5, 0], body: [0, 0, .17 * swing], head: [0, 0, -.12 * swing], feet: [[16, 0, 2], [16, 0, 2]],
    }, on);
    // Then high knees, pumping arms, and a kick at the soil on every beat.
    const kick = ramp(t, B.kick, B.kick + .12);
    const lift = Math.sin(w * Math.PI), left = side > 0;
    const knee: V3 = [13, 23 * lift, 13 * lift], plant: V3 = [12, 0, -5 * lift];
    blend(p, {
      hands: [[30, left ? 12 : 40, left ? -10 : 26], [30, left ? 40 : 12, left ? 26 : -10]], elbows: [[1, -.6, -.4], [1, -.6, -.4]],
      hips: [side * -3, -3 + 7 * bounce, 0], body: [.1, side * .3 * lift, side * .08], head: [-.06, -side * .25 * lift, side * .1],
      feet: left ? [knee, plant] : [plant, knee], toes: left ? [.5 * lift, 0] : [0, .5 * lift],
    }, kick);
    // Sees the ghost, winds up, and stamps it back underground.
    const spot = ramp(t, B.stomp - .42, B.stomp - .24);
    blend(p, { hands: [[34, 34, 10], [34, 34, 10]], hips: [0, 5, -4], body: [-.12, .5, 0], head: [.18, .45, 0], feet: [[20, 40, 14], [11, 0, 0]], toes: [.3, 0] }, spot);
    const slam = ramp(t, B.stomp - .1, B.stomp);
    blend(p, { hips: [6, -11, 6], body: [.22, .5, 0], hands: [[40, 10, -12], [40, 26, -12]], feet: [[27, 0, 20], [12, 0, -5]], toes: [0, 0] }, slam);
    // Ta-da.
    const bow = ramp(t, B.stomp + .3, B.stomp + .5);
    blend(p, { hands: [[wide + 6, 32, 14], [wide, 52, 6]], elbows: [[1, -1, 0], [1, -1, 0]], hips: [-5, -2, 0], body: [-.08, 0, .13], head: [-.1, 0, -.18], feet: [[24, 0, 8], [10, 0, 0]], toes: [.55, 0], squash: 1 }, bow);
    p.hips[1] += 1.6 * Math.sin(t * 12) * bow;
    p.at[1] = floor * ramp(t, B.rise, B.rise + .4);
    stage.outing(t, p, B.out, B.out + .45, B.back, B.back + .5);
    // The kart nods along.
    const groove = on * (1 - ramp(t, B.back - .2, B.back));
    stage.tilt({ squash: 1 + .07 * wobble(t, B.out, .5, 1.5) + .025 * Math.cos(beat * Math.PI * 2) * groove, turn: [0, 0, .025 * swing * groove] });

    // Headstone and soil come up out of the ground, and go back the same way.
    const up = pop(t, B.rise, B.rise + .4) * (1 - ramp(t, B.back, B.back + .45)), shown = t > B.rise && up > .01;
    for (const o of [stone, hill, posy]) o.visible = shown;
    stone.position.set(stoneAt[0], -1.05 * (1 - up) + .02 * bounce * groove, stoneAt[2]);
    stone.rotation.set(0, view - .16, -.07 + .05 * wobble(t, B.stomp, .8, 3) + .02 * swing * groove, 'YXZ');
    hill.position.set(mark[0], -.18 * (1 - up), mark[2]);
    hill.rotation.y = view;
    hill.scale.setScalar(Math.max(.01, Math.min(1, up)));
    const [fx, , fz] = off((size.half + 50) / 100, .12);
    posy.position.set(fx, -.3 * (1 - up), fz);
    posy.rotation.set(0, view, .12 * swing * groove);

    // The runner-up objects.
    const out = pop(t, B.ghost, B.ghost + .35), flat = ramp(t, B.stomp - .03, B.stomp + .06);
    spook.visible = t > B.ghost && t < B.stomp + .25;
    const cross = Math.sin(t * 30) * hold(t, B.ghost + .3, B.ghost + .4, B.stomp - .4, B.stomp - .25);
    const [gx, , gz] = off(.34, .36);
    spook.position.set(gx + cross * .02, -.6 * (1 - out) + .16 + .04 * Math.sin(t * 6), gz);
    spook.rotation.set(0, view - .55 * (1 - ramp(t, B.stomp - .35, B.stomp - .2)), cross * .12, 'YXZ');
    const gone = 1 - ramp(t, B.stomp + .08, B.stomp + .25), thin = .95 * gone;
    spook.scale.set(Math.max(.01, thin * (1 + .7 * flat)), Math.max(.01, thin * (1 - .88 * flat)), Math.max(.01, thin * (1 + .7 * flat)));

    if (t < B.stomp - .1) thud(dirt, t, B.rise + .02, [stoneAt[0] - .2, 0, stoneAt[2] + .1], .95, .13, .9);
    else if (t < B.back) thud(dirt, t, B.stomp, off(.3, .3), .8, .13, .7);
    else thud(dirt, t, B.back + .02, [stoneAt[0] - .2, 0, stoneAt[2] + .1], .8, .11, .6);
    // Soil flicked off the raised foot.
    kicked.each(i => {
      const age = w + (i % 2) * -.12;
      if (kick < .5 || t > B.stomp - .42 || age < 0) return null;
      const [x, , z] = off(side * (.12 + age * (.2 + .05 * (i % 5))), .1 + age * (.35 + .07 * (i % 4)));
      return { at: [x, floor + age * (1.4 + .12 * (i % 6)) - age * age * 1.7, z], size: .034 * (1 + (i % 3) * .4) * (1 - age), turn: [i, age * 8, 0] };
    });
    burst(confetti, t, B.stomp + .35, [mark[0], 1.25, mark[2]], 3.4, B.back + .4);
  };
};
