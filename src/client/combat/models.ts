import {
  BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { WeaponId } from '../../shared/combat/config';
import { mountedMaaro, mountedTow } from '../brawl/shapes';
import type { BrawlWeapon } from '../brawl/view';
import type { Graphics } from '../cel';
import { Batch } from '../geometry';
import { mattPaint } from '../kartView';
import { mountedChappal, mountedParcel } from '../meme/shapes';
import type { MemeWeapon } from '../meme/view';
import { mountedStrike, mountedUday } from '../tricks/shapes';
import type { TrickWeapon } from '../tricks/view';
import { FONT } from '../textures';

const QUARTER = Math.PI / 2;
const DARK = 0x2a303c;
const STEEL = 0xb8c2cf;
const YELLOW = 0xffc928;
const RED = 0xf03a28;
const CREAM = 0xfff1d6;

const rounded = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, r);
/** Cylinder lying along Z. */
const tube = (front: number, back: number, length: number, sides = 14) => new CylinderGeometry(front, back, length, sides).rotateX(QUARTER);

function rocketBody(b: Batch, x: number, y: number, z: number, size = 1) {
  b.add(tube(0.13 * size, 0.13 * size, 0.62 * size), CREAM, x, y, z);
  b.add(new ConeGeometry(0.13 * size, 0.3 * size, 14).rotateX(QUARTER), RED, x, y, z + 0.46 * size);
  b.add(tube(0.135 * size, 0.135 * size, 0.09 * size), RED, x, y, z + 0.1 * size);
  b.add(tube(0.08 * size, 0.12 * size, 0.1 * size), DARK, x, y, z - 0.35 * size);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    b.box(RED, 0.03 * size, 0.2 * size, 0.24 * size, x + Math.sin(a) * 0.19 * size, y + Math.cos(a) * 0.19 * size, z - 0.24 * size, 0, 0, -a);
  }
}

function grenadeBody(b: Batch, x: number, y: number, z: number, size = 1) {
  b.add(new SphereGeometry(0.2 * size, 14, 10), 0x3fae4d, x, y, z);
  b.add(new TorusGeometry(0.2 * size, 0.025 * size, 6, 18).rotateX(QUARTER), 0x246b35, x, y, z);
  b.add(new CylinderGeometry(0.075 * size, 0.09 * size, 0.11 * size, 10), STEEL, x, y + 0.22 * size, z);
  b.box(YELLOW, 0.06 * size, 0.04 * size, 0.24 * size, x, y + 0.27 * size, z - 0.07 * size, 0, 0.5);
}

function mineBody(b: Batch, y: number, size = 1) {
  b.add(new CylinderGeometry(0.4 * size, 0.5 * size, 0.16 * size, 16), DARK, 0, y, 0);
  b.add(new CylinderGeometry(0.29 * size, 0.33 * size, 0.1 * size, 16), YELLOW, 0, y + 0.11 * size, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.add(new ConeGeometry(0.06 * size, 0.16 * size, 6), RED, Math.sin(a) * 0.42 * size, y + 0.12 * size, Math.cos(a) * 0.42 * size);
  }
}

/** Bat with its grip at the origin and its blade along +Z, wide side upright so it meets the ball flat. */
function cricketBat() {
  const b = new Batch();
  b.add(tube(0.075, 0.075, 0.62, 10), RED, 0, 0, 0.2);
  for (const z of [0, 0.14, 0.28, 0.42]) b.add(tube(0.085, 0.085, 0.045, 10), CREAM, 0, 0, z);
  b.add(rounded(0.13, 0.3, 0.3, 0.05), 0xe2b56c, 0, 0, 0.62);
  b.add(rounded(0.16, 0.5, 1.4, 0.06), 0xf0c987, 0, 0, 1.4);
  b.add(rounded(0.1, 0.16, 1.25, 0.04), 0xd9a55a, 0.08, 0, 1.38);
  b.add(rounded(0.18, 0.52, 0.12, 0.04), 0x2b62c9, 0, 0, 1.98);
  b.add(rounded(0.18, 0.52, 0.09, 0.03), RED, 0, 0, 1.02);
  b.add(rounded(0.18, 0.52, 0.09, 0.03), 0x2f9e63, 0, 0, 1.16);
  return b;
}

