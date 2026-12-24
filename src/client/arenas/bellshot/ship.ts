import { Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry } from 'three';
import type { Graphics } from '../../cel';
import { BAY, deckHeight, PLAN } from '../../../shared/arenas/bellshot/layout';
import { emblem } from './art';
import { barrel, C, dice, Kit, PI, QUARTER, rocks, type V3 } from './kit';

const { deck: D, rail: R, mastX: MX } = BAY;
/** Centre line and outer face of the rail and hull. */
const RZ = D.halfZ + R.thickness / 2;
const OZ = D.halfZ + R.thickness;
const DECK_TONES = [0xa05b3d, 0xa8623e, 0x935038, 0xa25e3f, 0x98553b, 0xae6b45] as const;
const HULL_TONES = [0xa8322f, 0x9a2c2d, 0xb23a33, 0x8f2a2e, 0xa43530] as const;

export interface Ship {
  /** Swings from the top beam. */
  bell: Group;
  crab: Group;
  eyes: Mesh[];
  claws: Group[];
  flags: { mesh: Mesh; rest: Float32Array; reach: number; phase: number; sway: 'fly' | 'hang' }[];
}

/** Boards laid across the drive line, following the ramp. The top never rises above the driving surface. */
function deckBoards(k: Kit) {
  const r = dice(5);
  const wide = 1.12;
  const n = Math.round((2 * D.toe) / wide);
  const step = (2 * D.toe) / n;
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-D.toe + i * step, -D.toe + (i + 1) * step];
    const [y0, y1] = [deckHeight(x0), deckHeight(x1)];
    // Dark base showing through the joints.
    k.quad(C.timberDark, [x0, y0 - 0.035, D.halfZ], [x1, y1 - 0.035, D.halfZ], [x1, y1 - 0.035, -D.halfZ], [x0, y0 - 0.035, -D.halfZ]);
    let z = -D.halfZ;
    while (z < D.halfZ - 0.1) {
      let end = Math.min(D.halfZ, z + r.in(2.6, 6.4));
      if (D.halfZ - end < 1.6) end = D.halfZ;
      const [a, b] = [0.035, 0.965];
      const at = (t: number, zz: number): V3 => [x0 + step * t, y0 + (y1 - y0) * t - 0.004, zz];
      k.quad(r.pick(DECK_TONES), at(a, end - 0.03), at(b, end - 0.03), at(b, z + 0.03), at(a, z + 0.03));
      z = end;
    }
    if (i % 2) for (const s of [-1, 1]) {
      const x = (x0 + x1) / 2;
      k.add(new SphereGeometry(0.13, 8, 5), C.iron, [x, deckHeight(x) - 0.02, s * (D.halfZ - 0.42)], [0, 0, 0], [1, 0.45, 1]);
    }
  }
}

/** Yellow paint. It only marks the way up and the open lips. */
function deckPaint(k: Kit) {
  const y = (x: number) => deckHeight(x) + 0.018;
  for (const s of [-1, 1]) for (const lane of [-1, 1]) for (const at of [16.5, 18.6, 25.2, 27.3]) {
    // Two halves of an arrowhead pointing at the crest.
    const tip = s * at * PLAN;
    const zc = lane * D.halfZ * 0.44;
    for (const half of [-1, 1]) {
      const p = (along: number, out: number): V3 => {
        const x = tip + s * along;
        return [x, y(x), zc + half * out];
      };
      const [a, b, c, d] = [p(0, 0), p(1.15, 1.9), p(2.15, 1.9), p(1, 0)];
      if (s * half > 0) k.quad(C.yellow, a, b, c, d);
      else k.quad(C.yellow, d, c, b, a);
    }
  }
  // Hazard bands on both open lips.
  const teeth = 14;
  for (const s of [-1, 1]) for (let i = 0; i < teeth; i++) {
    const w = (2 * D.gap) / teeth;
    const x = -D.gap + i * w;
    const [zi, zo] = [s * (D.halfZ - 0.75), s * D.halfZ];
    const hex = i % 2 ? 0x2a2433 : C.yellow;
    const lean = 0.35;
    const q: V3[] = [[x, D.top + 0.018, zo], [x + w, D.top + 0.018, zo], [Math.min(D.gap, x + w + lean), D.top + 0.018, zi], [Math.min(D.gap, x + lean), D.top + 0.018, zi]];
    if (s > 0) k.quad(hex, q[0], q[1], q[2], q[3]);
    else k.quad(hex, q[3], q[2], q[1], q[0]);
  }
}

