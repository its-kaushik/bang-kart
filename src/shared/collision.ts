/**
 * Solids are upright boxes, standing on the floor unless they have a `base`. `yaw` follows the Three.js
 * rotation.y convention: local +Z points to (sin yaw, cos yaw) in (x, z).
 */
export interface Box {
  x: number;
  z: number;
  yaw: number;
  /** Half sizes along the box's own X and Z axes. */
  hx: number;
  hz: number;
  /** Of the top, measured from the lowest floor. */
  height: number;
  /** Height of the underside, for something that hangs in the air. */
  base?: number;
}

/** Where a box starts for a test that grows it by `pad`. Well below the floor when it stands on it. */
export const underside = (box: Box, pad: number) => (box.base === undefined ? -1 : box.base - pad);

export interface Contact {
  /** Unit normal pointing away from the box. */
  nx: number;
  nz: number;
  depth: number;
  /** Contact point on the box surface. */
  px: number;
  pz: number;
}

/** Tests a circle against a box, writing to `out`. Returns false when clear. */
export function circleVsBox(x: number, z: number, radius: number, box: Box, out: Contact): boolean {
  const dx = x - box.x;
  const dz = z - box.z;
  const reach = box.hx + box.hz + radius;
  if (dx > reach || dx < -reach || dz > reach || dz < -reach) return false;

  const c = Math.cos(box.yaw);
  const s = Math.sin(box.yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  let qx = Math.max(-box.hx, Math.min(box.hx, lx));
  let qz = Math.max(-box.hz, Math.min(box.hz, lz));
  let nx = lx - qx;
  let nz = lz - qz;
  const d2 = nx * nx + nz * nz;
  if (d2 >= radius * radius) return false;

  let depth: number;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    nx /= d;
    nz /= d;
    depth = radius - d;
  } else {
    // Centre is inside the box: leave through the nearest face.
    const ex = box.hx - Math.abs(lx);
    const ez = box.hz - Math.abs(lz);
    if (ex < ez) {
      nx = lx < 0 ? -1 : 1;
      nz = 0;
      qx = nx * box.hx;
      depth = radius + ex;
    } else {
      nx = 0;
      nz = lz < 0 ? -1 : 1;
      qz = nz * box.hz;
      depth = radius + ez;
    }
  }

  out.nx = nx * c + nz * s;
  out.nz = -nx * s + nz * c;
  out.px = box.x + qx * c + qz * s;
  out.pz = box.z - qx * s + qz * c;
  out.depth = depth;
  return true;
}

/** True when the 3D segment a-b passes through the box grown by `pad`. */
export function segmentHitsBox(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  box: Box, pad: number,
): boolean {
  const c = Math.cos(box.yaw);
  const s = Math.sin(box.yaw);
  const dx = ax - box.x;
  const dz = az - box.z;
  const ex = bx - ax;
  const ez = bz - az;
  let t0 = 0;
  let t1 = 1;
  const slab = (o: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
    const u = (lo - o) / d;
    const v = (hi - o) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    return t0 <= t1;
  };
  return (
    slab(dx * c - dz * s, ex * c - ez * s, -box.hx - pad, box.hx + pad) &&
    slab(dx * s + dz * c, ex * s + ez * c, -box.hz - pad, box.hz + pad) &&
    slab(ay, by - ay, underside(box, pad), box.height + pad)
  );
}
