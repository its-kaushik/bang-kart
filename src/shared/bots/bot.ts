import { clearLine, sweepCover, createHit } from '../combat/sweep';
import { dropHeight, HOLD as AIM_HOLD, isAiming, strikeOrder, threatTo, toLegal } from '../combat/airstrike';
import { catchTiming, sizeOf, thrownBy } from '../combat/chappal';
import { AIRSTRIKE, CHAPPAL, COMBAT, CONTROL, FLAMETHROWER, GRENADE, HORN, LANDMINE, MAARO, MACHINE_GUN, PARCEL, ROCKET, RUKO, STEALTH, TOW, UTHA, ticks } from '../combat/config';
import { isHidden } from '../combat/cloak';
import { splitLeft, splitOf, swapOrder, swapTarget } from '../combat/doubles';
import { holdsMaaro, holdsOffer, holdsRuko, slamsNow, throwsNow } from '../combat/hands';
import { liftLeft, liftOf, ownLift } from '../combat/lift';
import { canCollect, isOffered, strikeWaits } from '../combat/paisa';
import { carriedBy } from '../combat/parcels';
import { catchable } from '../combat/ruko';
import { heartbeat } from '../combat/stealth';
import { canHook, towOf } from '../combat/tow';
import type { CombatInput, Fighter, Projectile, StrikeOrder, SwapOrder, World } from '../combat/types';
import { NO_COMBAT_INPUT } from '../combat/world';
import { forwardSpeed } from '../kart';
import { canJump } from '../jump';
import { wrapAngle } from '../math';
import { sameLevel } from '../relief';
import { HANDLING, SIM } from '../tuning';
import type { Nav } from './nav';
import type { Skill } from './skills';

/** Where a rival was at one tick. */
interface Seen { at: number; x: number; y: number; z: number; vx: number; vz: number }
interface Rival {
  /** What the bot has yet to take in, oldest first. Each entry waits for its reaction time. */
  trail: Seen[];
  /** The newest it has taken in, so it only ever knows the past. Stays as it was once the rival is out of sight. */
  seen: Seen | null;
  /** Nothing solid in between when last looked for, and since which tick. Only then is it worth shooting at. */
  clear: boolean;
  clearAt: number;
  /** In plain view, or near enough to hear round a corner. */
  noticed: boolean;
  seenAt: number;
}
/**
 * A kart as it looks from outside, real or not. `key` stays with the body: it is the fighter's id, and for whatever
 * came out of it in a split a number of its own. So a bot loses sight of who is who in a swap just as people do.
 */
interface Kart extends Pick<Fighter, 'kart' | 'alive' | 'hp' | 'weapon' | 'shield' | 'protection' | 'control'> {
  key: number;
  /** Whose kart it looks like. */
  driver: number;
  /** Nothing about it can be seen or heard now. All there is to go by is where it last was. */
  hidden: boolean;
  hookable: boolean;
}
/** What to do about something dangerous, and the seconds left: use the weapon, go somewhere else, or jump. */
interface Answer { time: number; fire?: boolean; goal?: [number, number]; jump?: boolean }
/** Shared by the bots of one match, so they spread out and take turns with slow work. */
export interface Huddle { hunting: Map<number, number>; searchedAt: number }

const SIGHT = 60;
/** A kart this close is heard, even round a corner. */
const EARSHOT = 16;
/** Ticks a steering key is held at least. Browsers guess a kart's path from its last keys, so flicking them would look jerky. */
const HOLD = 3;
const LOOK_AHEAD = 15;
/** Seconds between fresh routes to a rival that moves. */
const REROUTE = 0.6;
/** Seconds of getting nowhere before backing out. */
const STUCK = 0.6;
/** Seconds after which a weapon that never found its moment is used anyway, to make room for another. Shorter for those that cannot score. */
const PATIENCE = 14;
const IDLE_PATIENCE = 8;
/** Seconds between guesses at where a rival out of sight may be. It is only ever as good as "near that crate". */
const HUNCH = 2.5;
const MUZZLE = COMBAT.bodyHeight;
/** Where a grenade goes off, as seconds of its launch speed along the ground. It bounces about for the rest of its fuse. */
const GRENADE_REACH = 1.36;
/** Seconds before contact at which a jump clears a rocket or a mine. */
const LEAP = 0.24;
/** How fast a kart comes round at driving speed, in radians a second. A little low, so a goal it could only just reach counts as out of reach. */
const COMES_ROUND = 2.2;
/** It would rather take another run at something than turn slower than this, in m/s. */
const SLOWEST = 5;
/** How often it risks a doubled prize, when nobody is near enough to spoil it. */
const RISK = 0.35;
const ALONE = 16;
/** Once it has begun, somebody has to come this near before it settles for two. */
const CLOSE = 6;
/** With this long left in its own lift, and somebody this near, it jumps again for a slam. */
const AGAIN = 1.2;
const NEARBY = 12;
/** From closer than this it goes for its ambush, and with a rival no further off than that it hides or sends out doubles. */
const POUNCE = STEALTH.dash.length * 0.9;
const SNEAK = 45;
/** Seconds between tries for a swap that was refused. */
const RETRY = 0.4;
const hit = createHit();

const bearing = (f: { kart: Fighter['kart'] }, x: number, z: number) => wrapAngle(Math.atan2(x - f.kart.x, z - f.kart.z) - f.kart.yaw);

/**
 * One computer driver. It reads the match and answers with the same controls a person has, so every rule applies to it.
 * What it knows of others is late by its reaction time, and only covers those it could see or hear.
 */
