import type { ArenaMap, PadPoint, Solid, Spawn } from '../../map';
import { clamp } from '../../math';
import data from './layout.json' with { type: 'json' };

/**
 * Bellshot Bay in metres. `layout.json` is the approved plan in W and is never edited here.
 * North is -Z, east is +X, Y is up.
 *
 * Two scales. Places and distances use the larger one. Heights, and the size of the landmarks, use the smaller.
 * So the island is roomy, while buildings, ramps and the drop off the deck stay the size a kart expects.
 */
export const PLAN = 1.8;
export const SIZE = 1.4;
const W = PLAN;
const o = data.overpass;

export const BAY = {
  id: data.id,
  /** Pads were added after the plan, which counts only its own changes. */
  revision: data.revision + 1, name: 'Bellshot Bay',
  /** Radii of the drivable ellipse. */
  rx: data.ground.ellipseRadii[0] * W,
  rz: data.ground.ellipseRadii[1] * W,
  deck: {
    top: o.topY * SIZE, soffit: o.soffitY * SIZE, halfZ: o.halfWidthZ * W,
    flat: o.flatHalfLengthX * W, toe: o.rampToeAbsX * W, gap: o.sideExitMaxAbsX * W,
  },
  tide: { halfX: data.ground.shallowStrip.absXMax * W, halfZ: data.ground.shallowStrip.absZMax * W },
  rail: { height: 1.1, thickness: 1.1 },
  /** Posts of the bell gantry stand on the rail line at this x. */
  mastX: 9 * W,
  wallHeight: 1.2,
} as const;
const D = BAY.deck;

export interface Cover { id: string; name: string; x: number; z: number; rx: number; rz: number; height: number }
export const COVERS: readonly Cover[] = data.groundCoverEllipses.map((c) => ({
  id: c.id, name: c.name, x: c.center[0] * W, z: c.center[1] * W, rx: c.radii[0] * SIZE, rz: c.radii[1] * SIZE, height: c.height * SIZE,
}));

export interface BaySpawn extends Spawn { id: string; reserve: boolean }
export const SPAWNS: readonly BaySpawn[] = data.spawnCandidates.map((s) => ({
  id: s.id, reserve: s.reserve, x: s.xz[0] * W, z: s.xz[1] * W, yaw: Math.atan2(s.aimXZ[0] - s.xz[0], s.aimXZ[1] - s.xz[1]),
}));

export interface BayCrate { id: string; x: number; y: number; z: number }
export const CRATES: readonly BayCrate[] = data.weaponNodes.map((p) => ({ id: p.id, x: p.xz[0] * W, y: p.y * SIZE, z: p.xz[1] * W }));
/** The crate that rings the bell. */
export const BELL_CRATE = CRATES.findIndex((c) => c.id === 'P11');

/** In metres, and the same when the bay is turned half way round, like everything else in it. */
const HALF_THE_PADS: readonly PadPoint[] = [
  // Large: up on the deck with nowhere to hide, and out on the widest sand.
  { x: -13, y: BAY.deck.top, z: -4.5, kind: 'large' },
  { x: 0, z: -46, kind: 'large' },
  // Under the ship, through the Tide Cut.
  { x: -5, z: -4, kind: 'small' },
  // The lanes along the hull.
  { x: -17, z: -15.5, kind: 'small' }, { x: 17, z: -15.5, kind: 'small' },
  // Exits of the four wide bends of the beach.
  { x: -50, z: -38, kind: 'small' }, { x: 50, z: -38, kind: 'small' },
  // The gap between the reef and the landmark.
  { x: -52, z: -17, kind: 'small' },
];
export const PAD_POINTS: readonly PadPoint[] = HALF_THE_PADS.flatMap((p) => [p, { ...p, x: -p.x, z: -p.z }]);

// Surface

/** Straight line for positive u, zero below, rounded over 2r in between. */
const bend = (u: number, r: number) => (u <= -r ? 0 : u >= r ? u : (u + r) ** 2 / (4 * r));
const EASE = 1 * W;
const RUN = D.toe - D.flat;
/** Slightly steeper than the plan's straight ramp, which pays for a rounded toe and crest at the same end points. */
export const SLOPE = D.top / (RUN - 2 * EASE);

/** Height of the ramps and deck at this x. Only means anything over the footprint. */
export function deckHeight(x: number): number {
  const u = D.toe - Math.abs(x);
  return SLOPE * (bend(u - EASE, EASE) - bend(u - RUN + EASE, EASE));
}
/** Rise per metre towards +x. */
export function deckSlope(x: number): number {
  const u = D.toe - Math.abs(x);
  const rate = clamp(u / (2 * EASE), 0, 1) - clamp((u - RUN + 2 * EASE) / (2 * EASE), 0, 1);
  return -Math.sign(x) * SLOPE * rate;
}
export const overDeck = (x: number, z: number) => Math.abs(x) <= D.toe && Math.abs(z) <= D.halfZ;

