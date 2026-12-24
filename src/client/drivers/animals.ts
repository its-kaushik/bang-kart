import { TorusGeometry } from 'three';
import { Model, box, disc, gold, ink, loft, marking, plate, quarter, ring, sides, white } from './sculpt';

export function frog() {
  const green = 0x94be27, olive = 0x77931a;
  const m = new Model(gold,white,green,gold);
  const { head: h, detail: d, suit } = m;
  const { solid, marks } = m.part(0,0,0);
  h.oval(green,0,-5,0, 32,23,26);
  h.oval(0xffdfa0,0,-13,12, 26,14,15);
  d.line(ink,.8,[-22,-12,20],[-12,-8,25.8],[0,-7,27],[12,-8,25.8],[22,-12,20]);
  h.add(new TorusGeometry(34,3.6,8,24,Math.PI),white,0,4,-3);
  h.add(new TorusGeometry(30,2,6,24,Math.PI),ink,0,4,-3);
  for (const s of sides) {
    h.oval(green,14*s,13,8, 14,14,14);
    h.oval(0xffcc2e,14*s,12,17, 10.7,10,7,0,s*.23);
    d.oval(ink,14*s,14,23, 4.7,5,1.7,0,s*.23);
    solid.oval(olive,14*s,19,17, 12,7.3,9,s*.1,s*.2);
    marks.add(box(22,1.6,3,.7),ink,14*s,14,24,s*.2,0,s*.11);
    d.oval(0x47521a,3*s,3,24.5, .9,1.6,1,s*.5);
    h.add(disc(15,9).rotateZ(quarter),ink,30*s,-1,0);
    h.add(disc(14.3,10).rotateZ(quarter),white,36*s,-1,0);
    h.add(disc(10,3).rotateZ(quarter),gold,42*s,-1,0);
    d.add(disc(6,1).rotateZ(quarter),ink,44*s,-1,0);
    suit.add(box(4,26,3,1),0x673d19,11*s,85,-9,0,-.1,-s*.16);
  }
  return m;
}

export function shark() {
  const blue = 0x5875c9, lime = 0xc7f51d;
  const m = new Model(0x2147d6,lime,0x2f4383,0x172f88);
  const { head: h, detail: d, suit } = m;
  suit.add(disc(21,12,29).scale(1,1,.78),0x244ac8,0,100,-22);
  suit.add(ring(28,2.6).scale(1,1,.78),lime,0,106,-22);
  // Long pointed nose, receding chin. The upper and lower sections meet
  // along one wide arc below the eyes.
  h.add(loft([[-4,32,33,6],[4,32,34,7],[13,27,27,3],[21,19,18],[25,9,10]]),blue);
  h.add(loft([[-27,9,11],[-22,19,19],[-13,27,27,3],[-4,32,33,6]]),white);
  // Blue wraps the back of the jaw, so from behind the head is one colour.
  h.add(loft([[-26.6,9.6,6,-6],[-22,19.6,10,-9.8],[-13,27.6,15,-10],[-4,32.1,18,-9.6]]),blue);
  // Flare the base across the crown so the fin reads end-on above the hoop.
  h.add(loft([[16,11,17,-5],[26,8,14,-8],[36,5,10,-14],[42,3,6,-20],
    [45,1,1,-28]],10,.8),0x465fb3);
  const jaw = (x: number, y: number) => {
    const t = Math.max(0,(-4-y)/9);
    return 7.3-3*t+(33-6*t)*Math.sqrt(Math.max(0,1-(x/(32-5*t))**2));
  };
  d.add(marking([[-25,-4],[-12,-7],[0,-8],[12,-7],[25,-4],[17,-12],[9,-16],
    [0,-18],[-9,-16],[-17,-12]],jaw),ink);
  for (const s of sides) {
    for (const [x,y,a,b,c,e] of [[0,-9,8,-8.6,5,-15],[9,-8.5,16,-7,13,-12],[17,-7,22,-5.8,18,-9]]) {
      d.add(marking([[x*s,y],[a*s,b],[c*s,e]],(u,v) => jaw(u,v)+.53),white);
    }
    h.oval(white,20*s,7,27, 8.7,6.7,4,s*.32,s*.72);
    d.oval(ink,19*s,7,31, 3.9,5.2,1.8,0,s*.65);
    h.oval(0x354a93,20*s,12,28, 12,3,5,s*.34,s*.69);
    for (const z of [-7,-1]) d.oval(0x223669,30*s,0,z, 1.4,8,1.3,0,0,-.35);
    suit.add(plate([[-5,6],[5,6],[1,1],[6,1],[-4,-7],[-1,-1],[-5,-1]],1,0),lime,28*s,87,-12,s*quarter);
  }
  for (const angle of [-.78,.78]) d.add(box(3.6,11,1.4,.6),0xffe0c4,0,3,41,0,.1,angle);
  return m;
}

export function capybara() {
  const fur = 0xd88746, brown = 0x925034, teal = 0x00b8b8;
  const m = new Model(teal, white, brown, teal);
  const { head: h, detail: d, suit } = m;
  h.add(loft([[-26,17,15],[-20,27,23],[-7,32,27],[9,31,25],[21,22,18],[25,12,10]],20,.84),fur);
  h.oval(brown,0,-6,23, 16,17,12);
  for (const s of sides) {
    h.oval(brown,23*s,19,-3, 9,9,6);
    d.oval(0x522b23,23*s,19,2, 5,5,2);
    d.oval(0x28171c,6*s,3,33, 3.6,1.7,1.3,s*.32,s*.24);
    d.line(ink,1.4,[15*s,9,22],[20*s,7,20.5],[25*s,6.8,17]);
    d.line(ink,.72,[0,-14,34],[5*s,-16,32.5],[10*s,-14,31]);
    for (const y of [-6,-10]) d.line(brown,.5,[17*s,y,24],[21*s,y-1,21.5],[24*s,y-3,19]);
    suit.add(disc(8.8,4).rotateX(quarter),white,20*s,86,-10,-s*.2);
    suit.add(box(3,27,2,.8),white,11*s,84,-9,0,-.13,-s*.11);
  }
  d.line(ink,.75,[0,0,34.6],[0,-7,35.5],[0,-14,34]);
  const { solid, marks } = m.part(0,24,0);
  solid.oval(0xff8809,0,31,0, 10,9,10);
  solid.line(0x496714,1.5,[0,38,0],[1,42,0],[3,44,0]);
  solid.oval(0x74bd13,9,41,0, 8,3.5,4,.17);
  marks.oval(white,-4,35,8, 2.6,1.3,.9,.5);
  return m;
}
