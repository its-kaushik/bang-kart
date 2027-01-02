import { CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry } from 'three';
import { quarter, Sculpt, sides } from '../drivers/sculpt';
import { Batch } from '../geometry';

/** Seen from behind by its driver: a hat, dark glasses and a turned-up collar, with nobody in them. Original model, in metres. */
export function mountedStealth() {
  const b = new Batch(), s = new Sculpt(), FELT = 0x2b3566, DARK = 0x1a2145, RED = 0xff2f4a, TEAL = 0x35e6ff, STEEL = 0xd9e4f2;
  // The collar stands open, and its lining glows where a neck should be.
  s.oval(0x3f4c86, 0, .02, 0, .36, .16, .26); s.oval(TEAL, 0, .1, 0, .24, .1, .17);
  b.join(s.build(), new Matrix4());
  for (const side of sides) {
    b.add(new CylinderGeometry(.05, .17, .34, 4), FELT, side * .27, .2, .02, 0, 0, -side * .32);
    b.add(new TorusGeometry(.12, .035, 8, 20), RED, side * .15, .52, .2);
    b.add(new CylinderGeometry(.105, .105, .03, 18).rotateX(quarter), DARK, side * .15, .52, .2);
    b.add(new CylinderGeometry(.018, .018, .26, 6).rotateX(quarter), STEEL, side * .28, .55, .08);
  }
  b.add(new CylinderGeometry(.018, .018, .08, 6).rotateZ(quarter), STEEL, 0, .54, .21);
  b.add(new CylinderGeometry(.5, .52, .05, 28), FELT, 0, .74, 0, 0, -.08);
  b.add(new CylinderGeometry(.27, .33, .3, 22), FELT, 0, .9, -.01, 0, -.08);
  b.add(new CylinderGeometry(.337, .34, .09, 22), RED, 0, .8, -.005, 0, -.08);
  b.add(new SphereGeometry(.27, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .34, 1), 0x35407a, 0, 1.05, -.02, 0, -.08);
  return b;
}
