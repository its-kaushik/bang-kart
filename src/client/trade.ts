/** Exchanges what a map keeps for two karts. For the secret swap of Teen Guna Lagaan: see decoys/company.ts. */
export function trade<V>(map: Map<number, V>, a: number, b: number) {
  const [x, y] = [map.get(a), map.get(b)], [hadX, hadY] = [map.has(a), map.has(b)];
  if (hadY) map.set(a, y as V); else map.delete(a);
  if (hadX) map.set(b, x as V); else map.delete(b);
}
