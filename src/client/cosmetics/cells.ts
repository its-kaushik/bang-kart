export type Point = [number, number];

/** Repeatable random numbers, so every build and every kart gets the same markings. */
export function random(seed: number) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

/** Keeps the part of a convex polygon where a·x + b·y <= c. */
function clip(polygon: Point[], a: number, b: number, c: number) {
  const out: Point[] = [];
  for (const [i, p] of polygon.entries()) {
    const q = polygon[(i + 1) % polygon.length];
    const dp = a * p[0] + b * p[1] - c;
    const dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) out.push([p[0] + (q[0] - p[0]) * dp / (dp - dq), p[1] + (q[1] - p[1]) * dp / (dp - dq)]);
  }
  return out;
}

/** Broken rock: one convex plate per seed, with `gap` between neighbours. */
export function plates(seeds: readonly Point[], box: readonly [number, number, number, number], gap: number, count = seeds.length) {
  const [x0, y0, x1, y1] = box;
  return seeds.slice(0, count).map(([x, y]) => {
    let polygon: Point[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    for (const [u, v] of seeds) {
      const dx = u - x, dy = v - y, d = Math.hypot(dx, dy);
      if (d) polygon = clip(polygon, dx / d, dy / d, (dx * (x + u) + dy * (y + v)) / 2 / d - gap / 2);
    }
    return polygon;
  });
}
