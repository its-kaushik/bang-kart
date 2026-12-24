import { Vector3 } from 'three';
import { BEATS } from '../beats';
import { hump, line, pop, ramp, wobble, type V3 } from '../ease';
import { blend, stand } from '../rig';
import { burst, eachGlint, glint, PARTY, sway, thud, type Act } from './shared';

const B = BEATS['trophy-flex'];

/** A trophy as big as the winner drops into their arms, nearly flattens them, then goes up on one hand. */
export const trophyFlex: Act = stage => {
  const cup = stage.prop('trophy');
  const stars = [0, 1, 2].map(() => stage.prop('spark'));
  const confetti = stage.flock('confetti', 130, PARTY);
  const dust = stage.flock('puff', 16, [0xf2eef0, 0xb0b8d2]);
  const { view, size } = stage;
  const mark = stage.beside;
  const hand = new Vector3();
  // Hold it clear of the widest part of this head.
  const out = Math.max(46, size.half + 15);

  return t => {
    const p = stand();
    p.at = mark;
    p.yaw = view;
    sway(p, t);
    // Looks up, sees it coming, opens the arms.
    const wait = ramp(t, B.drop - .15, B.drop + .05);
    blend(p, { head: [-.42, 0, 0], hands: [[34, 34, 20], [34, 34, 20]] }, wait * (1 - ramp(t, B.land, B.land + .08)));
    // Caught low, knees bent, legs trembling.
    const caught = ramp(t, B.land - .04, B.land + .06);
    const strain = caught * (1 - ramp(t, B.hoist, B.hoist + .3));
    const shake = Math.sin(t * 46) * strain;
    blend(p, { hips: [0, -13, -9], body: [-.14, 0, 0], head: [.1, 0, 0], hands: [[25, 9, 37], [25, 9, 37]], feet: [[17, 0, 4], [17, 0, 4]] }, strain);
    p.hips[0] += shake * 1.3;
    p.head[2] += shake * .05;
    p.squash -= .24 * hump(t, B.land, B.land + .3);
    // Dips, then drives it up with the +X arm.
    p.hips[1] -= 9 * hump(t, B.hoist - .28, B.hoist);
    const up = pop(t, B.hoist, B.hoist + .34), raised = t > B.hoist ? 1 : 0;
    const bounce = raised * Math.sin((t - B.flex) * Math.PI * 2 * 1.9) * ramp(t, B.flex, B.flex + .3) * (1 - ramp(t, B.back - .25, B.back));
    if (raised) {
      blend(p, {
        hands: [[out, 47 + 2 * bounce, 6], [40, 6, 6]], elbows: [[1, -.6, -.1], [1, .1, -.4]],
        body: [-.05, -.1, .07], head: [-.12, 0, -.05], hips: [-4, -2, 0], feet: [[16, 0, 0], [15, 0, 5]],
      }, up);
      // The free arm curls beside the head.
      const flex = ramp(t, B.flex, B.flex + .25);
      blend(p, { hands: [p.hands[0], [size.half + 13 - 4 * bounce, 53 + 3 * bounce, 8]], elbows: [p.elbows[0], [.9, -1, 0]], sleeves: [1, 1.5] }, flex);
      p.body[2] += .05 * bounce;
      p.hips[1] -= 2.5 * Math.abs(bounce);
      // Leans in for a proud look at it.
      const admire = ramp(t, B.kiss, B.kiss + .25) * (1 - ramp(t, B.kiss + .75, B.kiss + 1));
      p.head[1] += .55 * admire;
      p.head[2] -= .16 * admire;
    }
    const gone = 1 - ramp(t, B.back - .3, B.back - .02);
    stage.outing(t, p, B.out, B.out + .45, B.back, B.back + .5);
    stage.tilt({ squash: 1 + .07 * wobble(t, B.out, .6, 1.5) - .1 * hump(t, B.back + .45, B.back + .65) });

    cup.visible = t > B.drop && gone > 0;
    if (cup.visible) {
      stage.rig.hand(0, hand);
      const drop = line(t, B.drop, B.land) ** 2;
      // In both arms, the cup stands on the forearms in front of the chest.
      const s = Math.sin(view), c = Math.cos(view);
      const hug: V3 = [mark[0] + s * .39, .31 + (p.hips[1] + 13) * .01 + (1 - drop) * 4.2 + shake * .008, mark[2] + c * .39];
      const w = raised ? Math.min(1, up) : 0;
      cup.position.set(hug[0] + (hand.x - hug[0]) * w, hug[1] + (hand.y + .055 - hug[1]) * w, hug[2] + (hand.z - hug[2]) * w);
      cup.rotation.set(0, view + (1 - drop) * 5 + w * .25 * Math.sin((t - B.hoist) * 2.2), -.09 * w + .05 * bounce + .02 * shake, 'YXZ');
      const land = 1 - .22 * hump(t, B.land, B.land + .2);
      const grow = (1 + .06 * wobble(t, B.hoist + .2, .7, 2)) * gone;
      cup.scale.set(grow / Math.sqrt(land), grow * land, grow / Math.sqrt(land));
    }
    for (const [i, star] of stars.entries()) {
      const at = cup.position.clone().add(new Vector3([.2, -.24, .06][i], [.86, .62, .3][i], 0));
      glint(star, stage, at, eachGlint((t - B.hoist - .25 - i * .27) % .95, 0, .5) * (t > B.hoist + .25 + i * .27 && gone === 1 ? 1 : 0), [1.7, 1.25, .95][i]);
    }
    burst(confetti, t, B.hoist + .12, [mark[0], 1.1, mark[2]], 5.2, B.back + .35);
    thud(dust, t, B.land, mark, .85, .13);
  };
};
