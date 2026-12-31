import { circleVsBox, type Contact } from '../collision';
import { forwardSpeed, type KartState } from '../kart';
import { clamp, wrapAngle } from '../math';
import { meetsKart, sameLevel } from '../relief';
import { SIM } from '../tuning';
import { clearStrikes, HOLD, isAiming, strikeOrder, toLegal } from './airstrike';
import { catchTiming, sizeOf, thrownBy } from './chappal';
import { AIRSTRIKE, BAT, CHAPPAL, COMBAT, CONTROL, FLAMETHROWER, HORN, PARCEL, ROCKET, STEALTH, TOW, UTHA, ticks } from './config';
import { isHidden } from './cloak';
import { splitLeft, splitOf, swapOrder, swapTarget } from './doubles';
import { allied } from './damage';
import { holdsMaaro, holdsOffer, holdsRuko, slamsNow, throwsNow } from './hands';
import { liftOf } from './lift';
import { canCollect, isOffered, strikeWaits } from './paisa';
import { carriedBy } from './parcels';
import type { Dummy } from './practice';
import { exposed } from './sweep';
import { canHook, towOf } from './tow';
import type { Arena, Body, CombatInput, Fighter, Projectile, SwapOrder, World } from './types';
import { chooseSpawn, NO_COMBAT_INPUT, spawnFighter } from './world';

/**
 * Practice dummies that hunt the player as a squad. They only ever press the controls a player has, so every weapon
 * works the same for them. Being on one side, they cannot hurt each other.
 */
export type SparLevel = 'easy' | 'hard';

interface Skill {
  /** Cruising speed in m/s. */
  speed: number;
  boosts: boolean;
  /** Seconds a target must stay in the sights before firing, and between attacks. */
  reaction: number;
  rest: number;
  /** Longest unbroken burst with a held weapon, in seconds. */
  burst: number;
  /** How far the aim wanders to either side, in radians. */
  wander: number;
  /** Share of a moving target's travel that it aims ahead by. */
  lead: number;
  /** Swings the bat at incoming shots. */
  returns: boolean;
  /** Shortest time between two of them opening fire, in seconds. All may aim at once, but they take turns. */
  pace: number;
}

export const SPARRING: Record<SparLevel, Skill> = {
  easy: { speed: 17, boosts: false, reaction: 0.45, rest: 2, burst: 0.7, wander: 0.06, lead: 0.5, returns: false, pace: 1.6 },
  hard: { speed: 22, boosts: true, reaction: 0.15, rest: 0.7, burst: 2, wander: 0.02, lead: 1, returns: true, pace: 0.6 },
};

// Finding the way

const SQUAD = 1;
const RIVALS = ['Bijli', 'Rocky', 'Chilli', 'Turbo', 'Nitro'];
/** How far from the player they circle between attacks. */
const ORBIT = 13;

const CELL = 1.5;
/** Room kept around a kart, and the wider gap it would rather have. */
const TIGHT = 1.35;
const ROOMY = 2.4;
/** Ramp height below which a kart can simply roll on from the sand. */
const TOE = 0.6;

interface Spot { x: number; z: number; layer: number }

/** A grid of places a kart fits. Layer 0 is the lowest floor, layer 1 the top of a deck and its ramps. */
export class Routes {
  private cols: number;
  private rows: number;
  private size: number;
  private x0: number;
  private z0: number;
  /** 0 is blocked, 1 is tight, 2 is open. */
  private room: Uint8Array;
  private cost: Float64Array;
  private from: Int32Array;

