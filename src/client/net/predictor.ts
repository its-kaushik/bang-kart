import type { CombatEvent, CombatInput, Double, Fighter, StrikeOrder, SwapOrder, World } from '../../shared/combat/types';
import { addFighter, changeMap, createWorld, stepWorld } from '../../shared/combat/world';
import type { KartState } from '../../shared/kart';
import type { ArenaMap } from '../../shared/map';
import { DEFAULT_MAP, findMap } from '../../shared/maps';
import { clamp, wrapAngle } from '../../shared/math';
import { decodeWorld } from '../../shared/net/codec';
import { NET } from '../../shared/net/config';
import { DROPPED, inputAt, STEER_BITS } from '../../shared/net/rules';
import { SIM } from '../../shared/tuning';

export interface Offset { x: number; y: number; z: number; yaw: number; /** In radians, like `KartState.pitch` and `roll`. */ pitch: number; roll: number }

/** How long a guessed event waits for the server to confirm it, in ms. */
const CLAIM = 1500;
/** Ticks without a snapshot before the clock stops and waits. */
const STALL = SIM.tickRate;
/** Shown on a guess, and then not again when the server confirms it. */
const GUESSED = new Set<CombatEvent['type']>(['fire', 'shot', 'activate', 'explosion', 'pickup', 'padTaken', 'driftBoost', 'jump', 'flip', 'land', 'batHit', 'hornPush', 'ram', 'chappalCatch', 'decoyPop', 'towFling', 'maaroRelease', 'rukoCatch', 'rukoRelease', 'paisaBank', 'slamLock', 'slamDenied', 'dash', 'dashEnd']);
/** A correction can make the same moment come round a second time. These happen once, whatever the replay says. */
const ONCE = new Set<CombatEvent['type']>(['explosion', 'pickup', 'padTaken', 'driftBoost', 'jump', 'flip', 'land', 'batHit', 'hornPush', 'ram', 'chappalCatch', 'decoyPop', 'towFling', 'maaroRelease', 'rukoCatch', 'rukoRelease', 'paisaBank', 'slamLock', 'dash', 'dashEnd']);
const REPLAY = 500;

/** Whether two reports are of the same moment, allowing for a slightly different place. */
function same(a: CombatEvent, b: CombatEvent) {
  if (a.type !== b.type) return false;
  if (a.type === 'pickup') return a.pickup === (b as typeof a).pickup && a.fighter === (b as typeof a).fighter;
  if (a.type === 'padTaken') return a.pad === (b as typeof a).pad;
  if (a.type === 'ram') {
    // The guess and the server may disagree about who was faster in a mutual one.
    const o = b as typeof a;
    return (a.attacker === o.attacker && a.target === o.target) || (a.attacker === o.target && a.target === o.attacker);
  }
  if (a.type === 'chappalCatch') return a.catches === (b as typeof a).catches;
  if (a.type === 'decoyPop') return a.control === (b as typeof a).control && a.index === (b as typeof a).index;
  if (a.type === 'towFling') return a.tow === (b as typeof a).tow;
  if (a.type === 'maaroRelease') return a.use === (b as typeof a).use;
  if (a.type === 'rukoCatch') return a.shot === (b as typeof a).shot;
  // The guess may have had one more or one less in it. Every shot is let go once.
  if (a.type === 'rukoRelease') return a.shots.some((id) => (b as typeof a).shots.includes(id));
  if (a.type === 'paisaBank') return a.investment === (b as typeof a).investment;
  if (a.type === 'slamLock' || a.type === 'slamDenied') return a.use === (b as typeof a).use;
  if (a.type === 'dash' || a.type === 'dashEnd') return a.use === (b as typeof a).use;
  // One with an id goes off once, however far apart the guess and the truth are.
  if (a.type === 'explosion' && (a.source || (b as typeof a).source)) return a.source === (b as typeof a).source;
  if (a.type === 'jump') return a.second === (b as typeof a).second;
  if ('weapon' in a && a.weapon !== (b as typeof a).weapon) return false;
  if (a.type === 'batHit' || a.type === 'hornPush') if (a.target !== (b as typeof a).target) return false;
  if (a.type !== 'explosion' && a.type !== 'batHit' && a.type !== 'hornPush') return true;
  return Math.hypot(a.x - (b as typeof a).x, a.z - (b as typeof a).z) < 4;
}