export class Bot {
  private rivals = new Map<number, Rival>();
  private target = 0;
  private crate = -1;
  private error = 0;
  private errorUntil = 0;
  private thinkAt = 0;
  private lookAt = 0;
  private hunchAt = -Infinity;
  private route: Float32Array<ArrayBuffer> | null = null;
  private routeAt = -Infinity;
  private steer = 0;
  private steerAt = 0;
  private still = 0;
  private backing = 0;
  private backSteer = 0;
  private armedAt = 0;
  private uses = -1;
  private fired = false;
  private boosting = false;
  /** The last prize it was offered, and what it made up its mind to do with it. */
  private offer = { id: 0, risk: false };
  /** Shots and mines it has already noticed, or missed. One chance each. */
  private noticed = new Map<number, boolean>();
  /** Everyone else on this tick, as they look. */
  private karts: Kart[] = [];
  /** Which body each split came out of. */
  private origins = new Map<number, { slot: number; driver: number }>();
  private swapAt = 0;

  constructor(readonly fighter: number, private nav: Nav, public skill: Skill, private huddle: Huddle, private random: () => number) {}

  step(world: World): CombatInput {
    const me = world.fighters.find((f) => f.id === this.fighter);
    if (!me) return NO_COMBAT_INPUT;
    this.karts = this.look(world, me);
    this.watch(world, me);
    if (!me.alive) {
      this.forget();
      return NO_COMBAT_INPUT;
    }
    if (me.uses !== this.uses) [this.uses, this.armedAt] = [me.uses, world.tick];
    if (world.tick >= this.thinkAt) {
      this.thinkAt = world.tick + ticks(this.skill.think);
      this.choose(world, me);
    }
    if (world.tick >= this.errorUntil) {
      this.errorUntil = world.tick + ticks(0.4 + this.random() * 0.6);
      // Three throws make small mistakes common and large ones rare.
      this.error = (this.random() + this.random() + this.random() - 1.5) * 2 * this.skill.aim;
    }

    const foe = this.karts.find((f) => f.key === this.target && f.alive);
    const rival = foe && this.rivals.get(foe.key);
    const seen = rival?.seen;
    let fire = false;
    let goal: [number, number] | null = null;
    let aiming = false;
    // With a parcel on board it runs into whoever is nearest. It still uses what it has.
    const hot = !!carriedBy(world, me.id);
    /** Thrown, and on its way out or back. */
    const away = me.weapon === 'chappal' && !me.ammo;
    const lift = ownLift(world, me);
    /** Hook out or somebody on it, a lift going on, or taking hits in. */
    const busy = ((me.weapon === 'tow' || me.weapon === 'utha' || me.weapon === 'stealth' || me.weapon === 'decoys') && !me.ammo) || !!me.absorb || !!me.ruko || isOffered(me);
    if ((this.armed(me) || hot) && foe && rival && seen) {
      const at = this.lead(me, seen);
      const to = hot ? this.lead(me, seen, false) : at;
      const line = rival.clear && this.nav.straight(me.kart.x, me.kart.y, me.kart.z, to[0], to[1]);
      if (line) {
        goal = to;
        aiming = !hot;
      } else goal = this.chase(world, me, seen);
      fire = this.armed(me) && !away && !busy && this.shoot(world, me, foe, rival, seen, at);
    } else if (this.crate >= 0) {
      const p = world.pickups[this.crate];
      goal = Math.hypot(p.x - me.kart.x, p.z - me.kart.z) < 5 && this.nav.straight(me.kart.x, me.kart.y, me.kart.z, p.x, p.z) ? [p.x, p.z]
        : this.nav.ahead(this.here(me), this.nav.route(p.x, p.y, p.z), LOOK_AHEAD);
    }
    // A bat has three swings. Everything else that never found its moment makes room for something better.
    if (this.armed(me) && !away && !busy && world.tick - this.armedAt > ticks(me.weapon === 'shield' || me.weapon === 'horn' || me.weapon === 'bat' ? IDLE_PATIENCE : PATIENCE) && !(me.weapon === 'bat' && this.fired) && (me.weapon !== 'rocket' && me.weapon !== 'grenade' || this.roomToFire(world, me))) fire = true;

    if (away) fire = this.catches(world, me);
    const on = me.weapon === 'tow' ? towOf(world, me) : undefined;
    if (on?.role === 'owner') {
      // Round in a bend, for a swing.
      goal = this.sidestep(me, Math.sin(me.kart.yaw), Math.cos(me.kart.yaw), on.tow.id % 2 ? 1 : -1, 8, 6) ?? goal;
      aiming = false;
      fire = !me.fireHeld && throwsNow(world, on.tow, this.others(world, on.tow.target));
    }
    if (me.absorb) fire = holdsMaaro(world, me, seen && rival?.clear ? Math.hypot(seen.x - me.kart.x, seen.z - me.kart.z) : Infinity, seen ? Math.abs(bearing(me, seen.x, seen.z) + this.error) : Math.PI);

    if (me.ruko) fire = holdsRuko(world, me, seen && rival?.clear ? Math.hypot(seen.x - me.kart.x, seen.z - me.kart.z) : Infinity, foe && seen ? Math.abs(wrapAngle(bearing(me, ...this.lead(me, seen)) + this.error)) : Math.PI);
    if (lift) fire = slamsNow(world, me, this.others(world, 0), this.skill.react * 0.85);
    if (me.cloak) fire = !me.cloak.dash && !!foe && !!seen && !!rival?.clear && this.pounces(me, foe, seen);
    // Nothing to wait for before the next crate.
    if (me.weapon === 'paisa') fire = me.ammo > 0 && !me.fireHeld;

    const swap = this.swaps(world, me);

    // Held down to aim, and let go by calling it. See `bomb`.
    let strike: StrikeOrder | null = null;
    if (me.weapon === 'airstrike' && !isOffered(me)) ({ fire, strike } = this.bomb(world, me, seen ?? null));

    // With room left in it, being hit is the idea.
    const danger = me.absorb && me.absorb.charge < MAARO.most ? null : this.danger(world, me);
    if (danger?.fire && !busy) fire = true;
    if (danger?.goal) {
      goal = danger.goal;
      aiming = false;
      if (me.weapon === 'grenade' || me.weapon === 'rocket') fire = false;
    }
    if (isOffered(me)) fire = this.gamble(world, me, !!danger);
    // The key has to come up before the next copy.
    else if (me.stack?.lock && me.fireHeld) fire = false;
    // One press, on the ground. It comes down on its wheels by itself.
    // Its way of driving is no guide to where the bombs should go.
    const controls = { ...this.drive(world, me, goal, aiming && me.weapon !== 'airstrike', fire), ...(strike && { strike }), ...(swap && { swap }) };
    const again = !!lift && !lift.slam && !danger && liftLeft(world, lift) > AGAIN && !!seen && Math.hypot(seen.x - me.kart.x, seen.z - me.kart.z) < NEARBY;
    return (danger?.jump || again) && canJump(me.kart) && !me.kart.air ? { ...controls, jump: true, boost: false } : controls;
  }

