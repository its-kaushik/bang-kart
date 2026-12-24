import { CylinderGeometry, SphereGeometry } from 'three';
import { box, plate } from '../drivers/sculpt';
import { Batch } from '../geometry';
import { axle, bar, design, panel, sides, tyre } from './model';
import { DARK, QUARTER, YELLOW } from './parts';

const olive = 0x83803b, edge = 0xacaa60, deep = 0x48482b, track = 0x353440;
function roller() {
  const w = new Batch();
  w.add(axle(.262,.319),tyre);
  w.add(axle(.214,.329),olive);
  w.add(axle(.153,.339),deep);
  w.add(axle(.083,.35,8),DARK);
  for (let i = 0; i < 5; i++) {
    const a = i*.4*Math.PI;
    w.add(axle(.018,.343,6),edge,0,.116*Math.cos(a),.116*Math.sin(a));
  }
  return w.build();
}

export const bunker = design(model => {
  const b = model.shell, belts = model.base;
  const wheel = roller();
  // One rigid batch for both belts, including their padded outer surfaces.
  for (const s of sides) {
    const x = s*.715;
    belts.add(box(.294,.594,1.582,.052),tyre,x,.324,0);
    for (const t of sides) {
      belts.add(axle(.293,.294),tyre,x,.324,t*.786);
      for (let i = -5; i <= 5; i++) belts.box(track,.354,.066,.131,x,.324+t*.292,i*.145);
      for (let i = 1; i < 7; i++) {
        const a = i*Math.PI/7;
        belts.box(track,.354,.066,.117,x,.324+.292*Math.cos(a),t*(.786+.292*Math.sin(a)),0,t*a);
      }
    }
    belts.add(box(.056,.245,.846,.023),olive,s*.875,.369,0);
    for (const z of [-.34,.34]) belts.add(axle(.03,.062,6),edge,s*.881,.371,z);
    b.add(box(.345,.134,1.663,.029),deep,s*.545,.676,-.078);
    b.add(plate([[-.994,.705],[-.816,.927],[-.358,.927],[-.205,.772],[.793,.772],
      [1.008,.557],[.846,.52],[.588,.649],[-.879,.649]],.24,.026),olive,s*.455,0,0,-QUARTER);
    for (const z of [-.75,-.605,-.46]) b.add(axle(.029,.065,6),edge,s*.591,.818,z);
    b.add(box(.269,.191,.28,.03),deep,s*.44,.664,.885);
    b.add(box(.179,.105,.04,.02),YELLOW,s*.44,.673,1.035);
    b.add(box(.131,.069,.021,.01),0xfff4c0,s*.44,.673,1.057);
    b.add(box(.223,.127,.064,.02),0xff3622,s*.43,.794,-.996);
    b.add(box(.148,.069,.032,.013),0xff8561,s*.43,.802,-1.024);
    const stack = s*.315;
    b.add(new CylinderGeometry(.081,.082,.43,14),track,stack,1.044,-.794,0,-.16);
    b.add(new CylinderGeometry(.058,.058,.014,14),0x101122,stack,1.258,-.829,0,-.16);
    for (const y of [1.017,1.122]) b.add(new SphereGeometry(.026,8,6),tyre,stack,y,-.877-(y-1.044)*.16);
    model.pair(wheel,.715,.324,s*.782,.262,false,false);
  }
  b.add(panel([-1,-.49,.49,.14,.61,.07],[.58,-.52,.52,.131,.624,.069],
    [1.088,-.41,.41,.163,.497,.04]),deep);
  b.add(panel([.29,-.35,.35,.438,.707,.04],[1.084,-.34,.34,.385,.539,.043]),olive);
  b.add(box(1.12,.215,.409,.04),olive,0,.781,-.79);
  b.add(box(.622,.283,.081,.03),olive,0,.378,-1.021);
  b.add(box(.811,.282,.073,.02),tyre,0,.309,1.096);
  for (const x of [-.28,-.04,.2]) {
    b.add(plate([[x-.11,.194],[x+.008,.194],[x+.126,.426],[x+.008,.426]],.016,0),YELLOW,0,0,1.137);
  }
  b.add(box(.584,.172,.034,.008),tyre,0,.793,-1.001);
  for (const s of sides) {
    for (const y of [.302,.45]) b.add(new SphereGeometry(.023,8,6),edge,s*.259,y,-1.065);
    for (const x of [0,.143]) b.add(plate([[s*x,.868],[s*(x+.125),.719],
      [s*(x+.04),.719],[s*x,.77]],.012,0),YELLOW,0,0,-1.023);
  }
  b.add(bar([.448,.856,-.697],[.605,1.633,-.808],.018),tyre);
  b.add(new SphereGeometry(.059,12,8),YELLOW,.605,1.633,-.808);
});
