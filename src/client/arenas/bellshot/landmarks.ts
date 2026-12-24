import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import type { Graphics } from '../../cel';
import { BAY, COVERS, type Cover } from '../../../shared/arenas/bellshot/layout';
import { chevrons, fishSign } from './art';
import { barrel, boulder, bush, C, cargo, dice, Kit, palm, PI, QUARTER, rocks, type V3 } from './kit';

type Dice = ReturnType<typeof dice>;

/** Boulders shoulder to shoulder just inside a cover's collision line. */
function foot(k: Kit, c: Cover, r: Dice, n: number, size: number, tones: readonly number[], keep = () => true) {
  for (let i = 0; i < n; i++) {
    if (!keep()) continue;
    const a = ((i + r.in(-0.2, 0.2)) / n) * 2 * PI;
    const s = size * r.in(0.8, 1.2);
    const [x, z] = [c.x + Math.cos(a) * (c.rx - s * 0.86), c.z + Math.sin(a) * (c.rz - s * 0.86)];
    k.add(boulder(i % 23), r.pick(tones), [x, -0.1, z], [0, r.in(0, 6), 0], [s, s * r.in(0.9, 1.3), s]);
  }
}

function lighthouse(k: Kit, c: Cover) {
  const r = dice(31);
  const stone = [C.basalt, 0x566182, 0x414a66];
  foot(k, c, r, 26, 2.1, stone);
  for (let i = 0; i < 15; i++) {
    const a = r.in(0, 2 * PI);
    const d = r.in(0.1, 0.62);
    const s = r.in(2.6, 3.9);
    k.add(boulder(i + 5), r.pick(stone), [c.x + Math.cos(a) * d * (c.rx - 2), 0.4, c.z + Math.sin(a) * d * (c.rz - 2)], [0, r.in(0, 6), 0], [s, s * r.in(1.15, 1.7), s]);
  }
  // Grass on the ledges.
  for (const [dx, dz, y] of [[-8.6, 1, 3.2], [7.2, 1.6, 3.9], [4.6, -3, 4.6], [-5, 3.4, 3.5], [9.4, -1.4, 2.5]]) {
    k.add(new SphereGeometry(1.7, 8, 5, 0, 2 * PI, 0, QUARTER), 0x5fb538, [c.x + dx, y, c.z + dz], [0, 0, 0], [1.2, 0.4, 0.95]);
    bush(k, c.x + dx, y + 0.4, c.z + dz, 1.1, r, dx > 5);
  }
  const x = c.x - 1;
  const base = 4.8;
  k.pole(0x9aa5bd, [x, base - 2, c.z], [x, base + 0.7, c.z], 3.5, 3.2, 14);
  const bands = 6;
  const tall = 15.5;
  const wide = (t: number) => 2.75 - 1.05 * t;
  for (let i = 0; i < bands; i++) {
    const [a, b] = [i / bands, (i + 1) / bands];
    k.pole(i % 2 ? C.red : 0xfaf5e8, [x, base + 0.7 + tall * a, c.z], [x, base + 0.7 + tall * b, c.z], wide(a), wide(b), 16);
  }
  const top = base + 0.7 + tall;
  for (const [i, a] of [0.4, 2.2, 3.9].entries()) {
    const y = base + 4 + i * 4.1;
    const d = wide((y - base) / tall) - 0.02;
    k.box(0x24304c, [0.6, 1, 0.2], [x + Math.sin(a) * d, y, c.z + Math.cos(a) * d], [0, a, 0]);
  }
  k.pole(C.ironDark, [x, top, c.z], [x, top + 0.35, c.z], 2.55, 2.55, 16);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * PI;
    k.box(0xfaf5e8, [0.12, 0.95, 0.12], [x + Math.cos(a) * 2.35, top + 0.8, c.z + Math.sin(a) * 2.35]);
  }
  k.add(new TorusGeometry(2.35, 0.09, 5, 18).rotateX(QUARTER), 0xfaf5e8, [x, top + 1.25, c.z]);
  k.pole(0xffe48a, [x, top + 0.3, c.z], [x, top + 2.5, c.z], 1.2, 1.2, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 2 * PI;
    k.box(C.ironDark, [0.14, 2.2, 0.14], [x + Math.cos(a) * 1.22, top + 1.4, c.z + Math.sin(a) * 1.22]);
  }
  k.pole(C.red, [x, top + 2.45, c.z], [x, top + 4, c.z], 1.75, 0.12, 14);
  k.add(new SphereGeometry(0.3, 8, 6), C.goldDark, [x, top + 4.1, c.z]);
  palm(k, [c.x + 8.6, 2.6, c.z + 0.6], 6.4, 1.3, 1.6, r);
}

