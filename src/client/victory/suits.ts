import { CapsuleGeometry } from 'three';
import type { DriverId } from '../drivers';
import { Sculpt, box, cyan, disc, gold, ink, loft, plate, quarter, ring, sides, white } from '../drivers/sculpt';

/** The seated drivers have no legs and their arms are fused to the wheel, so each one gets a matching body here. */
interface Suit {
  coat: number; stripe: number; glove: number; collar: number; legs: number; shoe: number;
  /** Chin colour for Gigachad. */
  skin: number;
  /** Leg length, body width and limb thickness against the standard build. */
  leg?: number; wide?: number; limb?: number;
  /** Chest details, in the seated model's own centimetres. */
  trim?: (s: Sculpt) => void;
}

const bars = (s: Sculpt, color: number, x: number, lean = 0) => { for (const i of sides) s.add(box(4, 25, 2, 1), color, x * i, 84, -8.4, 0, 0, lean * i); };

export const SUITS: Record<DriverId, Suit> = {
  rookie: { coat: 0x31507d, stripe: 0xf6b820, glove: 0x252b34, collar: 0xf6b820, legs: 0x263f66, shoe: 0xfff1d6, skin: 0xfff1d6,
    trim: s => { s.add(box(42, 9, 31, 4), 0xf6b820, 0, 84, -24); } },
  'cyber-ninja': { coat: ink, stripe: 0x9130dc, glove: 0x42394e, collar: 0x9130dc, legs: 0x241f3a, shoe: 0x9130dc, skin: 0x42394e, leg: 1.12, wide: .92, limb: .92,
    trim: s => { s.oval(0x9130dc, 0, 99, -30, 25, 12, 13); bars(s, cyan, 7, -.16); } },
  astronaut: { coat: white, stripe: 0x2049b9, glove: 0x2049b9, collar: white, legs: 0xffe3bf, shoe: 0x2049b9, skin: 0xffe3bf, wide: 1.06, limb: 1.15,
    trim: s => { s.add(disc(7, 4).rotateX(quarter), 0x2049b9, 0, 89, -8); s.add(box(24, 9, 5, 2), 0xc9cede, 0, 75, -8); } },
  'skull-rider': { coat: 0x272234, stripe: 0xf62239, glove: ink, collar: ink, legs: 0x3a3450, shoe: 0xf62239, skin: 0xfff3df, leg: 1.06,
    trim: s => { for (const i of sides) s.add(plate([[i * 6, 0], [i * 21, 12], [i * 29, 13], [i * 15, -12]], 5), 0xf62239, 0, 98, -13); } },
  raccoon: { coat: 0xf02081, stripe: white, glove: 0x312735, collar: 0xb21058, legs: 0x4a3a55, shoe: white, skin: 0xffdcc0, leg: .94,
    trim: s => { s.oval(0xf02081, 0, 98, -31, 24, 10, 12); for (const i of sides) s.line(white, 1.4, [i * 6, 100, -7], [i * 6, 93, -7], [i * 8, 87, -7]); } },
  frog: { coat: gold, stripe: white, glove: 0x94be27, collar: gold, legs: 0x673d19, shoe: 0x94be27, skin: 0xffdfa0, leg: .86, wide: 1.1, limb: 1.05,
    trim: s => { for (const i of sides) s.add(box(4, 40, 3, 1), 0x673d19, 11 * i, 81, -8.6); } },
  shark: { coat: 0x2147d6, stripe: 0xc7f51d, glove: 0x2f4383, collar: 0x172f88, legs: 0x172f88, shoe: 0xc7f51d, skin: 0xfff3df, wide: 1.08, limb: 1.1,
    trim: s => { s.add(disc(21, 12, 29).scale(1, 1, .78), 0x244ac8, 0, 100, -22); s.add(ring(28, 2.6).scale(1, 1, .78), 0xc7f51d, 0, 106, -22); } },
  capybara: { coat: 0x00b8b8, stripe: white, glove: 0x925034, collar: 0x00b8b8, legs: 0x0a8f96, shoe: white, skin: 0x925034, leg: .84, wide: 1.14, limb: 1.12,
    trim: s => bars(s, white, 11, -.11) },
  'monitor-head': { coat: 0x127559, stripe: 0xffdcaf, glove: 0x332b3b, collar: 0x127559, legs: 0x332b3b, shoe: 0xffdcaf, skin: 0xffdcaf, limb: .92,
    trim: s => { for (const i of sides) s.add(plate([[0, 0], [i * 10, 13], [i * 20, 9], [i * 13, 7], [i * 15, 4]], 3), 0x075448, 0, 88, -8); } },
  goldfish: { coat: 0x245ad9, stripe: white, glove: 0x245ad9, collar: 0x245ad9, legs: 0x1a43a8, shoe: 0xff6b09, skin: 0xff6b09, leg: .92 },
  banana: { coat: 0x8f26cd, stripe: gold, glove: 0x34263b, collar: 0x8f26cd, legs: 0x34263b, shoe: gold, skin: 0xffce09, leg: 1.12, wide: .94, limb: .9,
    trim: s => { for (const i of sides) s.add(plate([[i * 6, -9], [i * 16, 7], [i * 28, 10], [i * 18, -10]], 5), gold, 0, 96, -14); } },
  alien: { coat: 0x322a55, stripe: cyan, glove: 0x9948d1, collar: 0x322a55, legs: 0x241e40, shoe: 0x9948d1, skin: 0xcd84f3, leg: 1.16, wide: .88, limb: .82,
    trim: s => { s.add(ring(22, 3).scale(1, 1, .8), cyan, 0, 103, -22); bars(s, cyan, 11, .35); } },
};

