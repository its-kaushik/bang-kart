/** Where a rocket was as it came closest to a kart, and the way it flew, as a unit vector. */
export interface Miss { x: number; y: number; z: number; dx: number; dz: number }
interface Shot { id: number; kind: string; x: number; y: number; z: number; vx: number; vz: number }
interface Target { id: number; kart: { x: number; y: number; z: number } }

/** Further off than this, in metres, nothing was dodged. */
const NEAR = 5;
/** Rockets remembered after they are gone. The rules only confirm a dodge then. */
const KEEP = 12;

/** Remembers how close each rocket came to each kart, because a dodge is confirmed after the rocket has gone. For drawing only. */
export class NearMisses {
  private seen = new Map<number, Map<number, Miss & { far: number }>>();

  /** Once per tick. */
  watch(shots: readonly Shot[], karts: readonly Target[]) {
    for (const p of shots) {
      if (p.kind !== 'rocket') continue;
      for (const { id, kart } of karts) {
        const far = Math.hypot(p.x - kart.x, p.y - kart.y - .75, p.z - kart.z);
        if (far > NEAR) continue;
        let by = this.seen.get(p.id);
        if (!by) {
          this.seen.set(p.id, by = new Map());
          if (this.seen.size > KEEP) this.seen.delete(this.seen.keys().next().value!);
        }
        if (far >= (by.get(id)?.far ?? Infinity)) continue;
        const speed = Math.hypot(p.vx, p.vz) || 1;
        by.set(id, { far, x: p.x, y: p.y, z: p.z, dx: p.vx / speed, dz: p.vz / speed });
      }
    }
  }
  of(rocket: number, fighter: number): Miss | null { return this.seen.get(rocket)?.get(fighter) ?? null; }
  clear() { this.seen.clear(); }
}
