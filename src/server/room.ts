import { randomBytes, randomInt } from 'node:crypto';
import { botLook, botName } from '../shared/bots/people';
import type { BotLevel } from '../shared/bots/skills';
import { navOf } from '../shared/bots/nav';
import { Squad } from '../shared/bots/squad';
import { COMBAT } from '../shared/combat/config';
import { dropTow, endTowOf } from '../shared/combat/cable';
import { endCloak } from '../shared/combat/cloak';
import { dropLift } from '../shared/combat/lift';
import { fighterById, finishItem } from '../shared/combat/damage';
import { isOffered } from '../shared/combat/paisa';
import { heardBy } from '../shared/combat/privacy';
import type { CombatEvent, CombatInput, Fighter, StrikeOrder, SwapOrder, World } from '../shared/combat/types';
import { addFighter, chooseSpawn, createWorld, equip, revealCrates, spawnFighter, stepWorld } from '../shared/combat/world';
import { DEFAULT_MAP, findMap, isMap } from '../shared/maps';
import { MATCH, NET, ROOM } from '../shared/net/config';
import { encodeWorld } from '../shared/net/codec';
import type { Look } from '../shared/net/looks';
import { uniqueName } from '../shared/net/names';
import type { DevCommand, LeftReason, MemberView, Notice, Phase, ResultRow, RoomView, ServerToClient } from '../shared/net/protocol';
import { DROPPED, endTick, FIRE_BIT, FORWARD_BIT, held, inputAt, JUMP_BIT, rank, wasDropped, WAY_BITS } from '../shared/net/rules';
import { restBoost } from '../shared/boost';
import { cancelDrift } from '../shared/drift';
import { endFlip } from '../shared/jump';
import { createKart } from '../shared/kart';
import { SIM } from '../shared/tuning';

/** How a room talks to one browser. A socket in production, an array in tests. */
export interface Link {
  emit<K extends keyof ServerToClient>(event: K, ...args: Parameters<ServerToClient[K]>): void;
}

export interface Member {
  id: number;
  slot: number;
  name: string;
  look: Look;
  /** Their choice of flying: 1 levels itself, 0 is manual. */
  autoLevel: number;
  token: string;
  /** Null while a person's line is down, and always for a bot. */
  link: Link | null;
  /** How good this bot is, or null for a person. */
  bot: BotLevel | null;
  droppedAt: number;
  fighter: number;
  /** The match tick at which their kart was taken off the track. */
  parkedAt: number;
  /** Their kart has been on the track in this match since the countdown ended. */
  played: boolean;
  ping: number;
  /** Controls received but not yet used, by the tick they are for. */
  inputs: Map<number, number>;
  newest: number;
  /** An airstrike asked for, and the tick it is meant for. */
  order: { tick: number; strike: StrikeOrder } | null;
  /** The same for changing places with a double. */
  swap: { tick: number; swap: SwapOrder } | null;
  /** Number of the next event told to this player. Not everyone is told the same. */
  nextEvent: number;
  /** Controls in use, repeated while nothing newer has arrived. */
  bits: number;
  /** Ticks since anything arrived in time. */
  quiet: number;
  /** Fire was tapped on a tick that arrived too late. It counts on the next one. */
  tap: boolean;
  /** Ticks on which fire really went down and up, when that arrived too late, or 0. Only kept for items that time the key. */
  lateDown: number;
  lateUp: number;
  /** When a press that still counts as held was really let go, or 0. It has to be seen up for a tick, even if fire is down again by now. */
  gap: number;
  /** The keys were taken away on a tick that arrived too late. It counts on the next one. */
  lost: boolean;
  /** The controls of a press of Q that arrived too late, or 0. It also counts on the next tick, once, with the direction it was pressed with. */
  leap: number;
  /** The same for a press of W, which aims a front flip only while it is fresh. */
  lean: boolean;
  /** The last controls received, and the last used, to tell a press from a key held down. */
  heard: number;
  used: number;
  missed: number;
}

const TICK_MS = 1000 / SIM.tickRate;
/** Ticks run in one go after a stall. Anything beyond is dropped, so a hiccup cannot snowball. */
const MAX_BURST = 15;
const round = (v: number) => Math.round(v * 100) / 100;

