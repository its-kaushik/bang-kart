import type { Dome, Solid } from '../../map';

/** An upright ellipse on the plan. */
export interface Oval { x: number; z: number; rx: number; rz: number }

export const solid = (kind: Solid['kind'], x: number, z: number, yaw: number, hx: number, hz: number, height: number, base?: number): Solid =>
  ({ kind, x, z, yaw, hx, hz, height, ...(base !== undefined && { base }) });

/** Boxes laid along an ellipse. `inside` keeps their outer faces on the line, for something solid. Otherwise they fence it in. */
export function ring(kind: Solid['kind'], cx: number, cz: number, rx: number, rz: number, n: number, depth: number, height: number, inside: boolean): Solid[] {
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

/** Closes the hollow middle of a ring, side by side along x. Everything stays inside the ellipse, less `inset`. */
function fill(o: Oval, inset: number, height: number): Solid[] {
  const [rx, rz, n] = [o.rx - inset, o.rz - inset, 14];
  const w = (2 * rx) / n;
  return Array.from({ length: n }, (_, i) => {
    const x = -rx + (i + 0.5) * w;
    // They overlap a little, so that no shot finds the crack between two.
    return solid('cover', o.x + x, o.z, 0, w / 2 + 0.01, rz * Math.sqrt(1 - (x / rx) ** 2), height);
  });
}

/** A flat floor that karts can stand on, right up to the edge. */
export const floor = (o: Oval, sides: number, height: number): Solid[] =>
  [...ring('cover', o.x, o.z, o.rx, o.rz, sides, 1.6, height, true), ...fill(o, 0.8, height)]
    .map((s) => ({ ...s, roof: 'perch', top: o }));

/** Rocks. Solid all through for shots, and karts slide off the `dome` on top. */
export const mound = (o: Oval, sides: number, height: number): { solids: Solid[]; dome: Dome } => ({
  solids: [...ring('cover', o.x, o.z, o.rx, o.rz, sides, 1.6, height, true), ...fill(o, 0.8, height)],
  dome: { ...o, height },
});

/** The floor inside a fence, whose outer faces are on the ellipse. */
export function pit(o: Oval, sides: number, depth: number, fence: (along: number) => number, height: number): Solid[] {
  const wall = ring('cover', o.x, o.z, o.rx, o.rz, sides, depth, 0, true)
    .map((s): Solid => ({ ...s, height: fence((s.x - o.x) / o.rx), roof: 'slide' }));
  return [...wall, ...fill(o, depth / 2, height).map((s): Solid => ({ ...s, roof: 'perch', top: o }))];
}
