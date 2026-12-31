import { BoxGeometry, type BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, LatheGeometry, Matrix4, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { plate, quarter, Sculpt, sides } from '../drivers/sculpt';
import { Batch } from '../geometry';

/** Original models for Control Uday and the Airstrike, in metres. Built on first use and shared by every copy. */
const cache = new Map<string, BufferGeometry>();
const lazy = (key: string, make: () => BufferGeometry) => () => {
  let g = cache.get(key);
  if (!g) cache.set(key, g = make());
  return g;
};

const PINK = 0xff3fa4, CYAN = 0x19d3f3, YELLOW = 0xffd21c, CREAM = 0xfff6e3, DARK = 0x2a303c, STEEL = 0xb8c2cf, RED = 0xf03a28;

/** A fat, slightly drunk question mark, about 1.3 m tall, centred. */
function question(b: Sculpt, hook: number, dot: number) {
  b.line(hook, .135, [-.3, .3, 0], [-.24, .52, 0], [0, .62, 0], [.27, .5, 0], [.3, .25, 0], [.12, .04, 0], [.01, -.1, 0], [0, -.27, 0]);
  b.oval(hook, -.3, .3, 0, .145, .145, .145);
  b.oval(hook, 0, -.27, 0, .135, .135, .135);
  b.oval(dot, 0, -.57, 0, .16, .16, .16);
  // Printed highlights, towards the reader.
  b.oval(0xffffff, .17, .5, .115, .07, .03, .03, -.55);
  b.oval(0xffffff, -.05, -.52, .13, .045, .035, .03);
  return b;
}
export const mark = lazy('mark', () => question(new Sculpt(), YELLOW, PINK).build());

/** The hypnotist's gun: a spiral dish on a stubby barrel, with the question mark on top. */
export function mountedUday() {
  const b = new Batch(), s = new Sculpt();
  b.add(new CylinderGeometry(.15, .21, .5, 14).rotateX(quarter), 0x6a37d8, 0, .16, -.16);
  b.add(new SphereGeometry(.24, 16, 10), PINK, 0, .16, -.42);
  b.add(new TorusGeometry(.2, .045, 8, 20), YELLOW, 0, .16, .02);
  // Rings of the dish, wider towards the front and in turn pink and cream.
  for (let i = 0; i < 4; i++) b.add(new CylinderGeometry(.24 + i * .085, .17 + i * .085, .09, 22).rotateX(quarter), i % 2 ? PINK : CREAM, 0, .16, .13 + i * .085);
  b.add(new TorusGeometry(.5, .05, 8, 26), CYAN, 0, .16, .43);
  b.add(new CylinderGeometry(.44, .44, .02, 24).rotateX(quarter), 0x3b1a80, 0, .16, .42);
  // The spiral on its face.
  const turns: [number, number, number][] = Array.from({ length: 15 }, (_, i) => { const a = i * .85, r = .03 + i * .026; return [Math.cos(a) * r, .16 + Math.sin(a) * r, .45]; });
  s.line(YELLOW, .032, ...turns);
  b.join(s.build(), new Matrix4());
  b.join(mark(), new Matrix4().makeRotationZ(-.16).multiply(new Matrix4().makeScale(.52, .52, .52)).setPosition(0, .78, -.3));
  b.add(new CylinderGeometry(.03, .03, .2, 8), STEEL, 0, .42, -.3);
  return b;
}

/** Fat falling bomb, nose towards +Z, about 1.7 m long. */
function shell(b: Batch, tint = 0x3d4a66) {
  const profile = [[0, .86], [.13, .82], [.27, .66], [.36, .42], [.38, .12], [.33, -.22], [.2, -.55], [.12, -.68], [0, -.68]].map(([r, y]) => new Vector2(r, y));
  b.add(new LatheGeometry(profile.reverse(), 20).rotateX(quarter), tint, 0, 0, 0);
  // Red nose and two warning bands, a shade proud of the skin.
  b.add(new LatheGeometry([[.29, .64], [.15, .84], [0, .89]].map(([r, y]) => new Vector2(r, y)), 20).rotateX(quarter), RED, 0, 0, 0);
  b.add(new TorusGeometry(.37, .035, 6, 22), YELLOW, 0, 0, .3);
  b.add(new TorusGeometry(.355, .035, 6, 22), YELLOW, 0, 0, -.12);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    b.box(YELLOW, .05, .36, .42, Math.sin(a) * .27, Math.cos(a) * .27, -.62, 0, 0, -a);
  }
  b.add(new TorusGeometry(.4, .035, 6, 22), DARK, 0, 0, -.78);
}
export const strikeBomb = lazy('strikeBomb', () => {
  const b = new Batch();
  shell(b);
  // A grin and two angry eyes on each side. It has read the target's name.
  for (const s of sides) {
    b.add(new SphereGeometry(.105, 10, 8).scale(.45, 1, 1), 0xffffff, s * .325, .13, .4);
    b.add(new SphereGeometry(.05, 8, 6).scale(.5, 1, 1), 0x14172e, s * .37, .12, .44);
    b.box(0x14172e, .05, .045, .24, s * .34, .25, .4, 0, .42);
    b.box(0xffffff, .04, .085, .34, s * .345, -.08, .38);
    for (let i = 0; i < 3; i++) b.box(0x14172e, .05, .085, .02, s * .35, -.08, .28 + i * .1);
  }
  return b.build();
});