/** One private room: who is in it, and the match they are playing. Knows nothing about sockets or other rooms. */
export class Room {
  readonly members: Member[] = [];
  host = 0;
  phase: Phase = 'lobby';
  match = 0;
  seconds: number = MATCH.duration;
  world: World | null = null;
  results: ResultRow[] | null = null;
  /** Final scores of those who played in this match and then left for good. Never members, so never counted as players. */
  private departed: Omit<ResultRow, 'rank'>[] = [];
  /** What the next match is played on. */
  map = findMap(DEFAULT_MAP);
  /** Milliseconds spent on each recent tick is reported here. */
  onTick: (ms: number) => void = () => undefined;
  private squad: Squad | null = null;
  private solo = false;
  private nextMember = 1;
  private clock = 0;
  private sentAt = 0;
  private events: CombatEvent[] = [];
  private bits = new Map<number, number>();
  private controls = new Map<number, CombatInput>();

  constructor(readonly code: string, readonly dev = false) {}

  /** Bots alone do not keep a room open. */
  get empty() {
    return this.members.every((m) => m.bot);
  }
  /** People whose line is up. */
  get connected() {
    return this.members.filter((m) => m.link).length;
  }
  /** Everyone who could play right now. */
  private get ready() {
    return this.members.filter((m) => m.link || m.bot).length;
  }
  /** No seat left for a person. A bot gives up its own. */
  get full() {
    return this.members.filter((m) => !m.bot).length >= ROOM.maxPlayers;
  }

  view(): RoomView {
    const members: MemberView[] = this.members.map(({ id, slot, name, look, link, bot, fighter }) => ({ id, slot, name, look, connected: !!(link || bot), bot, fighter }));
    return {
      code: this.code, host: this.host, phase: this.phase, match: this.match, map: this.map.id, mapRevision: this.map.revision, seconds: this.seconds, max: ROOM.maxPlayers,
      members, results: this.results, dev: this.dev,
    };
  }

  private all<K extends keyof ServerToClient>(event: K, ...args: Parameters<ServerToClient[K]>) {
    for (const m of this.members) m.link?.emit(event, ...args);
  }
  share() {
    this.all('room', this.view());
  }
  private tell(n: Notice, name?: string) {
    this.all('notice', n, name);
  }

  // People

  join(name: string, look: Look, link: Link): Member {
    if (this.members.length >= ROOM.maxPlayers) this.makeRoom();
    const m = this.seat(name, look, link, null);
    if (!this.members.some((o) => o.id === this.host)) this.host = m.id;
    if (this.phase === 'playing') this.enter(m);
    return m;
  }

  /** Sends the bot with the fewest knockouts away. */
  private makeRoom() {
    const kos = (m: Member) => this.fighterOf(m)?.kos ?? 0;
    const bots = this.members.filter((m) => m.bot).sort((a, b) => kos(a) - kos(b) || b.id - a.id);
    if (bots.length) this.unseat(bots[0]);
  }

  private seat(name: string, look: Look, link: Link | null, bot: BotLevel | null): Member {
    const slots = new Set(this.members.map((m) => m.slot));
    let slot = 0;
    while (slots.has(slot)) slot++;
    const m: Member = {
      id: this.nextMember++, slot, name: uniqueName(name, this.members.map((o) => o.name)), look, autoLevel: 1, token: randomBytes(24).toString('base64url'),
      link, bot, droppedAt: 0, fighter: 0, parkedAt: 0, played: false, ping: 0, inputs: new Map(), newest: 0, order: null, swap: null, nextEvent: 1, bits: 0, quiet: 0, tap: false, lateDown: 0, lateUp: 0, gap: 0, lost: false, leap: 0, lean: false, heard: 0, used: 0, missed: 0,
    };
    this.members.push(m);
    return m;
  }

  // Bots. The host decides, between matches.

  addBots(m: Member, count: number, level: BotLevel) {
    if (m.id !== this.host || this.phase === 'playing') return;
    const free = Math.min(count, ROOM.maxPlayers - this.members.length);
    for (let i = 0; i < free; i++) this.seat(botName(this.members.map((o) => o.name)), botLook(), null, level);
    if (free > 0) this.share();
  }