  constructor(private arena: Arena) {
    let [x, z] = [0, 0];
    for (const s of arena.solids) {
      x = Math.max(x, Math.abs(s.x) + 2);
      z = Math.max(z, Math.abs(s.z) + 2);
    }
    this.x0 = -x;
    this.z0 = -z;
    this.cols = Math.ceil((2 * x) / CELL) + 1;
    this.rows = Math.ceil((2 * z) / CELL) + 1;
    this.size = this.cols * this.rows;
    const layers = arena.relief ? 2 : 1;
    this.room = new Uint8Array(this.size * layers);
    this.cost = new Float64Array(this.size * layers);
    this.from = new Int32Array(this.size * layers);
    const probe = { y: 0 } as KartState;
    const out: Contact = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
    for (let n = 0; n < this.room.length; n++) {
      const at = this.spot(n);
      const over = arena.relief?.over(at.x, at.z) ?? false;
      // Under a ramp is solid. Under the flat part of a deck is a way through.
      if (at.layer ? !over : over && Math.abs(at.x) > arena.relief!.deck.flat) continue;
      probe.y = at.layer ? arena.relief!.height(at.x) : 0;
      const near = arena.solids.filter((s) => meetsKart(s, probe));
      if (near.some((s) => circleVsBox(at.x, at.z, TIGHT, s, out))) continue;
      this.room[n] = near.some((s) => circleVsBox(at.x, at.z, ROOMY, s, out)) ? 1 : 2;
    }
  }

  private spot(n: number): Spot {
    const layer = Math.floor(n / this.size);
    const i = n % this.size;
    return { x: this.x0 + (i % this.cols) * CELL, z: this.z0 + Math.floor(i / this.cols) * CELL, layer };
  }

  layerOf(x: number, y: number, z: number): number {
    const { relief } = this.arena;
    return relief?.over(x, z) && y >= relief.height(x) - 1 ? 1 : 0;
  }

  private node(x: number, z: number, layer: number): number {
    const c = Math.round((x - this.x0) / CELL);
    const r = Math.round((z - this.z0) / CELL);
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : layer * this.size + r * this.cols + c;
  }

  private free(x: number, z: number, layer: number) {
    const n = this.node(x, z, layer);
    return n >= 0 && this.room[n] > 0;
  }

  fits(x: number, y: number, z: number): boolean {
    return this.free(x, z, this.layerOf(x, y, z));
  }

  /** The closest place that fits, for a kart pressed against something. */
  private nearest(x: number, y: number, z: number): number {
    const layer = this.layerOf(x, y, z);
    let best = -1;
    let least = Infinity;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const n = this.node(x + dx * CELL, z + dz * CELL, layer);
      if (n < 0 || !this.room[n]) continue;
      const at = this.spot(n);
      const d = Math.hypot(at.x - x, at.z - z);
      if (d < least) [best, least] = [n, d];
    }
    return best;
  }

  /** Whether a kart could drive straight there. */
  straight(a: Spot, b: Spot): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2));
    for (let i = 1; i <= steps; i++) {
      const [x, z] = [a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps];
      if (!this.free(x, z, a.layer) && !this.free(x, z, b.layer)) return false;
    }
    return true;
  }

  /** Places to pass on the way, or null when there is no way. A deck may be left over its open side, but not joined there. */
  find(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Spot[] | null {
    const start = this.nearest(ax, ay, az);
    const goal = this.nearest(bx, by, bz);
    if (start < 0 || goal < 0) return null;
    const { cost, from, room, cols, size } = this;
    cost.fill(Infinity);
    const end = this.spot(goal);
    const ahead = (n: number) => {
      const at = this.spot(n);
      return Math.hypot(at.x - end.x, at.z - end.z) / CELL;
    };
    const heap: [number, number][] = [];
    const add = (n: number, total: number) => {
      let i = heap.push([total, n]) - 1;
      for (let up = (i - 1) >> 1; i > 0 && heap[up][0] > heap[i][0]; i = up, up = (i - 1) >> 1) [heap[i], heap[up]] = [heap[up], heap[i]];
    };
    const take = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let small = i;
          for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[small][0]) small = c;
          if (small === i) break;
          [heap[i], heap[small]] = [heap[small], heap[i]];
          i = small;
        }
      }
      return top;
    };
    cost[start] = 0;
    from[start] = -1;
    add(start, ahead(start));
    while (heap.length) {
      const [total, n] = take();
      if (n === goal) break;
      if (total > cost[n] + ahead(n) + 1e-9) continue;
      const here = this.spot(n);
      const col = (n % size) % cols;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if ((!dx && !dz) || col + dx < 0 || col + dx >= cols) continue;
        const flat = (n % size) + dz * cols + dx;
        if (flat < 0 || flat >= size) continue;
        for (let layer = 0; layer * size < room.length; layer++) {
          const m = layer * size + flat;
          if (!room[m] || (layer !== here.layer && !this.joins(here, this.spot(m)))) continue;
          const next = cost[n] + Math.hypot(dx, dz) * (room[m] === 1 ? 2.5 : 1);
          if (next >= cost[m]) continue;
          cost[m] = next;
          from[m] = n;
          add(m, next + ahead(m));
        }
      }
    }
    if (cost[goal] === Infinity) return null;
    const way: Spot[] = [];
    for (let n = goal; n >= 0; n = from[n]) way.push(this.spot(n));
    return way.reverse();
  }

  /** Whether a kart can pass between the layers here. */
  private joins(a: Spot, b: Spot): boolean {
    const relief = this.arena.relief!;
    const [up, down] = a.layer ? [a, b] : [b, a];
    if (relief.over(down.x, down.z)) return false;
    return a.layer === 1 || relief.height(up.x) < TOE;
  }
}