/**
 * Keeps a copy of the match running slightly ahead of the server, on the same rules.
 *
 * Your own controls act at once. Every snapshot rewinds the copy to the server's state and replays the
 * controls it has not used yet, so the server always wins. Other karts are carried forward to the same moment
 * with the controls they last used, which keeps bumps and aim honest: what you see is what the server checks.
 * Differences are never shown as jumps. They become an offset that is blended away.
 */
export class Predictor {
  readonly world: World = createWorld(findMap(DEFAULT_MAP));
  /** The same object for the life of the page, so views can hold on to it. */
  readonly me: Fighter;
  readonly inputs = new Map<number, CombatInput>();
  /** Where each kart and each double is drawn, relative to the simulation. */
  readonly offsets = new Map<number, Offset>();
  readonly stats = { corrections: 0, largest: 0, snapshots: 0, lead: 0, target: NET.minLead as number, missed: 0, resyncs: 0 };
  /** Multiplier for the local clock. */
  pace = 1;
  /** Called when a kart is moved by a correction, before anything is drawn. */
  onShift: (f: Fighter, dx: number, dy: number, dz: number, dyaw: number) => void = () => undefined;
  /** The same for a double. After a swap, both are called for the body that is now at the wheel of each, so nothing on screen jumps. */
  onShiftDouble: (d: Double, dx: number, dy: number, dz: number, dyaw: number) => void = () => undefined;
  /** Called once for each crate the server says was taken. Guesses never count. */
  onTaken: (pickup: number) => void = () => undefined;

  private started = false;
  /** The newest tick the server has told us about. */
  serverTick = 0;
  private mine = new Map<number, number>();
  /** Airstrikes we asked for, by tick, and the one still to be sent. */
  private orders = new Map<number, StrikeOrder>();
  private order: { tick: number; strike: StrikeOrder } | null = null;
  /** The swap still to be sent. */
  private swap: { tick: number; swap: SwapOrder } | null = null;
  private bits = new Map<number, number>();
  private current = 0;
  private outbox: number[] = [];
  private outFirst = 0;
  private margins: number[] = [];
  private lateRuns = 0;
  /** After a jump of the clock, the server's reports up to this tick are about the time before it. */
  private settledAt = 0;
  private jumped = false;
  private targetAt = 0;
  private lastEvent = 0;
  private incoming: CombatEvent[] = [];
  private claims: { e: CombatEvent; at: number; met: boolean }[] = [];
  private burning = new Set<number>();
  /** Each kart's boost, heat and drift in the newest snapshot. */
  private told = new Map<number, Pick<KartState, 'boosting' | 'drift' | 'burst' | 'heat' | 'overheat'>>();

  constructor() {
    this.me = addFighter(this.world, { name: 'You', at: this.world.arena.spawns[0] });
    this.world.fighters.length = 0;
  }

  get ready() {
    return this.started;
  }

  /** Forget everything about the last match. `fighter` is your kart's id in the new one. */
  begin(fighter: number, map: ArenaMap = findMap(DEFAULT_MAP)) {
    this.rejoin();
    changeMap(this.world, map);
    this.world.fighters.length = 0;
    this.me.id = fighter;
    this.me.alive = false;
    this.lastEvent = 0;
    this.incoming.length = this.claims.length = 0;
    this.burning.clear();
    this.told.clear();
  }

  /** After a dropped connection: keep the match, but line the clocks up again. */
  rejoin() {
    this.started = false;
    this.mine.clear();
    this.orders.clear();
    this.order = this.swap = null;
    this.outbox.length = this.margins.length = 0;
    this.offsets.clear();
    this.lateRuns = this.settledAt = 0;
    this.pace = 1;
  }

  /** The page is hidden or back again: let go of the controls. */
  pause() {
    this.current = DROPPED;
  }

  /** Drops the oldest effects nobody was there to see. */
  trim(most: number) {
    if (this.incoming.length > most) this.incoming.splice(0, this.incoming.length - most);
  }

