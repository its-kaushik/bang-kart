import { Model, box, cyan, disc, gold, ink, loft, marking, plate, quarter, ring, sides, white } from './sculpt';

export function monitorHead() {
  const beige = 0xffdcaf, green = 0x127559, mint = 0x52ffbe;
  const m = new Model(green,beige,0x332b3b,green);
  const { head: h, detail: d, suit } = m;
  const { marks: eyes } = m.part(0,6,25.8);
  // The back narrows to a recessed vent panel.
  h.add(loft([[-18,34,25],[-8,34,25],[9,26,19],[21,23,17]],16,.28).rotateX(-quarter),0xcf9d74,0,1,-4);
  h.add(box(70,54,20,6),beige,0,1,13);
  h.add(box(61,41,9,4),0x533b38,0,4,20);
  h.add(box(57,37,9,4),0x181421,0,4,21);
  d.add(plate([[-26,13],[-19,20],[-13,20],[-26,7]],.3,0),0x574454,0,0,25.7);
  for (const s of sides) {
    eyes.add(box(17,4,1,.5),mint,12*s,7,25.8);
    eyes.add(box(10,6,1,.5),mint,12*s,3,25.9);
    for (const y of [-4,2,8]) d.add(box(12,2.8,1,.3),ink,31*s,y,-3,s*1.95);
    suit.add(plate([[0,0],[s*10,13],[s*20,9],[s*13,7],[s*15,4]],3),0x075448,0,88,-7);
    suit.add(box(4,6,3,1),beige,27*s,88,-10,s*quarter);
  }
  for (const x of [4,13,22]) d.add(box(5,3,2,1),ink,x,-20,23);
  for (const y of [-2,3,8]) d.add(box(31,2.6,2,1),ink,0,y,-25);
  d.add(box(12,7,2,1),ink,0,-9,-25);
  d.add(box(9,4,2,1),cyan,0,-9,-26);
  return m;
}

export function banana() {
  const yellow = 0xffce09, purple = 0x8f26cd;
  const m = new Model(purple,gold,0x34263b,purple);
  const { head: h, detail: d, suit } = m;
  const { solid, marks } = m.part(0,4,22);
  h.add(loft([[-30,11,10],[-22,18,15,1],[-5,21,19,3],[11,20,18,2],
    [22,17,14,-3,2],[33,10,9,-11,6],[38,7,6,-15,8]],16,.85),yellow);
  h.add(loft([[34,7,7,-12,7],[43,5,5,-18,11],[46,7,6,-19,12]],10),0x89a309);
  for (const s of sides) {
    // Broad peeled ribbons curl away from the crown and turn down at the tips.
    h.add(plate([[s*12,11],[s*18,22],[s*26,27],[s*33,26],[s*39,20],[s*42,10],
      [s*41,3],[s*34,12],[s*28,15],[s*22,14],[s*16,8]],10,1.6),0xffdb59,0,0,-4);
    d.line(gold,1,[s*17,13,3],[s*26,19,3],[s*34,17,3],[s*40,7,3]);
    solid.oval(0xb030d3,s*11,3,21, 11,7.5,3,s*.13,s*.3);
    marks.oval(0x24142e,s*11,3,22, 9.6,6.3,3,s*.13,s*.3);
    marks.oval(0x704278,s*11-3,4,25, 1.3,4,.5,-.58,s*.3);
    d.oval(ink,s*10,13,18, 8,1.7,2,s*.4,s*.38);
    solid.add(box(3,3,23,1),purple,s*20,5,11,0,.2);
    suit.add(plate([[s*6,-9],[s*16,7],[s*28,10],[s*18,-10]],5),gold,0,96,-14);
    for (const z of [-10,-5]) suit.add(disc(8.9,2.6).rotateX(quarter),gold,s*20,86,z,-s*.18,-.12);
  }
  marks.add(box(7,3,3,1),purple,0,4,23);
  const smile = (x: number, y: number) => 22.6 + .35*(y+5) - .019*x*x;
  d.add(marking([[-11,-8],[0,-10],[7,-8],[13,-5],[9,-14],[2,-17],[-5,-15]],smile),ink);
  d.add(marking([[-7,-10],[0,-12],[7,-10],[11,-7],[7,-13],[2,-15],[-4,-14]],
    (x,y) => smile(x,y)+.35),white);
  return m;
}

export function alien() {
  const lilac = 0xcd84f3, suitColor = 0x322a55;
  const m = new Model(suitColor,cyan,0x9948d1,suitColor);
  const { head: h, detail: d, suit } = m;
  const { solid, marks } = m.part(0,24,0);
  h.add(loft([[-28,5,8,4],[-21,16,16,4],[-9,29,23,2],[4,34,27],[16,31,24],[26,21,17],[30,9,8]],24),lilac);
  suit.add(ring(22,3).scale(1,1,.8),cyan,0,103,-22);
  for (const s of sides) {
    solid.line(lilac,2.7,[s*10,24,0],[s*17,35,0],[s*25,38,0],[s*32,34,0]);
    solid.oval(cyan,s*33,33,0, 5.8,5.8,5.8);
    marks.oval(white,s*33-2,35,4, 2,2,2);
    h.oval(0x130e1f,s*16,4,21, 9.8,15.7,6.2,-s*.63,s*.49);
    d.oval(0x493254,s*18,1,25, 6,10,2,-s*.63,s*.49);
    d.oval(white,s*15,10,27, 2.7,5.5,1.3,-s*.69,s*.49);
    for (const [x,y,z] of [[17,-12,20],[23,-9,17]]) d.oval(cyan,s*x,y,z, 2.5,2.2,2,s*.3,s*.5);
    suit.add(box(4,25,2,1),cyan,11*s,85,-9,0,-.12,s*.35);
    suit.oval(0x9951cd,21*s,87,-11, 8.5,9,9);
  }
  d.line(ink,.87,[-4,-15,23],[0,-17,22.5],[4,-15,23]);
  return m;
}