function railing(k: Kit) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const z = sz * RZ;
    // Kerb beam along the deck edge.
    const n = 20;
    for (let i = 0; i < n; i++) {
      const [a, b] = [D.gap + ((D.toe - D.gap) * i) / n, D.gap + ((D.toe - D.gap) * (i + 1)) / n];
      k.beam(i % 2 ? C.trim : 0xb57043, [sx * a, deckHeight(a) + 0.1, z], [sx * b, deckHeight(b) + 0.1, z], R.thickness * 0.98, 0.42);
    }
    const posts = 11;
    const at = (i: number): V3 => {
      const x = D.gap + 0.35 + ((D.toe - D.gap - 0.7) * i) / (posts - 1);
      return [sx * x, deckHeight(x), z];
    };
    for (let i = 0; i < posts; i++) {
      const [x, y] = at(i);
      k.box(C.timber, [0.66, 1.05, 0.66], [x, y + 0.72, z]);
      k.box(C.iron, [0.76, 0.42, 0.76], [x, y + 0.82, z]);
      k.box(0x9a5a3a, [0.72, 0.2, 0.72], [x, y + 1.3, z]);
      for (const s of [-1, 1]) k.box(0x98a3bd, [0.12, 0.12, 0.05], [x + s * 0.2, y + 0.82, z - sz * 0.39]);
      if (!i) continue;
      const p = at(i - 1);
      for (const h of [1.08, 0.55]) k.sag([p[0] + sx * 0.3, p[1] + h, z], [x - sx * 0.3, y + h, z], 0.16, h > 1 ? 0.13 : 0.08);
    }
  }
}

/** Lower edge of the opening. Flat over the lanes and curved down where no kart can reach. */
const arch = (x: number) => {
  const s = Math.max(0, (Math.abs(x) - D.flat * 0.56) / (D.flat * 0.44));
  return D.soffit - 0.12 - 2.9 * s ** 2.6;
};

