import { Model, box, cyan, disc, gold, ink, loft, marking, plate, quarter, ring, sides, white } from './sculpt';

export function cyberNinja() {
  const violet = 0x9130dc, edge = 0xd154ff, steel = 0x42394e;
  const m = new Model(ink, violet, steel, violet);
  const { head: h, detail: d, suit } = m;
  const { marks: glow } = m.part(0,0,0);
  suit.oval(violet,0,99,-30, 25,12,13);
  suit.add(ring(22,2).scale(1,1,.76),edge,0,105,-22);
  h.add(loft([[-27,8,11],[-20,22,22],[-6,31,27],[12,31,26],[24,23,21],[30,13,13]],10,.81),steel);
  // The visor folds down a central ridge. The X follows both facets.
  const visor = (x: number, y: number) => 31 - Math.abs(x)*.34 + y*.14;
  h.add(box(37,20,9,4),steel,0,-4,-24);
  for (const s of sides) {
    const panel = plate([[0,5],[28*s,13],[25*s,-9],[0,-24]],13,0);
    const p = panel.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i)-6.5+visor(p.getX(i),p.getY(i)));
    panel.computeVertexNormals();
    h.add(panel,0x0c1020);
    glow.add(marking([[0,0],[20*s,9],[5*s,-3],[17*s,-15],[0,-6]],(x,y) => visor(x,y)+.32),cyan);
    h.add(plate([[s*20,17],[s*24,8],[s*33,17],[s*38,39]],7,1),violet,0,0,-3);
    d.add(plate([[s*21,17],[s*36,36],[s*28,17]],1,.1),edge,0,0,1.8);
    h.add(plate([[s*27,-14],[s*37,5],[s*28,9]],9),violet,0,0,-4);
    suit.add(box(4,25,2,1),cyan,s*7,85,-8,0,-.12,-s*.16);
    for (const a of [-.76,.76]) suit.box(edge,3,12,2,28*s,88,-11,s*quarter,0,a);
  }
  d.add(plate([[-17,0],[0,-8],[17,0],[16,-5],[0,-14],[-16,-5]],1,.2),cyan,0,3,-28.8);
  return m;
}

export function astronaut() {
  const blue = 0x2049b9, shell = 0xffe3bf;
  const m = new Model(white,blue,blue,white);
  const { head: h, detail: d, suit } = m;
  h.oval(white,0,1,0, 31,30,29);
  h.add(ring(29,2.4).rotateX(quarter),blue,0,2,-4,0,-.12);
  h.add(box(55,44,27,13),shell,0,0,12);
  h.add(box(51,40,24,11),ink,0,0,16);
  h.add(box(48,37,23,11),gold,0,0,18);
  d.add(box(45,34,22,10),0x773504,0,0,19);
  d.oval(0x452007,0,1,29, 18,15,3);
  d.oval(0xffe685,-12,7,31, 3.4,8,1.2,-.52);
  d.oval(white,-11,10,32, 2.5,5,1,-.52);
  d.add(plate([[0,6],[1.4,1],[5,0],[1,-1],[0,-6],[-1,-1],[-5,0],[-1,1]],.4,0),gold,8,4,32.4);
  h.add(box(15,5,6,2),blue,0,-21,19);
  for (const s of sides) {
    h.add(disc(15,6).rotateZ(quarter),ink,s*28,0,0);
    h.add(disc(14,8).rotateZ(quarter),shell,s*31,0,0);
    h.add(disc(8,3).rotateZ(quarter),blue,s*36,0,0);
    suit.oval(blue,s*21,88,-11, 9,9,9);
  }
  const { solid, marks } = m.part(-26,5,-6);
  solid.line(shell,2.3,[-26,5,-6],[-29,21,-7],[-32,34,-7]);
  solid.oval(0xff2638,-32,35,-7, 5.6,5.6,5.6);
  marks.oval(white,-34,37,-3, 1.5,1.5,1.5);
  suit.add(disc(7,4).rotateX(quarter),blue,0,89,-7);
  return m;
}

export function skullRider() {
  const red = 0xf62239, bone = 0xffe4bd;
  const m = new Model(0x272234,red,ink,ink);
  const { head: h, detail: d, suit } = m;
  h.oval(ink,0,0,-2, 29,27,26);
  h.oval(bone,0,6,-1, 30,23,27);
  h.add(plate([[-26,10],[-17,18],[17,18],[26,10],[23,-7],[12,-12],[8,-25],
    [-8,-25],[-12,-12],[-23,-7]],12,2),white,0,0,18);
  for (const s of sides) {
    d.add(plate([[0,0],[s*23,12],[s*21,-4],[s*9,-9]],2,.6),0x11111c,0,0,27);
    d.add(plate([[s*6,0],[s*17,5],[s*15,0],[s*12,-3],[s*9,-3]],1,.1),0x3fff24,0,0,29);
    d.add(plate([[0,1],[s*4,9],[s*17,16],[s*23,13]],2,.6),bone,0,0,27);
    d.add(box(1.6,10,1.4,.5),ink,s*4,-20,26.1,0,0,-s*.09);
    suit.add(plate([[s*6,0],[s*21,12],[s*29,13],[s*15,-12]],5),red,0,98,-13);
    suit.add(disc(4,9,.35).rotateZ(-s*.94),white,s*28,92,-10);
  }
  // A short crest, swept towards the beacon and staggered down the nape.
  for (const [y,z,a,w] of [[30,13,.45,8],[33,-1,-.08,8],[27,-14,-.55,7],[15,-22,-1,8],[1,-27,-1.48,8]]) {
    h.add(loft([[-8,w*.55,4],[6,w,7],[9,w*.94,6,-1]],8,.48),red,0,y,z,0,a);
  }
  return m;
}