  setBotLevel(m: Member, id: number, level: BotLevel) {
    if (m.id !== this.host || this.phase === 'playing') return;
    for (const o of this.members) if (o.bot && (!id || o.id === id)) o.bot = level;
    this.share();
  }

  /** Gives a member back their place. Their old connection, if any, is told it was replaced. */
  resume(m: Member, link: Link) {
    if (m.link && m.link !== link) m.link.emit('left', 'replaced');
    m.link = link;
    this.freshInputs(m);
    const f = this.fighterOf(m);
    if (f?.away) this.unpark(m, f);
    // Marked as missing when the match ended, but here after all.
    this.results = this.results?.map((r) => (r.id === m.id ? { ...r, away: false } : r)) ?? null;
  }

  drop(m: Member, now: number) {
    m.link = null;
    m.droppedAt = now;
    this.freshInputs(m);
    this.letGoOf(m);
    this.share();
  }

  /** Nobody is towed by a driver who is not there. Their hook in the air goes with them. */
  private letGoOf(m: Member) {
    const { world } = this;
    if (!world) return;
    const said = world.events.length;
    endTowOf(world, m.fighter, 'lost', 'owner');
    world.projectiles = world.projectiles.filter((p) => {
      if (p.kind !== 'hook' || p.owner !== m.fighter) return true;
      world.events.push({ type: 'towMiss', shot: p.id, fighter: p.owner, target: 0, reason: 'expired', x: p.x, y: p.y, z: p.z });
      return false;
    });
    for (const e of world.events.slice(said)) this.record(e);
  }

  /** Takes someone out for good. */
  remove(m: Member, reason?: LeftReason) {
    const i = this.members.indexOf(m);
    if (i < 0) return;
    if (reason) m.link?.emit('left', reason);
    m.link = null;
    this.unseat(m);
    // The room closes with the last person, whoever else is in it.
    if (this.empty) return;
    if (this.host === m.id && this.members.length) {
      const next = this.members.find((o) => o.link) ?? this.members.find((o) => !o.bot)!;
      this.host = next.id;
      this.tell('host-changed', next.name);
    }
    if (this.phase === 'playing' && this.members.length < ROOM.minPlayers && !this.solo) {
      this.toLobby();
      this.tell('alone');
    } else this.share();
  }

  /** Their seat, and their kart if a match is on. A bot that is sent away leaves no score behind. */
  private unseat(m: Member) {
    this.members.splice(this.members.indexOf(m), 1);
    if (!this.world) return;
    if (m.played && !m.bot) this.departed.push(this.row(m, true));
    this.world.fighters = this.world.fighters.filter((f) => f.id !== m.fighter);
    this.bits.delete(m.fighter);
    this.controls.delete(m.fighter);
    this.squad?.remove(m.fighter);
  }

  setLook(m: Member, look: Look) {
    // Mid-match the kart keeps the look it started with.
    if (this.phase === 'playing') return;
    m.look = look;
    this.share();
  }

  /** Changes nothing but who levels the kart, so it may change at any time. */
  setAutoLevel(m: Member, on: boolean) {
    m.autoLevel = Number(on);
    const f = this.fighterOf(m);
    if (f) f.kart.autoLevel = m.autoLevel;
  }

  /** The host's choice. Locked while a match runs, so everyone in it is always on the same ground. */
  setMap(m: Member, id: unknown) {
    if (m.id !== this.host || this.phase === 'playing' || !isMap(id) || id === this.map.id) return;
    this.map = findMap(id);
    this.share();
  }

  // Match

  canStart(m: Member) {
    return m.id === this.host && (this.ready >= ROOM.minPlayers || (this.dev && this.solo && this.connected > 0));
  }