function hull(k: Kit, holes: Kit) {
  const r = dice(11);
  const row = 0.52;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const face = (y: number) => sz * (OZ - 0.62 + 0.6 * Math.min(1, Math.max(0, y / D.top)) ** 0.7);
    const wall = (hex: number, a: number, b: number, y0: number, ya: number, yb: number, out = 0) => {
      const p = (x: number, y: number): V3 => [sx * x, y, face(y) + sz * out];
      const q = [p(a, y0), p(b, y0), p(b, yb), p(a, ya)];
      if (sx * sz > 0) k.quad(hex, q[0], q[1], q[2], q[3]);
      else k.quad(hex, q[1], q[0], q[3], q[2]);
    };
    for (let i = 0; i * row < D.top + 1.2; i++) {
      const y0 = i * row;
      const y1 = y0 + row - 0.045;
      // The rail beam covers the sloping cut at the top of every row.
      let x = D.flat;
      while (x < D.toe - 0.2 && deckHeight(x) > y0) {
        let end = Math.min(D.toe, x + r.in(2.2, 5));
        // Where the ramp cuts a row, short boards follow it instead of poking over the rail.
        if (deckHeight(end) < y0 + row) end = Math.min(end, x + 0.9);
        while (end > x + 0.1 && deckHeight(end) < y0) end -= 0.06;
        const lift = (v: number) => Math.min(y1, Math.max(y0, deckHeight(v)));
        wall(C.void, x, end, y0 - 0.03, Math.min(y0 + row, Math.max(y0, deckHeight(x))), Math.min(y0 + row, Math.max(y0, deckHeight(end))), -0.09);
        const patch = r.next();
        if (patch > 0.045) wall(i === 0 ? 0x6d3a34 : patch < 0.15 ? r.pick([0xb8713f, 0xa9643c]) : r.pick(HULL_TONES), x + 0.03, end - 0.03, y0, lift(x + 0.03), lift(end - 0.03), r.in(-0.02, 0.03));
        x = end;
      }
    }
    // Wales, ribs and mooring gear on the outside.
    for (const h of [0.34, 0.72]) {
      let last: V3 | null = null;
      for (let x = D.flat; x <= D.toe - 3; x += 2) {
        const y = deckHeight(x) * h;
        const p: V3 = [sx * x, y, face(y) + sz * 0.05];
        if (last && y > 0.4) k.beam(C.timber, last, p, 0.16, 0.26);
        last = p;
      }
    }
    for (const x of [D.flat + 0.5, D.flat + 7.4, D.flat + 14]) {
      const top = deckHeight(x);
      k.beam(C.timber, [sx * x, -0.1, face(0)], [sx * x, top, face(top) + sz * 0.03], 0.5, 0.36);
    }
    // Gun ports and a brass porthole.
    for (const x of [D.flat + 2.6, D.flat + 5.2]) {
      const y = 3.3;
      holes.box(C.void, [1.1, 0.95, 0.1], [sx * x, y, face(y) + sz * 0.03]);
      for (const [w, h, dx, dy] of [[1.5, 0.2, 0, 0.57], [1.5, 0.2, 0, -0.57], [0.2, 1.3, 0.65, 0], [0.2, 1.3, -0.65, 0]]) k.box(C.trim, [w, h, 0.18], [sx * x + dx, y + dy, face(y) + sz * 0.07]);
    }
    const px = D.flat + 10.4;
    k.add(new TorusGeometry(0.52, 0.15, 7, 16), C.goldDark, [sx * px, 1.7, face(1.7) + sz * 0.05]);
    holes.add(new CylinderGeometry(0.46, 0.46, 0.06, 14).rotateX(QUARTER), C.void, [sx * px, 1.7, face(1.7) + sz * 0.05]);

    // Raised bulwark at the broken end: a smooth sheer line that gives the wreck its ship outline.
    const [xa, xb, parts] = [D.flat - 4.4, D.flat + 6.2, 12];
    const high = (x: number) => {
      const t = (x - xa) / (xb - xa);
      return 0.75 + 1.95 * Math.sin(PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8;
    };
    const base = (x: number) => deckHeight(x) + 0.3;
    for (let i = 0; i < parts; i++) {
      const [x0, x1] = [xa + ((xb - xa) * i) / parts, xa + ((xb - xa) * (i + 1)) / parts];
      const lift = (x: number, h: number) => base(x) + Math.min(h, high(x));
      // Dark core, so no sky shows between the boards.
      for (const turn of [1, -1]) {
        const z = sz * (OZ - 0.17 + 0.05 * turn);
        const q: V3[] = [[sx * x0, base(x0), z], [sx * x1, base(x1), z], [sx * x1, lift(x1, 9), z], [sx * x0, lift(x0, 9), z]];
        if (sx * sz * turn > 0) k.quad(C.hullDark, q[0], q[1], q[2], q[3]);
        else k.quad(C.hullDark, q[1], q[0], q[3], q[2]);
      }
      for (let j = 0; j * 0.5 < 3; j++) {
        const [low, up] = [j * 0.5, j * 0.5 + 0.455];
        if (low >= Math.max(high(x0), high(x1))) break;
        const hex = HULL_TONES[(i * 2 + j * 3 + (sx > 0 ? 1 : 0)) % HULL_TONES.length];
        for (const [face2, z] of [[1, OZ - 0.04], [-1, OZ - 0.3]]) {
          const q: V3[] = [[sx * x0, lift(x0, low), sz * z], [sx * x1, lift(x1, low), sz * z], [sx * x1, lift(x1, up), sz * z], [sx * x0, lift(x0, up), sz * z]];
          if (sx * sz * face2 > 0) k.quad(hex, q[0], q[1], q[2], q[3]);
          else k.quad(hex, q[1], q[0], q[3], q[2]);
        }
      }
      k.beam(C.trim, [sx * x0, base(x0) + high(x0), sz * (OZ - 0.17)], [sx * x1, base(x1) + high(x1), sz * (OZ - 0.17)], 0.52, 0.24);
      if (!(i % 3)) k.box(C.timber, [0.34, high(x0) + 0.75, 0.46], [sx * x0, base(x0) + high(x0) / 2 + 0.2, sz * (OZ - 0.16)]);
    }
  }
}