  /** Something in hand to fight with. An investment is not: it is out for a crate. */
  private armed(me: Fighter): boolean {
    return !!me.weapon && me.weapon !== 'paisa';
  }

  /**
   * Whether to have fire down with a doubled prize on offer. It makes up its mind once, before anything is drawn, and only starts when nothing is coming.
   * After that it can dodge with the key down, so only somebody right next to it makes it settle for two.
   */
  private gamble(world: World, me: Fighter, danger: boolean): boolean {
    const { id } = me.stack!;
    if (this.offer.id !== id) this.offer = { id, risk: this.random() < RISK };
    const begun = me.stack!.held > 0;
    const room = begun ? CLOSE : ALONE;
    const calm = (begun || !danger) && !this.others(world, 0).some((s) => Math.hypot(s.x - me.kart.x, s.z - me.kart.z) < room);
    this.offer.risk &&= calm;
    return holdsOffer(me, this.offer.risk);
  }

  /** Where it last saw everyone but this one. */
  private others(world: World, except: number): Seen[] {
    return [...this.rivals].flatMap(([id, r]) => (id !== except && r.clear && r.seen && world.tick - r.seen.at < ticks(1) ? [r.seen] : []));
  }

  private forget() {
    this.target = this.still = this.backing = 0;
    this.crate = -1;
    this.route = null;
    this.fired = this.boosting = false;
    this.huddle.hunting.delete(this.fighter);
  }

  private here(me: Fighter) {
    return this.nav.near(me.kart.x, me.kart.y, me.kart.z);
  }

  // Seeing

  /** Everyone else, doubles too, as they look from outside. Its own doubles fool nobody here. */
  private look(world: World, me: Fighter): Kart[] {
    const { origins } = this;
    for (const s of world.splits) if (!origins.has(s.id)) origins.set(s.id, { slot: s.slot, driver: s.owner });
    for (const [id, { driver }] of origins) {
      if (world.splits.some((s) => s.id === id)) continue;
      // The others have vanished. The one that is left may stand somewhere else, and has to be found first.
      origins.delete(id);
      this.rivals.delete(driver);
    }
    const karts: Kart[] = [];
    for (const f of world.fighters) {
      if (f === me) continue;
      const s = splitOf(world, f);
      const keyOf = (slot: number) => (origins.get(s!.id)!.slot === slot ? f.id : s!.id + (slot + 1) / 10);
      const { kart, alive, hp, weapon, shield, protection, control } = f;
      karts.push({ key: s ? keyOf(s.slot) : f.id, driver: f.id, hidden: isHidden(world, f), hookable: canHook(world, f), kart, alive, hp, weapon, shield, protection, control });
      for (const d of s?.doubles ?? []) karts.push({ key: keyOf(d.slot), driver: f.id, hidden: false, hookable: !d.tow, kart: d.kart, alive: d.alive, hp: d.hp, weapon: d.weapon, shield: 0, protection: 0, control: null });
    }
    return karts;
  }

