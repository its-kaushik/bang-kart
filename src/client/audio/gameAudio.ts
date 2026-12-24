import type { WeaponId } from '../../shared/combat/config';
import type { CombatEvent, Fighter, World } from '../../shared/combat/types';
import { forwardSpeed, sideSpeed, type KartInput, type KartState } from '../../shared/kart';
import { HANDLING as H } from '../../shared/tuning';
import type { BodyId } from '../bodies';
import { isElimination, KEEPS, type EliminationId } from '../flair';
import { ENGINES, targetRevs } from './engines';
import type { GameSoundKey } from './gameSounds';
import type { AudioManager, At, EffectShape } from './manager';

/** Bat, horn and flamethrower have recordings, played by CombatAudio. */
const FIRE: Partial<Record<WeaponId, GameSoundKey>> = { rocket: 'rocket_launch', grenade: 'grenade_throw', landmine: 'mine_drop', shield: 'shield_on' };
const BLAST: Partial<Record<WeaponId, GameSoundKey>> = { rocket: 'explosion_rocket', grenade: 'explosion_grenade', landmine: 'explosion_mine' };
/** Explosions carry across the arena. */
const FAR = 75;
const LOW_HP = 30;
const WALL = { soft: 2.5, hard: 10 };
/** Ticks before the same thing may sound again. */
const GAP = { wall: 12, bump: 10, hurt: 8, confirm: 5, blocked: 6, flair: 6 };

const ramp = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
/** Slight changes of pitch stop repeated sounds from feeling mechanical. */
const vary = (by = 0.06) => 1 + (Math.random() * 2 - 1) * by;

interface Rig { revs: number; load: number; scrape: number; shielded: boolean }
/** What someone has equipped, and how hard they are boosting, from 0 to 1. */
export interface FlairNow { trail: string; elimination: string; boost: number }
interface Source { body(f: Fighter): string; shown(f: Fighter): KartState; input(f: Fighter): KartInput | undefined; flair(f: Fighter): FlairNow }

/** Engines, tyres, collisions, weapons and player feedback. Only listens: it never changes the game. */
export class GameAudio {
  private rigs = new Map<number, Rig>();
  private last = new Map<string, number>();
  private rockets = new Set<number>();
  private preview: { body: BodyId; age: number } | null = null;
  private alarm = 0;

  constructor(private audio: AudioManager, private world: World, private me: Fighter, private from: Source) {}

  private rig(f: Fighter) {
    let r = this.rigs.get(f.id);
    if (!r) this.rigs.set(f.id, r = { revs: 0, load: 0, scrape: 0, shielded: false });
    return r;
  }

  private at(id: number): At {
    const f = this.world.fighters.find((o) => o.id === id);
    return !f || f === this.me ? null : { x: f.kart.x, z: f.kart.z };
  }

  private play(key: GameSoundKey | EliminationId, at: At = null, shape?: EffectShape) {
    this.audio.effect(key, at, shape);
  }

  /** True at most once per `gap` ticks for each name. */
  private due(name: string, gap: number) {
    const now = this.world.tick;
    if (now - (this.last.get(name) ?? -Infinity) < gap) return false;
    this.last.set(name, now);
    return true;
  }

  /** Call once after each tick. */
  tick() {
    for (const e of this.world.events) this.hear(e);
    for (const f of this.world.fighters) {
      const r = this.rig(f);
      const { impact, scrape } = f.contact;
      if (f.alive && impact > WALL.soft && this.due(`wall${f.id}`, GAP.wall)) {
        const hard = impact > WALL.hard;
        this.play(hard ? 'wall_heavy' : 'wall_light', this.at(f.id), { rate: vary(), gain: hard ? 0.6 + 0.4 * ramp(impact, WALL.hard, 20) : 0.4 + 0.6 * ramp(impact, WALL.soft, WALL.hard) });
      }
      r.scrape = Math.max(r.scrape * 0.86, f.alive && impact > 0 ? ramp(scrape, 2, 14) : 0);
      const shielded = f.alive && f.shield > 0;
      if (r.shielded && !shielded && f.alive) this.play('shield_off', this.at(f.id));
      r.shielded = shielded;
    }
  }

