import { COMBAT, type WeaponId } from '../combat/config';
import type { Absorb, ChappalFlight, Cloak, ControlEffect, Dash, Double, Fake, FakeKind, Fighter, Fire, Fling, HeldKind, HeldShot, Lift, Mine, Parcel, Pickup, Projectile, RamPair, Ruko, ShotKind, Slam, Split, Stack, Strike, Tow, World } from '../combat/types';
import { ITEM_IDS } from '../combat/weapons';
import { AT_REST, endFlight } from '../flight';
import { createEvents, createKart } from '../kart';
import { wrapAngle } from '../math';
import { createStuntLog } from '../combat/stunts';
import { packInput, unpackInput } from './rules';

/**
 * Compact binary copy of everything in a world that moves. Each field is listed once, so writing and
 * reading cannot drift apart. The random seed is left out, or clients could foresee every crate.
 */
type Kind = 'f32' | 'u8' | 'u16' | 'u32' | 'i16';
const SIZE: Record<Kind, number> = { f32: 4, u8: 1, u16: 2, u32: 4, i16: 2 };
const TOP: Partial<Record<Kind, number>> = { u8: 0xff, u16: 0xffff, u32: 0xffffffff };

class Writer {
  view = new DataView(new ArrayBuffer(4096));
  at = 0;
  put(kind: Kind, v: number) {
    if (this.at + 4 > this.view.byteLength) {
      const bigger = new Uint8Array(this.view.byteLength * 2);
      bigger.set(new Uint8Array(this.view.buffer));
      this.view = new DataView(bigger.buffer);
    }
    const n = kind === 'f32' ? v : kind === 'i16' ? Math.min(0x7fff, Math.max(-0x7fff, Math.round(v))) : Math.min(TOP[kind]!, Math.max(0, Math.round(v)));
    if (kind === 'f32') this.view.setFloat32(this.at, n, true);
    else if (kind === 'u8') this.view.setUint8(this.at, n);
    else if (kind === 'i16') this.view.setInt16(this.at, n, true);
    else if (kind === 'u16') this.view.setUint16(this.at, n, true);
    else this.view.setUint32(this.at, n, true);
    this.at += SIZE[kind];
  }
}
class Reader {
  at = 0;
  constructor(private view: DataView) {}
  get(kind: Kind): number {
    const { at } = this;
    this.at += SIZE[kind];
    if (kind === 'f32') return this.view.getFloat32(at, true);
    if (kind === 'u8') return this.view.getUint8(at);
    if (kind === 'i16') return this.view.getInt16(at, true);
    return kind === 'u16' ? this.view.getUint16(at, true) : this.view.getUint32(at, true);
  }
}

type Fields<T> = readonly (readonly [keyof T & string, Kind])[];
const KART: Fields<Fighter['kart']> = [['x', 'f32'], ['z', 'f32'], ['yaw', 'f32'], ['vx', 'f32'], ['vz', 'f32'], ['yawRate', 'f32'], ['steer', 'f32'], ['grip', 'f32'], ['y', 'f32'], ['vy', 'f32'], ['air', 'u8'],
  ['fuel', 'f32'], ['boosting', 'u8'], ['boostWait', 'u8'], ['boostLock', 'u8'], ['drift', 'u8'], ['driftGap', 'u8'], ['burst', 'u8'],
  ['heat', 'f32'], ['overheat', 'u16'], ['reserve', 'u8'], ['shoved', 'u8'],
  ['airActions', 'u8'], ['jumpWait', 'u8'], ['jumpHeld', 'u8'], ['aim', 'u8'], ['lean', 'u8'], ['flip', 'u8'], ['flipTime', 'u8'], ['airThrust', 'f32'], ['autoLevel', 'u8']];
/** Only sent for a kart in the air. On the ground these are all as in AT_REST. */
const FLIGHT: Fields<typeof AT_REST> = [['pitch', 'f32'], ['roll', 'f32'], ['pitchRate', 'f32'], ['rollRate', 'f32'], ['dive', 'u8'],
  ['airTime', 'u8'], ['fromX', 'f32'], ['fromZ', 'f32'], ['spunPitch', 'f32'], ['spunRoll', 'f32'], ['fronts', 'u8'], ['backs', 'u8'], ['rolls', 'u8'], ['spoilt', 'u8']];