  /** `rtt` in ms. `waiting` and `missed` are the server's view of our inputs. */
  receive(data: ArrayBuffer, waiting: number, missed: number, firstEvent: number, events: readonly CombatEvent[], rtt: number, now: number) {
    const { world, stats } = this;
    // By body, because two of them can have changed drivers.
    const before = new Map(this.bodies().map(({ body, id, kart: { x, y, z, yaw, pitch, roll }, alive }) => [body, { x, y, z, yaw, pitch, roll, alive, offset: this.offsets.get(id) }]));
    let goal = world.tick;
    const { control } = this.me;
    decodeWorld(data, world, this.bits, (id) => (id === this.me.id ? this.me : { ...structuredClone(this.me), id }));
    this.serverTick = world.tick;
    // A fake crate that has popped stays gone, also while the server has yet to hear of it.
    if (control && this.me.control?.id === control.id) this.me.control.popped |= control.popped;
    this.told = new Map(world.fighters.map(({ id, kart: { boosting, drift, burst, heat, overheat } }) => [id, { boosting, drift, burst, heat, overheat }]));
    stats.snapshots++;
    stats.missed += missed;
    for (const tick of this.mine.keys()) if (tick <= world.tick) this.mine.delete(tick);
    for (const tick of this.orders.keys()) if (tick <= world.tick) this.orders.delete(tick);

    const wasStarted = this.started;
    if (!this.started || goal <= world.tick || goal > world.tick + NET.maxAheadTicks) {
      // First snapshot, or the page was asleep. Start from where our controls can reach the server in time.
      goal = world.tick + Math.min(NET.maxAheadTicks - 5, Math.ceil((rtt / 1000) * SIM.tickRate) + stats.target + 2);
      if (wasStarted) stats.resyncs++;
      this.started = true;
      this.margins.length = this.lateRuns = 0;
      this.settledAt = goal;
      this.pace = 1;
      this.jumped = true;
    } else goal += this.steerClock(goal, waiting, missed, now);

    while (world.tick < goal) this.step(this.mine.get(world.tick + 1) ?? this.current);
    world.events.length = 0;
    stats.lead = goal - this.serverTick;

    const after = this.bodies();
    for (const f of after) {
      const old = before.get(f.body);
      if (!old) {
        this.offsets.delete(f.id);
        continue;
      }
      const [dx, dy, dz, dyaw] = [f.kart.x - old.x, f.kart.y - old.y, f.kart.z - old.z, f.kart.yaw - old.yaw];
      const size = Math.hypot(dx, dy, dz);
      const o = old.offset ?? { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
      const [dpitch, droll] = [wrapAngle(f.kart.pitch - old.pitch), wrapAngle(f.kart.roll - old.roll)];
      const mine = f.id === this.me.id;
      if (f.double) this.onShiftDouble(f.double, dx, dy, dz, dyaw);
      else this.onShift(f.fighter!, dx, dy, dz, dyaw);
      if (!wasStarted || !old.alive || !f.alive || size > (mine ? NET.snapDistance : NET.otherSnapDistance) || Math.abs(dyaw) > 2) this.offsets.delete(f.id);
      else this.offsets.set(f.id, { x: o.x - dx, y: o.y - dy, z: o.z - dz, yaw: o.yaw - dyaw, pitch: wrapAngle(o.pitch - dpitch), roll: wrapAngle(o.roll - droll) });
      if (mine && f.alive && old.alive && wasStarted && size > NET.noticeable) {
        stats.corrections++;
        stats.largest = Math.max(stats.largest, size);
      }
    }
    for (const id of this.offsets.keys()) if (!after.some((f) => f.id === id)) this.offsets.delete(id);

    this.claims = this.claims.filter((c) => now - c.at < CLAIM);
    events.forEach((e, i) => {
      // Numbered, so nothing is ever played twice.
      if (firstEvent + i <= this.lastEvent) return;
      this.lastEvent = firstEvent + i;
      if (e.type === 'pickup') this.onTaken(e.pickup);
      // Rivals do not see fake crates.
      if (e.type === 'decoyPop' && e.fighter !== this.me.id) return;
      if (!this.alreadyShown(e)) this.incoming.push(e);
    });
  }

  /** Every kart on screen, real or not, with a name for its body that a swap does not change. */
  private bodies() {
    const { fighters, splits } = this.world;
    return [
      ...fighters.map((f) => {
        const s = splits.find((o) => o.owner === f.id);
        return { id: f.id, body: s ? `${s.id} ${s.slot}` : `${f.id}`, kart: f.kart, alive: f.alive, fighter: f as Fighter | undefined, double: undefined as Double | undefined };
      }),
      ...splits.flatMap((s) => s.doubles.map((d) => ({ id: d.id, body: `${s.id} ${d.slot}`, kart: d.kart, alive: d.alive, fighter: undefined, double: d as Double | undefined }))),
    ];
  }

  /** Keeps a few of our inputs waiting at the server: enough to hide jitter, no more. Returns ticks to skip. */
  private steerClock(goal: number, waiting: number, missed: number, now: number): number {
    const { stats, world } = this;
    // A page that froze gets a pile of old reports at once. Acting on each would throw the clock far ahead.
    if (world.tick < this.settledAt) return 0;
    if (missed > 0 && now - this.targetAt > 500) {
      stats.target = Math.min(NET.maxLead, stats.target + 1);
      this.targetAt = now;
    } else if (now - this.targetAt > 6000) {
      stats.target = Math.max(NET.minLead, stats.target - 1);
      this.targetAt = now;
    }
    this.margins.push(waiting);
    if (this.margins.length > 12) this.margins.shift();
    this.lateRuns = waiting < 0 ? this.lateRuns + 1 : 0;
    if (this.lateRuns >= NET.lateRuns) {
      this.lateRuns = this.margins.length = 0;
      stats.resyncs++;
      const skip = Math.min(20, stats.target - waiting);
      this.settledAt = goal + skip;
      this.pace = 1;
      this.jumped = true;
      return skip;
    }
    const spare = Math.min(...this.margins) - stats.target;
    this.pace = 1 - clamp(spare * 0.012, -NET.maxDrift, NET.maxBrake);
    return 0;
  }

  private step(mine: number) {
    const { world, inputs } = this;
    const tick = world.tick + 1;
    const known = tick - this.serverTick <= NET.maxProjection * SIM.tickRate;
    inputs.clear();
    for (const f of world.fighters) {
      let b = f === this.me ? mine : known ? this.bits.get(f.id) ?? 0 : DROPPED;
      // People steer in taps. Holding their last turn for long throws them far off the line they really take.
      if (f !== this.me && known && tick - this.serverTick > NET.steerHold) b &= ~STEER_BITS;
      inputs.set(f.id, inputAt(tick, b, f === this.me ? this.orders.get(tick) : undefined));
    }
    stepWorld(world, inputs, false, this.me);
  }

  /**
   * Whether to show a kart's rocket firing. Your own follows your keys. For anyone else it is the server's last word,
   * not the guess past it: one late snapshot makes the guess let go of every key, which would chop a boost into several.
   */
  firing(f: Fighter): boolean {
    return this.shown(f).boosting > 0;
  }

  /** The boost and drift to show for a kart, for the same reason. Works with everything in boost.ts and drift.ts that reads one. */
  shown(f: Fighter): KartState {
    return f === this.me ? f.kart : { ...f.kart, ...this.told.get(f.id) };
  }

  /** The server has gone quiet for too long to keep guessing. */
  get stalled() {
    return this.started && this.world.tick - this.serverTick > STALL + this.stats.target;
  }

  /** Seconds the local clock should move for a frame that took `dt`. */
  elapsed(dt: number): number {
    // A jump has already made up for the time the page lost, so that time must not run a second time.
    if (this.jumped) dt = Math.min(dt, SIM.dt);
    this.jumped = false;
    return dt * this.pace;
  }

  /** One local tick. `strike` calls the airstrike being aimed, on the tick fire is let go, and `swap` asks for a place on the tick of the press. Afterwards `world.events` holds everything to show and hear, each thing once. */
  tick(bits: number, now: number, strike?: StrikeOrder, swap?: SwapOrder) {
    const { world, me } = this;
    this.current = bits;
    if (strike) {
      this.orders.set(world.tick + 1, strike);
      this.order = { tick: world.tick + 1, strike };
    }
    // Only the server says whether it comes off, and where.
    if (swap) this.swap = { tick: world.tick + 1, swap };
    this.step(bits);
    this.mine.set(world.tick, bits);
    if (!this.outbox.length) this.outFirst = world.tick;
    this.outbox.push(bits);

    const shown = world.events.filter((e) => {
      switch (e.type) {
        case 'bounce': case 'bump': return true;
        case 'fire': case 'shot': case 'activate': case 'pickup': case 'padTaken': case 'driftBoost': case 'jump': case 'flip': case 'land': case 'batHit': case 'hornPush': case 'chappalCatch': case 'decoyPop': case 'towFling': case 'rukoCatch': case 'paisaBank': case 'slamLock': case 'slamDenied': case 'dash':
          if (e.fighter !== me.id) return false;
          break;
        // How much is in it is for the server to say. With nothing yet, it may still turn out to be more than a puff.
        case 'maaroRelease':
          if (e.fighter !== me.id || e.mode === 'fizzle') return false;
          break;
        // The same for the end of a Ruko with nothing in it.
        case 'rukoRelease':
          if (e.fighter !== me.id || !e.shots.length) return false;
          break;
        // Whom it met, and how they took it, is for the server to say.
        case 'dashEnd':
          if (e.fighter !== me.id || (e.outcome !== 'solid' && e.outcome !== 'miss')) return false;
          break;
        // Only your own attack. Whether a rival was boosting into you is for the server to say.
        case 'ram':
          if (e.attacker !== me.id && !(e.mutual && e.target === me.id)) return false;
          break;
        // The bang is shown at once. Who it hurt is for the server to say.
        case 'explosion': break;
        default: return false;
      }
      return !ONCE.has(e.type) || !this.claims.some((c) => now - c.at < REPLAY && same(c.e, e));
    });
    for (const e of shown) if (GUESSED.has(e.type)) this.claims.push({ e: { ...e }, at: now, met: false });

    for (const f of world.fighters) this.flame(f.id, f.alive && f.flameOn, shown);
    for (const id of [...this.burning]) if (!world.fighters.some((f) => f.id === id)) this.flame(id, false, shown);

    world.events.length = 0;
    world.events.push(...this.incoming.splice(0), ...shown);
  }

  /** Flames follow the state, so every start has its stop even when a guess was wrong. */
  private flame(id: number, on: boolean, out: CombatEvent[]) {
    if (on === this.burning.has(id)) return;
    if (on) this.burning.add(id);
    else this.burning.delete(id);
    out.push({ type: on ? 'flameStart' : 'flameStop', fighter: id });
  }

  private alreadyShown(e: CombatEvent): boolean {
    if (!GUESSED.has(e.type) || ('fighter' in e && e.fighter !== this.me.id)) return false;
    const claim = this.claims.find((c) => !c.met && same(c.e, e));
    if (claim) claim.met = true;
    return !!claim;
  }

  /** An airstrike to send, once. Send it before the controls, which let go of fire. */
  collectStrike(): [tick: number, token: number, x: number, z: number, yaw: number] | null {
    if (!this.order) return null;
    const { tick, strike: { token, x, z, yaw } } = this.order;
    this.order = null;
    return [tick, token, x, z, yaw];
  }

  /** A swap to send, once. Send it before the controls too. */
  collectSwap(): [tick: number, token: number, target: number] | null {
    if (!this.swap) return null;
    const { tick, swap: { token, target } } = this.swap;
    this.swap = null;
    return [tick, token, target];
  }

  /** Controls to send, once enough have gathered. */
  collect(force = false): { first: number; bits: number[] } | null {
    if (this.outbox.length < (force ? 1 : NET.sendTicks)) return null;
    return { first: this.outFirst, bits: this.outbox.splice(0) };
  }

  /** Blends corrections away. Call once per drawn frame. */
  smooth(dt: number) {
    for (const [id, o] of this.offsets) {
      const keep = Math.exp(-(id === this.me.id ? NET.ownSmoothing : NET.otherSmoothing) * dt);
      o.x *= keep;
      o.y *= keep;
      o.z *= keep;
      o.yaw *= keep;
      o.pitch *= keep;
      o.roll *= keep;
      if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) + Math.abs(o.yaw) + Math.abs(o.pitch) + Math.abs(o.roll) < 1e-4) this.offsets.delete(id);
    }
  }
}