// Fighting

interface Mind {
  /** Place in the squad, which sets the side it circles to. */
  seat: number;
  /** Ticks until it looks for the way again. */
  replan: number;
  way: Spot[] | null;
  crate: number;
  /** Ticks the target has been in the sights, until the next attack, of the current burst, and since the item was collected. */
  sighted: number;
  /** Ticks for which it still counts as aiming at the player, so the warning does not flicker. */
  aimed: number;
  rest: number;
  burst: number;
  carried: number;
  stuck: number;
  reverse: number;
  /** Which body it goes for while the player has doubles out, and of which split. It stays on that one until it pops. */
  body: number;
  split: number;
  swapAt: number;
}
/** Who it is after, as they look. With the player in hiding, that is where they were last seen, standing still. */
interface Prey extends Pick<Fighter, 'kart' | 'protection' | 'control'>, Body { hidden: boolean; hookable: boolean }
const POUNCE = STEALTH.dash.length * 0.9;
const fresh = (seat: number): Mind => ({ seat, replan: 0, way: null, crate: -1, sighted: 0, aimed: 0, rest: 0, burst: 0, carried: 0, stuck: 0, reverse: 0, body: -1, split: 0, swapAt: 0 });

const away = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(b.x - a.x, b.z - a.z);

export class Sparring {
  private routes: Routes;
  private minds = new Map<Fighter, Mind>();
  private skill: Skill;
  /** World tick from which someone may open fire again. */
  private turn = 0;
  /** The player as last seen, so nobody follows one who is hidden. */
  private last: KartState;
  private seenAt = -1;
  /** Whom the one that is being steered is after. */
  private prey!: Prey;

  /** Puts every dummy into the fight, at full health on a clear spot. `endDrill` takes them out again. */
  constructor(private world: World, private player: Fighter, dummies: readonly Dummy[], readonly level: SparLevel) {
    this.routes = new Routes(world.arena);
    this.skill = SPARRING[level];
    this.last = { ...player.kart };
    clearStrikes(world);
    world.parcels.length = world.splits.length = world.fakes.length = 0;
    dummies.forEach((d, seat) => {
      const { fighter } = d;
      fighter.team = SQUAD;
      fighter.name = RIVALS[seat % RIVALS.length];
      fighter.kos = fighter.deaths = 0;
      d.order = null;
      fighter.home = null;
      fighter.collects = true;
      spawnFighter(world, fighter, chooseSpawn(world, fighter), COMBAT.protection);
      this.minds.set(fighter, fresh(seat));
    });
  }

  /** Whether this one has the player in its sights right now. */
  aiming(id: number): boolean {
    for (const [f, mind] of this.minds) if (f.id === id) return f.alive && !!f.weapon && mind.aimed > 0;
    return false;
  }