function palmFort(k: Kit, c: Cover) {
  const r = dice(47);
  const green = [0x2f8e5c, 0x277c56, 0x389c62, 0x24704f];
  k.add(new CylinderGeometry(1, 1, 1, 26), 0xd2a263, [c.x, 1.5, c.z], [0, 0, 0], [c.rx - 0.8, 3, c.rz - 0.8]);
  const n = 58;
  const logs: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * PI;
    const [x, z] = [c.x + Math.cos(a) * (c.rx - 0.45), c.z + Math.sin(a) * (c.rz - 0.45)];
    // Higher at the two ends, like corner towers.
    const h = 3.7 + 1.5 * Math.abs(Math.cos(a)) ** 3 + r.in(0, 0.5);
    k.pole(r.pick(green), [x, -0.2, z], [x, h, z], 0.46, 0.43, 7).pole(0x8bd070, [x, h, z], [x, h + 0.75, z], 0.43, 0.03, 7);
    logs.push([x, 0, z]);
  }
  for (const y of [1.2, 3]) k.rope([...logs, logs[0]].map(([x, , z]): V3 => [c.x + (x - c.x) * 1.028, y, c.z + (z - c.z) * 1.05]), 0.13);
  // Watch hut under a thatched roof.
  const hx = c.x - 2.6;
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.pole(C.timber, [hx + a * 1.9, 2.5, c.z + b * 1.6], [hx + a * 1.7, 6.7, c.z + b * 1.4], 0.2, 0.17, 6);
  k.box(C.trim, [4.6, 0.24, 4], [hx, 4.4, c.z]);
  for (const s of [-1, 1]) k.box(0x2f8e5c, [4.4, 0.8, 0.16], [hx, 5.1, c.z + s * 1.85]);
  k.add(new CylinderGeometry(0.1, 3.5, 2.1, 9), 0xd8a24c, [hx, 7.6, c.z]).add(new CylinderGeometry(3, 3.65, 0.4, 9), 0xb97f35, [hx, 6.55, c.z]);
  palm(k, [c.x + 5.2, 2.6, c.z - 1.6], 12.2, 1.25, 4.2, r);
  palm(k, [c.x + 2.4, 2.6, c.z + 1.4], 9.8, 1.9, 3.2, r);
  // Two old cannons looking out over the lanes.
  for (const s of [-1, 1]) {
    k.pole(C.ironDark, [c.x + 6.2, 4.2, c.z + s * 3.5], [c.x + 6.2, 4.45, c.z + s * 6.3], 0.42, 0.33, 10);
    k.add(new TorusGeometry(0.35, 0.1, 6, 12), C.iron, [c.x + 6.2, 4.44, c.z + s * 6.2]);
  }
  for (const [dx, dz] of [[-9, 0.5], [9.5, 1.2], [0.6, -3.2]]) bush(k, c.x + dx, 2.9, c.z + dz, 1.5, r, dx < 0);
}