/** Kart-mounted models. Barrels point along +Z and each has its own outline at a glance. */
const mounted: Record<WeaponId | MemeWeapon | TrickWeapon | BrawlWeapon, () => Batch> = {
  rocket: () => {
    const b = new Batch();
    b.add(tube(0.23, 0.23, 0.95), 0x4c6fb8, 0, 0.12, 0);
    b.add(tube(0.27, 0.27, 0.12), YELLOW, 0, 0.12, 0.46);
    b.add(tube(0.23, 0.31, 0.18), DARK, 0, 0.12, -0.53);
    b.add(tube(0.17, 0.17, 0.02), DARK, 0, 0.12, -0.625);
    b.add(new ConeGeometry(0.17, 0.32, 14).rotateX(QUARTER), RED, 0, 0.12, 0.62);
    b.add(rounded(0.1, 0.16, 0.2, 0.03), YELLOW, 0, 0.4, -0.1);
    return b;
  },
  machineGun: () => {
    const b = new Batch();
    b.add(rounded(0.34, 0.34, 0.56), 0x59657a, 0, 0.12, -0.22);
    b.add(rounded(0.3, 0.3, 0.34), YELLOW, -0.3, 0.08, -0.22);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      b.add(tube(0.055, 0.055, 0.85, 8), STEEL, Math.sin(a) * 0.1, 0.12 + Math.cos(a) * 0.1, 0.42);
    }
    for (const z of [0.2, 0.76]) b.add(tube(0.19, 0.19, 0.08), DARK, 0, 0.12, z);
    b.box(DARK, 0.08, 0.2, 0.08, 0, 0.36, -0.4);
    return b;
  },
  grenade: () => {
    const b = new Batch();
    b.add(rounded(0.46, 0.14, 0.95), 0x8a5a33, 0, -0.04, 0);
    grenadeBody(b, 0, 0.2, 0.24, 1.15);
    grenadeBody(b, 0, 0.2, -0.24, 1.15);
    return b;
  },
  landmine: () => {
    const b = new Batch();
    b.add(rounded(0.5, 0.1, 0.5), 0x59657a, 0, -0.06, 0);
    for (let i = 0; i < 3; i++) mineBody(b, 0.08 + i * 0.2, 0.78);
    return b;
  },
  flamethrower: () => {
    const b = new Batch();
    for (const x of [-0.14, 0.14]) b.add(new CapsuleGeometry(0.15, 0.36, 4, 12).rotateX(QUARTER), RED, x, 0.14, -0.32);
    for (const x of [-0.14, 0.14]) b.add(tube(0.155, 0.155, 0.07), CREAM, x, 0.14, -0.32);
    b.add(tube(0.07, 0.07, 0.6, 10), STEEL, 0, 0.14, 0.24);
    b.add(tube(0.18, 0.09, 0.26), DARK, 0, 0.14, 0.62);
    b.add(tube(0.13, 0.13, 0.02), 0xffa62b, 0, 0.14, 0.755);
    return b;
  },
  shield: () => {
    const b = new Batch();
    b.add(new CylinderGeometry(0.26, 0.34, 0.16, 16), 0x59657a, 0, 0, 0);
    b.add(new IcosahedronGeometry(0.24, 0), 0x45d4ff, 0, 0.34, 0);
    b.add(new TorusGeometry(0.33, 0.04, 8, 24).rotateX(QUARTER), 0xe9f7ff, 0, 0.34, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.box(STEEL, 0.06, 0.32, 0.06, Math.sin(a) * 0.33, 0.2, Math.cos(a) * 0.33, a);
    }
    return b;
  },
  bat: cricketBat,
  horn: () => {
    const b = new Batch();
    b.add(rounded(0.4, 0.34, 0.36, 0.08), 0x59657a, 0, 0.12, -0.4);
    b.add(tube(0.2, 0.1, 0.34, 18), RED, 0, 0.16, -0.08);
    b.add(tube(0.44, 0.2, 0.52, 20), YELLOW, 0, 0.16, 0.34);
    b.add(new TorusGeometry(0.44, 0.05, 8, 24), RED, 0, 0.16, 0.6);
    b.add(tube(0.38, 0.38, 0.02, 20), DARK, 0, 0.16, 0.585);
    b.add(new SphereGeometry(0.13, 12, 8), CREAM, 0, 0.16, 0.58);
    b.box(STEEL, 0.07, 0.2, 0.07, 0, -0.06, 0.1);
    return b;
  },
  // In flight, on a rival and in gold they are drawn by meme/.
  chappal: () => mountedChappal(),
  parcel: mountedParcel,
  // In flight, overhead and on a rival they are drawn by tricks/.
  controlUday: mountedUday,
  airstrike: mountedStrike,
  // The hook, the cable and the shell are drawn by brawl/.
  tow: mountedTow,
  maaro: mountedMaaro,
};

