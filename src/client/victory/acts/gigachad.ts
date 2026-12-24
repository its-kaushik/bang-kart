import { BEATS } from '../beats';
import { hold, hump, line, pop, ramp, wobble, type V3 } from '../ease';
import { glory } from '../glory';
import { blend, stand } from '../rig';
import { SUITS } from '../suits';
import { eachGlint, glint, sway, thud, type Act } from './shared';

const B = BEATS.gigachad;

/** The lights go down, the driver swells into a statue of a champion, and the chin arrives last. */
export const gigachad: Act = stage => {
  const { size, view } = stage;
  const mark: V3 = stage.beside;
  const light = glory(stage, mark);
  const jaw = stage.prop(`jaw:${SUITS[stage.driverId].skin}`, stage.rig.neck);
  const star = stage.prop('spark');
  const dust = stage.flock('puff', 18, [0xffd9a0, 0xb98cff]);
  const embers = stage.flock('ember', 40, [0xffc65a, 0xff9a3c, 0xfff0b8]);
  // Narrow and wide heads get a chin in proportion.
  const chin = Math.min(1.25, Math.max(.95, size.half / 32));

  return t => {
    const p = stand();
    p.at = mark;
    p.yaw = view;
    sway(p, t, 1 - ramp(t, B.charge, B.burst));
    // Curls up and trembles.
    const charge = hold(t, B.charge, B.burst - .1, B.burst, B.burst + .08);
    blend(p, { hips: [0, -14, 0], body: [.5, 0, 0], head: [.3, 0, 0], hands: [[13, 10, 26], [13, 10, 26]], feet: [[15, 0, 0], [15, 0, 0]] }, charge);
    p.hips[0] += Math.sin(t * 60) * 1.4 * charge;
    const swell = pop(t, B.burst, B.burst + .28) * (1 - ramp(t, B.relax, B.relax + .25));
    p.brawn = t < B.burst ? 0 : Math.max(0, swell);
    p.squash += .16 * hump(t, B.burst, B.burst + .3);
    const wide = size.half;
    if (t >= B.burst) {
      const big = ramp(t, B.burst, B.burst + .15) * (1 - ramp(t, B.relax, B.relax + .25));
      const feet: [V3, V3] = [[21, 0, 0], [21, 0, 0]];
      // First pose: both arms up. Second: side chest. Last: hands on hips, chin to the horizon.
      const pump = Math.sin(t * 15);
      blend(p, { hands: [[wide + 21, 63 + 2 * pump, 6], [wide + 21, 63 + 2 * pump, 6]], elbows: [[.6, -1, 0], [.6, -1, 0]], body: [-.07, 0, 0], head: [-.05, 0, 0], feet }, big);
      const second = ramp(t, B.second, B.second + .22);
      blend(p, { hands: [[6, 20 + pump, 32], [14, 15 - pump, 32]], elbows: [[1, .1, .1], [1, -.4, .2]], body: [.02, -.5, -.05], head: [0, .42, .04], hips: [-4, -4, 0], feet: [[23, 0, 8], [17, 0, -8]] }, second * big);
      const last = ramp(t, B.pose, B.pose + .35);
      const breath = Math.sin((t - B.pose) * 3);
      blend(p, { hands: [[25, 6, 6], [25, 6, 6]], elbows: [[1, 0, -.35], [1, 0, -.35]], body: [-.1 - .02 * breath, .3, 0], head: [-.2 - .015 * breath, .32 - .5 * ramp(t, B.pose + .3, B.relax), 0], hips: [0, breath * .7, 0], feet }, last * big);
    }
    stage.outing(t, p, B.out, B.out + .45, B.back, B.back + .5);
    stage.tilt({ squash: 1 + .07 * wobble(t, B.out, .6, 1.5) - .09 * hump(t, B.burst, B.burst + .25) - .08 * hump(t, B.back + .45, B.back + .62) });
    light(hold(t, B.charge, B.burst, B.relax, B.back + .1), t);

    const grown = pop(t, B.pose - .75, B.pose - .5) * (1 - ramp(t, B.relax, B.relax + .2));
    jaw.visible = t > B.pose - .75 && grown > .01;
    jaw.position.set(0, (size.bottom + 5) / 100, Math.max(6, size.chin - 11) / 100);
    jaw.scale.setScalar(Math.max(.01, grown * chin));
    const tip = stage.rig.neck.localToWorld(jaw.position.clone().add({ x: .1, y: -.09, z: .13 }));
    glint(star, stage, stage.root.worldToLocal(tip), eachGlint(t, B.ting, .6), 1.5);

    thud(dust, t, B.burst, mark, 1.25, .15, .9);
    embers.each(i => {
      const age = ((t - B.burst) * (.35 + .3 * ((i * 7) % 10) / 10) + i / 40) % 1;
      if (t < B.burst || t > B.relax + .2) return null;
      const a = i * 2.4 + age, r = .5 + .28 * ((i * 3) % 5) / 5;
      return { at: [mark[0] + Math.cos(a) * r, age * 2.4, mark[2] + Math.sin(a) * r], turn: [i, age * 6, 0],
        size: .017 * Math.sin(age * Math.PI) * line(t, B.burst, B.burst + .3) * (1 - ramp(t, B.relax, B.relax + .2)) };
    });
  };
};