/** Drooping striped awning over a stall, facing +Z before turning. */
function awning(k: Kit, at: V3, yaw: number, w: number, d: number, a: number, b: number) {
  const n = 8;
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const p = (u: number, v: number): V3 => {
    const x = (u - 0.5) * w;
    const z = (v - 0.5) * d;
    const y = 0.95 * (1 - v) + 0.12 * Math.sin(v * PI);
    return [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c];
  };
  for (let i = 0; i < n; i++) {
    const hex = i % 2 ? b : a;
    const [u0, u1] = [i / n, (i + 1) / n];
    for (let j = 0; j < 3; j++) {
      const [v0, v1] = [j / 3, (j + 1) / 3];
      const q = [p(u0, v1), p(u1, v1), p(u1, v0), p(u0, v0)];
      k.quad(hex, q[0], q[1], q[2], q[3]).quad(hex, q[3], q[2], q[1], q[0]);
    }
    const [e0, e1] = [p(u0, 1), p(u1, 1)];
    const mid: V3 = [(e0[0] + e1[0]) / 2, e0[1] - 0.55, (e0[2] + e1[2]) / 2];
    k.tri(hex, e0, mid, e1).tri(hex, e1, mid, e0);
  }
}

function pier(k: Kit, c: Cover, y: number, tones: readonly number[], r: Dice) {
  const n = 13;
  const w = (2 * (c.rx - 0.35)) / n;
  for (let i = 0; i < n; i++) {
    const x = -c.rx + 0.35 + (i + 0.5) * w;
    const edge = Math.min(Math.abs(x) + w / 2, c.rx - 0.2);
    const half = (c.rz - 0.15) * Math.sqrt(Math.max(0.04, 1 - (edge / c.rx) ** 2));
    k.box(r.pick(tones), [w - 0.07, 0.3, 2 * half], [c.x + x, y, c.z]);
    for (const s of [-1, 1]) {
      k.pole(C.timber, [c.x + x, -0.3, c.z + s * (half - 0.3)], [c.x + x, y + (i % 3 ? 0.1 : 0.95), c.z + s * (half - 0.3)], 0.32, 0.29, 7);
      if (!(i % 3)) k.coil([c.x + x, y + 0.45, c.z + s * (half - 0.3)], 0.33, 2, 0.09);
    }
    k.box(C.timberDark, [w, y, 2 * half - 1], [c.x + x, y / 2 - 0.1, c.z]);
  }
}