// Solids

const solid = (kind: Solid['kind'], x: number, z: number, yaw: number, hx: number, hz: number, height: number, base?: number): Solid =>
  ({ kind, x, z, yaw, hx, hz, height, ...(base !== undefined && { base }) });

/** Boxes laid along an ellipse. `inside` keeps their outer faces on the line, for something solid. Otherwise they fence it in. */
function ring(kind: Solid['kind'], cx: number, cz: number, rx: number, rz: number, n: number, depth: number, height: number, inside: boolean): Solid[] {
  return Array.from({ length: n }, (_, i) => {
    const at = (k: number) => [cx + rx * Math.cos((k / n) * 2 * Math.PI), cz + rz * Math.sin((k / n) * 2 * Math.PI)];
    const [[ax, az], [bx, bz]] = [at(i), at(i + 1)];
    const [dx, dz] = [bx - ax, bz - az];
    const len = Math.hypot(dx, dz);
    // Outward normal of this side.
    const [nx, nz] = [dz / len, -dx / len];
    const off = (inside ? -1 : 1) * depth / 2;
    return solid(kind, (ax + bx) / 2 + nx * off, (az + bz) / 2 + nz * off, Math.atan2(-dz, dx), len / 2 + (inside ? 0 : depth / 2), depth / 2, height);
  });
}

const rails: Solid[] = [];
for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
  const z = sz * (D.halfZ + BAY.rail.thickness / 2);
  // Past the crest the hull carries the rail, so it is solid down to the sand. Over the opening it only hangs from the deck.
  const steps = [D.gap, D.flat, ...Array.from({ length: 10 }, (_, i) => D.flat + ((i + 1) / 10) * RUN)];
  for (let i = 0; i + 1 < steps.length; i++) {
    const [a, b] = [steps[i], steps[i + 1]];
    rails.push(solid('rail', (sx * (a + b)) / 2, z, 0, (b - a) / 2, BAY.rail.thickness / 2, deckHeight(a) + BAY.rail.height, i ? undefined : D.soffit));
  }
}

/** The reefs are low enough to jump at. The landmarks are not, even from the deck. */
const LOW = 4;
const landmark = (s: Solid): Solid => ({ ...s, roof: 'sky' });

export const SOLIDS: Solid[] = [
  ...ring('wall', 0, 0, BAY.rx, BAY.rz, 72, 1, BAY.wallHeight, false),
  ...COVERS.flatMap((c) => {
    const sides = ring('cover', c.x, c.z, c.rx, c.rz, c.rx > 6 ? 28 : 16, 1.6, c.height, true);
    return c.height > LOW ? sides.map(landmark) : sides;
  }),
  ...rails,
  // The ends of the underpass, solid up to the planks.
  ...[-1, 1].map((s) => solid('cover', s * (D.flat + 1), 0, 0, 1, D.halfZ, D.soffit)),
  solid('slab', 0, 0, 0, D.flat, D.halfZ, D.top, D.soffit),
];

export const BELLSHOT_BAY: ArenaMap = {
  id: BAY.id,
  revision: BAY.revision,
  name: BAY.name,
  halfX: BAY.rx,
  halfZ: BAY.rz,
  solids: SOLIDS,
  // The eight starting places come before the ones only used for coming back.
  spawns: SPAWNS.map(({ x, z, yaw }) => ({ x, z, yaw })),
  pickups: CRATES.map(({ x, y, z }) => ({ x, y, z })),
  pads: [...PAD_POINTS],
  // The curved ribs at both ends of the opening.
  overhead: [-1, 1].flatMap((s) => [[0.9, 0.9, 2.1], [3, 1.2, 3.3]].map(([inset, half, base]) =>
    solid('cover', s * (D.flat - inset), 0, 0, half, D.halfZ + BAY.rail.thickness, D.soffit, base))),
  // The four posts that stand on the rails.
  airspace: [-1, 1].flatMap((x) => [-1, 1].map((z) => solid('cover', x * BAY.mastX, z * (D.halfZ + BAY.rail.thickness / 2), 0, 0.45, 0.45, D.top + 12, D.top))),
  domes: COVERS.filter((c) => c.height <= LOW).map(({ x, z, rx, rz, height }) => ({ x, z, rx, rz, height })),
  relief: { over: overDeck, height: deckHeight, slope: deckSlope, deck: D },
};

/** Distance outside the drivable ellipse, roughly in metres. Negative inside. */
export const pastShore = (x: number, z: number) => {
  const r = Math.hypot(x / BAY.rx, z / BAY.rz);
  const g = Math.hypot(x / BAY.rx ** 2, z / BAY.rz ** 2);
  return g < 1e-9 ? -BAY.rz : ((r - 1) * r) / g;
};
export const inTide = (x: number, z: number) => Math.abs(x) < BAY.tide.halfX && Math.abs(z) < BAY.tide.halfZ;