  /** Starts a match, or restarts the current one. Everything from before is thrown away with the old world. */
  start(now: number) {
    const again = this.phase === 'playing';
    this.match++;
    this.phase = 'playing';
    this.results = null;
    this.departed = [];
    this.world = createWorld(this.map, randomInt(2 ** 32));
    this.squad = new Squad(this.map);
    this.events = [];
    for (const m of this.members) m.nextEvent = 1;
    // The doubles of anyone may need it, also with no bot in the room.
    navOf(this.map);
    this.bits.clear();
    this.controls.clear();
    this.clock = now;
    this.sentAt = 0;
    const spawns = this.map.spawns.slice(0, ROOM.maxPlayers);
    for (let i = spawns.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [spawns[i], spawns[j]] = [spawns[j], spawns[i]];
    }
    this.members.forEach((m, i) => {
      const f = addFighter(this.world!, { name: m.name, at: spawns[i], manualRespawn: !m.bot });
      m.fighter = f.id;
      f.kart.autoLevel = m.autoLevel;
      m.played = false;
      this.freshInputs(m);
      if (m.bot) this.squad!.add(f.id, m.bot);
      if (m.link || m.bot) return;
      this.park(m, f);
      // Not on the track yet in this match, so they enter it like a late arrival.
      f.respawn = 1;
    });
    this.share();
    if (again) this.tell('match-restarted');
  }

  toLobby() {
    this.phase = 'lobby';
    this.world = this.squad = null;
    this.results = null;
    this.departed = [];
    this.solo = false;
    for (const m of this.members) m.fighter = 0;
    this.share();
  }

  private finish() {
    this.results = rank([...this.members.filter((m) => m.played).map((m) => this.row(m, !m.link && !m.bot)), ...this.departed]);
    this.departed = [];
    this.phase = 'results';
    this.world = this.squad = null;
    for (const m of this.members) m.fighter = 0;
    this.share();
  }

  private row(m: Member, away: boolean): Omit<ResultRow, 'rank'> {
    const f = this.fighterOf(m);
    return { id: m.id, slot: m.slot, name: m.name, look: m.look, bot: m.bot, kos: f?.kos ?? 0, deaths: f?.deaths ?? 0, away };
  }

  private fighterOf(m: Member): Fighter | undefined {
    return this.world ? fighterById(this.world, m.fighter) : undefined;
  }

  private enter(m: Member) {
    const { world } = this;
    if (!world) return;
    const f = addFighter(world, { name: m.name, at: this.map.spawns[0], manualRespawn: !m.bot });
    m.fighter = f.id;
    f.kart.autoLevel = m.autoLevel;
    m.played = false;
    spawnFighter(world, f, chooseSpawn(world, f), COMBAT.protection);
  }

  /** Off the track: nothing can hit it, and it blocks nobody. Everything else about it waits as it was. */
  private park(m: Member, f: Fighter) {
    m.parkedAt = this.world!.tick;
    // Off the track, nothing of theirs may go off later, and nobody stays tied to them.
    const said = this.world!.events.length;
    dropTow(this.world!, f);
    dropLift(this.world!, f, 'lost');
    // Hiding and doubles go on by the clock, but a dash has to be driven.
    if (f.cloak?.dash) endCloak(this.world!, f, 'lost');
    f.stall = 0;
    for (const e of this.world!.events.slice(said)) this.record(e);
    if (f.absorb || f.ruko || (f.weapon === 'tow' && !f.ammo)) this.endItem(f);
    f.alive = false;
    f.away = true;
    f.kart.vx = f.kart.vz = f.kart.yawRate = f.kart.burst = 0;
    cancelDrift(f.kart);
    endFlip(f.kart);
    // A flight goes on when they return, with the thrust it had left. Its tricks do not.
    f.kart.spoilt = f.kart.air;
  }

  /** Ends the item in use while its driver is away. Further copies of it stay theirs. */
  private endItem(f: Fighter) {
    const { world } = this;
    const said = world!.events.length;
    finishItem(world!, f);
    for (const e of world!.events.slice(said)) this.record(e);
  }