function fishMarket(k: Kit, c: Cover) {
  const r = dice(59);
  pier(k, c, 1.15, [0xb87444, 0xa9673e, 0xc48150], r);
  const y = 1.3;
  // Low stalls along both faces, and an upper loft so the block hides a kart on the deck.
  for (const s of [-1, 1]) for (const [dx, a, b] of [[-7.4, C.coral, C.cream], [0, 0xf4ead2, C.coral], [7.4, C.coral, C.cream]] as const) {
    const z = c.z + s * (dx ? 2.7 : 3.9);
    awning(k, [c.x + dx, y + 2.5, z], s > 0 ? 0 : PI, 6, 3.3, a, b);
    for (const e of [-1, 1]) k.pole(C.trim, [c.x + dx + e * 2.7, y, z + s * 1.4], [c.x + dx + e * 2.7, y + 2.65, z + s * 1.4], 0.13, 0.11, 6);
    k.box(0x9b5c39, [5, 0.95, 1.1], [c.x + dx, y + 0.48, z + s * 0.3]);
    for (let i = 0; i < 4; i++) {
      const x = c.x + dx - 1.8 + i * 1.2;
      k.box(0x7a4632, [1, 0.3, 0.95], [x, y + 1.08, z + s * 0.3], [s * 0.2, 0, 0]);
      for (let j = 0; j < 3; j++) k.add(new SphereGeometry(0.24, 7, 5), r.pick([0x3fc0cc, 0xf08b6a, 0x8fd3e8, 0xe9eef5]), [x - 0.28 + j * 0.28, y + 1.32, z + s * 0.35], [0, r.in(-0.3, 0.3), 0], [0.55, 0.6, 1.5]);
    }
  }
  k.box(0xf2e4c5, [11, 4.6, 3.2], [c.x, y + 2.3, c.z]);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(i % 2 ? 0xe7d4ae : 0xf6ebd2, [1.18, 4.6, 0.08], [c.x - 4.85 + i * 1.21, y + 2.3, c.z + s * 1.64]);
  for (const s of [-1, 1]) k.box(C.coral, [12, 0.24, 2.6], [c.x, y + 5.1, c.z + s * 1.08], [s * 0.46, 0, 0]);
  k.box(0xb5452f, [12.2, 0.3, 0.4], [c.x, y + 5.72, c.z]);
  // Baskets stacked at the ends.
  const stack = (x: number, z: number, n: number) => {
    for (let i = 0; i < n; i++) {
      k.add(new CylinderGeometry(0.66, 0.5, 0.52, 10), i % 2 ? 0xe0b064 : 0xcf984d, [x, y + 0.28 + i * 0.5, z]);
      k.add(new TorusGeometry(0.65, 0.07, 5, 12).rotateX(QUARTER), 0xa9713a, [x, y + 0.54 + i * 0.5, z]);
    }
  };
  for (const [dx, dz, n] of [[-11.6, 0.4, 4], [-10.6, -1.5, 3], [11.6, -0.3, 4], [10.6, 1.6, 3], [-3.8, 5, 2], [3.8, -5, 2]]) stack(c.x + dx, c.z + dz, n);
  barrel(k, c.x + 10.4, y, c.z - 1.9);
  barrel(k, c.x - 10.2, y, c.z + 1.9);
}