  private watch(world: World, me: Fighter) {
    const late = Math.max(1, ticks(this.skill.react));
    for (const f of this.karts) {
      let r = this.rivals.get(f.key);
      if (!r) this.rivals.set(f.key, r = { trail: [], seen: null, clear: false, clearAt: 0, noticed: false, seenAt: -Infinity });
      if (!f.alive) {
        r.trail.length = 0;
        r.seen = null;
        r.clear = r.noticed = false;
        r.seenAt = -Infinity;
        continue;
      }
      // What it was about to take in is all it will ever know.
      if (f.hidden) r.clear = r.noticed = false;
      if (r.noticed) {
        const { x, y, z, vx, vz } = f.kart;
        r.trail.push({ at: world.tick, x, y, z, vx, vz });
      }
      while (r.trail.length && r.trail[0].at <= world.tick - late) r.seen = r.trail.shift()!;
    }
    if (this.rivals.size > this.karts.length) for (const key of this.rivals.keys()) if (!this.karts.some((f) => f.key === key)) this.rivals.delete(key);
    if (!me.alive || world.tick < this.lookAt) return;
    this.lookAt = world.tick + ticks(this.skill.think);
    for (const f of this.karts) {
      if (!f.alive || f.hidden) continue;
      const r = this.rivals.get(f.key)!;
      const far = Math.hypot(f.kart.x - me.kart.x, f.kart.z - me.kart.z);
      const open = far < SIGHT && clearLine(world.arena, me.kart.x, me.kart.y + MUZZLE, me.kart.z, f.kart.x, f.kart.y + MUZZLE, f.kart.z);
      if (open && !r.clear) r.clearAt = world.tick;
      r.clear = open;
      r.noticed = open || far < EARSHOT;
      if (r.noticed) r.seenAt = world.tick;
    }
  }

  // Deciding

  private choose(world: World, me: Fighter) {
    const { kart } = me;
    const { hunting } = this.huddle;
    this.target = 0;
    let least = Infinity;
    const hot = carriedBy(world, me.id);
    // Without the caster everybody drops.
    const caster = liftOf(world, me)?.owner;
    if (this.armed(me) || hot) {
      for (const f of this.karts) {
        const r = this.rivals.get(f.key);
        if (!f.alive || !r?.seen || world.tick - r.seenAt > ticks(this.skill.memory)) continue;
        const s = r.seen;
        let crowd = 0;
        for (const [bot, prey] of hunting) if (prey === f.key && bot !== me.id) crowd++;
        const worth = Math.hypot(s.x - kart.x, s.z - kart.z) + Math.abs(s.y - kart.y) * 5 + (f.hidden ? COMBAT.maxHp : f.hp) * 0.08
          // Spread out, rather than all going for the same player.
          + crowd * 14 + (!f.hidden && (f.shield > 0 || f.protection > 0) ? 18 : 0) - (hunting.get(me.id) === f.key ? 7 : 0) - (f.driver === caster ? 20 : 0)
          // Not one who cannot be given the parcel.
          + (hot && (hot.barred === f.driver || carriedBy(world, f.driver)) ? 40 : 0);
        if (worth < least) [least, this.target] = [worth, f.key];
      }
    }
    if (this.target) hunting.set(me.id, this.target);
    else hunting.delete(me.id);

    const keep = this.crate;
    this.crate = -1;
    if (this.target) return;
    const here = this.here(me);
    if (here < 0) return;
    if (this.armed(me)) {
      this.crate = this.hunch(world, me, keep, here);
      return;
    }
    least = Infinity;
    for (const p of world.pickups) {
      const way = this.nav.route(p.x, p.y, p.z)[here];
      let cost = way + (p.wait / SIM.tickRate) * 12 - (p.id === keep ? 4 : 0);
      // It remembers its own traps.
      if (world.mines.some((m) => m.owner === me.id && Math.hypot(m.x - p.x, m.z - p.z) < 5)) cost += 60;
      for (const f of world.fighters) {
        // Nobody can tell that a hidden one is near.
        if (f !== me && !isHidden(world, f) && canCollect(f) && sameLevel(f.kart.y, p.y) && Math.hypot(f.kart.x - p.x, f.kart.z - p.z) < Math.min(15, way * 0.7)) cost += 9;
      }
      if (cost < least) [least, this.crate] = [cost, p.id];
    }
  }

  /** Armed with nobody in sight: the crate that some rival is probably near. People hear engines and read the map much the same way. */
  private hunch(world: World, me: Fighter, keep: number, here: number): number {
    const arrived = keep >= 0 && this.nav.route(world.pickups[keep].x, world.pickups[keep].y, world.pickups[keep].z)[here] < 8;
    if (keep >= 0 && !arrived && world.tick - this.hunchAt < ticks(HUNCH)) return keep;
    this.hunchAt = world.tick;
    let least = Infinity;
    let prey: { x: number; y: number; z: number } | null = null;
    for (const f of this.karts) {
      // A hidden one makes no sound. It may still be about where it was last seen.
      const at = f.hidden ? this.rivals.get(f.key)?.seen : f.kart;
      if (!f.alive || !at) continue;
      const cost = Math.hypot(at.x - me.kart.x, at.z - me.kart.z) * (0.6 + this.random() * 0.8);
      if (cost < least) [least, prey] = [cost, at];
    }
    if (!prey) return keep;
    let best = -1;
    least = Infinity;
    for (const p of world.pickups) {
      if (this.nav.route(p.x, p.y, p.z)[here] < 8) continue;
      const far = Math.hypot(p.x - prey.x, p.z - prey.z) + Math.abs(p.y - prey.y) * 4;
      if (far < least) [least, best] = [far, p.id];
    }
    return best;
  }

  /** The way to a rival who is out of the line. One bot per tick works one out. */
  private chase(world: World, me: Fighter, seen: Seen): [number, number] | null {
    const here = this.here(me);
    if (world.tick - this.routeAt > ticks(REROUTE) && this.huddle.searchedAt !== world.tick) {
      this.huddle.searchedAt = this.routeAt = world.tick;
      this.route = this.nav.search(this.nav.near(seen.x, seen.y, seen.z), here, this.route ?? undefined);
    }
    return this.route && this.nav.ahead(here, this.route, LOOK_AHEAD);
  }