const solid = (graphics: Graphics, geometry: BufferGeometry) => {
  const mesh = new Mesh(geometry, mattPaint());
  mesh.castShadow = true;
  graphics.outline(mesh, geometry);
  graphics.shade(mesh);
  return mesh;
};

/** One mesh per weapon, sharing geometry between karts. Only one is visible at a time. */
export class WeaponModels {
  private built = new Map<string, BufferGeometry>();
  constructor(private graphics: Graphics) {}

  private once(key: string, make: () => Batch) {
    let g = this.built.get(key);
    if (!g) this.built.set(key, (g = make().build()));
    return g;
  }

  mounted(id: WeaponId | MemeWeapon | TrickWeapon | BrawlWeapon) {
    return solid(this.graphics, this.once(id, mounted[id]));
  }

  /** The chappal on its rack once it has turned to gold. */
  goldenMount() {
    return solid(this.graphics, this.once('goldenMount', () => mountedChappal(true)));
  }

  rocket() {
    return solid(this.graphics, this.once('flyingRocket', () => { const b = new Batch(); rocketBody(b, 0, 0, 0, 1.35); return b; }));
  }

  grenade() {
    return solid(this.graphics, this.once('flyingGrenade', () => { const b = new Batch(); grenadeBody(b, 0, 0, 0, 1.35); return b; }));
  }

  mine() {
    const root = new Group();
    const body = solid(this.graphics, this.once('laidMine', () => { const b = new Batch(); mineBody(b, 0.09, 1.15); return b; }));
    const light: Mesh = new Mesh(new SphereGeometry(0.12, 10, 8), MINE_IDLE);
    light.position.y = 0.32;
    root.add(body, light);
    return { root, light };
  }
}
export const MINE_IDLE = new MeshBasicMaterial({ color: 0x7c5a22, toneMapped: false });
export const MINE_LIT = new MeshBasicMaterial({ color: 0xff3b22, toneMapped: false });

function questionTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const back = g.createRadialGradient(128, 128, 10, 128, 128, 150);
  back.addColorStop(0, '#9a63ff');
  back.addColorStop(1, '#4a21b0');
  g.fillStyle = back;
  g.fillRect(0, 0, 256, 256);
  g.font = `800 236px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.shadowColor = '#ffd84a';
  g.shadowBlur = 34;
  g.lineWidth = 26;
  g.strokeStyle = '#24104f';
  g.fillStyle = '#ffe14a';
  g.fillText('?', 128, 146);
  g.shadowBlur = 0;
  g.strokeText('?', 128, 146);
  g.fillText('?', 128, 146);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const CRATE_SIZE = 1.25;

/** Shared geometry for every mystery crate: chunky corner frame plus glowing faces. */
export function crateModel(graphics: Graphics) {
  const s = CRATE_SIZE;
  const h = s / 2;
  const b = new Batch();
  b.add(new BoxGeometry(s * 0.9, s * 0.9, s * 0.9), 0x5a2fc4);
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    b.add(rounded(s * 1.02, 0.17, 0.17, 0.05), YELLOW, 0, y * (h - 0.07), x * (h - 0.07));
    b.add(rounded(0.17, 0.17, s * 1.02, 0.05), YELLOW, x * (h - 0.07), y * (h - 0.07), 0);
    b.add(rounded(0.17, s * 1.02, 0.17, 0.05), YELLOW, x * (h - 0.07), 0, y * (h - 0.07));
  }
  const frame = b.build();
  const face = s * 0.76;
  const at = s * 0.45 + 0.012;
  const faces = mergeGeometries([0, 1, 2, 3].map((i) => new PlaneGeometry(face, face).translate(0, 0, at).rotateY(i * QUARTER))
    .concat([1, -1].map((i) => new PlaneGeometry(face, face).translate(0, 0, at).rotateX(i * QUARTER))));
  const glow = new MeshBasicMaterial({ map: questionTexture(), toneMapped: false });
  return () => {
    const mesh = solid(graphics, frame);
    mesh.add(new Mesh(faces, glow));
    return mesh;
  };
}