  /** Picks a body to go for. Real or not, it cannot tell. */
  private pick(f: Fighter, mind: Mind): Prey {
    const { world, player } = this;
    const hidden = isHidden(world, player);
    if (!hidden && this.seenAt !== world.tick) {
      this.seenAt = world.tick;
      Object.assign(this.last, player.kart);
    }
    if (hidden) Object.assign(this.last, { vx: 0, vz: 0 });
    const { id, alive, protection, control } = player;
    const real = { id, alive, protection, control, hidden, kart: hidden ? this.last : player.kart, hookable: canHook(world, player) };
    const s = splitOf(world, player);
    if (!s) return real;
    const all = [{ slot: s.slot, prey: real as Prey }, ...s.doubles.map((d) => ({ slot: d.slot, prey: { id: d.id, alive: true, protection: 0, control: null, hidden: false, kart: d.kart, hookable: !d.tow } as Prey }))];
    let at = mind.split === s.id ? all.find((o) => o.slot === mind.body) : undefined;
    if (!at) at = all.reduce((best, o) => (away(f.kart, o.prey.kart) < away(f.kart, best.prey.kart) ? o : best));
    [mind.split, mind.body] = [s.id, at.slot];
    return at.prey;
  }

  /** Changes places with a double once the player is near, or before time is up. */
  private swap(f: Fighter, mind: Mind, range: number): SwapOrder | null {
    const { world } = this;
    const s = splitOf(world, f);
    if (!s || s.swapped || world.tick < mind.swapAt || splitLeft(world, s) > (range < 16 ? 6.5 : 3) || swapTarget(world, f)?.reason !== null) return null;
    mind.swapAt = world.tick + ticks(0.4);
    return swapOrder(world, f);
  }

  steer({ fighter: f }: Dummy): CombatInput {
    const { world, skill } = this;
    const mind = this.minds.get(f)!;
    if (!f.alive) {
      Object.assign(mind, fresh(mind.seat));
      return NO_COMBAT_INPUT;
    }
    if (mind.rest > 0) mind.rest--;
    // An investment is no weapon: whoever holds one is out for a crate.
    const armed = !!f.weapon && f.weapon !== 'paisa';
    if (armed) mind.carried++;
    else mind.carried = mind.sighted = mind.aimed = mind.burst = 0;
    const player = this.prey = this.pick(f, mind);
    const foe = player.alive ? player : null;
    const k = f.kart;
    // Straight at the player to attack. In between, round to its own side of them, so they are never all in one place.
    // Someone else's bomb goes back to the player by the shortest way, whatever is in the slot.
    const hot = !!foe && !!carriedBy(world, f.id);
    const ready = hot || ((!!f.absorb || !!f.ruko) && !!foe) || (armed && !!foe && mind.rest <= ticks(0.4));
    const goal = !armed && !hot ? this.crate(f, mind) : ready ? player.kart : this.side(mind.seat);

    const seen = !!foe && !foe.hidden && sameLevel(k.y, foe.kart.y) && exposed(world.arena, k.x, k.y + COMBAT.bodyHeight, k.z, foe);
    const range = foe ? away(k, foe.kart) : Infinity;
    // Aim with the whole kart, as everyone must.
    const flight = f.weapon === 'rocket' || f.weapon === 'ruko' ? range / ROCKET.speed : f.weapon === 'grenade' ? 0.8 : f.weapon === 'parcel' ? range / PARCEL.speed
      : f.weapon === 'controlUday' ? range / CONTROL.speed : f.weapon === 'tow' ? range / TOW.speed : f.weapon === 'stealth' ? STEALTH.dash.tell + range / STEALTH.dash.speed
      : f.weapon === 'chappal' ? range / (CHAPPAL.speed * sizeOf(f.catches) + Math.max(0, forwardSpeed(k))) : 0;
    const lead = foe ? flight * skill.lead : 0;
    const wander = Math.sin(world.tick * 0.021 + f.id * 2.4) * skill.wander;
    const bearing = foe ? wrapAngle(Math.atan2(foe.kart.x + foe.kart.vx * lead - k.x, foe.kart.z + foe.kart.vz * lead - k.z) - k.yaw) : 0;
    const fire = this.trigger(f, mind, seen, range, bearing + wander);

    const ahead = hot ? 0 : lead;
    const direct = ready && seen && range < 38 && this.routes.straight(this.here(k), this.here(foe!.kart));
    const to = direct ? { x: foe!.kart.x + foe!.kart.vx * ahead, z: foe!.kart.z + foe!.kart.vz * ahead } : this.follow(k, goal, mind);
    const error = wrapAngle(Math.atan2(to.x - k.x, to.z - k.z) - k.yaw + (direct ? wander : 0));
    // Lifted, it can only turn and push. The driving keys would tip its nose.
    const controls = k.air && liftOf(world, f) ? { ...NO_COMBAT_INPUT, steer: clamp(-error * 3, -1, 1), boost: skill.boosts && Math.abs(error) < 0.4 && away(k, to) > 4 && k.fuel > 20, fire }
      : { ...this.drive(k, error, away(k, to), direct && range < 9 && !hot, mind), fire };
    const swap = f.weapon === 'decoys' && this.swap(f, mind, range);
    if (swap) return { ...controls, swap };
    return f.weapon === 'airstrike' && !isOffered(f) ? { ...controls, ...this.bomb(f, mind, foe, range) } : controls;
  }

