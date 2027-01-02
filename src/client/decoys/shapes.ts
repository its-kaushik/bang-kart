import { ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry } from 'three';
import { quarter, Sculpt } from '../drivers/sculpt';
import { Batch } from '../geometry';

/** Seen from behind by its driver: the same grinning mask three times over on one jester's stick. Original model, in metres. */
export function mountedDecoys() {
  const b = new Batch(), GOLD = 0xffc21c, INK = 0x14172e;
  b.add(new CylinderGeometry(.045, .055, .6, 10), 0xf2e2c4, 0, .1, 0);
  b.add(new TorusGeometry(.1, .04, 8, 18).rotateX(quarter), GOLD, 0, .34, 0);
  // Nothing tells which one is real: they are the same but for the colour of the cap.
  for (const [i, x, y, z, lean, cap] of [[0, -.4, .6, -.05, .3, 0x18b8d8], [1, .4, .6, -.05, -.3, 0x9a4be0], [2, 0, .76, .06, 0, 0xff4f8b]] as const) {
    const s = new Sculpt();
    s.oval(0xfff1d6, 0, 0, 0, .25, .29, .15);
    // Eyes and grin on both sides, for its driver and for whoever comes the other way.
    for (const f of [-1, 1]) {
      s.oval(INK, -.09, .05, f * .125, .04, .06, .035); s.oval(INK, .09, .05, f * .125, .04, .06, .035); s.oval(0xff2f4a, 0, -.02, f * .15, .045, .045, .035);
      s.oval(INK, 0, -.13, f * .115, .12, .055, .035); s.oval(0xffffff, 0, -.112, f * .13, .095, .022, .03);
    }
    b.join(s.build(), new Matrix4().makeRotationZ(lean).setPosition(x, y, z));
    for (const side of [-1, 1]) {
      const a = lean + side * -.55, r = .33;
      b.add(new ConeGeometry(.115, .32, 10), cap, x - Math.sin(a) * r, y + Math.cos(a) * r, z, 0, 0, a);
      b.add(new SphereGeometry(.055, 10, 8), GOLD, x - Math.sin(a) * (r + .18), y + Math.cos(a) * (r + .18), z);
    }
    if (i === 2) b.add(new CylinderGeometry(.04, .04, .3, 8), 0xf2e2c4, x, y - .34, z);
  }
  return b;
}