  // Fighting

  /** Where to point so that the shot and the rival arrive together, as far as this bot can tell. Without `shot`, where the rival is. */
  private lead(me: Fighter, seen: Seen, shot = true): [number, number] {
    const far = Math.hypot(seen.x - me.kart.x, seen.z - me.kart.z);
    const flight = !shot ? 0 : me.weapon === 'rocket' || me.weapon === 'ruko' ? far / ROCKET.speed : me.weapon === 'grenade' ? GRENADE.fuse : me.weapon === 'parcel' ? far / PARCEL.speed
      : me.weapon === 'controlUday' ? far / CONTROL.speed : me.weapon === 'tow' ? far / TOW.speed
      : me.weapon === 'stealth' ? STEALTH.dash.tell + far / STEALTH.dash.speed
      : me.weapon === 'chappal' ? far / (CHAPPAL.speed * sizeOf(me.catches) + Math.max(0, forwardSpeed(me.kart))) : 0;
    // What it knows is as old as its reaction time. It allows for that too, but not perfectly.
    const t = flight + this.skill.react * 0.85;
    return [seen.x + seen.vx * t, seen.z + seen.vz * t];
  }

  /** No wall close enough for a blast to come back. */
  private roomToFire(world: World, me: Fighter) {
    const { x, y, z, yaw } = me.kart;
    const reach = ROCKET.blast.radius + 3;
    return !sweepCover(world.arena, x, y + ROCKET.height, z, Math.sin(yaw) * reach, 0, Math.cos(yaw) * reach, ROCKET.radius, hit);
  }

  /** Whether to go for the ambush now: near enough, straight ahead, and nothing on the other that would stop it. */
  private pounces(me: Fighter, foe: Kart, seen: Seen): boolean {
    const at = this.lead(me, seen);
    const far = Math.hypot(at[0] - me.kart.x, at[1] - me.kart.z);
    return far < POUNCE && !foe.shield && !foe.protection && sameLevel(seen.y, me.kart.y) && Math.abs(wrapAngle(bearing(me, ...at) + this.error)) < Math.atan2(HANDLING.radius * 1.6, far);
  }

  /** Changes places with a double when it is being hurt or hunted, or before time is up. */
  private swaps(world: World, me: Fighter): SwapOrder | null {
    const s = world.splits.length ? splitOf(world, me) : undefined;
    if (!s || s.swapped || world.tick < this.swapAt) return null;
    const pressed = this.others(world, 0).some((o) => Math.hypot(o.x - me.kart.x, o.z - me.kart.z) < ALONE);
    if (splitLeft(world, s) > (pressed ? 6.5 : 3) || swapTarget(world, me)?.reason !== null) return null;
    this.swapAt = world.tick + ticks(RETRY);
    return swapOrder(world, me);
  }

  private shoot(world: World, me: Fighter, foe: Kart, rival: Rival, seen: Seen, at: [number, number]): boolean {
    const { kart } = me;
    const far = Math.hypot(seen.x - kart.x, seen.z - kart.z);
    const off = Math.abs(wrapAngle(bearing(me, ...at) + this.error));
    const { trigger } = this.skill;
    const level = sameLevel(seen.y, kart.y);
    if (me.weapon === 'landmine') {
      const chased = Math.abs(bearing(me, seen.x, seen.z)) > 2.3 && far < 18;
      const busy = world.tick - this.armedAt > ticks(1.5) && world.pickups.some((p) => sameLevel(p.y, kart.y) && Math.hypot(p.x - kart.x, p.z - kart.z) < 5);
      return forwardSpeed(kart) > 6 && (chased || busy) && !world.mines.some((m) => Math.hypot(m.x - kart.x, m.z - kart.z) < LANDMINE.blast.radius);
    }
    // From far enough away that nobody is looking.
    if (me.weapon === 'stealth') return far < SNEAK && far > 8;
    if (me.weapon === 'decoys') return rival.clear && far < 30;
    if (me.weapon === 'shield') return rival.clear && far < 25 && (me.hp < 55 || (me.hp < 85 && far < FLAMETHROWER.range + 3));
    // Somebody in plain view with their nose this way and a weapon that keeps on hitting. A single shot is seen coming. See `rocket`.
    if (me.weapon === 'maaro') return rival.clear && far < 24 && (foe.weapon === 'machineGun' || (foe.weapon === 'flamethrower' && far < 14)) && !foe.protection && Math.abs(bearing(foe, kart.x, kart.z)) < 0.3;
    // The same for somebody with a shot worth having.
    if (me.weapon === 'ruko') return rival.clear && far < 30 && (foe.weapon === 'rocket' || foe.weapon === 'grenade' || foe.weapon === 'controlUday') && !foe.protection && Math.abs(bearing(foe, kart.x, kart.z)) < 0.2;
    // Hearing one behind a wall is not enough, nor is having only just come into view.
    if (!rival.clear || seen.at < rival.clearAt || !level || foe.protection > 0) return false;
    switch (me.weapon) {
      case 'rocket': return far > ROCKET.blast.radius + 3 && far < 42 && off < trigger && this.roomToFire(world, me);
      case 'parcel': return far < 42 && off < trigger && foe.shield === 0 && !carriedBy(world, foe.driver);
      case 'controlUday': return far < CONTROL.speed * CONTROL.life * 0.8 && off < trigger && foe.shield === 0 && !foe.control;
      case 'chappal': return far < CHAPPAL.range && off < trigger + Math.atan2(COMBAT.hitRadius, far);
      case 'machineGun': return far < MACHINE_GUN.range - 4 && off < trigger + Math.atan2(COMBAT.hitRadius, far);
      case 'flamethrower': return far < FLAMETHROWER.range + 0.8 && off < 0.42;
      case 'grenade': {
        const lands = (GRENADE.throwSpeed + Math.max(0, forwardSpeed(kart))) * GRENADE_REACH;
        return Math.abs(Math.hypot(at[0] - kart.x, at[1] - kart.z) - lands) < 4.5 && lands > GRENADE.blast.radius + 4 && off < trigger + 0.1 && this.roomToFire(world, me);
      }
      case 'horn': return far < HORN.range * 0.6 && off < HORN.halfAngle * 0.7;
      case 'tow': return Math.max(far, Math.hypot(at[0] - kart.x, at[1] - kart.z)) < TOW.range * 0.8 && off < Math.min(trigger, Math.atan2(COMBAT.hitRadius, far)) && foe.hookable && !towOf(world, me);
      case 'utha': return far < UTHA.radius * 0.75 && !liftOf(world, me);
      case 'bat': return far < 3 && off < 0.9;
      default: return false;
    }
  }