  private here(k: KartState): Spot {
    return { x: k.x, z: k.z, layer: this.routes.layerOf(k.x, k.y, k.z) };
  }

  /** The best crate to drive to: near, ready soon, and not already another dummy's. */
  private crate(f: Fighter, mind: Mind) {
    const { pickups } = this.world;
    const worth = (id: number) => {
      const p = pickups[id];
      // Near the player too, so arming up does not take it out of the fight.
      let d = away(f.kart, p) + away(this.prey.kart, p) * 0.35 + (p.wait / SIM.tickRate) * 10 + (sameLevel(f.kart.y, p.y) ? 0 : 20) - (id === mind.crate ? 6 : 0);
      for (const [other, m] of this.minds) if (other !== f && canCollect(other) && m.crate === id) d += 25;
      return d;
    };
    const old = mind.crate;
    mind.crate = pickups.reduce((best, p) => (best < 0 || worth(p.id) < worth(best) ? p.id : best), -1);
    if (old !== mind.crate) mind.replan = 0;
    return pickups[mind.crate];
  }

  /** Where to point next: the furthest place on the way that can be reached in a straight line. */
  private follow(k: KartState, goal: { x: number; y: number; z: number }, mind: Mind): { x: number; z: number } {
    if (--mind.replan <= 0) {
      mind.way = this.routes.find(k.x, k.y, k.z, goal.x, goal.y, goal.z);
      mind.replan = ticks(0.4);
    }
    const here = this.here(k);
    let next: { x: number; z: number } | undefined;
    for (const spot of mind.way ?? []) {
      const d = away(k, spot);
      if (d > 14) break;
      if (d > 2.5 && this.routes.straight(here, spot)) next = spot;
    }
    return next ?? mind.way?.[Math.min(2, mind.way.length - 1)] ?? goal;
  }

  private drive(k: KartState, error: number, distance: number, close: boolean, mind: Mind): CombatInput {
    const { skill } = this;
    const speed = forwardSpeed(k);
    mind.stuck = mind.reverse === 0 && Math.hypot(k.vx, k.vz) < 1 ? mind.stuck + 1 : 0;
    if (mind.stuck > ticks(0.6)) mind.reverse = ticks(0.7);
    if (mind.reverse > 0) {
      mind.reverse--;
      return { ...NO_COMBAT_INPUT, brake: true, steer: clamp(error * 3, -1, 1) };
    }
    const turn = Math.abs(error);
    let target: number = turn > 1.2 ? 5 : turn > 0.5 ? 9 : skill.speed;
    if (close) target = Math.min(target, 9);
    const boost = skill.boosts && turn < 0.12 && distance > 11 && !close && k.fuel > 20;
    return { ...NO_COMBAT_INPUT, throttle: speed < target || boost, brake: speed > target + 4 && !boost, steer: clamp(-error * 3, -1, 1), boost };
  }