function dryDock(k: Kit, c: Cover, skiff: Kit) {
  const r = dice(73);
  pier(k, c, 1.5, [0xa9673e, 0x9b5c39, 0xb87444], r);
  const y = 1.65;
  // Crane in ochre: lattice tower, cab and a long jib.
  const [tx, tz] = [c.x + 4.6, c.z];
  const leg = 1.45;
  const tall = 8.6;
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam(C.ochre, [tx + a * leg, y, tz + b * leg], [tx + a * 0.95, y + tall, tz + b * 0.95], 0.42);
  for (let i = 0; i < 4; i++) {
    const [h0, h1] = [y + 0.2 + i * 2.1, y + 2.2 + i * 2.1];
    const [w0, w1] = [leg - ((h0 - y) / tall) * 0.5, leg - ((h1 - y) / tall) * 0.5];
    for (const s of [-1, 1]) {
      k.beam(0xc67f22, [tx - w0, h0, tz + s * w0], [tx + w1, h1, tz + s * w1], 0.2);
      k.beam(0xc67f22, [tx + s * w0, h0, tz + w0], [tx + s * w1, h1, tz - w1], 0.2);
    }
  }
  k.box(C.ironDark, [3, 0.5, 3], [tx, y + tall + 0.2, tz]);
  k.box(C.ochre, [2.5, 2.1, 2.3], [tx + 0.6, y + tall + 1.5, tz]).box(0x9fe0ee, [1.1, 0.95, 2.36], [tx - 0.1, y + tall + 1.75, tz]).box(0xb5452f, [2.9, 0.26, 2.7], [tx + 0.6, y + tall + 2.65, tz]);
  k.box(C.ironDark, [1.7, 1.5, 2.2], [tx + 2.7, y + tall + 1.2, tz]);
  const [root, tip]: V3[] = [[tx - 0.8, y + tall + 1, tz], [c.x - 6.4, y + 14.1, tz]];
  for (const s of [-1, 1]) k.beam(C.ochre, [root[0], root[1], root[2] + s * 0.62], [tip[0], tip[1], tip[2] + s * 0.3], 0.34);
  k.beam(C.ochre, [root[0] + 0.6, root[1] + 1.7, tz], [tip[0], tip[1] + 0.3, tz], 0.34);
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const x = root[0] + (tip[0] - root[0]) * t;
    const h = root[1] + (tip[1] - root[1]) * t;
    k.beam(0xc67f22, [x, h, tz - 0.5], [x - 0.5, h + 1.3 * (1 - t) + 0.45, tz], 0.15).beam(0xc67f22, [x, h, tz + 0.5], [x - 0.5, h + 1.3 * (1 - t) + 0.45, tz], 0.15);
  }
  k.pole(C.ironDark, [tip[0] + 0.3, tip[1], tz], [tip[0] + 0.3, y + 8, tz], 0.07, 0.07, 5);
  k.add(new TorusGeometry(0.36, 0.13, 6, 12, PI * 1.45), C.iron, [tip[0] + 0.3, y + 7.6, tz]);
  // The little blue boat in its slings.
  const [sx, sy] = [tip[0] + 0.3, y + 3.6];
  const n = 10;
  const rib = (t: number, side: number, h: number): V3 => {
    const w = 1.15 * Math.sin(PI * (0.08 + 0.84 * t)) ** 0.6 * (0.42 + 0.58 * h);
    return [sx - 3.4 + 6.8 * t, sy + h * 1.35 + 0.5 * (2 * t - 1) ** 2 * h, tz + side * w];
  };
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
    const [t0, t1, h0, h1] = [i / n, (i + 1) / n, j / 3, (j + 1) / 3];
    const q = [rib(t0, s, h0), rib(t1, s, h0), rib(t1, s, h1), rib(t0, s, h1)];
    const hex = j === 2 ? C.cream : j ? 0x2f7fd0 : 0x2569b4;
    if (s > 0) skiff.quad(hex, q[0], q[1], q[2], q[3]).quad(0xa9673e, q[3], q[2], q[1], q[0]);
    else skiff.quad(hex, q[1], q[0], q[3], q[2]).quad(0xa9673e, q[2], q[3], q[0], q[1]);
  }
  skiff.box(0x2569b4, [6, 0.2, 0.9], [sx, sy, tz]);
  for (const dx of [-1.3, 1.3]) skiff.box(0xc48150, [0.5, 0.12, 2.1], [sx + dx, sy + 0.95, tz]);
  for (const e of [-1, 1]) for (const s of [-1, 1]) k.pole(C.ropeDark, [sx, y + 7.4, tz], [sx + e * 2, sy + 1.4, tz + s * 1.05], 0.05, 0.05, 5);
  // Cradle and boat shed.
  for (const e of [-1, 1]) {
    k.beam(C.timber, [sx + e * 1.7, y, tz - 1.6], [sx + e * 1.7, y + 2, tz - 0.8], 0.32).beam(C.timber, [sx + e * 1.7, y, tz + 1.6], [sx + e * 1.7, y + 2, tz + 0.8], 0.32);
    k.beam(C.timber, [sx + e * 1.7, y + 0.8, tz - 1.4], [sx + e * 1.7, y + 0.8, tz + 1.4], 0.3);
  }
  const hx = c.x + 9.4;
  k.box(0xf2e9d8, [3.6, 3.6, 4.6], [hx, y + 1.8, tz]);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(i % 2 ? 0xdcd0ba : 0xfaf3e4, [0.7, 3.6, 0.1], [hx - 1.44 + i * 0.72, y + 1.8, tz + s * 2.33]);
  for (const s of [-1, 1]) k.box(0xcf3a30, [4.2, 0.22, 3], [hx, y + 4.35, tz + s * 1.28], [s * 0.52, 0, 0]);
  k.box(0x2c3a5c, [0.12, 2.3, 1.5], [hx - 1.82, y + 1.15, tz]);
  for (const [dx, dz, s, w] of [[0.6, 4.4, 1.2, 0.2], [1.9, 4.9, 0.9, 0.7], [0.9, -4.7, 1.3, 0.4], [-1.4, 4.9, 1, 0.1], [-1.8, -4.8, 1.1, 0.5]]) cargo(k, c.x + dx, y, c.z + dz, s, w);
  barrel(k, c.x + 7.6, y, c.z + 3.6);
  barrel(k, c.x + 7, y, c.z - 3.7);
  barrel(k, c.x - 9.6, y, c.z + 2.4, 1, 0.6);
}