  /**
   * Aims an airstrike at where a rival should be once the bombs are down, as far as this bot can tell, and calls it after a
   * moment. With nobody to aim at for a long time, it takes the crate that some rival is probably near.
   */
  private bomb(world: World, me: Fighter, seen: Seen | null): { fire: boolean; strike: StrikeOrder | null } {
    const { kart } = me;
    const wait = { fire: false, strike: null };
    let to: { x: number; z: number } | null = null;
    if (seen && world.tick - seen.at < ticks(1.5)) {
      // People turn. Allowing for all of the way they are going now would overshoot most of them.
      const t = (AIRSTRIKE.warning + AIRSTRIKE.run / 2 + dropHeight(world.arena) / AIRSTRIKE.fall) * 0.7;
      const far = Math.hypot(seen.x - kart.x, seen.z - kart.z);
      const off = this.error * far * 0.5;
      to = { x: seen.x + seen.vx * t + off, z: seen.z + seen.vz * t - off };
    } else if (this.crate >= 0 && world.tick - this.armedAt > ticks(PATIENCE)) to = world.pickups[this.crate];
    // Not onto its own head, nor before the last run is over.
    if (!to || strikeWaits(world, me) || Math.hypot(to.x - kart.x, to.z - kart.z) < AIRSTRIKE.width) return wait;
    // It needs a fresh press, and then as long as anyone would to find the place.
    if (!me.aim) return { fire: !me.fireHeld, strike: null };
    if (!isAiming(me) || me.aim.held < AIM_HOLD + ticks(0.3 + this.skill.react)) return { fire: true, strike: null };
    const at = toLegal(world.arena, to.x, to.z);
    return { fire: false, strike: strikeOrder(world, me, at.x, at.z) };
  }

  /** Out of the lane of an airstrike, its own too, by the shorter side. */
  private flee(world: World, me: Fighter): Answer | null {
    // With room for the bombs, it stays where they fall.
    if (!world.strikes.length || (me.ruko && me.ruko.shots.length < RUKO.capacity)) return null;
    const threat = threatTo(world, me);
    const s = threat && world.strikes.find((o) => o.id === threat.strike);
    if (!threat || !s || world.tick - s.at < ticks(this.skill.react) || !this.notices(s.id)) return null;
    const time = threat.ticks / SIM.tickRate;
    if (me.weapon === 'shield' && time < 0.5) return { time, fire: true };
    if (me.weapon === 'ruko' && time < 0.7) return { time, fire: true };
    const { x, z, yaw } = me.kart;
    // Along the lane the way it is already facing, and out to the side it is on.
    const ahead = Math.cos(yaw - s.yaw) < 0 ? -1 : 1;
    const [ux, uz] = [Math.sin(s.yaw) * ahead, Math.cos(s.yaw) * ahead];
    const side = (x - s.x) * uz - (z - s.z) * ux;
    const away = this.sidestep(me, ux, uz, side < 0 ? -1 : 1, 4, AIRSTRIKE.width);
    return away && { time, goal: away };
  }

  /** Away from where a rival's slam is about to land, once it has seen the mark. */
  private clearOut(world: World, me: Fighter): Answer | null {
    for (const l of world.lifts) {
      const { slam } = l;
      if (!slam || l.owner === me.id || world.tick - slam.at < ticks(this.skill.react)) continue;
      const { x, y, z, yaw } = me.kart;
      const [dx, dz] = [x - slam.x, z - slam.z];
      const far = Math.hypot(dx, dz);
      if (Math.hypot(far, y - slam.y) > UTHA.slam.far + 1 || !this.notices(l.id)) continue;
      const time = Math.max(0, slam.go - world.tick) / SIM.tickRate + 0.1;
      if (me.weapon === 'shield') return { time, fire: true };
      const [ux, uz] = far > 0.1 ? [dx / far, dz / far] : [Math.sin(yaw), Math.cos(yaw)];
      const away = me.kart.air ? [x + ux * 8, z + uz * 8] as [number, number] : this.sidestep(me, ux, uz, 1, 8, 0) ?? this.sidestep(me, ux, uz, 1, 3, 7);
      if (away) return { time, goal: away };
    }
    return null;
  }