const FIGHTER: Fields<Fighter> = [
  ['id', 'u32'], ['hp', 'f32'], ['respawn', 'u16'], ['protection', 'u8'], ['ammo', 'u16'], ['cooldown', 'u8'], ['shield', 'u16'],
  ['heat', 'u16'], ['swing', 'u8'], ['uses', 'u16'], ['burn', 'u8'], ['burnFrom', 'u32'], ['trailing', 'u8'], ['kos', 'u16'], ['deaths', 'u16'], ['towRest', 'u8'],
];
const FLAGS = ['alive', 'away', 'flaming', 'flameOn', 'announced', 'scorched', 'fireHeld'] as const satisfies readonly (keyof Fighter)[];
/** The last bit of the flags: a control effect follows. */
const CONTROLLED = 1 << FLAGS.length;
/** A second set. All but the first say that more follows. */
const MORE = { fireLost: 1, absorb: 2, flung: 4, ruko: 8, stack: 16, cloak: 32, stall: 64 };
const RUKO: Fields<Ruko> = [['id', 'u32'], ['until', 'u32'], ['held', 'u8']];
const HELD: Fields<HeldShot> = [['id', 'u32'], ['from', 'u32'], ['age', 'u16'], ['speed', 'f32'], ['launch', 'f32']];
const STACK: Fields<Stack> = [['id', 'u32'], ['copies', 'u8'], ['full', 'u16'], ['held', 'u16']];
const STAGES: readonly Stack['stage'][] = ['armed', 'offer', 'kept'];
const ABSORB: Fields<Absorb> = [['id', 'u32'], ['until', 'u32'], ['charge', 'f32'], ['held', 'u8']];
const FLING: Fields<Fling> = [['tow', 'u32'], ['by', 'u32'], ['until', 'u32']];
const CLOAK: Fields<Cloak> = [['id', 'u32'], ['until', 'u32']];
/** Whom it struck is settled within the tick. */
const DASH: Fields<Dash> = [['at', 'u32'], ['nx', 'f32'], ['ny', 'f32'], ['nz', 'f32']];
const SPLIT: Fields<Split> = [['id', 'u32'], ['owner', 'u32'], ['until', 'u32']];
const FAKE: Fields<Fake> = [['id', 'u32'], ['owner', 'u32'], ['x', 'f32'], ['y', 'f32'], ['z', 'f32'], ['vx', 'f32'], ['vy', 'f32'], ['vz', 'f32'], ['age', 'u16']];
const FAKES: readonly FakeKind[] = ['rocket', 'grenade'];
const TOW: Fields<Tow> = [['id', 'u32'], ['owner', 'u32'], ['target', 'u32'], ['at', 'u32'], ['until', 'u32'], ['from', 'f32']];
const LIFT: Fields<Lift> = [['id', 'u32'], ['owner', 'u32'], ['at', 'u32'], ['until', 'u32']];
const SLAM: Fields<Slam> = [['at', 'u32'], ['go', 'u32'], ['x', 'f32'], ['y', 'f32'], ['z', 'f32'], ['struck', 'u32']];
const CONTROL: Fields<ControlEffect> = [['id', 'u32'], ['attacker', 'u32'], ['until', 'u32'], ['x', 'f32'], ['y', 'f32'], ['z', 'f32'], ['yaw', 'f32'], ['popped', 'u8']];
const SHOT: Fields<Projectile> = [['id', 'u32'], ['owner', 'u32'], ['x', 'f32'], ['y', 'f32'], ['z', 'f32'], ['vx', 'f32'], ['vy', 'f32'], ['vz', 'f32'], ['age', 'u16'], ['launch', 'f32']];
/** In the order of their numbers, so only ever add at the end. */
const SHOTS: readonly ShotKind[] = ['rocket', 'grenade', 'chappal', 'parcel', 'controlUday', 'bomb', 'hook'];
/** Added to that number when more follows: who first fired it, and when a Ruko let it go. */
const FROM = 64;
const FREED = 128;
const STRIKE: Fields<Strike> = [['id', 'u32'], ['owner', 'u32'], ['at', 'u32'], ['x', 'f32'], ['z', 'f32'], ['yaw', 'f32']];
const CHAPPAL: Fields<ChappalFlight> = [['thrower', 'u32'], ['leg', 'u8'], ['catches', 'u8'], ['turned', 'u8']];
const PARCEL: Fields<Parcel> = [['id', 'u32'], ['attacker', 'u32'], ['passer', 'u32'], ['carrier', 'u32'], ['due', 'u32'], ['lock', 'u8'], ['barred', 'u32'], ['passes', 'u8']];
/** Only sent for one on the ground. Otherwise it is wherever its carrier is. */
const PLACE: Fields<Parcel> = [['x', 'f32'], ['y', 'f32'], ['z', 'f32']];
const MINE: Fields<Mine> = [['id', 'u32'], ['owner', 'u32'], ['x', 'f32'], ['y', 'f32'], ['z', 'f32'], ['vx', 'f32'], ['vz', 'f32'], ['age', 'u16']];
const FIRE: Fields<Fire> = [['id', 'u32'], ['owner', 'u32'], ['victim', 'u32'], ['x', 'f32'], ['y', 'f32'], ['z', 'f32'], ['age', 'u8']];
const PAIR: Fields<RamPair> = [['a', 'u32'], ['b', 'u32'], ['wait', 'u8']];