  private hear(e: CombatEvent) {
    const me = this.me.id;
    switch (e.type) {
      case 'pickup': this.play('crate_pickup', this.at(e.fighter)); break;
      case 'pickupReady': {
        const p = this.world.pickups.find((o) => o.id === e.pickup);
        if (p) this.play('crate_back', p, { range: 25 });
        break;
      }
      case 'fire': {
        const key = FIRE[e.weapon];
        if (key) this.play(key, this.at(e.fighter), { rate: vary(0.04) });
        break;
      }
      case 'shot':
        this.play('gun_shot', this.at(e.fighter), { rate: vary() });
        if (e.hit !== 'none') this.play(e.hit === 'kart' ? 'gun_hit_kart' : 'gun_hit_wall', { x: e.tx, z: e.tz }, { rate: vary(0.12) });
        break;
      case 'bounce':
        if (e.speed > 1) this.play('grenade_bounce', e, { rate: vary(0.08), gain: 0.35 + 0.65 * ramp(e.speed, 1, 9) });
        break;
      case 'explosion': {
        const key = BLAST[e.weapon];
        if (key) this.play(key, e, { rate: vary(0.05), range: FAR });
        break;
      }
      case 'mineExpired': this.play('mine_fizzle', e); break;
      case 'damage':
        if (e.burn) break;
        if (e.target === me) { if (this.due('hurt', GAP.hurt)) this.play('hurt', null, { rate: vary(), gain: 0.6 + 0.4 * ramp(e.amount, 5, 50) }); }
        else if (e.attacker === me && this.due('confirm', GAP.confirm)) this.play('hit_confirm');
        break;
      case 'blocked': if (this.due(`blocked${e.target}`, GAP.blocked)) this.play('shield_block', this.at(e.target), { rate: vary() }); break;
      case 'ko':
        this.knockout(e.target);
        if (e.attacker === me && e.target !== me) this.play('ko_yours');
        break;
      case 'respawn':
        this.audio.stopEffect(`ko${e.fighter}`);
        this.play('respawn', this.at(e.fighter), { gain: e.fighter === me ? 1 : 0.5 });
        break;
      // Single-use items end with their own bang, so only weapons that run dry click.
      case 'weaponEmpty': if (e.fighter === me && (e.weapon === 'machineGun' || e.weapon === 'flamethrower')) this.play('empty'); break;
      case 'bump':
        if (e.speed > 1.5 && this.due(`bump${Math.min(e.a, e.b)}-${Math.max(e.a, e.b)}`, GAP.bump)) {
          this.play('bump', e.a === me || e.b === me ? null : e, { rate: vary(), gain: 0.35 + 0.65 * ramp(e.speed, 1.5, 14) });
        }
        break;
    }
  }

  /** The equipped effect brings its own sound. The usual crash stays only where the usual blast does. */
  private knockout(id: number) {
    const f = this.world.fighters.find((o) => o.id === id);
    const style = f ? this.from.flair(f).elimination : '';
    const at = this.at(id);
    if (!isElimination(style)) return this.play('ko', at, { range: FAR });
    // Several of one kind at the same moment sound once, rather than as one very loud copy.
    if (this.due(`flair ${style}`, GAP.flair) || f === this.me) this.play(style, at, { range: FAR, tag: `ko${id}` });
    if (KEEPS[style].blast) this.play('ko', at, { range: FAR });
  }

  /** Revs an engine once, to show what a kart sounds like. */
  rev(body: string) {
    if (body in ENGINES) this.preview = { body: body as BodyId, age: 0 };
  }

  /** Ends every sound that goes on by itself, and forgets the match. For leaving play, or starting again. */
  silence() {
    for (const id of this.rigs.keys()) this.stop(id);
    for (const id of this.rockets) this.audio.stopStream(`rocket${id}`);
    for (const id of ['wind', 'preview.on', 'preview.off']) this.audio.stopStream(id);
    this.rigs.clear();
    this.rockets.clear();
    this.last.clear();
    this.preview = null;
    this.alarm = 0;
  }

  private stop(id: number) {
    for (const part of ['on', 'off', 'skid', 'scrape', 'brake', 'reverse', 'shield', 'trail']) this.audio.stopStream(`kart${id}.${part}`);
    this.audio.stopEffect(`ko${id}`);
  }

  /** Call once per drawn frame, after the listener has moved. */
  frame(dt: number, paused: boolean) {
    this.showOff(dt);
    // Someone may have left the match.
    for (const id of this.rigs.keys()) if (!this.world.fighters.some((f) => f.id === id)) {
      this.stop(id);
      this.rigs.delete(id);
    }
    for (const f of this.world.fighters) this.kart(f, dt, paused || !f.alive);
    this.flights(paused);
    this.alarm = Math.max(0, this.alarm - dt);
    if (!paused && this.me.alive && this.me.hp <= LOW_HP && !this.alarm) {
      this.play('low_health');
      this.alarm = 1.3;
    }
  }