  /** Whether to press for its own chappal now. How often it is quick enough depends on how alert it is. */
  private catches(world: World, me: Fighter): boolean {
    const p = thrownBy(world, me);
    const due = p && catchTiming(world, p);
    return !!due?.open && due.ticks <= ticks(CHAPPAL.window / 2) && this.notices(p!.id);
  }

  private notices(id: number) {
    let v = this.noticed.get(id);
    if (v === undefined) {
      if (this.noticed.size > 200) this.noticed.clear();
      this.noticed.set(id, v = this.random() < this.skill.alert);
    }
    return v;
  }

  /** The most urgent shot, grenade or mine there is something to do about, and what. */
  private danger(world: World, me: Fighter): Answer | null {
    const { x, y, z, yaw, vx, vz } = me.kart;
    let first: Answer | null = null;
    const consider = (a: Answer | null) => { if (a && (!first || a.time < first.time)) first = a; };
    // A fake shot looks like any other.
    for (const p of world.fakes.length ? [...world.projectiles, ...world.fakes as unknown as Projectile[]] : world.projectiles) {
      // Bombs are seen coming by the lane they fall on. See `flee`.
      if ((p.bomb && p.freed === undefined) || p.age < ticks(this.skill.react) || !sameLevel(p.y, y + 1) || catchable(world, me, p)) continue;
      consider(p.kind === 'grenade' ? this.grenade(me, p) : this.rocket(me, p));
    }
    consider(this.flee(world, me));
    if (world.lifts.length) consider(this.clearOut(world, me));
    // It hears a heart beating like anyone, but not whose, or where.
    if (me.weapon === 'shield' && heartbeat(world, me) > 0.5 && this.notices(world.fighters.find((f) => f.cloak)!.cloak!.id)) consider({ time: 0.3, fire: true });
    for (const m of world.mines) {
      const [dx, dz] = [m.x - x, m.z - z];
      const far = Math.hypot(dx, dz);
      if (far > 14 || !sameLevel(m.y, y) || (m.owner === me.id && !m.ownerLeft) || !(m.owner === me.id || this.notices(m.id))) continue;
      // How far to the side of the way it is going the mine lies.
      const speed = Math.hypot(vx, vz);
      const [ux, uz] = speed > 2 ? [vx / speed, vz / speed] : [Math.sin(yaw), Math.cos(yaw)];
      const along = dx * ux + dz * uz;
      const side = dx * uz - dz * ux;
      if (along < 0 || Math.abs(side) > LANDMINE.triggerRadius + 1.4) continue;
      const time = along / Math.max(1, speed);
      if (along < Math.max(3, speed * LEAP) && speed > 8 && m.age > ticks(LANDMINE.armTime) - 20) {
        consider({ time, jump: true });
        continue;
      }
      const away = this.sidestep(me, ux, uz, side > 0 ? -1 : 1, Math.max(5, along), 5);
      if (away) consider({ time, goal: away });
    }
    return first;
  }

  /** A point ahead and to one side, or to the other when that way is blocked. */
  private sidestep(me: Fighter, ux: number, uz: number, side: number, ahead: number, out: number): [number, number] | null {
    const { x, y, z } = me.kart;
    for (const s of [side, -side]) {
      const to: [number, number] = [x + ux * ahead + uz * s * out, z + uz * ahead - ux * s * out];
      if (this.nav.straight(x, y, z, ...to)) return to;
    }
    return null;
  }

  private rocket(me: Fighter, p: Projectile): Answer | null {
    if (p.owner === me.id) return null;
    const { x, z, vx, vz } = me.kart;
    const [dx, dz] = [x - p.x, z - p.z];
    const [rx, rz] = [p.vx - vx, p.vz - vz];
    const speed = Math.hypot(rx, rz) || 1;
    const time = (dx * rx + dz * rz) / (speed * speed);
    if (time < 0 || time > 1) return null;
    const miss = (dx * rz - dz * rx) / speed;
    if (Math.abs(miss) > 3 || !this.notices(p.id)) return null;
    const front = Math.abs(bearing(me, p.x, p.z));
    if (me.weapon === 'bat' && front < 1) return time * speed < 3 + speed * 0.125 ? { time, fire: true } : { time, goal: [p.x, p.z] };
    if (me.weapon === 'horn' && front < 0.7 && time < 0.25) return { time, fire: true };
    // Too early to raise it, which must not hide a nearer one.
    if (me.weapon === 'shield') return time < 0.5 ? { time, fire: true } : null;
    if (me.weapon === 'maaro' && me.ammo && time < 0.5 && p.kind !== 'hook') return { time, fire: true };
    if (me.weapon === 'ruko' && me.ammo && time < 0.5 && (p.kind === 'rocket' || p.kind === 'controlUday') && p.freed === undefined) return { time, fire: true };
    if (time < LEAP) return { time, jump: true };
    const away = this.sidestep(me, rx / speed, rz / speed, miss > 0 ? 1 : -1, 2, 7);
    return away && { time, goal: away };
  }

