import type { Object3D } from 'three';
import { BEATS } from '../beats';
import { hump, line, pop, ramp, wobble } from '../ease';
import { blend, stand } from '../rig';
import { eachGlint, glint, type Act } from './shared';

const B = BEATS['deal-with-it'];
const CELL = 5.4 * .01;

/** Arms folded on the seat while pixel sunglasses sink from the sky, in steps, and settle with a nod. */
export const dealWithIt: Act = stage => {
  const { size, view } = stage;
  const shades = stage.prop('glasses', stage.rig.neck);
  const star = stage.prop('spark');
  // Lettering stands either side of the head, clear of it and of the hat.
  const letters: { model: Object3D; right: number; up: number; order: number }[] = [];
  // The seat is behind the kart's centre, so from an angle the head is a little to one side.
  const centre = -stage.perch[2] * Math.sin(view);
  const word = (text: string, side: -1 | 1, up: number, first: number) => {
    const wide = (text.length * 6 - 1) * CELL;
    for (const [i, letter] of [...text].entries()) {
      const start = side < 0 ? -(size.half + 14) / 100 - wide : (size.half + 14) / 100;
      letters.push({ model: stage.prop(`letter:${letter}`), right: start + (i * 6 + 2.5) * CELL, up, order: first + i });
    }
  };
  word('DEAL', -1, 1.36, 0);
  word('WITH', 1, 1.55, 4);
  word('IT', 1, 1.17, 8);

  const eyes = size.eye;
  // One lens pixel, in metres, so the frame just overhangs this face.
  const pixel = Math.min(30, Math.max(21, eyes.half * .92)) * 2 / 22;

  return t => {
    const p = stand();
    p.at = stage.perch;
    p.yaw = view * .75;
    const folded = ramp(t, B.fold, B.fold + .3);
    blend(p, { hands: [[-15, 23, 19], [-14, 16, 23]], elbows: [[1, -.45, .5], [1, -.6, .6]], sleeves: [1.25, 1.25], body: [-.06, 0, 0], head: [.04, 0, 0], feet: [[13, 0, 0], [13, 0, 0]] }, folded);
    const settled = ramp(t, B.land, B.land + .1);
    // Tapping along to the bass, and very pleased once the glasses are on.
    const tap = Math.sin(t * Math.PI * 2 * 1.75);
    p.hips[1] -= 1.6 * (1 + tap);
    p.head[2] += .035 * tap * folded;
    p.head[0] -= .16 * settled;
    p.head[0] += .34 * hump(t, B.land, B.land + .16) + .4 * hump(t, B.nod, B.nod + .3);
    p.head[1] += .2 * ramp(t, B.nod + .5, B.nod + .8) * (1 - ramp(t, B.lift - .3, B.lift));
    p.body[2] += .05 * settled;
    // Swats the glasses away before sitting down.
    blend(p, { hands: [p.hands[0], [size.half + 4, 72, 16]], elbows: [p.elbows[0], [1, -.2, 0]], head: [-.1, 0, 0] }, hump(t, B.lift - .18, B.lift + .22));
    stage.outing(t, p, B.out, B.out + .35, B.back, B.back + .4, .3);
    stage.tilt({ squash: 1 + .05 * wobble(t, B.out, .5, 1.5) - .07 * hump(t, B.land, B.land + .22) + .02 * tap * settled * (1 - ramp(t, B.lift, B.back)) });

    // Moves one pixel at a time, like the original joke.
    const fall = line(t, B.drop, B.land), step = pixel * .01 * 2;
    const high = Math.ceil((1 - fall) * 1.25 / step) * step;
    const away = line(t, B.lift, B.lift + .4);
    shades.visible = t > B.drop && away < 1;
    shades.scale.setScalar(pixel);
    shades.position.set(away * -.9, eyes.y / 100 + high + away * 1.5 - away * away * .6, (eyes.front + .4) / 100 + .1 * Math.min(1, high * 4));
    shades.rotation.set(away * -5, 0, away * 7);
    const tip = stage.rig.neck.localToWorld(shades.position.clone().add({ x: pixel * .075, y: pixel * .01, z: .06 }));
    glint(star, stage, stage.root.worldToLocal(tip), eachGlint(t, B.nod + .1, .6), 2.2);

    for (const { model, right, up, order } of letters) {
      const from = B.text + order * .07;
      const [x, , z] = stage.spot(centre + right, .42);
      const off = ramp(t, B.lift + order * .02, B.lift + .2 + order * .02);
      model.visible = t > from && off < 1;
      model.position.set(x, up + .05 * wobble(t, from, .5, 1.5) + .022 * Math.sin(t * 11 - order * .6), z);
      model.rotation.y = view;
      model.scale.setScalar(Math.max(1e-3, pop(t, from, from + .2) * (1 - off)));
    }
  };
};
