import { circleVsBox, type Contact } from '../collision';
import type { KartState } from '../kart';
import type { ArenaMap } from '../map';
import { meetsKart, RELIEF } from '../relief';

/** Side of a square, in metres. */
const CELL = 1;
const MARGIN = 3;
/** Room a kart needs to its centre, and the distances at which a wall makes a square less attractive. */
const WIDTH = 1.25;
const TIGHT = 2.2;
const SNUG = 3.2;
/** Largest step in height between neighbours. */
const STEP = 0.75;
/** Costs are sorted into buckets of this size, in metres. */
const BUCKET = 0.5;
const OFF = Infinity;

const contact: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };

/**
 * Where karts can drive on one map, and the way from anywhere to anywhere. Squares on two storeys: the floor, and
 * whatever ramps and deck lie over it. Never changes once built, so every room on a map shares one.
 */
export class Nav {
  private readonly wide: number;
  private readonly deep: number;
  /** Squares on one storey. The same square upstairs is this much further on. */
  private readonly storey: number;
  private readonly open: Uint8Array;
  /** What a metre here costs beyond its length. */
  private readonly extra: Float32Array;
  private readonly height: Float32Array;
  /** Neighbours of every square, eight or fewer, in one list. */
  private readonly from: Uint32Array;
  private readonly to: Uint32Array;
  private readonly known = new Map<number, Float32Array>();
  private readonly buckets: number[][] = [];

  constructor(readonly map: ArenaMap) {
    const { solids, relief } = map;
    this.wide = Math.ceil(((map.halfX + MARGIN) * 2) / CELL);
    this.deep = Math.ceil(((map.halfZ + MARGIN) * 2) / CELL);
    this.storey = this.wide * this.deep;
    const all = this.storey * 2;
    this.open = new Uint8Array(all);
    this.extra = new Float32Array(all);
    this.height = new Float32Array(all);

    for (let i = 0; i < all; i++) {
      const [x, z] = this.at(i);
      const over = !!relief?.over(x, z);
      if (i >= this.storey) {
        if (!over) continue;
        this.height[i] = relief!.height(x);
      // The inside of a ramp, and the low end of the way under a deck.
      } else if (over && relief!.height(x) > RELIEF.step && (Math.abs(x) > relief!.deck.flat || relief!.deck.soffit < RELIEF.clearance)) continue;
      this.open[i] = 1;
    }
    // Each solid marks only the squares around it.
    const kart = { air: 0, y: 0 } as KartState;
    for (const s of solids) {
      const reach = Math.hypot(s.hx, s.hz) + SNUG;
      const [x0, x1] = [this.column(s.x - reach), this.column(s.x + reach)];
      const [z0, z1] = [this.row(s.z - reach), this.row(s.z + reach)];
      for (let floor = 0; floor < all; floor += this.storey) for (let r = z0; r <= z1; r++) for (let c = x0; c <= x1; c++) {
        const i = floor + r * this.wide + c;
        if (!this.open[i]) continue;
        const [x, z] = this.at(i);
        kart.y = this.height[i];
        if (!circleVsBox(x, z, SNUG, s, contact) || !meetsKart(s, kart)) continue;
        const gap = SNUG - contact.depth;
        if (gap < WIDTH) this.open[i] = 0;
        else this.extra[i] = Math.max(this.extra[i], gap < TIGHT ? 2.5 : 0.6);
      }
    }

    this.from = new Uint32Array(all + 1);
    const links: number[] = [];
    for (let i = 0; i < all; i++) {
      this.from[i] = links.length;
      if (this.open[i]) this.link(i, links);
    }
    this.from[all] = links.length;
    this.to = Uint32Array.from(links);
    // Pockets that nobody can drive to are not places to go.
    const start = map.spawns[0];
    const reached = this.search(this.near(start.x, start.y ?? 0, start.z));
    for (let i = 0; i < all; i++) if (reached[i] === OFF) this.open[i] = 0;
  }

