import { Color, Float32BufferAttribute, SphereGeometry } from 'three';
import { Model, box, disc, ink, loft, plate, ring, sides, white } from './sculpt';

export function raccoon() {
  const pink = 0xf02081, fur = 0x81717c, mask = 0x312735, cream = 0xffdcc0;
  const m = new Model(pink, white, mask, 0xb21058);
  const { head: h, detail: d, suit } = m;
  const { solid, marks } = m.part(22,12,0);
  suit.oval(pink, 0,98,-31, 24,10,12);
  h.oval(fur, 0,0,0, 32,26,24);
  for (const s of sides) {
    // Swept cheek fur and ears stand proud of the cap on both sides.
    h.add(plate([[s*14,7],[s*30,5],[s*40,4],[s*34,-3],[s*41,-5],[s*30,-13],[s*16,-17]],9,1.5),
      fur, 0,-2,3, s*.08);
    (s > 0 ? solid : h).add(plate([[s*13,16],[s*32,34],[s*34,22],[s*31,9]],8,1.5), fur, 0,0,0);
    (s > 0 ? marks : d).add(plate([[s*19,17],[s*31,30],[s*30,13]],1), mask, 0,0,6);
    h.oval(mask, s*14,0,17, 17,9.5,6, s*.32,s*.44);
    d.oval(white, s*12,-.5,23, 6.9,5.7,2, s*.35,s*.38);
    d.oval(ink, s*10,-.5,25, 3.7,4.4,1.1, 0,s*.35);
    d.oval(white, s*9,1,26, 1.1,1.1,.6);
    d.oval(mask, s*13,5,23, 12,3.2,3, s*.38,s*.39);
    d.oval(cream, s*15,8,21, 11,1.6,2, s*.34,s*.44);
    suit.line(white,1.4,[s*6,100,-4],[s*6,93,-5],[s*8,87,-5]);
  }
  h.oval(cream,0,-10,21, 17,9,7);
  d.oval(ink,0,-6,28, 4.5,2.8,2);
  d.line(ink,.85,[-2,-13,27.8],[5,-12,28],[12,-8,26]);
  d.add(plate([[6,-12],[11,-9],[9,-14]],1,.1),white,0,0,27);
  h.add(loft([[10,31,24],[17,30,23],[24,26,20],[30,17,14],[33,5,5]]),pink);
  h.oval(pink,0,34,0, 4,2,4);
  h.oval(pink,0,5,-19, 29,3.5,12,0,0,-.28);
  d.add(box(21,8,4,2),mask,0,14,22);
  d.add(box(20,4,3,1),pink,0,12,24);
  for (const x of [-6,0,6]) d.oval(ink,x,12,25.5, 1,1,.6);
  return m;
}

export function goldfish() {
  const blue = 0x245ad9, orange = 0xff6b09, fin = 0xffa012;
  const m = new Model(blue,white,blue);
  const { head: h, detail: d } = m;
  const { solid, marks } = m.part(0,-5,-15);
  // Just the far wall supplies the blue water behind the fish from any view.
  const bowl = new SphereGeometry(1,28,18,0,2*Math.PI,.72,1.67).scale(36,33,32);
  const colors = [];
  const tint = new Color();
  for (let i = 0; i < bowl.attributes.position.count; i++) {
    const y = bowl.attributes.position.getY(i);
    tint.setHex(y > 16 ? 0x9feaff : y > 10 ? 0x4ccfff : y > -12 ? 0x239fea : 0x166dd2);
    colors.push(tint.r, tint.g, tint.b);
  }
  bowl.setAttribute('color', new Float32BufferAttribute(colors, 3));
  m.water = bowl;
  h.add(ring(23.8,2).scale(1,1,.89),white,0,25,0);
  h.add(ring(23,1.2).scale(1,1,.89),0x67dfff,0,24,0);
  h.add(disc(23,6,26).scale(1,1,.88),white,0,-25,0);
  h.add(ring(23,1.6).scale(1,1,.88),blue,0,-28,0);
  h.oval(orange,0,-5,2, 18,16.5,20);
  h.oval(fin,0,10,0, 3.8,10,12,0,0,-.4);
  for (const s of sides) {
    h.oval(fin,s*17,-9,0, 7,4,8,s*.42);
    solid.oval(fin,s*10,-5,-20, 13,10,3,s*.52,s*.3);
    marks.line(orange,.9,[s*3,-5,-22],[s*11,-3,-23.5],[s*18,0,-21]);
    marks.line(orange,.8,[s*4,-6,-22],[s*11,-8,-23.5],[s*15,-10,-22]);
    h.oval(white,s*9,-3,19, 6.4,6.8,3,0,s*.43);
    d.oval(ink,s*7,-2,22, 3.6,4.7,1.8,0,s*.35);
    d.oval(white,s*6,0,23.7,1,1,.6);
    h.oval(orange,s*9,3,21, 8.3,2.6,3,s*.4,s*.42);
    d.oval(blue,s*13,-25,19, 2,2,1.4,0,s*.5);
    for (const [x,y,r] of [[24,8,3.4],[27,-2,1.9],[18,15,1.7]]) {
      d.oval(0x62eaff,x*s,y*s,0,r,r,r);
      d.oval(white,x*s-1,y*s+1,0,r*.75,r*.75,r*.75);
    }
    d.oval(white,-19*s,15,s*22, 2.4,7,1.3,-.46*s,-.6,.46*s);
  }
  h.oval(fin,0,-8,22, 3.8,4.4,2);
  d.oval(ink,0,-8,24, 2.1,2.7,.6);
  return m;
}
