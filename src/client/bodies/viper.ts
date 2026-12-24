import { box, plate } from '../drivers/sculpt';
import { Batch } from '../geometry';
import { axle, design, panel, sides, tyre } from './model';
import { DARK, QUARTER, STEEL } from './parts';

const red = 0xe21832, shadow = 0x98132b;
function alloy() {
  const w = new Batch();
  w.add(axle(.275,.243,24),tyre);
  w.add(axle(.249,.274,24),0x302f3c);
  w.add(axle(.208,.285,24),STEEL);
  w.add(axle(.182,.29,24),tyre);
  for (let i = 0; i < 5; i++) {
    const a = i*.4*Math.PI;
    w.box(0x646577,.3,.135,.045,0,.105*Math.cos(a),.105*Math.sin(a),0,a+.23);
  }
  w.add(axle(.061,.308,10),DARK);
  return w.build();
}

export const viper = design(model => {
  const b = model.shell;
  const wheel = alloy();
  b.add(box(.99,.28,1.96,.08),tyre,0,.298,0);
  b.add(panel([.26,-.37,.37,.291,.69,.065],[.62,-.365,.365,.234,.607,.044],
    [1.155,-.22,.22,.209,.346,.04]),red);
  b.add(panel([.34,-.487,.487,.372,.595,.034],[.73,-.483,.483,.31,.557,.036],
    [1.085,-.399,.399,.27,.362,.025]),shadow);
  b.add(panel([.978,-.821,.821,.184,.424,.042],[1.124,-.681,.681,.169,.318,.041]),tyre);
  b.add(panel([.936,-.842,.842,.136,.21,.026],[1.17,-.693,.693,.143,.2,.027]),DARK);
  // Wrap the cockpit with an angled rear deck and a continuous tail lamp.
  b.add(panel([-1.087,-.756,.756,.332,.685,.078],[-.965,-.807,.807,.335,.72,.061],
    [-.874,-.8,.8,.546,.748,.051],[-.74,-.8,.8,.602,.764,.063],
    [-.524,-.69,.69,.582,.72,.054]),red);
  b.add(box(1.34,.18,.12,.06),tyre,0,.516,-1.061);
  b.add(box(1.235,.099,.064,.04),0xff3023,0,.536,-1.113);
  b.add(box(1.12,.036,.029,.012),0xff9948,0,.542,-1.14);
  b.add(box(.93,.305,.262,.056),DARK,0,.269,-.986);
  for (const s of sides) {
    model.pair(wheel,.674,.275,s*.65,.275,s > 0);
    // The low outer sills stop short of the turning circle.
    b.add(box(.44,.112,.698,.036),tyre,s*.604,.157,0);
    b.add(box(.334,.158,.815,.046),red,s*.53,.247,0);
    b.add(box(.236,.324,1.17,.075),shadow,s*.419,.449,-.034);
    b.add(plate([[-.343,.585],[-.153,.296],[.146,.296],[.21,.538]],.08,.012),tyre,s*.648,0,0,-QUARTER);
    for (const z of [-.134,-.058,.018]) b.box(0x4d4859,.019,.17,.023,s*.698,.432,z,0,-.33);
    b.add(plate([[-.98,.499],[-.854,.738],[-.59,.782],[-.27,.683],[.13,.597],
      [.48,.549],[.15,.53],[-.265,.599],[-.45,.599],[-.72,.613]],.339,.018),red,s*.54,0,0,-QUARTER);
    // Arched shoulders over the wheels.
    for (const z of [-.65,.65]) {
      b.add(plate([[-.393,.338],[-.35,.552],[-.21,.663],[.04,.696],[.24,.633],[.39,.473],
        [.373,.33],[.266,.517],[.135,.578],[-.126,.584],[-.249,.526]],.366,.018),red,s*.631,0,z,-QUARTER);
    }
    const facet = (pts: [number,number][], depth: number, color: number, z: number) =>
      b.add(plate(pts.map(([x,y]) => [s*(x-.5),y]),depth,.005),color,s*.5,0,z-.075,s*.147);
    facet([[.162,.294],[.358,.471],[.821,.577],[.825,.279],[.717,.179],[.643,.27]],.137,red,1.104);
    facet([[.205,.32],[.421,.45],[.79,.552],[.659,.328]],.032,tyre,1.194);
    facet([[.281,.343],[.474,.421],[.741,.511],[.62,.353]],.018,0x69ddff,1.217);
    facet([[.389,.364],[.689,.479],[.586,.379]],.012,0xe1ffff,1.233);
    b.add(box(.069,.145,.064,.011),0x4e4d5c,s*.315,.205,1.142,0,0,-s*.57);
    b.add(box(.176,.222,.19,.028),tyre,s*.585,.29,-1.021,0,0,s*.22);
    for (const [r,color,z] of [[.123,0xf4dac2,-1.124],[.069,tyre,-1.139]]) {
      b.add(plate([[-r,-r*.62],[r,-r*.62],[0,r*.9]],.041,.018),color,s*.175,.259,z);
    }
  }
});