function write<T>(w: Writer, fields: Fields<T>, from: T) {
  for (const [key, kind] of fields) w.put(kind, from[key] as number);
}
function read<T>(r: Reader, fields: Fields<T>, into: T): T {
  for (const [key, kind] of fields) (into as Record<string, number>)[key] = r.get(kind);
  return into;
}

/**
 * There can be 24 of them, so each gets a third of what a kart takes: only what shows, and
 * mostly rounded. Nothing real follows from one, and a swap is worked out by the server.
 */
const STEPS = { yaw: 10000, speed: 200, turn: 1000, steer: 100, grip: 20 };
function writeDouble(w: Writer, use: number, d: Double) {
  const k = d.kart;
  w.put('u8', d.id - use);
  w.put('u8', d.slot | d.role << 2 | (d.weapon ? FAKES.indexOf(d.weapon) + 1 : 0) << 4 | (k.air ? 64 : 0) | (d.tow ? 128 : 0));
  w.put('u8', Number(d.lifted > 0) | k.boosting << 1 | k.airActions << 4);
  for (const v of [k.x, k.y, k.z]) w.put('f32', v);
  w.put('i16', wrapAngle(k.yaw) * STEPS.yaw);
  for (const v of [k.vx, k.vy, k.vz]) w.put('i16', v * STEPS.speed);
  w.put('i16', k.yawRate * STEPS.turn);
  w.put('u8', (k.steer + 1) * STEPS.steer);
  w.put('u8', k.grip * STEPS.grip);
  w.put('u8', k.fuel);
  w.put('u8', k.drift);
  w.put('u8', Math.ceil(d.hp));
  w.put('u8', packInput({ ...d.input, fire: false }));
  if (k.air) for (const v of [k.pitch, k.roll]) w.put('i16', v * STEPS.yaw);
  if (d.lifted) w.put('u32', d.lifted);
  if (!d.tow) return;
  w.put('u32', d.tow.by);
  w.put('u32', d.tow.until);
}
function readDouble(r: Reader, use: number, owner: number): Double {
  const id = use + r.get('u8');
  const what = r.get('u8');
  const how = r.get('u8');
  const [x, y, z] = [r.get('f32'), r.get('f32'), r.get('f32')];
  const k = createKart(x, z, r.get('i16') / STEPS.yaw, y);
  [k.vx, k.vy, k.vz] = [r.get('i16') / STEPS.speed, r.get('i16') / STEPS.speed, r.get('i16') / STEPS.speed];
  k.yawRate = r.get('i16') / STEPS.turn;
  k.steer = r.get('u8') / STEPS.steer - 1;
  k.grip = r.get('u8') / STEPS.grip;
  k.fuel = r.get('u8');
  k.drift = r.get('u8');
  k.boosting = how >> 1 & 7;
  k.airActions = how >> 4 & 1;
  const hp = r.get('u8');
  const { fire: _, ...input } = unpackInput(r.get('u8'));
  k.jumpHeld = Number(input.jump);
  k.air = Number((what & 64) > 0);
  if (k.air) [k.pitch, k.roll] = [r.get('i16') / STEPS.yaw, r.get('i16') / STEPS.yaw];
  const weapon = what >> 4 & 3;
  return {
    id, owner, alive: true, slot: what & 3, role: what >> 2 & 3, kart: k, hp, input, weapon: weapon ? FAKES[weapon - 1] : null,
    lifted: how & 1 ? r.get('u32') : 0, tow: what & 128 ? { by: r.get('u32'), until: r.get('u32') } : null,
  };
}