  /** Back where it was, no better off than if it had stayed. Timers have run on with the match, but a burn still has to be sat out. */
  private unpark(m: Member, f: Fighter) {
    const gone = this.world!.tick - m.parkedAt;
    f.away = false;
    if (f.hp <= 0) {
      // Knocked out before it was parked. The wait went on without them, and then it is theirs to end.
      f.respawn = Math.max(0, f.respawn - gone);
      return;
    }
    if (f.respawn > 0) {
      // Never on the track in this match, so nobody has to ask for this one.
      spawnFighter(this.world!, f, chooseSpawn(this.world!, f), COMBAT.protection);
      this.record({ type: 'respawn', fighter: f.id });
      return;
    }
    f.alive = true;
    restBoost(f.kart, gone);
    f.protection = Math.max(0, f.protection - gone);
    f.cooldown = Math.max(0, f.cooldown - gone);
    if (f.shield > gone) {
      f.shield -= gone;
      f.ammo -= gone;
    } else if (f.shield > 0) this.endItem(f);
  }

  // Controls

  private freshInputs(m: Member) {
    m.inputs.clear();
    // Nor is it confirming anything.
    m.order = m.swap = null;
    m.newest = m.quiet = m.missed = 0;
    // Losing the line is not letting go of Shift.
    m.bits = DROPPED;
    m.tap = false;
    m.lateDown = m.lateUp = m.gap = 0;
    m.lost = false;
    m.leap = m.used = 0;
    m.lean = false;
    // A key still held down from before is not a new press.
    m.heard = JUMP_BIT | FORWARD_BIT;
  }

  /** `first` is the tick the first byte is for. The caller has checked the types. */
  input(m: Member, match: number, first: number, bits: readonly number[]) {
    const { world } = this;
    if (!world || match !== this.match) return;
    bits.forEach((b, i) => {
      const tick = first + i;
      if (tick > world.tick + NET.maxAheadTicks) return;
      if (tick <= world.tick) {
        // Too late to steer with, but a tap of the fire button is never lost.
        if (b & FIRE_BIT && !(m.bits & FIRE_BIT)) m.tap = true;
        // Nor is a press of Q. It must not count twice either, when the rest of the same press arrives in time.
        if (b & JUMP_BIT & ~m.heard && !wasDropped(b)) m.leap = b;
        if (b & FORWARD_BIT & ~m.heard && !wasDropped(b)) m.lean = true;
        m.bits = (m.bits & ~JUMP_BIT) | (b & JUMP_BIT);
        if (wasDropped(b) && this.timesFire(m)) m.lost = true;
        this.lateFire(m, tick, b);
        m.heard = b;
        // Nor may a menu that opened then pass for letting go of Shift now.
        const f = wasDropped(b) && this.fighterOf(m);
        if (f) cancelDrift(f.kart);
        return;
      }
      // The first answer for a tick stands.
      if (!m.inputs.has(tick)) {
        m.inputs.set(tick, b);
        m.heard = b;
      }
      m.newest = Math.max(m.newest, tick);
    });
  }

  /** Whether what this player has in hand counts how long fire is held, or takes a second press for something else. */
  private timesFire(m: Member): boolean {
    const f = this.fighterOf(m);
    return !!f && (f.weapon === 'maaro' || f.weapon === 'tow' || f.weapon === 'ruko' || f.weapon === 'paisa' || f.weapon === 'utha' || f.weapon === 'stealth' || f.weapon === 'decoys' || isOffered(f) || !!f.stack?.lock);
  }

  /**
   * Maaro, Ruko and a gamble count how long fire is held, a hook is thrown, and a slam or a dash called by a second press, and a further copy waits for the key to come up. For those, late news of the key still
   * settles whether it is down, and when that really changed. For everything else a late tap is all that matters.
   */
  private lateFire(m: Member, tick: number, b: number) {
    if (!this.timesFire(m) || wasDropped(b) || wasDropped(m.bits) || !((b ^ m.bits) & FIRE_BIT)) return;
    m.bits ^= FIRE_BIT;
    if (b & FIRE_BIT) m.lateDown = tick;
    else if (m.used & FIRE_BIT && !m.gap) m.gap = tick;
    else m.lateUp = tick;
  }

  /** Ticks by which a change of the fire key on this tick was late. */
  private latenessOf(m: Member, tick: number, b: number): number {
    const down = (b & FIRE_BIT) > 0;
    const { gap } = m;
    m.gap = 0;
    if (down === this.fighterOf(m)?.fireHeld) return 0;
    const at = down ? m.lateDown : gap || m.lateUp;
    if (down) m.lateDown = 0;
    else if (!gap) m.lateUp = 0;
    return at ? tick - at : 0;
  }