  /** Aims an airstrike at where the player should be when it arrives, and calls it after a moment. The squad takes turns with it too. */
  private bomb(f: Fighter, mind: Mind, foe: Prey | null, range: number): Pick<CombatInput, 'fire' | 'strike'> {
    const { world, skill } = this;
    // It may bomb where a hidden player was last seen. It never knows better.
    if (!foe || strikeWaits(world, f) || range < AIRSTRIKE.width + 4 || range > 60) return { fire: false };
    if (!f.aim) return { fire: !f.fireHeld && mind.rest === 0 && world.tick >= this.turn && !foe.protection };
    if (!isAiming(f) || f.aim.held < HOLD + ticks(0.3 + skill.reaction)) return { fire: true };
    const t = (AIRSTRIKE.warning + AIRSTRIKE.run / 2) * 0.7 * skill.lead;
    const off = Math.sin(world.tick * 0.021 + f.id * 2.4) * skill.wander * range;
    const at = toLegal(world.arena, foe.kart.x + foe.kart.vx * t + off, foe.kart.z + foe.kart.vz * t - off);
    this.turn = world.tick + ticks(skill.pace);
    mind.rest = ticks(skill.rest);
    return { fire: false, strike: strikeOrder(world, f, at.x, at.z) ?? undefined };
  }

  /** Whether to press the weapon control. */
  private trigger(f: Fighter, mind: Mind, seen: boolean, range: number, bearing: number): boolean {
    const { skill } = this;
    const { weapon } = f;
    if (weapon === 'paisa') return f.ammo > 0 && !f.fireHeld;
    // They never gamble: what they hold is there to be fought with.
    if (isOffered(f)) return holdsOffer(f, false);
    if (f.stack?.lock && f.fireHeld) return false;
    // That one has its own way. See `bomb`.
    if (weapon === 'airstrike') return false;
    if (weapon === 'chappal' && !f.ammo) {
      // In the air. The good ones catch it, half way through the moment in which they can.
      const p = thrownBy(this.world, f);
      const due = p && catchTiming(this.world, p);
      return skill.returns && !!due?.open && due.ticks <= ticks(CHAPPAL.window / 2) && !f.fireHeld;
    }
    const off = Math.abs(bearing);
    if (weapon === 'tow' && !f.ammo) {
      const on = towOf(this.world, f);
      return on?.role === 'owner' && !f.fireHeld && throwsNow(this.world, on.tow, []);
    }
    if (weapon === 'utha' && !f.ammo) return this.prey.alive && !this.prey.hidden && slamsNow(this.world, f, [this.prey.kart], skill.reaction);
    if (f.cloak) return !f.cloak.dash && !f.fireHeld && seen && range < POUNCE && !this.prey.protection && off < Math.atan2(1.6, range);
    if (weapon === 'decoys' && !f.ammo) return false;
    if (f.absorb) return holdsMaaro(this.world, f, seen ? range : Infinity, off);
    if (f.ruko) return holdsRuko(this.world, f, seen && !this.crowded(f, range) ? range : Infinity, off);
    // A shot at a protected player, or into the back of a friend, is wasted.
    const open = seen && !this.prey.protection && !this.crowded(f, range);
    let good = false;
    switch (weapon) {
      case null: break;
      case 'rocket': good = open && range > 7 && range < 38 && off < 0.09; break;
      case 'parcel': good = open && range < 38 && off < 0.09 && !carriedBy(this.world, this.player.id); break;
      // Out of the player's face first, or while they cannot be seen themselves.
      case 'stealth': good = this.prey.alive && range > 8 && range < 45; break;
      case 'decoys': good = open && range < 30; break;
      case 'controlUday': good = open && range < 38 && off < 0.09 && !this.prey.control; break;
      case 'chappal': good = open && range < CHAPPAL.range && off < 0.12; break;
      case 'machineGun': good = open && range < 38 && off < 0.12; break;
      case 'grenade': good = open && range > 9 && range < 22 && off < 0.2; break;
      case 'flamethrower': good = open && range < FLAMETHROWER.range - 0.5 && off < 0.4; break;
      case 'horn': good = open && range < HORN.range - 2 && off < 0.6; break;
      // For someone on its tail, or simply left behind on the way.
      case 'landmine': good = (seen && range < 11 && off > 2.2) || mind.carried > ticks(7); break;
      case 'shield': good = this.incoming(f, 1) || (seen && range < 12 && f.hp < 70) || mind.carried > ticks(6); break;
      case 'bat': good = open && range < BAT.reach && off < BAT.halfArc; break;
      case 'tow': good = open && range < TOW.range * 0.85 && off < 0.08 && this.prey.hookable && !towOf(this.world, f); break;
      case 'utha': good = open && range < UTHA.radius * 0.75 && !liftOf(this.world, f); break;
      case 'ruko': good = this.incoming(f, 0.6) || mind.carried > ticks(7); break;
      case 'maaro': good = this.incoming(f, 0.6) || (seen && range < 14 && f.hp < 80) || mind.carried > ticks(7); break;
    }
    const strikes = weapon !== 'shield' && weapon !== 'landmine' && weapon !== 'maaro' && weapon !== 'ruko' && weapon !== 'stealth' && weapon !== 'decoys';
    mind.aimed = strikes && good ? ticks(0.25) : Math.max(0, mind.aimed - 1);
    // Nobody saves an item for ever: a rough shot after a while, and later any shot, to be free for the next crate.
    if (weapon && mind.carried > ticks(10)) good ||= (open && range < 38 && off < 0.5) || mind.carried > ticks(16);
    // Saving itself does not wait for a careful aim.
    if (weapon === 'bat' && skill.returns && this.incoming(f, 0.16)) return !f.fireHeld;
    // A moment out of line does not start the count again.
    mind.sighted = good ? mind.sighted + 1 : Math.max(0, mind.sighted - 2);
    const held = weapon === 'machineGun' || weapon === 'flamethrower';
    if (held && mind.burst > 0) {
      // Finish the burst, unless the target got away.
      if (--mind.burst === 0 || !good) {
        mind.burst = 0;
        mind.rest = ticks(skill.rest);
        return false;
      }
      return true;
    }
    if (!good || mind.rest > 0 || mind.sighted < ticks(skill.reaction) || f.fireHeld || f.cooldown > 0) return false;
    if (strikes && this.world.tick < this.turn) return false;
    if (strikes) this.turn = this.world.tick + ticks(skill.pace);
    if (held) mind.burst = ticks(skill.burst);
    else mind.rest = ticks(skill.rest);
    return true;
  }

