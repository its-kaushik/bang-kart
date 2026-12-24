import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import { box, plate } from '../drivers/sculpt';
import { Batch } from '../geometry';
import { axle, bar, design, panel, sides, tyre } from './model';
import { DARK, QUARTER, STEEL } from './parts';

const yellow = 0xffb506, rubber = 0x30303c;
function offroad() {
  const w = new Batch();
  w.add(axle(.342,.375,24),rubber);
  w.add(axle(.29,.394,20),tyre);
  w.add(axle(.229,.408),yellow);
  w.add(axle(.17,.417),DARK);
  w.add(axle(.069,.425,8),0x636377);
  for (let i = 0; i < 14; i++) {
    const a = i*Math.PI/7;
    for (const s of sides) {
      const t = a+s*.04;
      w.box(i%2 ? 0x242430 : 0x393844,.214,.082,.12,s*.094,.345*Math.cos(t),.345*Math.sin(t),s*.21,t);
    }
  }
  return w.build();
}

export const ruckus = design(model => {
  const b = model.shell, base = model.base;
  const wheel = offroad();
  b.add(box(.86,.22,1.72,.06),tyre,0,.5,0);
  b.add(panel([.28,-.42,.42,.52,.75,.06],[.92,-.435,.435,.52,.77,.06],
    [1.037,-.38,.38,.5,.705,.045]),yellow);
  b.add(box(.39,.045,.17,.02),DARK,0,.759,.736);
  b.add(box(1.24,.26,.52,.065),yellow,0,.728,-.733);
  b.add(box(.93,.19,.12,.06),tyre,0,.606,1.027);
  for (const x of [-.321,-.107,.107,.321]) {
    for (const [r,z,color] of [[.112,1.071,DARK],[.089,1.115,yellow],[.068,1.14,0xfff5cf]]) {
      b.add(axle(r,.056).rotateY(QUARTER),color,x,.637,z);
    }
  }
  b.add(bar([-.31,1.45,-.685],[.31,1.45,-.685],.048),tyre);
  b.add(wheel.clone().scale(.685,.76,.76).rotateY(QUARTER).rotateX(-.29),rubber,0,.926,-.962);
  b.add(axle(.153,.03).rotateY(QUARTER),0x555364,0,.881,-1.103,0,-.29);
  b.add(axle(.11,.035).rotateY(QUARTER),tyre,0,.874,-1.121,0,-.29);
  b.add(axle(.05,.037,6).rotateY(QUARTER),STEEL,0,.87,-1.131,0,-.29);
  for (const s of sides) {
    b.add(bar([s*.466,.739,-.685],[s*.3,1.456,-.685],.049),tyre);
    b.add(bar([s*.328,1.33,-.685],[s*.5,.82,-.91],.036),DARK);
    b.add(box(.27,.161,.086,.03),DARK,s*.46,.736,-.998);
    b.add(box(.212,.113,.053,.02),0xff3921,s*.46,.741,-1.036);
    b.add(box(.31,.245,1.24,.04),yellow,s*.437,.608,0);
    b.add(plate([[-.295,.69],[-.12,.54],[.1,.54],[.1,.69]],.025,.008),tyre,s*.596,0,0,-QUARTER);
    for (const z of [-.694,.694]) {
      b.add(box(.165,.221,.57,.038),yellow,s*.397,.771,z);
      b.add(box(.34,.115,.722,.042),tyre,s*.574,.822,z);
      b.add(box(.37,.13,.696,.043),yellow,s*.533,.89,z);
      const spring = Array.from({length: 53},(_,i) => {
        const angle = i/52*7*Math.PI;
        return new Vector3(s*.377+.057*Math.cos(angle),.34+i/52*.28,z*1.27+.057*Math.sin(angle));
      });
      b.add(new TubeGeometry(new CatmullRomCurve3(spring),52,.024,6),0xff2923);
      b.add(bar([s*.377,.314,z*1.27],[s*.377,.63,z*1.27],.032),STEEL);
    }
    model.pair(wheel,.688,.388,s*.694,.388,s > 0);
    base.add(axle(.043,1.38),STEEL,0,.323,s*.694);
    base.add(box(.52,.176,.17,.037),STEEL,0,.31,s*.844);
    for (const x of [-.132,.132]) base.box(0x555568,.027,.118,.021,x,.31,s*.933,0,0,.28);
  }
});