/** What keeps karts on the island: boulders, dock posts and rope floats, all standing on the collision ring. */
function edge(k: Kit, boards: V3[]) {
  const r = dice(83);
  const n = 155;
  const at = (i: number, out = 0.55): V3 => {
    const a = (i / n) * 2 * PI;
    return [Math.cos(a) * (BAY.rx + out), 0, Math.sin(a) * (BAY.rz + out)];
  };
  const channel = (i: number) => Math.abs(at(i)[0]) < BAY.tide.halfX + 2.4;
  for (let i = 0; i < n; i++) {
    const [x, , z] = at(i);
    const a = (i / n) * 2 * PI;
    const part = Math.floor(i / 5) % 4;
    if (channel(i)) {
      // Floats strung across the mouths of the channel.
      k.add(new SphereGeometry(0.62, 12, 8), i % 2 ? C.cream : C.red, [x, 0.38, z]).add(new TorusGeometry(0.6, 0.1, 5, 14).rotateX(QUARTER), i % 2 ? C.red : C.cream, [x, 0.38, z]);
      const [mx, , mz] = at(i + 0.5);
      k.add(new SphereGeometry(0.34, 8, 6), C.ochre, [mx, 0.32, mz]);
      k.sag([x, 0.55, z], at(i + 1).map((v, j) => (j === 1 ? 0.55 : v)) as V3, 0.12, 0.09);
    } else if (part === 0) {
      const s = r.in(0.95, 1.4);
      const [bx, , bz] = at(i, 0.15 + s * 0.86);
      k.add(boulder(i % 29), r.pick([C.rock, C.rockDark, 0x8f99b0]), [bx, -0.1, bz], [0, r.in(0, 6), 0], [s, s * r.in(0.95, 1.35), s]);
      const [gx, , gz] = at(i + 0.5, 0.75);
      k.add(boulder(i % 13), C.rockDark, [gx, -0.1, gz], [0, i, 0], 0.72);
    } else {
      const h = part === 2 ? r.in(1.25, 1.8) : 1.35;
      k.pole(C.timber, [x, -0.6, z], [x, h, z], 0.34, 0.31, 8).pole(0xb87444, [x, h, z], [x, h + 0.1, z], 0.35, 0.33, 8);
      k.coil([x, 0.75, z], 0.33, 2, 0.09);
      const next = Math.floor((i + 1) / 5) % 4;
      if (next !== 0 && !channel(i + 1)) {
        const q = at(i + 1);
        for (const y of [0.92, 0.45]) k.sag([x, y, z], [q[0], y, q[2]], 0.17, 0.1);
        // Arrow boards at the two ends, where the lap turns tightest.
        if (part === 1 && i % 5 === 2 && Math.abs(x) > BAY.rx * 0.5) boards.push([(x + q[0]) / 2, a + PI / n, (z + q[2]) / 2]);
      } else k.sag([x, 0.92, z], at(i + 1, 0.9).map((v, j) => (j === 1 ? 0.7 : v)) as V3, 0.12, 0.1);
    }
  }
}