  private link(i: number, out: number[]) {
    const flat = i % this.storey;
    const [c, r] = [flat % this.wide, Math.floor(flat / this.wide)];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if ((!dr && !dc) || c + dc < 0 || r + dr < 0 || c + dc >= this.wide || r + dr >= this.deep) continue;
      for (let floor = 0; floor < this.storey * 2; floor += this.storey) {
        const j = floor + (r + dr) * this.wide + c + dc;
        if (!this.open[j] || Math.abs(this.height[j] - this.height[i]) > STEP) continue;
        // No cutting across the corner of something solid.
        if (dr && dc && (!this.open[floor + r * this.wide + c + dc] || !this.open[floor + (r + dr) * this.wide + c])) continue;
        out.push(j);
      }
    }
  }

  private column = (x: number) => Math.min(this.wide - 1, Math.max(0, Math.floor((x + this.map.halfX + MARGIN) / CELL)));
  private row = (z: number) => Math.min(this.deep - 1, Math.max(0, Math.floor((z + this.map.halfZ + MARGIN) / CELL)));

  /** The middle of a square. */
  at(i: number): [number, number] {
    const flat = i % this.storey;
    return [((flat % this.wide) + 0.5) * CELL - this.map.halfX - MARGIN, (Math.floor(flat / this.wide) + 0.5) * CELL - this.map.halfZ - MARGIN];
  }

  /** The nearest square a kart can stand on, at about this height. */
  near(x: number, y: number, z: number): number {
    const [c, r] = [this.column(x), this.row(z)];
    let best = -1;
    let least = Infinity;
    for (let ring = 0; ring < 7 && (best < 0 || ring < 2); ring++) for (let dr = -ring; dr <= ring; dr++) for (let dc = -ring; dc <= ring; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring || c + dc < 0 || r + dr < 0 || c + dc >= this.wide || r + dr >= this.deep) continue;
      for (let floor = 0; floor < this.storey * 2; floor += this.storey) {
        const i = floor + (r + dr) * this.wide + c + dc;
        if (!this.open[i]) continue;
        const [px, pz] = this.at(i);
        const far = Math.hypot(px - x, pz - z) + Math.abs(this.height[i] - y) * 5;
        if (far < least) [least, best] = [far, i];
      }
    }
    return best;
  }

  /** The cost of driving to `goal` from every square. With `until`, it stops once that square is known, and squares further off may be too high. */
  search(goal: number, until = -1, into: Float32Array<ArrayBuffer> = new Float32Array(this.storey * 2)): Float32Array<ArrayBuffer> {
    into.fill(OFF);
    if (goal < 0) return into;
    const { buckets } = this;
    let last = 0;
    (buckets[0] ??= []).push(goal);
    into[goal] = 0;
    for (let b = 0; b <= last; b++) {
      const bucket = buckets[b];
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) {
        const i = bucket[k];
        const cost = into[i];
        if (Math.floor(cost / BUCKET) !== b) continue;
        if (i === until) {
          for (let q = b; q <= last; q++) if (buckets[q]) buckets[q].length = 0;
          return into;
        }
        for (let n = this.from[i]; n < this.from[i + 1]; n++) {
          const j = this.to[n];
          const apart = Math.abs((i % this.storey) - (j % this.storey));
          const next = cost + (apart === 1 || apart === this.wide ? 1 : Math.SQRT2) * CELL * (1 + this.extra[j]);
          if (next >= into[j]) continue;
          into[j] = next;
          const at = Math.floor(next / BUCKET);
          (buckets[at] ??= []).push(j);
          last = Math.max(last, at);
        }
      }
      bucket.length = 0;
    }
    return into;
  }

  /** The same for somewhere that never moves, such as a crate. Worked out once. */
  route(x: number, y: number, z: number): Float32Array {
    const goal = this.near(x, y, z);
    let field = this.known.get(goal);
    if (!field) this.known.set(goal, field = this.search(goal));
    return field;
  }

  /** The furthest point along a route that can be driven to in a straight line. Null at its end, or off the map. */
  ahead(start: number, route: Float32Array, metres: number): [number, number] | null {
    if (start < 0) return null;
    const [x, z] = this.at(start);
    let i = start;
    let best = start;
    for (let k = 0; k < metres; k++) {
      let next = i;
      for (let n = this.from[i]; n < this.from[i + 1]; n++) if (route[this.to[n]] < route[next]) next = this.to[n];
      if (next === i) break;
      i = next;
      const [px, pz] = this.at(i);
      if (k > 1 && !this.straight(x, this.height[start], z, px, pz)) break;
      best = i;
    }
    return best === start ? null : this.at(best);
  }

  /** Whether a kart can drive straight from one place to the other. */
  straight(x0: number, y0: number, z0: number, x1: number, z1: number): boolean {
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / CELL);
    let y = y0;
    for (let k = 1; k <= steps; k++) {
      const i = this.row(z0 + ((z1 - z0) * k) / steps) * this.wide + this.column(x0 + ((x1 - x0) * k) / steps);
      const on = [i, i + this.storey].find((j) => this.open[j] && Math.abs(this.height[j] - y) <= STEP);
      if (on === undefined) return false;
      y = this.height[on];
    }
    return true;
  }
}

const built = new Map<string, Nav>();
/** The shared map of a place, with the way to each of its crates. Takes a moment the first time, so call it before a match needs it. */
export function navOf(map: ArenaMap): Nav {
  const key = `${map.id} ${map.revision}`;
  let nav = built.get(key);
  if (!nav) {
    built.set(key, nav = new Nav(map));
    for (const p of [...map.pickups, ...map.pads]) nav.route(p.x, p.y ?? 0, p.z);
  }
  return nav;
}