  /** This one's place on a slowly turning ring around the player. */
  private side(seat: number) {
    const { x, y, z } = this.prey.kart;
    const a = (seat / this.minds.size) * Math.PI * 2 + this.world.tick * 0.004;
    const at = { x: x + Math.sin(a) * ORBIT, y, z: z + Math.cos(a) * ORBIT };
    return this.routes.fits(at.x, at.y, at.z) ? at : this.prey.kart;
  }

  /** Whether a friend is in the way of a shot at the player. */
  private crowded(f: Fighter, range: number): boolean {
    const { x, z } = f.kart;
    const [ux, uz] = [(this.prey.kart.x - x) / range, (this.prey.kart.z - z) / range];
    for (const o of this.minds.keys()) {
      if (o === f || !o.alive) continue;
      const [dx, dz] = [o.kart.x - x, o.kart.z - z];
      const along = dx * ux + dz * uz;
      if (along > 0 && along < range && Math.abs(dx * uz - dz * ux) < COMBAT.hitRadius + 0.4) return true;
    }
    return false;
  }

  /** Whether a shot that can hurt this kart will reach it within so many seconds. */
  private incoming(f: Fighter, seconds: number): boolean {
    const { x, y, z, vx, vz } = f.kart;
    const { projectiles, fakes } = this.world;
    // A fake shot looks like any other.
    return [...projectiles, ...fakes as unknown as Projectile[]].some((p) => {
      if (p.bomb || p.owner === f.id || allied(this.world, f, p.owner) || !sameLevel(p.y, y + COMBAT.bodyHeight)) return false;
      const [dx, dz, ux, uz] = [x - p.x, z - p.z, p.vx - vx, p.vz - vz];
      const speed = Math.hypot(ux, uz);
      const along = (dx * ux + dz * uz) / (speed || 1);
      return along > 0 && along < speed * seconds + BAT.reach && Math.abs(dx * uz - dz * ux) / (speed || 1) < 2;
    });
  }
}