/** Trees, flowers and driftwood on the outer beach. */
function gardens(k: Kit) {
  const r = dice(97);
  for (let i = 0; i < 84; i++) {
    const a = ((i + r.in(-0.3, 0.3)) / 84) * 2 * PI;
    const out = r.in(2.6, 5.4);
    const [x, z] = [Math.cos(a) * (BAY.rx + out), Math.sin(a) * (BAY.rz + out)];
    if (Math.abs(x) < BAY.tide.halfX + 5) continue;
    const y = -0.15;
    switch (i % 4) {
      case 0: palm(k, [x, y, z], r.in(7.5, 11.5), Math.atan2(Math.cos(a), Math.sin(a)) + r.in(-0.9, 0.9), r.in(1.4, 3.6), r); bush(k, x + 1, y, z, 1.3, r); break;
      case 1: rocks(k, r, x, z, r.in(1.1, 1.9), 4, [C.rock, C.rockDark, 0x8f99b0], y - 0.2); bush(k, x + 1.6, y, z + 0.6, 1.2, r, true); break;
      case 2: bush(k, x, y, z, r.in(1.4, 2), r, i % 8 === 2); bush(k, x + 1.9, y, z - 0.8, 1.3, r); break;
      default: if (r.next() < 0.5) { barrel(k, x, y, z, 1.1, r.in(0, 3)); cargo(k, x + 1.7, y, z + 0.4, 1.1, r.in(0, 2)); } else palm(k, [x, y, z], r.in(5.5, 7.5), r.in(0, 6), r.in(1, 2.4), r);
    }
  }
}

function reefs(k: Kit) {
  const r = dice(101);
  for (const c of COVERS.slice(4)) {
    k.add(boulder(r.in(0, 30) | 0), C.rock, [c.x, -0.15, c.z], [0, r.in(0, 6), 0], [c.rx * 0.8, c.height * 0.98, c.rz * 0.84]);
    foot(k, c, r, 9, 1.35, [C.rock, C.rockDark, 0x8f99b0]);
    bush(k, c.x + 0.4, c.height * 0.86, c.z, 1.1, r, c.x > 0);
  }
}

export function buildLandmarks(root: Group, graphics: Graphics, painted: MeshStandardMaterial) {
  const add = (k: Kit, ink: boolean | null = false, shadow = true) => {
    const g: BufferGeometry = k.build();
    const mesh = new Mesh(g, painted);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    if (ink !== null) graphics.outline(mesh, g, ink);
    root.add(mesh);
  };
  // One mesh per quarter, so whatever is behind the camera is skipped.
  const [nw, ne, sw, se] = COVERS;
  const quarter = (build: (k: Kit) => void) => {
    const k = new Kit();
    build(k);
    add(k);
  };
  quarter((k) => lighthouse(k, nw));
  quarter((k) => palmFort(k, ne));
  quarter((k) => fishMarket(k, sw));
  const skiff = new Kit();
  quarter((k) => dryDock(k, se, skiff));
  add(skiff);
  quarter(reefs);
  const boards: V3[] = [];
  quarter((k) => edge(k, boards));
  quarter(gardens);

  const arrows = new MeshStandardMaterial({ map: chevrons(), side: DoubleSide });
  const plate = new PlaneGeometry(3.4, 0.85);
  for (const [x, a, z] of boards) {
    const m = new Mesh(plate, arrows);
    m.position.set(x, 0.95, z);
    m.rotation.y = Math.atan2(-Math.cos(a) / BAY.rx, -Math.sin(a) / BAY.rz);
    m.position.x += Math.sin(m.rotation.y) * 0.45;
    m.position.z += Math.cos(m.rotation.y) * 0.45;
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  const fish = new MeshStandardMaterial({ map: fishSign() });
  for (const s of [-1, 1]) {
    const m = new Mesh(new PlaneGeometry(6.4, 3.2), fish);
    m.position.set(sw.x, 7.1, sw.z + s * 2.15);
    m.rotation.set(s * -0.12, s > 0 ? 0 : PI, 0, 'YXZ');
    m.receiveShadow = true;
    root.add(m);
    const back = new Mesh(new Kit().box(0x8a4a34, [6.6, 3.4, 0.16], [0, 0, -0.1]).build(), painted);
    m.add(back);
  }
}