/** `bits` gives the controls each kart used on this tick, so others can keep driving it. */
export function encodeWorld(world: World, bits: ReadonlyMap<number, number>): ArrayBuffer {
  const w = new Writer();
  w.put('u32', world.tick);
  w.put('u32', world.nextId);
  w.put('u8', world.fighters.length);
  for (const f of world.fighters) {
    write(w, FIGHTER, f);
    write(w, KART, f.kart);
    if (f.kart.air) write(w, FLIGHT, f.kart);
    w.put('u8', FLAGS.reduce((sum, key, i) => sum | Number(f[key]) << i, f.control ? CONTROLLED : 0));
    if (f.control) write(w, CONTROL, f.control);
    w.put('u8', (f.fireLost ? MORE.fireLost : 0) | (f.absorb ? MORE.absorb : 0) | (f.flung ? MORE.flung : 0) | (f.ruko ? MORE.ruko : 0) | (f.stack ? MORE.stack : 0) | (f.cloak ? MORE.cloak : 0) | (f.stall ? MORE.stall : 0));
    if (f.absorb) write(w, ABSORB, f.absorb);
    if (f.flung) write(w, FLING, f.flung);
    if (f.ruko) {
      write(w, RUKO, f.ruko);
      w.put('u8', f.ruko.shots.length);
      for (const h of f.ruko.shots) {
        w.put('u8', SHOTS.indexOf(h.kind));
        write(w, HELD, h);
        if (!h.bomb) continue;
        w.put('u32', h.bomb.strike);
        w.put('u8', h.bomb.index);
      }
    }
    if (f.stack) {
      write(w, STACK, f.stack);
      w.put('u8', STAGES.indexOf(f.stack.stage) * 2 + Number(f.stack.lock));
    }
    if (f.cloak) {
      write(w, CLOAK, f.cloak);
      w.put('u8', Number(!!f.cloak.dash));
      if (f.cloak.dash) write(w, DASH, f.cloak.dash);
    }
    if (f.stall) w.put('u8', f.stall);
    w.put('u8', f.weapon ? ITEM_IDS.indexOf(f.weapon) + 1 : 0);
    if (f.weapon === 'chappal') w.put('u8', f.catches);
    if (f.weapon === 'airstrike') {
      w.put('u16', f.aims);
      w.put('u16', f.aim?.held ?? 0);
      if (f.aim?.held) w.put('f32', f.aim.yaw);
    }
    w.put('u8', bits.get(f.id) ?? 0);
    w.put('u8', f.struck.length);
    for (const id of f.struck) w.put('u32', id);
  }
  w.put('u8', world.projectiles.length);
  for (const p of world.projectiles) {
    w.put('u8', SHOTS.indexOf(p.kind) | (p.from === undefined ? 0 : FROM) | (p.freed === undefined ? 0 : FREED));
    write(w, SHOT, p);
    if (p.from !== undefined) w.put('u32', p.from);
    if (p.freed !== undefined) w.put('u32', p.freed);
    if (p.bomb) {
      w.put('u32', p.bomb.strike);
      w.put('u8', p.bomb.index);
      w.put('u8', Number(p.bomb.turned));
    }
    if (!p.chappal) continue;
    write(w, CHAPPAL, p.chappal);
    w.put('u8', Number(p.chappal.fumbled));
    w.put('u8', p.chappal.struck.length);
    for (const id of p.chappal.struck) w.put('u32', id);
  }
  w.put('u8', world.mines.length);
  for (const m of world.mines) {
    write(w, MINE, m);
    w.put('u8', Number(m.ownerLeft));
  }
  w.put('u8', world.parcels.length);
  for (const p of world.parcels) {
    write(w, PARCEL, p);
    if (!p.carrier) write(w, PLACE, p);
  }
  w.put('u8', world.strikes.length);
  for (const s of world.strikes) write(w, STRIKE, s);
  w.put('u8', world.tows.length);
  for (const t of world.tows) write(w, TOW, t);
  w.put('u8', world.lifts.length);
  for (const l of world.lifts) {
    write(w, LIFT, l);
    w.put('u8', l.members.length);
    for (const id of l.members) w.put('u32', id);
    w.put('u8', Number(!!l.slam));
    if (l.slam) write(w, SLAM, l.slam);
  }
  w.put('u8', world.splits.length);
  for (const s of world.splits) {
    write(w, SPLIT, s);
    w.put('u8', s.slot | (s.swapped ? 4 : 0));
    w.put('u8', s.doubles.length);
    for (const d of s.doubles) writeDouble(w, s.id, d);
  }
  w.put('u8', world.fakes.length);
  for (const s of world.fakes) {
    w.put('u8', FAKES.indexOf(s.kind));
    write(w, FAKE, s);
  }
  w.put('u8', world.fires.length);
  for (const f of world.fires) write(w, FIRE, f);
  for (const p of world.pickups) {
    w.put('u16', p.wait);
    w.put('u8', p.holds ? ITEM_IDS.indexOf(p.holds) + 1 : 0);
  }
  // Only the pads that are spent. Most are ready most of the time.
  const spent = world.pads.filter((p) => p.wait);
  w.put('u8', spent.length);
  for (const p of spent) {
    w.put('u8', p.id);
    w.put('u16', p.wait);
  }
  w.put('u8', world.rams.length);
  for (const p of world.rams) write(w, PAIR, p);
  return w.view.buffer.slice(0, w.at) as ArrayBuffer;
}