/** The broken middle: curved ribs and a fascia over the Tide Cut, all clear of karts and the camera. */
function opening(k: Kit) {
  const n = 22;
  for (const sz of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [-D.flat + (2 * D.flat * i) / n, -D.flat + (2 * D.flat * (i + 1)) / n];
      const m = (a + b) / 2;
      const open = Math.abs(m) < D.gap;
      const z1 = sz * (open ? D.halfZ + 0.32 : OZ);
      const z0 = sz * (D.halfZ - 0.3);
      const top = open ? D.top - 0.02 : D.top + 0.12;
      const mid = Math.max(arch(m) + 0.5, D.soffit - 0.05);
      const lay = (hex: number, ya: number, yb: number, t0: number, t1: number, out: number) => {
        const z = z1 + sz * out;
        const q: V3[] = [[a, ya, z], [b, yb, z], [b, t1, z], [a, t0, z]];
        if (sz > 0) k.quad(hex, q[0], q[1], q[2], q[3]);
        else k.quad(hex, q[1], q[0], q[3], q[2]);
        // Underside of the beam.
        const u: V3[] = [[a, ya, z0], [b, yb, z0], [b, yb, z], [a, ya, z]];
        if (sz > 0) k.quad(C.timberDark, u[0], u[1], u[2], u[3]);
        else k.quad(C.timberDark, u[3], u[2], u[1], u[0]);
      };
      // Inner face, which closes the slit between the beam and the planks above it.
      const n4: V3[] = [[a, arch(a), z0], [b, arch(b), z0], [b, D.top - 0.1, z0], [a, D.top - 0.1, z0]];
      if (sz > 0) k.quad(C.timberDark, n4[1], n4[0], n4[3], n4[2]);
      else k.quad(C.timberDark, n4[0], n4[1], n4[2], n4[3]);
      lay(i % 2 ? 0x8a4f35 : 0x7e4731, arch(a), arch(b), mid, mid, 0);
      lay(i % 3 ? 0xa9643f : 0xb8713f, mid, mid, top, top, 0.1);
      if (open) k.quad(C.trim, ...(sz > 0
        ? [[a, D.top, D.halfZ - 0.02], [a, D.top, z1 + 0.1], [b, D.top, z1 + 0.1], [b, D.top, D.halfZ - 0.02]] as [V3, V3, V3, V3]
        : [[b, D.top, -D.halfZ + 0.02], [b, D.top, z1 - 0.1], [a, D.top, z1 - 0.1], [a, D.top, -D.halfZ + 0.02]] as [V3, V3, V3, V3]));
      if (!(i % 4)) k.box(C.timber, [0.55, 0.95, 0.3], [a + 0.3, D.top - 0.42, z1 + sz * 0.16]);
    }
  }
  // Ribs under the deck, seen from the water.
  for (const z of [-0.76, -0.38, 0, 0.38, 0.76].map((v) => v * D.halfZ)) for (let i = 0; i < n; i++) {
    const [a, b] = [-D.flat + (2 * D.flat * i) / n, -D.flat + (2 * D.flat * (i + 1)) / n];
    if (Math.abs(a + b) / 2 < D.flat * 0.5) continue;
    k.beam(C.timber, [a, arch(a) + 0.2, z], [b, arch(b) + 0.2, z], 0.5, 0.5);
  }
  k.box(0x5c3629, [2 * D.flat, 0.1, 2 * D.halfZ], [0, D.soffit + 0.02, 0]);
  for (let x = -D.flat + 1; x < D.flat; x += 1.9) k.box(C.timber, [0.3, 0.16, 2 * D.halfZ], [x, D.soffit - 0.06, 0]);
  // End walls of the underpass.
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) {
    k.box([0x7a4632, 0x6c3d2f, 0x854d35, 0x71422f][(i * 3 + j) % 4], [0.2, D.soffit / 10 - 0.04, (2 * D.halfZ) / 4 - 0.04], [s * (D.flat + 0.09), ((i + 0.5) * D.soffit) / 10, -D.halfZ + ((j + 0.5) * 2 * D.halfZ) / 4]);
  }
  for (const s of [-1, 1]) for (const z of [-1, 1]) k.beam(C.timber, [s * (D.flat + 0.25), -0.2, z * (OZ - 0.35)], [s * (D.flat + 0.05), D.top, z * (OZ - 0.25)], 0.85, 0.75);
}

