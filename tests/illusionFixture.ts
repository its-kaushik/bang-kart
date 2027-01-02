import type { CombatInput, Fighter, World } from '../src/shared/combat/types';
import { addFighter, createWorld, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { createKart, type KartEvents, type KartInput, type KartState } from '../src/shared/kart';
import type { ArenaMap } from '../src/shared/map';
import { MAPS } from '../src/shared/maps';
import { driveKart } from '../src/shared/relief';
import { SIM } from '../src/shared/tuning';
import { RULES as DECOY } from '../src/client/decoys/link';
import { RULES as INDIA } from '../src/client/stealth/link';

/**
 * Mr. India and Teen Guna Lagaan with the names of the rules' contract, but not the rules: scripted by hand, so that
 * pictures and tests can be made of exactly one thing at a time. The karts are driven by the real physics.
 */
export const RATE = SIM.tickRate;
export interface FakeDouble { id: number; owner: number; alive: boolean; slot: number; role: number; kart: KartState; hp: number; weapon: 'rocket' | 'grenade' | null; input: KartInput; lifted: number; tow: { by: number; until: number } | null }
export interface FakeSplit { id: number; owner: number; until: number; slot: number; swapped: boolean; doubles: FakeDouble[] }
export interface FakeShot { id: number; owner: number; kind: 'rocket' | 'grenade'; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number }
export interface FakeCloak { id: number; until: number; dash: { at: number; nx: number; ny: number; nz: number; struck: number } | null }
export type Illusions = World & { splits: FakeSplit[]; fakes: FakeShot[] };
type Hidden = Fighter & { cloak?: FakeCloak | null };
type Say = { type: string } & Record<string, unknown>;
export type DashEnd = 'hit' | 'shield' | 'protected' | 'clone' | 'solid' | 'miss';

const NOBODY = (): KartEvents => ({ impact: 0, scrape: 0, px: 0, pz: 0, nx: 0, nz: 0 }) as KartEvents;
const drive = (steer: number, throttle = true, boost = false): CombatInput => ({ ...NO_COMBAT_INPUT, throttle, steer, boost });
/** The first four on their own bit of open floor, the others in pairs behind. */
export const SEATS = [[0, -26, 0], [3.5, -14, 0], [-4.5, -11, .1], [8, -20, -.1], [-9, -22, .1], [12, -8, 0], [-13, -8, 0], [5, -30, 0]] as const;

export class Illusionist {
  readonly world: Illusions;
  readonly fighters: Hidden[] = [];
  readonly inputs = new Map<number, CombatInput>();
  /** Steers a kart. Straight ahead without one. */
  readonly wheel = new Map<number, (t: number) => CombatInput>();
  private due: { at: number; run: () => void }[] = [];
  private said: Say[] = [];
  private ends = new Map<number, DashEnd>();
  private ids = 9000;
  /** Seconds since it began. */
  t = 0;

  constructor(karts = 4, map: ArenaMap = MAPS[0], seats: readonly (readonly [number, number, number])[] = SEATS) {
    this.world = Object.assign(createWorld(map, 1), { splits: [], fakes: [] });
    for (let i = 0; i < karts; i++) {
      const [x, z, yaw] = seats[i], f = addFighter(this.world, { name: ['You', 'Meera', 'Bunty', 'Rocky', 'Pinky', 'Chintu', 'Lallan', 'Guddu'][i], at: { x, z, yaw } });
      f.protection = 0;
      this.fighters.push(f);
    }
  }
  get me() { return this.fighters[0]; }
  f(id: number) { return this.fighters.find((o) => o.id === id)!; }
  at(seconds: number, run: () => void) { this.due.push({ at: Math.round(seconds * RATE), run }); return this; }
  say(e: Say) { this.said.push(e); }

  hide(f: Hidden) {
    f.cloak = { id: this.ids++, until: this.world.tick + INDIA.duration * RATE, dash: null };
    this.say({ type: 'fire', fighter: f.id, weapon: 'stealth', shot: f.cloak.id });
  }
  dash(f: Hidden, end: DashEnd) {
    const { kart: k, cloak } = f;
    if (!cloak) return;
    const [nx, nz] = [Math.sin(k.yaw), Math.cos(k.yaw)];
    cloak.dash = { at: this.world.tick, nx, ny: 0, nz, struck: 0 };
    this.ends.set(f.id, end);
    this.say({ type: 'dash', use: cloak.id, fighter: f.id, x: k.x, y: k.y, z: k.z, nx, ny: 0, nz });
  }
  /** `metres` from the start of the dash to whatever ends it. */
  private dashing(f: Hidden) {
    const c = f.cloak, d = c?.dash;
    if (!c || !d) return;
    const gone = this.world.tick - d.at - Math.round(INDIA.warning * RATE), end = this.ends.get(f.id)!;
    if (gone < 0) return;
    const step = INDIA.speed / RATE, ahead = (o: KartState) => (o.x - f.kart.x) * d.nx + (o.z - f.kart.z) * d.nz, aside = (o: KartState) => Math.abs((o.x - f.kart.x) * d.nz - (o.z - f.kart.z) * d.nx);
    f.kart.x += d.nx * step; f.kart.z += d.nz * step;
    [f.kart.vx, f.kart.vz] = [d.nx * INDIA.speed, d.nz * INDIA.speed];
    const rival = this.fighters.find((o) => o !== f && o.alive && ahead(o.kart) > 0 && ahead(o.kart) < 2.6 && aside(o.kart) < 1.6);
    const double = this.world.splits.flatMap((s) => (s.owner === f.id ? [] : s.doubles)).find((o) => ahead(o.kart) > 0 && ahead(o.kart) < 2.6 && aside(o.kart) < 1.6);
    const met = end === 'clone' ? double : end === 'miss' ? undefined : end === 'solid' ? undefined : rival;
    if (!met && gone < INDIA.reach / step - 1 && !(end === 'solid' && gone > 9)) return;
    const { x, y, z } = f.kart, at = { x, y, z };
    const outcome = met || end === 'solid' ? end : 'miss';
    this.say({ type: 'dashEnd', use: c.id, fighter: f.id, outcome, target: rival && met === rival ? rival.id : 0, double: outcome === 'clone' ? double!.id : 0, ...at });
    this.say({ type: 'stealthEnd', use: c.id, fighter: f.id, reason: 'dash', ...at });
    f.cloak = null;
    const v = outcome === 'shield' ? -14 : outcome === 'solid' ? -2 : outcome === 'miss' ? 16 : 8;
    [f.kart.vx, f.kart.vz] = [d.nx * v, d.nz * v];
    if (outcome === 'hit') this.kill(rival!, f, 'rocket');
    if (outcome === 'clone') this.pop(double!, f.id, 'dash');
  }
  kill(target: Hidden, by: Hidden, weapon: string) {
    target.hp = 0; target.alive = false; target.respawn = 180;
    this.say({ type: 'ko', target: target.id, attacker: by.id, weapon, vx: 8, vz: 8, x: target.kart.x, z: target.kart.z });
  }

  split(f: Fighter, count: number = DECOY.count) {
    const id = this.ids, { x, y, z } = f.kart;
    this.ids += 4;
    const s: FakeSplit = { id, owner: f.id, until: this.world.tick + DECOY.duration * RATE, slot: 0, swapped: false, doubles: [] };
    const [sin, cos] = [Math.sin(f.kart.yaw), Math.cos(f.kart.yaw)];
    for (let i = 1; i <= count; i++) {
      const side = [0, 3, -3, 0][i], back = i === 3 ? -3.4 : -.6, k = { ...f.kart };
      k.x += side * cos + back * sin; k.z += -side * sin + back * cos;
      s.doubles.push({ id: id + i, owner: f.id, alive: true, slot: i, role: i - 1, kart: k, hp: f.hp, weapon: null, input: drive(0), lifted: 0, tow: null });
    }
    this.world.splits.push(s);
    this.say({ type: 'split', use: id, fighter: f.id, until: s.until, x, y, z });
    return s;
  }
  of(f: Fighter) { return this.world.splits.find((s) => s.owner === f.id); }
  /** As in the rules: poses and slots change places, and every body drives on. */
  swap(f: Fighter, double: FakeDouble) {
    const s = this.of(f)!, pose = { ...f.kart };
    Object.assign(f.kart, double.kart);
    Object.assign(double.kart, pose);
    [s.slot, double.slot] = [double.slot, s.slot];
    s.swapped = true;
    this.say({ type: 'swap', use: s.id, fighter: f.id, double: double.id, x: f.kart.x, y: f.kart.y, z: f.kart.z });
  }
  hurt(d: FakeDouble, by: number, amount: number) {
    const s = this.world.splits.find((o) => o.doubles.includes(d))!;
    d.hp = Math.max(0, d.hp - amount);
    this.say({ type: 'doubleHit', use: s.id, double: d.id, fighter: s.owner, attacker: by, weapon: 'rocket', amount, hp: d.hp, x: d.kart.x, z: d.kart.z });
    if (!d.hp) this.pop(d, by, 'hit');
  }
  pop(d: FakeDouble, by: number, reason: string) {
    const s = this.world.splits.find((o) => o.doubles.includes(d));
    if (!s) return;
    const { x, y, z } = d.kart, e = { double: d.id, fighter: s.owner, attacker: by, weapon: reason === 'dash' ? 'stealth' : 'rocket', x, y, z };
    s.doubles.splice(s.doubles.indexOf(d), 1);
    this.say({ type: 'doublePop', use: s.id, reason, ...e });
    // The server sends this to the attacker alone.
    if (by === this.me.id) this.say({ type: 'mockKo', ...e });
  }
  arm(d: FakeDouble, weapon: 'rocket' | 'grenade') {
    d.weapon = weapon;
    this.say({ type: 'fakePickup', double: d.id, fighter: this.world.splits.find((o) => o.doubles.includes(d))!.owner, weapon, x: d.kart.x, y: d.kart.y, z: d.kart.z });
  }
  hook(d: FakeDouble, by: Fighter) {
    d.tow = { by: by.id, until: this.world.tick + DECOY.tow * RATE };
    this.say({ type: 'mockTow', tow: this.ids++, fighter: by.id, double: d.id, until: d.tow.until, x: d.kart.x, y: d.kart.y, z: d.kart.z });
    this.at(this.t + DECOY.tow, () => this.pop(d, by.id, 'tow'));
  }
  shoot(d: FakeDouble, end: 'burst' | 'ruko' = 'burst', seconds = .6) {
    const kind = d.weapon ?? 'rocket', { yaw, x, y, z } = d.kart, owner = this.world.splits.find((o) => o.doubles.includes(d))!.owner, v = 34;
    const shot: FakeShot = { id: this.ids++, owner, kind, x: x + Math.sin(yaw) * 1.6, y: y + .8, z: z + Math.cos(yaw) * 1.6, vx: Math.sin(yaw) * v, vy: 0, vz: Math.cos(yaw) * v, age: 0 };
    d.weapon = null;
    this.world.fakes.push(shot);
    this.say({ type: 'fakeFire', shot: shot.id, double: d.id, fighter: owner, weapon: kind, x: shot.x, y: shot.y, z: shot.z });
    this.at(this.t + seconds, () => {
      this.world.fakes.splice(this.world.fakes.indexOf(shot), 1);
      this.say({ type: 'fakeEnd', shot: shot.id, fighter: owner, weapon: kind, reason: end, x: shot.x, y: shot.y, z: shot.z });
    });
  }

  /** One tick. The events of it are in `world.events` afterwards. */
  tick() {
    const { world } = this, now = Math.round(this.t * RATE);
    for (const f of this.fighters) this.inputs.set(f.id, this.wheel.get(f.id)?.(this.t) ?? drive(0));
    // The rules know these names too. What is scripted here is none of their business.
    const { splits, fakes } = world, cloaks = this.fighters.map((f) => f.cloak ?? null);
    Object.assign(world, { splits: [], fakes: [] });
    for (const f of this.fighters) f.cloak = null;
    stepWorld(world, this.inputs);
    Object.assign(world, { splits, fakes });
    this.fighters.forEach((f, i) => { f.cloak = cloaks[i]; });
    const run = this.due.filter((d) => d.at <= now);
    this.due = this.due.filter((d) => d.at > now);
    for (const d of run) d.run();
    for (const s of [...world.splits]) {
      const over = world.tick >= s.until, owner = this.f(s.owner);
      if (over || !s.doubles.length || !owner.alive) {
        world.splits.splice(world.splits.indexOf(s), 1);
        this.say({ type: 'splitEnd', use: s.id, fighter: s.owner, reason: over ? 'timeout' : owner.alive ? 'spent' : 'ko', x: owner.kart.x, y: owner.kart.y, z: owner.kart.z });
        continue;
      }
      for (const d of s.doubles) {
        const age = DECOY.duration - (s.until - world.tick) / RATE;
        // Opens out, then weaves, each on its own.
        d.input = drive(age < .5 ? [0, .55, -.55, .15][d.role + 1] : .6 * Math.sin(age * (1.1 + d.role * .3) + d.id), true, age > 1.2 && age < 2.2 && d.role === 0);
        driveKart(d.kart, d.input, world.arena, SIM.dt, NOBODY());
      }
    }
    for (const p of world.fakes) { p.x += p.vx / RATE; p.y += p.vy / RATE; p.z += p.vz / RATE; p.age++; }
    for (const f of this.fighters) {
      if (!f.cloak) continue;
      this.dashing(f);
      if (f.cloak && !f.cloak.dash && world.tick >= f.cloak.until) { this.say({ type: 'stealthEnd', use: f.cloak.id, fighter: f.id, reason: 'timeout', x: f.kart.x, y: f.kart.y, z: f.kart.z }); f.cloak = null; }
    }
    (world.events as unknown[]).push(...this.said.splice(0));
    this.t += SIM.dt;
  }
}
export { createKart, drive };