  private engine(id: string, body: BodyId, revs: number, load: number, loudness: number, at: At) {
    const e = ENGINES[body];
    const rate = e.idle + (e.top - e.idle) * revs;
    const shape = { rate, at, bus: 'engine' as const, cutoff: 900 + 7000 * revs + 3500 * load };
    const gain = e.gain * loudness * (0.55 + 0.45 * revs);
    this.audio.stream(`${id}.on`, `engine.${body}.on`, { ...shape, gain: gain * Math.sqrt(load) });
    this.audio.stream(`${id}.off`, `engine.${body}.off`, { ...shape, gain: gain * 0.75 * Math.sqrt(1 - load) });
  }

  private kart(f: Fighter, dt: number, silent: boolean) {
    const r = this.rig(f);
    const input = this.from.input(f);
    const speed = forwardSpeed(f.kart);
    const [throttle, brake, handbrake] = [!!input?.throttle, !!input?.brake, !!input?.handbrake];
    const body = this.from.body(f) as BodyId;
    const mine = f === this.me;
    const at: At = mine ? null : this.from.shown(f);
    const on = silent ? 0 : 1;

    const goal = silent ? 0 : targetRevs({ speed, throttle, brake, handbrake }, H.topSpeed, H.reverseSpeed);
    const eager = ENGINES[body].eager;
    r.revs += (goal - r.revs) * (1 - Math.exp(-dt * (goal > r.revs ? eager : eager * 0.6)));
    const reversing = speed < -0.3;
    const pulling = !silent && ((throttle && !brake) || (brake && reversing));
    r.load += (Number(pulling) - r.load) * (1 - Math.exp(-dt * 14));
    this.engine(`kart${f.id}`, body, r.revs, r.load, on * (mine ? 1 : 0.7), at);

    const id = `kart${f.id}`;
    const slip = Math.abs(sideSpeed(f.kart));
    const skid = ramp(slip, 2.5, 11);
    this.audio.stream(`${id}.skid`, 'skid', { gain: on * skid ** 0.8, rate: 0.88 + 0.22 * skid, at });
    this.audio.stream(`${id}.scrape`, 'scrape', { gain: on * r.scrape, rate: 0.8 + 0.4 * r.scrape, at });
    this.audio.stream(`${id}.brake`, 'brake', { gain: on * (brake && speed > 1 ? ramp(speed, 1, 14) : 0), rate: 0.8 + 0.25 * ramp(speed, 0, 22), at });
    this.audio.stream(`${id}.reverse`, 'reverse', { gain: on * (reversing ? ramp(-speed, 0.3, 3) : 0), rate: 0.55 + 0.75 * ramp(-speed, 0, H.reverseSpeed), at, bus: 'engine' });
    const { trail, boost } = this.from.flair(f);
    this.audio.stream(`${id}.trail`, trail, { gain: on * boost, at });
    this.audio.stream(`${id}.shield`, 'shield_hum', { gain: on * Number(f.shield > 0), at });
    if (mine) {
      const fast = ramp(Math.abs(speed), 7, H.topSpeed);
      this.audio.stream('wind', 'wind', { gain: on * fast ** 1.5, rate: 0.75 + 0.5 * fast, bus: 'engine' });
    }
  }

  private flights(paused: boolean) {
    const flying = new Set<number>();
    for (const p of paused ? [] : this.world.projectiles) {
      if (p.kind !== 'rocket') continue;
      flying.add(p.id);
      this.audio.stream(`rocket${p.id}`, 'rocket_fly', { gain: 1, at: p });
    }
    for (const id of this.rockets) if (!flying.has(id)) this.audio.stopStream(`rocket${id}`);
    this.rockets = flying;
  }

  private showOff(dt: number) {
    const p = this.preview;
    if (!p) return;
    p.age += dt;
    // Two blips of the throttle, then back to idle.
    const t = p.age;
    const revs = t < 0.12 ? 0 : t < 0.4 ? (t - 0.12) / 0.28 * 0.5 : t < 0.6 ? 0.5 - (t - 0.4) * 1.5 : t < 1.1 ? 0.2 + (t - 0.6) * 1.6 : Math.max(0, 1 - (t - 1.1) * 1.6);
    const load = (t > 0.12 && t < 0.4) || (t > 0.6 && t < 1.1) ? 1 : 0.1;
    this.engine('preview', p.body, revs, load, t < 1.75 ? 1 : 0, null);
    if (t >= 1.75) this.preview = null;
  }
}