  /** Asks for an airstrike. Whether it is allowed is decided on the tick it is used. See `mayStrike`. */
  strike(m: Member, match: number, tick: number, strike: StrikeOrder) {
    const { world } = this;
    if (!world || match !== this.match || m.order) return;
    if (tick > world.tick + NET.maxAheadTicks || tick < world.tick - NET.inputTimeout * SIM.tickRate) return;
    m.order = { tick, strike };
  }

  /** The order for this tick, once. One that arrived a little late counts on the next. */
  private orderAt(m: Member, tick: number): StrikeOrder | undefined {
    if (!m.order || m.order.tick > tick) return undefined;
    const { strike } = m.order;
    m.order = null;
    return strike;
  }

  /** Asks to change places with a double. Decided in the same way. See `stepSwaps`. */
  swap(m: Member, match: number, tick: number, swap: SwapOrder) {
    const { world } = this;
    if (!world || match !== this.match || m.swap) return;
    if (tick > world.tick + NET.maxAheadTicks || tick < world.tick - NET.inputTimeout * SIM.tickRate) return;
    m.swap = { tick, swap };
  }

  private swapAt(m: Member, tick: number): SwapOrder | undefined {
    if (!m.swap || m.swap.tick > tick) return undefined;
    const { swap } = m.swap;
    m.swap = null;
    return swap;
  }

  private take(m: Member, tick: number): number {
    const b = m.inputs.get(tick);
    if (b === undefined) {
      m.quiet++;
      if (m.link) m.missed++;
      if (m.quiet > NET.inputTimeout * SIM.tickRate) m.bits = DROPPED;
    } else {
      m.inputs.delete(tick);
      m.quiet = 0;
      m.bits = b;
    }
    // First that they were taken away, and then whatever came after.
    if (m.lost) {
      m.lost = false;
      return m.used = DROPPED;
    }
    let used = m.bits;
    if (m.tap) used |= FIRE_BIT;
    m.tap = false;
    // Up for this tick, or two presses would pass for one long one. The second counts from the next.
    if (m.gap && used & FIRE_BIT) {
      used &= ~FIRE_BIT;
      m.tap = true;
      m.lateDown ||= tick;
    }
    // Seen up for a tick first when it was down already, or two quick presses would pass for one long one.
    if (m.leap && m.used & JUMP_BIT) used &= ~JUMP_BIT;
    else if (m.leap) {
      used = (used & ~WAY_BITS) | (m.leap & WAY_BITS) | JUMP_BIT;
      m.leap = 0;
    }
    // With the late Q it came with, if that is still waiting.
    if (m.lean && !m.leap) {
      if (!wasDropped(used)) used |= FORWARD_BIT;
      m.lean = false;
    }
    return m.used = used;
  }

  // Time

  /** Call often. Runs whatever ticks are due, then sends a snapshot if it is time. `now` is in ms. */
  advance(now: number) {
    for (const m of [...this.members]) {
      if (m.link || m.bot) continue;
      if (now - m.droppedAt >= ROOM.grace * 1000) this.remove(m);
      else if (now - m.droppedAt >= ROOM.parkAfter * 1000) {
        const f = this.fighterOf(m);
        // A parcel on board is left where the kart was, with the same fuse and credit. See stepParcels.
        if (f && !f.away) this.park(m, f);
      }
    }
    // With nobody watching, the match waits.
    if (!this.world || !this.connected) {
      this.clock = now;
      return;
    }
    let due = Math.floor((now - this.clock) / TICK_MS + 1e-6);
    if (due > MAX_BURST) {
      this.clock = now - MAX_BURST * TICK_MS;
      due = MAX_BURST;
    }
    for (; due > 0 && this.world; due--) {
      this.clock += TICK_MS;
      this.tick();
    }
    if (this.world && this.world.tick - this.sentAt >= NET.snapshotTicks) this.send();
  }

