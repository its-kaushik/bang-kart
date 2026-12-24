import { Vector3 } from 'three';
import { BEATS } from '../beats';
import { chance, hold, hump, line, pop, ramp } from '../ease';
import { blend, stand } from '../rig';
import { eachGlint, glint, thud, type Act } from './shared';

const B = BEATS['accidental-launch'];
/** Height of the kart above the ground, in metres. */
function height(t: number) {
  if (t < B.launch) return 0;
  if (t < B.gone + .2) return 11 * (t - B.launch) ** 2 + .35 * (t - B.launch);
  if (t < B.fall) return 30;
  if (t < B.land) return 9 * (1 - line(t, B.fall, B.land) ** 2);
  // Two bounces.
  const a = t - B.land;
  return Math.max(0, a < .34 ? 2.4 * a - 7.06 * a * a : a < .52 ? 1.27 * (a - .34) - 7.06 * (a - .34) ** 2 : 0);
}

/** Waving to the crowd, unaware that the celebration rockets are bolted to the kart. */
export const accidentalLaunch: Act = stage => {
  const { size, view, tail, car } = stage;
  const back = tail - .2;
  const rockets = ([1, -1] as const).map(s => {
    const body = stage.prop('rocket', car), wick = stage.prop('fuse', car), fire = stage.prop('flame', car), hiss = stage.prop('spark', car);
    return { x: s * .4, body, wick, fire, hiss };
  });
  const straps = [.42, .86].map(y => ({ y, model: stage.prop('strap', car) }));
  const smoke = stage.flock('puff', 90, [0xfffaf0, 0xf2eef0, 0xdcdce8, 0xffd9a8]);
  const dust = stage.flock('puff', 30, [0xf2eef0, 0xc9cbdc, 0xb0b8d2]);
  const embers = stage.flock('ember', 26, [0xffe45c, 0xffffff, 0xff9320], car);
  const twinkle = stage.prop('spark');
  const daze = Array.from({ length: 5 }, () => stage.prop('dizzy'));
  const wide = Math.max(46, size.half + 12);

  return t => {
    const y = height(t), high = t >= B.gone && t < B.fall;
    const shake = hold(t, B.shock, B.launch, B.launch, B.launch + .2);
    const flying = t > B.launch && t < B.land;
    const falling = t >= B.fall && t < B.land;
    const jitter = Math.sin(t * 90) * .018 * shake;
    const thump = hump(t, B.land, B.land + .16) + .4 * hump(t, B.land + .34, B.land + .46);
    // Noses down a little on the way up, spins once, comes back backwards and lands straight.
    const spin = flying && !falling ? ramp(t, B.launch + .15, B.gone + .1) * Math.PI * 2 : 0;
    stage.tilt({
      at: [jitter, y, -jitter], squash: 1 - .3 * thump + .1 * hump(t, B.launch - .15, B.launch + .35) - .12 * shake * (t < B.launch ? 1 : 0),
      turn: [falling ? .35 * (1 - line(t, B.fall, B.land)) : .14 * ramp(t, B.launch, B.launch + .3) * (flying ? 1 : 0), spin, falling ? .3 * Math.sin((t - B.fall) * 14) * (1 - line(t, B.fall, B.land)) : jitter],
    });

    const p = stand();
    p.at = stage.perch;
    p.yaw = view * .75;
    // Big two-handed wave.
    const wave = Math.sin(t * 13);
    blend(p, { hands: [[wide + 5 * wave, 58, 6], [wide - 5 * wave, 58, 6]], elbows: [[1, -.6, 0], [1, -.6, 0]], body: [-.05, 0, .07 * wave], head: [-.1, 0, -.07 * wave], hips: [2 * wave, -2, 0] }, ramp(t, B.out + .25, B.out + .45));
    // What is that noise?
    const look = ramp(t, B.look, B.look + .15);
    blend(p, { hands: [[30, 26, 8], [30, 22, 12]], body: [0, -.55, 0], head: [.12, -1.05, 0], hips: [0, 0, 0] }, look);
    // Oh.
    const shock = ramp(t, B.shock, B.shock + .07);
    blend(p, { hands: [[wide - 6, 38, 14], [wide - 6, 38, 14]], elbows: [[1, -.7, .1], [1, -.7, .1]], body: [-.1, 0, 0], head: [-.12, 0, 0], feet: [[17, 0, 4], [17, 0, 4]], hips: [0, 4 * hump(t, B.shock, B.shock + .2), 0] }, shock);
    p.squash += .16 * hump(t, B.shock, B.shock + .22);
    // Hanging on by nothing much.
    const air = ramp(t, B.launch, B.launch + .15), flail = Math.sin(t * 34), flap = Math.cos(t * 34);
    blend(p, {
      hands: falling ? [[wide - 4 + 7 * flail, 74 + 9 * flap, 0], [wide - 4 - 7 * flail, 74 - 9 * flap, 0]] : [[wide + 8 * flap, 22 + 26 * flail, 12], [wide + 8 * flail, 22 - 26 * flail, 12]],
      elbows: [[1, 0, 0], [1, 0, 0]], hips: falling ? [0, 20, 0] : [0, -9, 0], body: [falling ? .1 : .15, 0, .1 * flail], head: [falling ? .15 : -.35, .2 * flail, 0],
      feet: falling ? [[19, 25 + 6 * flail, 5], [19, 25 - 6 * flail, 5]] : [[18, 0, 5], [18, 0, 5]],
    }, air);
    // Upright again, more or less.
    const down = ramp(t, B.land, B.land + .06), a = t * 5.2;
    const calm = ramp(t, B.back - .55, B.back - .3);
    const woozy = 1 - calm;
    blend(p, {
      hands: [[29, 2, 8], [29, 2, 8]], elbows: [[1, -.3, -.6], [1, -.3, -.6]], hips: [5 * Math.sin(a) * woozy, -7 * woozy, 0], feet: [[14, 0, 0], [14, 0, 0]],
      body: [.09 * Math.cos(a) * woozy, 0, .16 * Math.sin(a) * woozy], head: [.17 * Math.cos(a + .6) * woozy, 0, .24 * Math.sin(a + .6) * woozy], squash: 1,
    }, down);
    p.squash -= .34 * thump;
    // Meant to do that.
    blend(p, { hands: [[24, 24, 34], p.hands[1]], elbows: [[1, -.8, 0], p.elbows[1]], head: [-.08, 0, .1] }, calm);
    // Rides with the kart: the act is posed on the ground, then moved by the same tilt.
    if (stage.rig.root.parent !== car) car.add(stage.rig.root);
    stage.outing(t, p, B.out, B.out + .35, B.back, B.back + .4, .3);

    const fitted = pop(t, .05, .35) * (1 - ramp(t, B.back - .15, B.back + .15));
    const lit = t >= B.shock + .12 && t < B.fall, spent = t >= B.fall;
    for (const { x, body, wick, fire, hiss } of rockets) {
      body.visible = fitted > .01;
      body.position.set(x, .12, back);
      body.scale.setScalar(Math.max(.01, fitted * .98));
      // Burnt rockets come home crooked.
      body.rotation.set(spent ? -.12 : 0, 0, spent ? -x * .7 : 0);
      const burnt = line(t, B.fuse, B.shock + .12);
      wick.visible = body.visible && burnt < 1;
      wick.position.set(x, .17, back - .06);
      wick.rotation.y = Math.PI;
      wick.scale.setScalar(Math.max(.01, fitted * (1.5 - burnt * 1.1)));
      hiss.visible = t > B.fuse && burnt < 1;
      hiss.position.set(x, .24 - burnt * .06, back - .38 + burnt * .26);
      hiss.rotation.set(0, view, t * 25);
      hiss.scale.setScalar(.9 + .35 * Math.sin(t * 70));
      fire.visible = lit && !high;
      fire.position.set(x, .16, back);
      const power = .4 + .9 * ramp(t, B.launch - .1, B.launch + .15);
      fire.scale.set(power * (1 + .12 * Math.sin(t * 80)), power * (1.3 + .25 * Math.sin(t * 63 + x)), power * (1 + .12 * Math.sin(t * 80)));
    }
    for (const { y: at, model } of straps) {
      model.visible = fitted > .01;
      model.position.set(0, at, back + .17);
      model.scale.setScalar(Math.max(.01, fitted * .92));
    }
    embers.each(i => {
      const age = (t * 3.2 + chance(i, 1)) % 1, x = (i % 2 ? 1 : -1) * .4;
      if (t < B.fuse || t > B.launch) return null;
      const angle = i * 2.4;
      return { at: [x + Math.cos(angle) * age * .3, .24 + age * .45 * chance(i, 2) - age * age * .3, back - .2 + Math.sin(angle) * age * .3], turn: [i, 0, 0], size: .02 * (1 - age) };
    });
    // A column that stays where it was made, then after landing a few sooty wisps from the empty tubes.
    smoke.each(i => {
      if (t < B.land) {
        const start = B.shock + .15 + (i / 90) * (B.gone - B.shock - .1), age = t - start;
        if (age < 0 || age > .95) return null;
        const h = height(start), x = (i % 2 ? 1 : -1) * .4, dir = i * 2.4, ground = h < .3 ? 1 : 0;
        const r = (ground ? 1.35 : .28) * (1 - Math.exp(-age * 4)) * (.5 + .7 * chance(i, 2));
        return { at: [x * (1 - .3 * age) + Math.cos(dir) * r, Math.max(.1, h - .35 + age * .25), back + Math.sin(dir) * r], turn: [i, i * 2, 0],
          size: (.17 + .13 * chance(i, 3)) * Math.min(1, age * 9) * (1 - ramp(age, .35, .95)) };
      }
      if (t < B.land + .1 || i > 21) return null;
      const age = ((t - B.land) * .9 + i / 22) % 1;
      return { at: [(i % 2 ? 1 : -1) * .75 + .06 * Math.sin(i + t * 3), 1.36 + age * .75, back - .14 + .05 * Math.cos(i)], size: .1 * Math.sin(age * Math.PI) * (1 - ramp(t, B.back - .5, B.back)) };
    });
    thud(dust, t, B.land, [0, 0, 0], 1.95, .24, .95);

    glint(twinkle, stage, stage.spot(.35, -1, 2.75), eachGlint(t, B.twinkle, .5), 2.6);
    const ringed = hold(t, B.dizzy, B.dizzy + .2, B.back - .6, B.back - .4);
    const top = stage.rig.neck.localToWorld(new Vector3(0, (size.top + stage.crown) / 200 + .06, 0));
    stage.root.worldToLocal(top);
    for (const [i, star] of daze.entries()) {
      const o = i * Math.PI * 2 / daze.length + t * 5, r = (size.half + 13) / 100;
      star.visible = ringed > .01;
      star.position.set(top.x + Math.cos(o) * r, top.y + .04 * Math.sin(o * 2), top.z + Math.sin(o) * r);
      star.rotation.set(0, view + Math.sin(t * 6 + i) * .5, t * 3 + i);
      star.scale.setScalar(Math.max(.01, ringed * 1.15));
    }
  };
};
