import { box } from '../drivers/sculpt';
import { Batch } from '../geometry';
import { axle, bar, design, sides, tyre } from './model';
import { DARK, STEEL } from './parts';

const teal = 0x00c8b3, orange = 0xff6916, rail = 0xcad7e3;

export const checkout = design(model => {
  const b = model.shell, frame = model.base;
  const caster = new Batch()
    .add(axle(.207,.15), tyre)
    .add(axle(.182,.18), 0x393a4a)
    .add(axle(.127,.19), orange)
    .add(axle(.076,.20), 0x8a341c)
    .add(axle(.04,.21,6), STEEL).build();

  // Three courses, flared at the rim. All rails are part of the one shell mesh.
  b.add(box(.98,.06,1.53,.025), STEEL, 0,.435,.045);
  for (const s of sides) {
    for (const t of [0,.5,1]) {
      const x = .47+.09*t, y = .45+.46*t, z = .75+.15*t;
      const r = t === .5 ? .019 : .036;
      b.add(bar([-x,y,.045+s*z],[x,y,.045+s*z],r),rail);
      b.add(bar([s*x,y,.045-z],[s*x,y,.045+z],r),rail);
    }
    for (let i = -3; i <= 3; i++) {
      const z = i/3;
      b.add(bar([s*.47,.44,.045+.75*z],[s*.56,.92,.045+.9*z],Math.abs(i) === 3 ? .039 : .021), STEEL);
    }
    for (const i of [-.5,0,.5]) b.add(bar([.47*i,.45,.045+s*.75],[.56*i,.91,.045+s*.9],.022),STEEL);
    b.add(box(.19,.145,.165,.042),teal,s*.536,.9,.924);
    b.add(bar([s*.56,.9,-.855],[s*.56,1.19,-1.065],.041),rail);
    b.add(axle(.093,.19),teal,s*.56,1.19,-1.065);
    // A low rolling frame supports the basket and motor.
    frame.add(bar([s*.53,.21,-.84],[s*.53,.21,.84],.03),STEEL);
    frame.add(axle(.034,1.35),STEEL,0,.207,s*.84);
    for (const z of [-.84,.84]) {
      frame.add(bar([s*.535,.207,z],[s*.435,.455,z*.74],.048),rail);
      frame.add(axle(.06,.09),orange,s*.555,.207,z);
    }
    frame.add(box(.09,.19,.33,.025),orange,s*.35,.289,-.18);
    for (const z of [-.26,-.18,-.1]) frame.box(DARK,.02,.11,.033,s*.396,.29,z);
    model.pair(caster,.69,.207,s*.84,.207,s > 0);
  }
  b.add(axle(.061,1.1),teal,0,1.19,-1.065);
  frame.add(box(.63,.24,.82,.045),DARK,0,.292,-.37);
  frame.add(box(.43,.23,.22,.035),orange,0,.29,-.81);
  for (const x of [-.12,-.04,.04,.12]) frame.box(tyre,.036,.125,.02,x,.29,-.925);
});