function masts(k: Kit) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, z] = [sx * MX, sz * RZ];
    const big = sx < 0;
    const [r0, top] = big ? [0.52, 19] : [0.42, 16.4];
    k.pole(C.timber, [x, D.soffit - 0.3, z], [x, D.top + 5.4, z], r0, r0 * 0.94, 10);
    k.pole(0x8a5037, [x, D.top + 5.3, z], [x, top, z], r0 * 0.8, r0 * 0.42, 9);
    for (const y of [D.top + 1.5, D.top + 4.6]) k.coil([x, y, z], r0 * 1.02, 4, 0.12);
    // Lookout.
    const ly = D.top + (big ? 7.1 : 6.2);
    k.pole(C.timber, [x, ly - 0.75, z], [x, ly, z], r0, 1.45, 10);
    k.pole(C.trim, [x, ly, z], [x, ly + 0.18, z], 1.55, 1.55, 12);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * PI;
      k.box(C.timber, [0.14, 0.78, 0.14], [x + Math.cos(a) * 1.38, ly + 0.5, z + Math.sin(a) * 1.38], [0, -a, 0]);
    }
    k.add(new TorusGeometry(1.4, 0.1, 6, 16).rotateX(QUARTER), C.trim, [x, ly + 0.9, z]);
    k.add(new SphereGeometry(0.24, 8, 6), C.goldDark, [x, top + 0.1, z]);
    // Yard for the banner on the outer side.
    k.pole(C.trim, [x, D.top + 5.2, z - sz * 0.3], [x, D.top + 5.5, z + sz * 3.9], 0.13, 0.1, 7);
  }
  // Bell gantry: a bowed beam on the two western masts.
  const y0 = D.top + 8.6;
  const pts: V3[] = [[-MX, y0 - 0.2, -RZ], [-MX, y0 + 0.75, -RZ * 0.52], [-MX, y0 + 1.15, 0], [-MX, y0 + 0.75, RZ * 0.52], [-MX, y0 - 0.2, RZ]];
  for (let i = 0; i + 1 < pts.length; i++) k.beam(C.timber, pts[i], pts[i + 1], 0.85, 0.9);
  for (const s of [-1, 1]) {
    k.box(C.iron, [1.15, 1.3, 0.95], [-MX, y0 + 0.75, s * RZ * 0.52]);
    for (const h of [-0.32, 0.32]) for (const f of [-1, 1]) k.add(new SphereGeometry(0.13, 7, 5), 0xa7b1c8, [-MX + f * 0.6, y0 + 0.75 + h, s * RZ * 0.52]);
    k.beam(C.timber, [-MX, y0 - 3.1, s * (RZ - 0.2)], [-MX, y0 + 0.5, s * RZ * 0.55], 0.6, 0.62);
    const m: V3 = [-MX, y0 - 1.35, s * RZ * 0.79];
    k.add(new TorusGeometry(0.45, 0.13, 5, 10).rotateX(0.62 * s), C.rope, m);
    k.add(new TorusGeometry(0.45, 0.13, 5, 10).rotateX(0.62 * s), C.ropeDark, [m[0], m[1] - 0.16, m[2] + s * 0.11]);
  }
  // Rigging, well above the camera.
  for (const s of [-1, 1]) k.sag([-MX, 17.6, s * RZ], [MX, 15.4, s * RZ], 1.5, 0.05);
}