  private tick() {
    const world = this.world!;
    const began = performance.now();
    const tick = world.tick + 1;
    for (const m of this.members) {
      // During the countdown a bot sits still like everyone else.
      const b = !m.bot ? this.take(m, tick) : held(tick) ? 0 : this.squad!.bits(m.fighter, world);
      this.bits.set(m.fighter, b);
      const input = inputAt(tick, b, m.bot ? this.squad!.strike(m.fighter) : this.orderAt(m, tick), m.bot ? 0 : this.latenessOf(m, tick, b), m.bot ? this.squad!.swap(m.fighter) : this.swapAt(m, tick));
      // Repeated because nothing has arrived, or a tap that is known to be over by now.
      if (!m.bot && b & FIRE_BIT && (m.quiet > 0 || !(m.bits & FIRE_BIT))) input.unsure = true;
      this.controls.set(m.fighter, input);
    }
    stepWorld(world, this.controls);
    for (const e of world.events) this.record(e);
    if (!held(tick)) for (const m of this.members) m.played ||= this.fighterOf(m)?.away === false;
    if (tick >= endTick(this.seconds)) {
      this.send();
      this.finish();
    }
    this.onTick(performance.now() - began);
  }

  /** Queues an event for the next snapshot, joining streams of tiny ones into one. */
  private record(e: CombatEvent) {
    // Every client works these out for itself, from motion it already has.
    if (e.type === 'bounce' || e.type === 'bump' || e.type === 'flameStart' || e.type === 'flameStop') return;
    if (e.type === 'damage' || e.type === 'blocked') {
      const same = this.events.find((o) => o.type === e.type && o.target === e.target && o.attacker === e.attacker && o.weapon === e.weapon
        && (o.type !== 'damage' || e.type !== 'damage' || o.burn === e.burn));
      if (same) {
        if (same.type === 'damage' && e.type === 'damage') same.amount = round(same.amount + e.amount);
        return;
      }
    }
    if (e.type === 'doubleHit') {
      const same = this.events.find((o) => o.type === 'doubleHit' && o.double === e.double && o.attacker === e.attacker && o.weapon === e.weapon);
      if (same?.type === 'doubleHit') {
        same.amount = round(same.amount + e.amount);
        same.hp = round(e.hp);
        return;
      }
    }
    if (e.type === 'absorb') {
      const same = this.events.find((o) => o.type === 'absorb' && o.target === e.target && o.attacker === e.attacker && o.weapon === e.weapon);
      if (same?.type === 'absorb') {
        same.amount = round(same.amount + e.amount);
        same.charge = round(e.charge);
        return;
      }
    }
    const copy: Record<string, unknown> = { ...e };
    for (const [k, v] of Object.entries(copy)) if (typeof v === 'number') copy[k] = round(v);
    this.events.push(copy as CombatEvent);
  }

  private send() {
    const world = this.world!;
    this.sentAt = world.tick;
    revealCrates(world);
    const data = encodeWorld(world, this.bits);
    for (const m of this.members) {
      if (!m.link) continue;
      const events = this.events.filter((e) => heardBy(e, m.fighter));
      m.link.emit('s', this.match, m.newest - world.tick, m.missed, data, m.nextEvent, events);
      m.nextEvent += events.length;
      m.missed = 0;
    }
    this.events = [];
  }

  sharePings() {
    this.all('pings', this.members.map((m) => [m.id, m.link ? Math.round(m.ping) : -1]));
  }

  /** Test commands, for development servers only. */
  command(c: DevCommand) {
    if (!this.dev) return;
    if (c.do === 'solo') this.solo = true;
    else if (c.do === 'seconds') {
      this.seconds = Math.min(600, Math.max(1, Number(c.seconds) || MATCH.duration));
      this.share();
    } else {
      const m = this.members.find((o) => o.id === c.member);
      const f = m && this.fighterOf(m);
      if (!f) return;
      if (c.do === 'equip') equip(f, c.weapon);
      else if (c.do === 'hp') f.hp = c.hp;
      else {
        Object.assign(f.kart, createKart(c.x, c.z, c.yaw, c.y), { autoLevel: m.autoLevel });
        f.protection = 0;
      }
    }
  }
}