const blankFighter = (id: number): Fighter => ({
  id, name: '', kart: createKart(0, 0, 0), contact: createEvents(), hp: 0, alive: false, away: false, respawn: 0, manualRespawn: false, protection: 0, weapon: null, ammo: 0,
  cooldown: 0, shield: 0, flaming: false, flameOn: false, heat: 0, swing: 0, struck: [], catches: 0, aim: null, aims: 0, control: null, absorb: null, ruko: null, stack: null, flung: null, cloak: null, stall: 0, towRest: 0, uses: 0, announced: false, burn: 0, burnFrom: 0,
  trailing: 0, scorched: false, fireHeld: false, fireLost: false, rammedBy: 0, rammedAt: 0, stunts: createStuntLog(), kos: 0, deaths: 0, collects: true, home: null,
});

/**
 * Overwrites `world` with a snapshot. Fighters that are still present keep their objects, so views can
 * hold on to them. `make` supplies the object for one that is new.
 */
export function decodeWorld(data: ArrayBuffer, world: World, bits: Map<number, number>, make: (id: number) => Fighter = blankFighter) {
  const r = new Reader(new DataView(data));
  world.tick = r.get('u32');
  world.nextId = r.get('u32');
  const fighters: Fighter[] = [];
  bits.clear();
  for (let n = r.get('u8'); n > 0; n--) {
    const start = r.at;
    const id = r.get('u32');
    r.at = start;
    const f = world.fighters.find((o) => o.id === id) ?? make(id);
    read(r, FIGHTER, f);
    read(r, KART, f.kart);
    if (f.kart.air) read(r, FLIGHT, f.kart);
    else endFlight(f.kart);
    const flags = r.get('u8');
    FLAGS.forEach((key, i) => { f[key] = (flags >> i & 1) === 1; });
    f.control = flags & CONTROLLED ? read(r, CONTROL, {} as ControlEffect) : null;
    const more = r.get('u8');
    f.fireLost = (more & MORE.fireLost) > 0;
    f.absorb = more & MORE.absorb ? read(r, ABSORB, {} as Absorb) : null;
    f.flung = more & MORE.flung ? read(r, FLING, {} as Fling) : null;
    f.ruko = null;
    if (more & MORE.ruko) {
      f.ruko = read(r, RUKO, {} as Ruko);
      f.ruko.shots = Array.from({ length: r.get('u8') }, () => {
        const kind = SHOTS[r.get('u8')] as HeldKind;
        const h: HeldShot = { ...read(r, HELD, {} as HeldShot), kind };
        if (kind === 'bomb') h.bomb = { strike: r.get('u32'), index: r.get('u8') };
        return h;
      });
    }
    f.stack = null;
    if (more & MORE.stack) {
      f.stack = read(r, STACK, {} as Stack);
      const how = r.get('u8');
      Object.assign(f.stack, { stage: STAGES[how >> 1], lock: (how & 1) === 1 });
    }
    f.cloak = null;
    if (more & MORE.cloak) {
      f.cloak = read(r, CLOAK, { dash: null } as Cloak);
      if (r.get('u8')) f.cloak.dash = read(r, DASH, { struck: 0 } as Dash);
    }
    f.stall = more & MORE.stall ? r.get('u8') : 0;
    const weapon = r.get('u8');
    f.weapon = weapon ? (ITEM_IDS[weapon - 1] as WeaponId) : null;
    f.catches = f.weapon === 'chappal' ? r.get('u8') : 0;
    f.aim = null;
    if (f.weapon === 'airstrike') {
      f.aims = r.get('u16');
      const aimed = r.get('u16');
      if (aimed) f.aim = { held: aimed, yaw: r.get('f32') };
    }
    bits.set(id, r.get('u8'));
    f.struck = Array.from({ length: r.get('u8') }, () => r.get('u32'));
    fighters.push(f);
  }
  world.fighters.splice(0, world.fighters.length, ...fighters);
  const list = <T>(one: () => T) => Array.from({ length: r.get('u8') }, one);
  world.projectiles = list(() => {
    const what = r.get('u8');
    const kind = SHOTS[what & ~(FROM | FREED)];
    const p: Projectile = { ...read(r, SHOT, {} as Projectile), kind };
    if (what & FROM) p.from = r.get('u32');
    if (what & FREED) p.freed = r.get('u32');
    if (kind === 'bomb') p.bomb = { strike: r.get('u32'), index: r.get('u8'), turned: r.get('u8') === 1 };
    if (kind !== 'chappal') return p;
    p.chappal = read(r, CHAPPAL, {} as ChappalFlight);
    p.chappal.fumbled = r.get('u8') === 1;
    p.chappal.struck = Array.from({ length: r.get('u8') }, () => r.get('u32'));
    return p;
  });
  world.mines = list(() => {
    const m = read(r, MINE, {} as Mine);
    m.ownerLeft = r.get('u8') === 1;
    return m;
  });
  world.parcels = list(() => {
    const p = read(r, PARCEL, {} as Parcel);
    if (!p.carrier) return read(r, PLACE, p);
    const k = fighters.find((f) => f.id === p.carrier)?.kart;
    return Object.assign(p, { x: k?.x ?? 0, y: (k?.y ?? 0) + COMBAT.bodyHeight, z: k?.z ?? 0 });
  });
  world.strikes = list(() => read(r, STRIKE, {} as Strike));
  world.tows = list(() => read(r, TOW, {} as Tow));
  world.lifts = list(() => {
    const l = read(r, LIFT, {} as Lift);
    l.members = Array.from({ length: r.get('u8') }, () => r.get('u32'));
    l.slam = r.get('u8') ? read(r, SLAM, {} as Slam) : null;
    return l;
  });
  world.splits = list(() => {
    const s = read(r, SPLIT, { waiting: [] } as unknown as Split);
    const how = r.get('u8');
    Object.assign(s, { slot: how & 3, swapped: (how & 4) > 0 });
    s.doubles = Array.from({ length: r.get('u8') }, () => readDouble(r, s.id, s.owner));
    return s;
  });
  world.fakes = list(() => {
    const kind = FAKES[r.get('u8')];
    return { ...read(r, FAKE, {} as Fake), kind };
  });
  world.fires = list(() => read(r, FIRE, {} as Fire));
  for (const p of world.pickups as Pickup[]) {
    p.wait = r.get('u16');
    const holds = r.get('u8');
    p.holds = holds ? (ITEM_IDS[holds - 1] as WeaponId) : null;
  }
  for (const p of world.pads) p.wait = 0;
  for (let n = r.get('u8'); n > 0; n--) {
    const id = r.get('u8');
    world.pads[id].wait = r.get('u16');
  }
  world.rams = list(() => read(r, PAIR, {} as RamPair));
  world.pending.length = world.rewards.length = world.wasted.length = 0;
}