function dressing(k: Kit) {
  const r = dice(23);
  const face = OZ - 0.05;
  // Anchor hung on the south-west side, and its rope.
  for (const [sx, sz] of [[-1, 1], [1, -1]]) {
    const x = sx * (D.flat + 8.9);
    const z = sz * (face - 0.18);
    k.pole(C.iron, [x, 0.6, z], [x + 0.2, 3.1, z], 0.16, 0.13, 7);
    k.pole(C.iron, [x - 0.75, 2.6, z], [x + 1.1, 2.75, z], 0.12, 0.12, 6);
    k.add(new TorusGeometry(0.27, 0.09, 6, 12), C.iron, [x + 0.24, 3.38, z]);
    k.add(new TorusGeometry(1.05, 0.17, 6, 12, PI * 0.86).rotateZ(PI * 1.07), C.iron, [x, 1.55, z]);
    for (const s of [-1, 1]) k.add(new CylinderGeometry(0, 0.34, 0.66, 4), C.iron, [x + s * 1.06, 1.72, z], [0, 0, s * -0.35]);
    k.sag([x + 0.24, 3.55, z], [x + sx * -2.6, deckHeight(Math.abs(x) - 2.6) + 0.3, sz * (face + 0.05)], -0.25, 0.12);
  }
  // Fishing net draped over the opposite sides.
  for (const [sx, sz] of [[1, 1], [-1, -1]]) {
    const at = (u: number, v: number): V3 => {
      const x = D.flat + 7.6 + u * 4.8;
      const y = deckHeight(x) + 0.15 - v * (2.1 + 0.9 * Math.sin(u * PI));
      return [sx * x, y, sz * (face + 0.04)];
    };
    for (let i = 0; i <= 6; i++) for (let j = 0; j < 5; j++) {
      if (i < 6) k.rope([at(i / 6, j / 5), at((i + 1) / 6, (j + 1) / 5)], 0.045);
      if (i > 0) k.rope([at(i / 6, j / 5), at((i - 1) / 6, (j + 1) / 5)], 0.045);
    }
    k.rope([at(0, 1), at(0.25, 1), at(0.5, 1), at(0.75, 1), at(1, 1)], 0.09);
  }
  // Creepers hanging over the bulwark, moss at the waterline.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const x of [D.flat + 0.9, D.flat + 3.9, D.flat + 6.6]) {
      const n = Math.floor(r.in(4, 8));
      for (let i = 0; i < n; i++) {
        const y = deckHeight(x) + 0.5 - i * 0.36;
        for (const s of [-1, 1]) {
          const lx = sx * x + s * 0.2 + Math.sin(i * 1.7 + x) * 0.16;
          const z = sz * (face + 0.1);
          const p: V3[] = [[lx, y + 0.24, z], [lx + s * 0.32, y + 0.04, z + sz * 0.1], [lx + s * 0.05, y - 0.3, z + sz * 0.02]];
          const hex = (i + (s > 0 ? 1 : 0)) % 2 ? C.leaf : C.leafLight;
          k.tri(hex, p[0], p[1], p[2]).tri(hex, p[0], p[2], p[1]);
        }
      }
    }
    rocks(k, r, sx * (D.flat + 2.1), sz * (OZ - 0.55), 0.5, 3);
    rocks(k, r, sx * (D.flat + 12.6), sz * (OZ - 0.55), 0.42, 2);
  }
  barrel(k, D.flat + 3.6, 0, OZ - 0.45, 0.95);
}

const strips = (w: number, h: number, nx: number, ny: number, tail: number) => {
  const g = new PlaneGeometry(w, h, nx, ny).translate(w / 2, 0, 0);
  const p = g.getAttribute('position');
  // Swallowtail.
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) / w;
    const v = (2 * p.getY(i)) / h;
    p.setX(i, p.getX(i) - tail * Math.max(0, t - 0.55) * 2.2 * (1 - Math.abs(v)));
  }
  return g;
};