  private grenade(me: Fighter, p: Projectile): Answer | null {
    const { x, z } = me.kart;
    const left = GRENADE.fuse - p.age / SIM.tickRate;
    // Roughly where it will be when it goes off.
    const [ex, ez] = [p.x + p.vx * left * 0.7, p.z + p.vz * left * 0.7];
    const [dx, dz] = [x + me.kart.vx * left - ex, z + me.kart.vz * left - ez];
    if (Math.hypot(dx, dz) > GRENADE.blast.radius + 1) return null;
    if (p.owner !== me.id && !this.notices(p.id)) return null;
    if (me.weapon === 'shield' && left < 0.4) return { time: left, fire: true };
    if (me.weapon === 'ruko' && me.ammo && p.owner !== me.id && p.freed === undefined && Math.hypot(p.x - x, p.z - z) < RUKO.radius * 1.5) return { time: left, fire: true };
    if (me.weapon === 'horn' && p.owner !== me.id && Math.abs(bearing(me, p.x, p.z)) < 0.7 && Math.hypot(p.x - x, p.z - z) < HORN.range * 0.8) return { time: left, fire: true };
    const far = Math.hypot(x - ex, z - ez) || 1;
    const away = this.sidestep(me, (x - ex) / far, (z - ez) / far, 1, 7, 0) ?? this.sidestep(me, Math.sin(me.kart.yaw), Math.cos(me.kart.yaw), 1, 3, 8);
    return away && { time: left, goal: away };
  }

  // Driving

  private drive(world: World, me: Fighter, goal: [number, number] | null, aiming: boolean, fire: boolean): CombatInput {
    const { kart } = me;
    const { tick } = world;
    const speed = forwardSpeed(kart);
    // Machine guns and flames are held. Everything else needs a fresh press.
    const press = fire && (me.weapon === 'machineGun' || me.weapon === 'flamethrower' || me.weapon === 'airstrike' || !!me.absorb || !!me.ruko || isOffered(me) || !this.fired);
    this.fired = press;
    if (kart.air && liftOf(world, me)) return this.glide(me, goal, aiming, press, tick);
    // In the air there is nothing to steer with but the rocket, and it lands on its wheels by itself.
    if (kart.air) return { ...NO_COMBAT_INPUT, fire: press };

    const turn = goal ? wrapAngle(bearing(me, ...goal) + (aiming ? this.error : 0)) : 0;
    const wide = Math.abs(turn);
    if (this.backing > 0) {
      this.backing--;
      return { ...NO_COMBAT_INPUT, brake: true, steer: this.backSteer, fire: press };
    }
    this.still = Math.abs(speed) < 1.5 ? this.still + 1 : 0;
    if (this.still > ticks(STUCK)) {
      this.still = 0;
      this.backing = ticks(0.5 + this.random() * 0.4);
      // Reversing steers the other way round, which swings the nose towards the goal.
      this.backSteer = turn > 0 ? 1 : -1;
    }
    const far = goal ? Math.hypot(goal[0] - kart.x, goal[1] - kart.z) : 0;
    // The faster it goes, the wider it turns. Faster than this it would only drive round its goal for ever.
    const reach = aiming || !goal ? Infinity : (far * COMES_ROUND) / (2 * Math.max(0.01, Math.sin(wide)));
    // Too close to slow down for: drive on a little first, then come back.
    const circling = reach < SLOWEST;
    if (circling) this.steer = 0;
    else if (tick >= this.steerAt) {
      const next = wide < (aiming ? 0.02 : 0.07) ? 0 : turn > 0 ? -1 : 1;
      if (next !== this.steer) [this.steer, this.steerAt] = [next, tick + HOLD];
    // Letting go early is always allowed: the kart turns 2 degrees a tick, and would swing past what it aims at.
    } else if (this.steer && Math.sign(turn) !== -this.steer) this.steer = 0;
    let top = HANDLING.topSpeed * this.skill.pace * (wide > 1.2 ? 0.35 : wide > 0.55 ? 0.62 : 1);
    // A thrown grenade carries the kart's own speed, so a near target takes a slow throw.
    if (aiming && me.weapon === 'grenade') top = Math.min(top, Math.max(3, far / GRENADE_REACH - GRENADE.throwSpeed));
    if (!circling) top = Math.min(top, reach);
    const straight = wide < 0.12 && far > 12 && speed > HANDLING.topSpeed * 0.6;
    this.boosting = straight && kart.fuel > this.skill.reserve + (this.boosting ? 0 : 25) && !(aiming && me.weapon !== 'flamethrower');
    return {
      ...NO_COMBAT_INPUT, throttle: speed < top || this.boosting, brake: speed > Math.min(top + 4, circling ? Infinity : reach + 1) && !this.boosting, steer: this.steer,
      handbrake: wide > 1.1 && speed > 9 && !circling, boost: this.boosting, fire: press,
    };
  }

  /** Lifted, there is time to turn towards the goal and push that way. It keeps its nose level. */
  private glide(me: Fighter, goal: [number, number] | null, aiming: boolean, fire: boolean, tick: number): CombatInput {
    const { kart } = me;
    if (!goal) return { ...NO_COMBAT_INPUT, fire };
    const turn = wrapAngle(bearing(me, ...goal) + (aiming ? this.error : 0));
    if (tick >= this.steerAt) {
      const next = Math.abs(turn) < 0.07 ? 0 : turn > 0 ? -1 : 1;
      if (next !== this.steer) [this.steer, this.steerAt] = [next, tick + HOLD];
    } else if (this.steer && Math.sign(turn) !== -this.steer) this.steer = 0;
    const [dx, dz] = [goal[0] - kart.x, goal[1] - kart.z];
    const far = Math.hypot(dx, dz);
    const closing = (kart.vx * dx + kart.vz * dz) / Math.max(0.1, far);
    const boost = Math.abs(turn) < 0.4 && far > 3 && closing < far * 1.5 && kart.fuel > this.skill.reserve;
    return { ...NO_COMBAT_INPUT, steer: this.steer, boost, fire };
  }
}