/** Segment lengths in centimetres. The limb shapes hang down -Y from their joint. */
export const LIMB = { arm: 16, leg: 17, hips: 37 } as const;

function limb(length: number, r: number, color: number, band?: number) {
  const s = new Sculpt().add(new CapsuleGeometry(r, length, 3, 10), color, 0, -length / 2, 0);
  if (band !== undefined) s.add(disc(r + 1.3, 4), band, 0, 2 - length, 0);
  return s.build();
}

export function bakeSuit(id: DriverId) {
  const d = SUITS[id], { wide = 1, limb: thick = 1 } = d;
  // Same shapes as the seated suit, minus the arms, moved so the origin is between the hips.
  const torso = new Sculpt()
    .add(disc(13, 9), d.collar, 0, 103, -21)
    .add(box(40 * wide, 44, 30, 11), d.coat, 0, 80, -24)
    .add(box(4, 33, 2, 1), d.stripe, 0, 81, -8.6)
    .add(disc(18, 8, 22).scale(1, 1, .79), d.collar, 0, 99, -22)
    .add(ring(21, 2).scale(1, 1, .79), d.stripe, 0, 103, -22)
    .add(box(35 * wide, 15, 27, 7), d.legs, 0, 58, -24)
    .add(box(37 * wide, 5, 29, 2), d.shoe, 0, 65, -24);
  for (const i of sides) torso.oval(d.coat, 19 * wide * i, 86, -23, 9, 9.5, 11);
  d.trim?.(torso);

  // Gigachad: a wedge of a chest on a small waist. Drawn bare so the muscles read.
  const buff = new Sculpt()
    .add(loft([[-3, 15, 12], [6, 15, 11.5], [16, 21, 14], [27, 33, 17], [36, 38, 17], [43, 28, 14], [51, 13, 11]], 20, .8), d.coat)
    .add(box(33, 14, 25, 6), d.legs, 0, 0, 0)
    .add(box(36, 5, 28, 2), d.shoe, 0, 8, 0);
  const shade = 0x10132c;
  for (const i of sides) {
    buff.oval(d.coat, 14.5 * i, 32, 11, 15, 10, 9.5, -.12 * i);
    buff.oval(d.coat, 37 * i, 37, 0, 13, 12.5, 13);
    buff.line(shade, .9, [2 * i, 24.5, 18], [12 * i, 21.6, 18.8], [25 * i, 25, 14.5]);
    for (const y of [12, 18]) buff.oval(d.coat, 5 * i, y, 12, 4.8, 3.2, 3.4);
    buff.line(shade, .6, [1 * i, 15, 15.2], [5 * i, 14.6, 15.4], [10 * i, 15.4, 13.6]);
  }
  buff.line(shade, .8, [0, 37, 18.6], [0, 30, 19.2], [0, 22, 16.4], [0, 11, 14]);
  buff.add(ring(15.5, 2.4).scale(1, 1, .85), d.stripe, 0, 51, 0);

  const hand = new Sculpt();
  hand.oval(d.glove, 0, -3, 0, 7.6, 8, 7.8);
  hand.oval(d.glove, 0, -2, 7, 3.2, 4.6, 3.6);
  const shoe = new Sculpt();
  shoe.oval(d.shoe, 0, 6, 3.4, 8.2, 6.6, 12.4);
  shoe.add(box(16, 3.6, 25, 1.7), d.shoe === white ? 0xc3b8b0 : white, 0, 1.8, 3.4);
  return {
    torso: torso.build().translate(0, -57, 24), buff: buff.build(),
    upper: limb(LIMB.arm, 7.4 * thick, d.coat), fore: limb(LIMB.arm, 6.8 * thick, d.coat, d.stripe),
    thigh: limb(LIMB.leg, 8 * thick, d.legs), shin: limb(LIMB.leg, 7.2 * thick, d.legs),
    hand: hand.build(), shoe: shoe.build(),
  };
}
