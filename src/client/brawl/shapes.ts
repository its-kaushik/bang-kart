import { type BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry } from 'three';
import { box, plate, quarter, Sculpt, sides } from '../drivers/sculpt';
import { Batch } from '../geometry';

/** Original models for Delhi Traffic Police and Maaro Mujhe Maaro, in metres. Built on first use and shared by every copy. */
const cache = new Map<string, BufferGeometry>();
const lazy = (key: string, make: () => BufferGeometry) => () => {
  let g = cache.get(key);
  if (!g) cache.set(key, g = make());
  return g;
};
const YELLOW = 0xffd21c, INK = 0x1b1d2e, WHITE = 0xffffff, NAVY = 0x23408f, RED = 0xf03a28, AMBER = 0xff9a14, STEEL = 0xb8c2cf, DARK = 0x2a303c, PINK = 0xff4fa3;

/** Head of the clamp, mouth towards +Z: an officer with a peaked cap, a fine moustache and no patience. */
export const clampHead = lazy('clampHead', () => {
  const b = new Sculpt();
  // Hazard stripes round the drum.
  for (let i = 0; i < 6; i++) b.add(new CylinderGeometry(.33, .33, .085, 18).rotateX(quarter), i % 2 ? INK : YELLOW, 0, 0, -.3 + i * .085);
  b.add(new TorusGeometry(.33, .05, 6, 20), RED, 0, 0, .2);
  b.add(new CylinderGeometry(.1, .15, .2, 10).rotateX(quarter), STEEL, 0, 0, -.43);
  // Eyes that have seen your number plate.
  for (const s of sides) {
    b.oval(WHITE, .15 * s, .25, .16, .135, .15, .12);
    b.oval(INK, .13 * s, .25, .265, .06, .075, .035);
    b.add(box(.24, .055, .07, .02), INK, .15 * s, .4, .22, 0, 0, -.34 * s);
    // Moustache.
    b.oval(INK, .13 * s, .03, .28, .15, .06, .07, .22 * s);
    b.oval(INK, .28 * s, .1, .26, .075, .045, .05, .8 * s);
  }
  // Cap.
  b.add(new CylinderGeometry(.36, .28, .15, 18), NAVY, 0, .5, -.02);
  b.add(new CylinderGeometry(.29, .29, .08, 18), WHITE, 0, .41, -.02);
  b.add(box(.42, .045, .26, .02), INK, 0, .39, .24, 0, .2);
  b.oval(YELLOW, 0, .49, .29, .075, .075, .03);
  return b.build();
});
/** Upper jaw, hinged at the origin and reaching along +Z. Turned over it is the lower one. */
export const jaw = lazy('jaw', () => {
  const b = new Sculpt();
  // Three stripes along the arm, curved like a crab's claw.
  const arm: [number, number, number][] = [[.05, .16, -.2], [.14, .24, -.62], [.2, .2, -1.02], [.12, .13, -1.32]];
  arm.forEach(([y, h, a], i) => b.add(box(.42, h, .3, .04), i % 2 ? INK : YELLOW, 0, y, .14 + i * .235, 0, a * .16));
  b.add(box(.44, .3, .13, .03), RED, 0, -.03, .98);
  for (const x of [-.14, 0, .14]) b.add(new ConeGeometry(.065, .2, 5).rotateX(Math.PI), WHITE, x, -.03, .62);
  return b.build();
});
/** Dome of the beacon. The reflector inside turns with it. */
export const beacon = lazy('beacon', () => {
  const b = new Sculpt();
  b.add(new CylinderGeometry(.15, .17, .07, 14), DARK, 0, 0, 0);
  b.add(new CapsuleGeometry(.12, .1, 4, 12), AMBER, 0, .12, 0);
  b.add(box(.05, .2, .2, .02), 0xfff3b8, .09, .12, 0);
  return b.build();
});

/** Winch on a post, loaded with the clamp. */
export function mountedTow() {
  const b = new Batch();
  b.box(DARK, .5, .08, .8, 0, -.06, -.08);
  // Drum of cable.
  b.add(new CylinderGeometry(.21, .21, .4, 16).rotateZ(quarter), AMBER, 0, .16, -.34);
  for (const x of [-.13, -.045, .045, .13]) b.add(new TorusGeometry(.215, .035, 6, 18).rotateY(quarter), 0xffe27a, x, .16, -.34);
  for (const s of sides) b.add(new CylinderGeometry(.28, .28, .05, 16).rotateZ(quarter), NAVY, s * .23, .16, -.34);
  const at = (x: number, y: number, z: number, size: number, tip = 0) => new Matrix4().makeRotationX(tip).multiply(new Matrix4().makeScale(size, size, size)).setPosition(x, y, z);
  b.join(clampHead(), at(0, .2, .16, .74));
  b.join(jaw(), at(0, .25, .27, .56, -.3));
  b.join(jaw(), new Matrix4().makeRotationZ(Math.PI).multiply(at(0, -.15, .27, .56, -.3)));
  b.join(beacon(), at(0, .68, .12, .75));
  return b;
}

/** A puffer fish made of rubber, holding its breath. Mouth towards +Z. */
export function mountedMaaro() {
  const b = new Batch(), s = new Sculpt();
  s.oval(PINK, 0, .22, 0, .38, .34, .4);
  s.oval(0xffe9c9, 0, .12, .05, .34, .26, .38);
  // Short spikes all round.
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 7; i++) {
    const w = (i + ring * .5) / 7 * Math.PI * 2, tall = [.15, .75, 1.25][ring], [x, y, z] = [Math.sin(w) * Math.cos(tall), Math.sin(tall), Math.cos(w) * Math.cos(tall)];
    if (z > .62) continue;
    b.add(new ConeGeometry(.055, .17, 5).rotateX(quarter), YELLOW, x * .42, .22 + y * .38, z * .44, Math.atan2(x, z), -Math.asin(y));
  }
  for (const d of sides) {
    s.oval(WHITE, .17 * d, .36, .27, .125, .135, .1);
    s.oval(INK, .15 * d, .36, .355, .055, .065, .03);
    s.oval(0xff2d6f, .27 * d, .17, .28, .1, .08, .07);
    b.add(plate([[0, -.1], [.26 * d, -.2], [.3 * d, 0], [.24 * d, .2], [0, .09]], .05, .02), 0xff8a14, .34 * d, .2, -.08, 0, 0, .15 * d);
  }
  s.add(new TorusGeometry(.075, .042, 8, 14), RED, 0, .16, .43);
  b.add(plate([[-.02, 0], [-.3, .24], [-.22, 0], [-.3, -.24]], .06, .02).rotateY(-quarter), 0xff8a14, 0, .22, -.36);
  b.add(new CylinderGeometry(.24, .3, .1, 14), DARK, 0, -.13, 0);
  b.join(s.build(), new Matrix4());
  return b;
}

/** Plain ball for shells and cores. Its shader does the drawing. */
export const ball = lazy('ball', () => new SphereGeometry(1, 40, 28));