export function buildShip(root: Group, graphics: Graphics, painted: MeshStandardMaterial): Ship {
  const solid = (g: BufferGeometry, parent: Group = root, ink: boolean | null = null) => {
    const mesh = new Mesh(g, painted);
    mesh.castShadow = mesh.receiveShadow = true;
    if (ink !== null) graphics.outline(mesh, g, ink);
    parent.add(mesh);
    return mesh;
  };
  const top = new Kit();
  deckBoards(top);
  deckPaint(top);
  const boards = solid(top.build());
  boards.castShadow = false;
  const side = new Kit();
  const holes = new Kit();
  hull(side, holes);
  opening(side);
  solid(side.build());
  solid(holes.build());
  const bold = new Kit();
  railing(bold);
  masts(bold);
  solid(bold.build(), root, false);
  const bits = new Kit();
  dressing(bits);
  solid(bits.build(), root, false);

  // The ship's mark on both sides of the hull.
  const mark = new MeshStandardMaterial({ map: emblem(), transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const [sx, sz] of [[1, 1], [-1, -1], [-1, 1], [1, -1]]) {
    const m = new Mesh(new PlaneGeometry(2.7, 2.7), mark);
    m.position.set(sx * (D.flat + 3.9), 1.62, sz * (OZ + 0.035));
    m.rotation.set(sz * -0.1, sz > 0 ? 0 : PI, 0, 'YXZ');
    m.receiveShadow = true;
    if (sx * sz > 0) root.add(m);
  }

  // Bell.
  const bell = new Group();
  const bellY = D.top + 9.15;
  bell.position.set(-MX, bellY, 0);
  bell.scale.setScalar(1.28);
  const profile = [[0, 0], [0.55, -0.02], [0.92, -0.2], [1.08, -0.6], [1.2, -1.4], [1.42, -2.1], [1.84, -2.62], [1.98, -2.78], [1.98, -3.02], [1.8, -3.04], [1.5, -2.6], [0.9, -0.7]];
  const cast = new Kit();
  // Painted sheen: a few bright and dark upright bands stand in for reflections.
  const body = new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)).reverse(), 32).toNonIndexed();
  const spots = body.getAttribute('position');
  const tones = [C.gold, 0xffe06a, C.gold, C.gold, 0xdb9512, C.gold, C.gold, C.gold].map((h) => new Color(h));
  const tint = new Float32Array(spots.count * 3);
  for (let i = 0; i < spots.count; i += 3) {
    const [x, z] = [0, 1, 2].reduce(([a, b], n) => [a + spots.getX(i + n), b + spots.getZ(i + n)], [0, 0]);
    const tone = tones[Math.floor(((Math.atan2(z, x) / PI + 1) / 2) * 32 + 0.001) % tones.length];
    for (let n = 0; n < 3; n++) tone.toArray(tint, (i + n) * 3);
  }
  body.setAttribute('color', new Float32BufferAttribute(tint, 3));
  cast.add(body, null);
  for (const [y, r, t] of [[-0.72, 1.12, 0.07], [-2.02, 1.42, 0.08], [-2.72, 1.95, 0.12]]) cast.add(new TorusGeometry(r, t, 6, 24).rotateX(QUARTER), 0xffd34a, [0, y, 0]);
  cast.add(new TorusGeometry(0.42, 0.16, 7, 14), C.goldDark, [0, 0.28, 0], [0, QUARTER, 0]);
  const bellMesh = solid(cast.build(), bell, true);
  bellMesh.name = 'bell';
  const clapper = new Kit().pole(C.goldDark, [0, -0.6, 0], [0, -3, 0], 0.1, 0.12).add(new SphereGeometry(0.44, 12, 9), C.goldDark, [0, -3.05, 0]);
  solid(clapper.build(), bell, true);
  root.add(bell);

  // Crab.
  const crab = new Group();
  crab.position.set(-MX, bellY + 1.2, 0);
  crab.scale.setScalar(1.2);
  crab.rotation.y = -QUARTER;
  const shell = new Kit();
  shell.add(new SphereGeometry(0.72, 12, 9), 0xe23a2b, [0, 0.42, 0], [0, 0, 0], [1.22, 0.72, 0.9]);
  shell.add(new SphereGeometry(0.6, 10, 7), 0xf2703f, [0, 0.27, 0.14], [0, 0, 0], [1.15, 0.6, 0.92]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = -0.3 + i * 0.32;
      shell.pole(0xc92f2a, [s * 0.65, 0.34, z], [s * 1.2, 0.5, z * 1.4], 0.1, 0.08, 6).pole(0xc92f2a, [s * 1.2, 0.5, z * 1.4], [s * 1.42, -0.08, z * 1.6], 0.09, 0.04, 6);
    }
    shell.pole(0xe23a2b, [s * 0.27, 0.8, 0.3], [s * 0.3, 1.14, 0.36], 0.09, 0.08, 6);
  }
  solid(shell.build(), crab, true);
  const eyes: Mesh[] = [];
  const eye = new Kit().add(new SphereGeometry(0.27, 12, 9), 0xffffff).add(new SphereGeometry(0.13, 9, 7), 0x17171f, [0, 0.02, 0.18]).build();
  const claws: Group[] = [];
  const claw = new Kit();
  claw.pole(0xd23329, [0, 0, 0], [0.45, 0.5, 0.05], 0.13, 0.12, 7);
  claw.add(new SphereGeometry(0.36, 10, 8), 0xe94634, [0.62, 0.86, 0.05], [0, 0, -0.3], [0.85, 1.15, 0.7]);
  claw.add(new CylinderGeometry(0.02, 0.24, 0.62, 6), 0xe94634, [0.44, 1.35, 0.05], [0, 0, 0.25]).add(new CylinderGeometry(0.02, 0.17, 0.52, 6), 0xd23329, [0.86, 1.3, 0.05], [0, 0, -0.42]);
  const clawShape = claw.build();
  const mirror = clawShape.clone().scale(-1, 1, 1);
  // Mirroring turns the faces inside out, so swap two corners of each.
  for (const name of ['position', 'normal', 'color']) {
    const a = mirror.getAttribute(name);
    for (let i = 0; i < a.count; i += 3) for (let c = 0; c < 3; c++) {
      const v = a.getComponent(i + 1, c);
      a.setComponent(i + 1, c, a.getComponent(i + 2, c));
      a.setComponent(i + 2, c, v);
    }
  }
  for (const s of [-1, 1]) {
    const m = solid(eye, crab, true);
    m.position.set(s * 0.3, 1.36, 0.38);
    eyes.push(m);
    const g = new Group();
    g.position.set(s * 0.72, 0.55, 0.3);
    solid(s > 0 ? clawShape : mirror, g, true);
    crab.add(g);
    claws.push(g);
  }
  root.add(crab);

  // Flags fly downwind, to the east and a little north. Banners hang outside the lanes.
  const flags: Ship['flags'] = [];
  const cloth = new MeshStandardMaterial({ color: C.red, side: DoubleSide });
  const rag = new MeshStandardMaterial({ map: emblem('#ffeccb', '#c42a2c', '#7c1820'), side: DoubleSide });
  const fly = (g: BufferGeometry, m: MeshStandardMaterial, at: V3, yaw: number, reach: number, sway: 'fly' | 'hang') => {
    const mesh = new Mesh(g, m);
    mesh.position.set(...at);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    root.add(mesh);
    flags.push({ mesh, rest: Float32Array.from(g.getAttribute('position').array), reach, phase: flags.length * 1.9, sway });
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const big = sx < 0;
    fly(strips(big ? 4.4 : 3.1, big ? 1.5 : 1.05, 12, 3, 0.9), cloth, [sx * MX + 0.15, big ? 18.1 : 15.7, sz * RZ], sz > 0 ? -1.05 : 1.05, big ? 4.4 : 3.1, 'fly');
    const banner = new PlaneGeometry(3.2, 3.9, 6, 8).translate(0, -1.95, 0);
    const p = banner.getAttribute('position');
    const r = dice(3 + sz);
    // Torn lower edge.
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -3.6) p.setY(i, p.getY(i) + r.in(0, 1));
    fly(banner, rag, [sx * MX, D.top + 5.3, sz * (RZ + 2.15)], QUARTER, 3.9, 'hang');
  }
  return { bell, crab, eyes, claws, flags };
}