/** Toy fighter, nose towards +Z, about 9 m long and 7.6 m across. Meant to be read from below and from far above. */
export const jet = lazy('jet', () => {
  const b = new Batch(), skin = 0x5f7fb0, light = 0xdfe8f5, saffron = 0xff8a1c, green = 0x2f9e63;
  const profile = [[0, 4.7], [.16, 4.3], [.42, 3.3], [.62, 2], [.72, .4], [.7, -1.6], [.6, -3.2], [.5, -3.8], [0, -3.8]].map(([r, y]) => new Vector2(r, y));
  b.add(new LatheGeometry(profile.reverse(), 18).rotateX(quarter), skin, 0, 0, 0);
  b.add(new ConeGeometry(.34, 1.3, 14).rotateX(quarter), RED, 0, 0, 4.25);
  // Swept wings and tail. Plates are drawn as plans, then laid flat with their nose end towards +Z.
  for (const s of sides) {
    b.add(plate([[.4 * s, 1.5], [3.8 * s, -1.4], [3.8 * s, -2.3], [.4 * s, -1.7]], .12, .04).rotateX(quarter), skin, 0, -.1, 0);
    b.add(plate([[2.75 * s, -.5], [3.82 * s, -1.42], [3.82 * s, -2.32], [2.75 * s, -2.1]], .15, .04).rotateX(quarter), saffron, 0, -.1, 0);
    b.add(plate([[.3 * s, -2.5], [1.75 * s, -3.6], [1.75 * s, -4.1], [.3 * s, -3.7]], .1, .03).rotateX(quarter), light, 0, .05, 0);
    b.add(new CapsuleGeometry(.13, 1.2, 4, 10).rotateX(quarter), RED, 3.85 * s, -.1, -1.7);
    // Twin fins, leaning out.
    b.add(plate([[-2.3, 0], [-3.7, 1.35], [-4.15, 1.35], [-3.8, 0]], .09, .03).rotateY(-quarter), green, .42 * s, .4, 0, 0, 0, -.28 * s);
    b.add(new CylinderGeometry(.34, .4, .7, 14).rotateX(quarter), DARK, .36 * s, 0, -3.95);
    b.add(new CylinderGeometry(.25, .25, .05, 14).rotateX(quarter), 0xffa62b, .36 * s, 0, -4.31);
    b.add(new BoxGeometry(.44, .5, 1.5), DARK, .78 * s, -.05, .9);
    // Roundels on both faces of each wing.
    for (const y of [-.24, .04]) for (const [r, c, d] of [[.5, saffron, 0], [.34, 0xffffff, .012], [.17, green, .024]] as const) b.add(new CylinderGeometry(r, r, .02 + d * 2, 20), c, 1.9 * s, y, -.75);
  }
  b.add(new SphereGeometry(.44, 14, 10).scale(1, .9, 2.4), 0x18bfe8, 0, .5, 1.7);
  b.add(new BoxGeometry(.07, .12, 1.9), light, 0, .9, 1.5);
  return b.build();
});

/** Radio pack with a dish, a joystick button and a bomb on top. */
export function mountedStrike() {
  const b = new Batch();
  b.box(0x4d7a3c, .62, .4, .6, 0, .1, -.12);
  b.box(0x3b5f2e, .66, .08, .64, 0, .3, -.12).box(YELLOW, .64, .06, .05, 0, .02, .19);
  // Dish, tipped towards the sky ahead.
  b.add(new CylinderGeometry(.03, .04, .34, 8), STEEL, -.16, .47, .02);
  b.add(new LatheGeometry([[.02, 0], [.16, .03], [.29, .11], [.33, .2], [.27, .13], [.02, .04]].map(([r, y]) => new Vector2(r, y)), 20), CREAM, -.16, .62, .02, 0, .7);
  b.add(new SphereGeometry(.055, 10, 8), RED, -.16, .78, .15);
  b.add(new CylinderGeometry(.018, .018, .75, 6), STEEL, .26, .64, -.34, 0, 0, -.12);
  b.add(new SphereGeometry(.05, 8, 6), RED, .305, 1.02, -.34);
  const one = new Batch();
  shell(one);
  b.join(one.build(), new Matrix4().makeRotationX(-.12).multiply(new Matrix4().makeScale(.48, .48, .48)).setPosition(.15, .5, .06));
  return b;
}
