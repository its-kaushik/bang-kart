import { circleVsBox, underside } from '../../shared/collision';
import type { WeaponId } from '../../shared/combat/config';
import type { CombatEvent, Fighter, World } from '../../shared/combat/types';
import { forwardSpeed, sideSpeed, type KartInput, type KartState } from '../../shared/kart';
import { meetsKart } from '../../shared/relief';
import { HANDLING as H } from '../../shared/tuning';
import { landingForce, type AirView } from '../air/view';
import { FlightWatch } from '../air/flightWatch';
import { readNews, type FlightNews } from '../air/news';
import { AirWatch } from '../air/watch';
import type { BodyId } from '../bodies';
import { Ignition } from '../boost/ignition';
import type { RewardReason } from '../boost/rewards';
import type { DriftView, Tier } from '../drift/view';
import { DriftWatch } from '../drift/watch';
import type { HeatView } from '../heat/view';
import { HeatWatch } from '../heat/watch';
import { readMeme, readMemeNews } from '../meme/view';
import { readBrawl, readBrawlNews } from '../brawl/view';
import { readAim, readTrickNews, readTricks } from '../tricks/view';
import { severityOf, type RamView } from '../ram/view';
import { isElimination, isTrail, KEEPS, type EliminationId } from '../flair';
import { AIR_CUES, AIR_RIVAL, AIR_WIND, FLIGHT_CUES, FLIGHT_LOOPS, FLIGHT_RIVAL, FLIGHT_WIND, FLIP_CUE, LANDS, type AirCueId, type FlightCueId } from './airSounds';
import { BITE, CHARGE_HUM, DRIFT_CUES, RELEASE_KICK, RIVAL_RANGE, type DriftCueId } from './driftSounds';
import { blend, ENGINES, MOST_LAYERS, shift, targetRevs } from './engines';
import type { GameSoundKey } from './gameSounds';
import type { AudioManager, At, EffectShape } from './manager';
import { MemeAudio } from './memeAudio';
import { TrickAudio } from './trickAudio';
import { BrawlAudio } from './brawlAudio';
import { looseMarks } from '../../shared/combat/airstrike';
import { readHustle, readHustleNews } from '../hustle/link';
import { HustleAudio } from './hustleAudio';
import { groundBelow } from '../../shared/relief';
import { slamSpot } from '../../shared/combat/slam';
import { readUtha, readUthaNews } from '../utha/link';
import { SLAM_FALL } from '../utha/view';
import { UthaAudio } from './uthaAudio';
import { asLatch, asStrike, readDecoyNews, withFakeTows, type RulesWorld as DecoyWorld } from '../decoys/link';
import { isDouble } from '../decoys/view';
import { readStealth, readStealthNews } from '../stealth/link';
import { unseen, type StealthView } from '../stealth/view';
import { DecoyAudio } from './decoyAudio';
import { HUSHED, StealthAudio } from './stealthAudio';
import { HISS, RAM_CUES, REWARD_CUE, STRAIN, type RamCueId } from './ramSounds';

/** Bat, horn and flamethrower come with voice lines, so CombatAudio plays them. */
const FIRE: Partial<Record<WeaponId, GameSoundKey>> = { rocket: 'rocket_launch', grenade: 'grenade_throw', landmine: 'mine_drop', shield: 'shield_on' };
const BLAST: Partial<Record<WeaponId, GameSoundKey>> = { rocket: 'explosion_rocket', grenade: 'explosion_grenade', landmine: 'explosion_mine' };
/** Explosions carry across the arena. */
const FAR = 75;
const LOW_HP = 30;
const WALL = { soft: 2.5, hard: 10 };
const SURFACES = {
  masonry: { light: 'wall_light', heavy: 'wall_heavy', bullet: 'gun_hit_wall' },
  steel: { light: 'metal_tap', heavy: 'metal_crash', bullet: 'gun_hit_steel' },
  timber: { light: 'wood_tap', heavy: 'wood_crash', bullet: 'gun_hit_wood' },
} as const;
/** Ticks before the same thing may sound again. */
const GAP = { wall: 12, bump: 10, hurt: 8, confirm: 5, blocked: 6, flair: 6, ram: 20, reward: 9, locked: 20, air: 5, flight: 12 };

const ramp = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
/** Slight changes of pitch stop repeated sounds from feeling mechanical. */
const vary = (by = 0.06) => 1 + (Math.random() * 2 - 1) * by;

/** Doubles near enough to be heard one by one. The rest are lost in the noise. */
const HEARD = 6;

/** A kart without a trail borrows the Afterburner's roar, lower and quieter. */
const STOCK_THRUST = { key: 'afterburner', gain: 0.7, rate: 0.82 };
/** A boost starts loud and high, then settles into its loop. It is one sound throughout, so it can never play twice. */
const KICK = { gain: 0.55, rate: 0.4 };

interface Rig { /** Names its loops. Kept through a swap, so that every body goes on sounding as it did. */ voice: number; gear: number; revs: number; load: number; slide: number; scrape: number; shielded: boolean; ignition: Ignition; drift: DriftWatch; bite: number; heat: HeatWatch; tried: boolean; air: AirWatch; flight: FlightWatch }
/** What someone has equipped, and how hard they are boosting, from 0 to 1. */
export interface FlairNow { trail: string; elimination: string; boost: number; /** Left out, or null, while the rules have no drift charge. */ drift?: DriftView | null; /** The same for heat. */ heat?: HeatView | null; /** The same for a jump. */ air?: AirView | null }
interface Source { body(f: Fighter): string; shown(f: Fighter): KartState; input(f: Fighter): KartInput | undefined; flair(f: Fighter): FlairNow; /** The doubles of Teen Guna Lagaan, dressed up as fighters. See decoys/company.ts. */ doubles?(): readonly Fighter[] }

/** Engines, tyres, collisions, weapons and player feedback. Only listens: it never changes the game. */
export class GameAudio {
  private rigs = new Map<number, Rig>();
  private last = new Map<string, number>();
  private rockets = new Set<number>();
  private preview: { body: BodyId; age: number } | null = null;
  private warnedLow = false;
  private meme = new MemeAudio((key, at, shape) => this.audio.effect(key, at, shape), (id, key, shape) => this.audio.stream(id, key, shape), (id) => this.audio.stopStream(id));
  private tricks = new TrickAudio((key, at, shape) => this.audio.effect(key, at, shape), (id, key, shape) => this.audio.stream(id, key, shape), (id) => this.audio.stopStream(id), (tag, at) => this.audio.panEffect(tag, at));
  private brawl = new BrawlAudio((key, at, shape) => this.audio.effect(key, at, shape), (id, key, shape) => this.audio.stream(id, key, shape), (id) => this.audio.stopStream(id));
  private hustle = new HustleAudio((key, at, shape) => this.audio.effect(key, at, shape), (id, key, shape) => this.audio.stream(id, key, shape), (id) => this.audio.stopStream(id), undefined, (tag) => this.audio.stopEffect(tag));
  private utha = new UthaAudio((key, at, shape) => this.audio.effect(key, at, shape), (id, key, shape) => this.audio.stream(id, key, shape), (id) => this.audio.stopStream(id), undefined, (tag) => this.audio.stopEffect(tag));
  private stealth = new StealthAudio((key, at, shape) => this.audio.effect(key, at, shape), (id, key, shape) => this.audio.stream(id, key, shape), (id) => this.audio.stopStream(id));
  /** Who is hidden from the player, and whatever hidden is near them. */
  private hidden: StealthView = { cloaks: [], aim: null, heart: null };
  private decoys = new DecoyAudio((key, at, shape) => this.audio.effect(key, at, shape), {
    knockout: (fighter, key, at) => { this.fall(fighter, at, `ko${key}`); this.play('ko_yours'); },
    hush: (key) => this.audio.stopEffect(`ko${key}`),
    shoot: (weapon, at) => this.play(FIRE[weapon]!, at, { rate: vary(0.04) }),
    burst: (weapon, at) => this.play(BLAST[weapon]!, at, { rate: vary(0.05), range: FAR }),
    pickup: (at) => this.play('crate_pickup', at, { range: 18 }),
    hurt: () => { if (this.due('confirm', GAP.confirm)) this.play('hit_confirm'); },
  });

  constructor(private audio: AudioManager, private world: World, private me: Fighter, private from: Source) {}

  private rig(f: Fighter) {
    let r = this.rigs.get(f.id);
    if (!r) this.rigs.set(f.id, r = { voice: f.id, gear: 0, revs: 0, load: 0, slide: 0, scrape: 0, shielded: false, ignition: new Ignition(), drift: new DriftWatch(), bite: 0, heat: new HeatWatch(), tried: false, air: new AirWatch(), flight: new FlightWatch() });
    return r;
  }

  private at(id: number): At {
    const f = (isDouble(id) ? this.doubles : this.world.fighters).find((o) => o.id === id);
    return !f || f === this.me ? null : { x: f.kart.x, z: f.kart.z };
  }

  private get doubles() { return this.from.doubles?.() ?? []; }

  /** Two bodies have changed drivers. Whatever each was sounding like stays with the body. */
  trade(a: number, b: number) {
    const [x, y] = [this.rigs.get(a), this.rigs.get(b)];
    if (!x || !y) return;
    this.rigs.set(a, y);
    this.rigs.set(b, x);
  }

  /** Match an existing contact point to the visible prop, allowing for rounding.
   * The contact and the shot endpoint are always chosen by the simulation. */
  private surface(x: number, z: number, kartOrShotHeight: KartState | number) {
    const contact = { px: 0, pz: 0, nx: 0, nz: 0, depth: 0 };
    const solid = this.world.arena.solids.find((box) => {
      if (!circleVsBox(x, z, 0.04, box, contact)) return false;
      // Bellshot Bay has cover directly below the wooden deck.
      if (typeof kartOrShotHeight !== 'number') return meetsKart(box, kartOrShotHeight);
      return kartOrShotHeight >= underside(box, 0.04) && kartOrShotHeight <= box.height + 0.04;
    });
    switch (solid?.kind) {
      case 'crate': case 'rail': case 'slab': return SURFACES.timber;
      case 'container': case 'gantryLeg': case 'shedPillar': return SURFACES.steel;
      default: return SURFACES.masonry;
    }
  }

  private play(key: GameSoundKey | EliminationId, at: At = null, shape?: EffectShape) {
    this.audio.effect(key, at, shape);
  }

  /** One of the drift and pad sounds. Every one goes through the usual volume, distance and limits. */
  cue(id: DriftCueId, at: At = null, most = Infinity, loudness = 1) {
    for (const { key, gain, rate, range } of DRIFT_CUES[id]) this.play(key, at, { gain: gain * loudness, rate: rate * vary(0.015), range: Math.min(most, range ?? 45) });
  }

  /** One of the ram, reward and heat sounds, through the same volume, distance and limits. */
  ramCue(id: RamCueId, at: At = null, loudness = 1, most = Infinity, without = '') {
    for (const { key, gain, rate, range } of RAM_CUES[id]) if (key !== without) this.play(key, at, { gain: gain * loudness, rate: rate * vary(0.02), range: Math.min(most, range ?? 45) });
  }

  /** One of the sounds of a jump, through the same volume, distance and limits. */
  airCue(id: AirCueId, at: At = null, loudness = 1) {
    const { range, gain: far } = AIR_RIVAL;
    for (const { key, gain, rate } of AIR_CUES[id]) this.play(key, at, at ? { gain: gain * loudness * far, rate: rate * vary(0.03), range } : { gain: gain * loudness, rate: rate * vary(0.03) });
  }

  /** One of the sounds of flying, through the same volume, distance and limits. */
  flightCue(id: FlightCueId, at: At = null) {
    const { range, gain: far } = FLIGHT_RIVAL;
    for (const { key, gain, rate } of FLIGHT_CUES[id]) this.play(key, at, at ? { gain: gain * far, rate: rate * vary(0.02), range } : { gain, rate: rate * vary(0.02) });
  }

  /** The rocket lighting and running out in the air, and the rush of a roll. */
  private aloft(f: Fighter, r: Rig, air: AirView | null, dt: number, silent: boolean, at: At, faint = false) {
    const id = `kart${r.voice}`, mine = f === this.me, far = mine ? 1 : FLIGHT_RIVAL.gain * (faint ? HUSHED.exhaust : 1);
    // Steps on through a pause as well, so that resuming brings no old news.
    for (const cue of r.flight.step(dt, air)) {
      if (silent || faint || cue.kind === 'trick') continue;
      // Only the driver needs to know that it ran out.
      if (cue.kind === 'dry' ? mine : mine || this.due('flight ignite', GAP.flight)) this.flightCue(cue.kind, at);
    }
    const flight = air?.up && !silent ? air.flight : null, { thrust, roll } = FLIGHT_LOOPS;
    const whirl = flight ? ramp(r.flight.spin, roll.from, roll.to) : 0;
    this.audio.stream(`${id}.jet`, thrust.key, { gain: thrust.gain * (flight?.thrust ?? 0) * far, rate: thrust.rate, at });
    this.audio.stream(`${id}.whirl`, roll.key, { gain: roll.gain * whirl * far, rate: roll.rate[0] + (roll.rate[1] - roll.rate[0]) * whirl, at });
  }

  /** The rules paid for something you did in the air. */
  private flew(news: FlightNews) {
    const at = this.at(news.fighter);
    if (at) {
      // Someone else's reward is their own business. The rocket cutting past them is not.
      const [whoosh] = FLIGHT_CUES.dodge;
      if (news.kind === 'dodge') this.play(whoosh.key, at, { gain: whoosh.gain * AIR_RIVAL.gain, rate: whoosh.rate, range: AIR_RIVAL.range });
      return;
    }
    if (news.kind === 'dodge') this.flightCue('dodge');
    else if (news.kind === 'airKo') { if (news.fuel > 0 && this.due('reward', GAP.reward)) this.flightCue('airKo'); }
    else {
      this.flightCue(news.trick === 'double' ? 'stuntDouble' : 'stunt');
      if (news.clean) this.flightCue('perfect');
    }
  }

  /** Jumps and landings, once each. Rivals who jump together make one sound, not a volley. */
  private leap(f: Fighter, r: Rig, air: AirView | null, dt: number, silent: boolean, at: At, faint = false) {
    // Steps on through a pause as well, so that resuming brings no old news.
    const cue = r.air.step(dt, air);
    if (!cue || silent) return;
    const force = cue.kind === 'land' ? landingForce(cue.fall) : 1;
    if (cue.kind === 'land' && force < LANDS.silent) return;
    if (f !== this.me && !this.due(`air ${cue.kind}`, GAP.air)) return;
    if (cue.kind === 'land') this.airCue(force < LANDS.heavy ? 'landLight' : 'landHeavy', at, (0.35 + 0.65 * force) * (cue.fall > SLAM_FALL ? 0.4 : 1) * (faint ? HUSHED.landing : 1));
    else this.airCue(cue.kind === 'flip' ? FLIP_CUE[cue.flip] : cue.kind, at, faint ? HUSHED.landing : 1);
  }

  /** Two karts rammed. It replaces the ordinary bump of the same two, so call it before `tick`. */
  ram(ram: RamView) {
    const { attacker, target } = ram, pair = `${Math.min(attacker, target)}-${Math.max(attacker, target)}`;
    // Online, your own bump is heard at once and someone else's ram a moment later. Then only the rest of it is added.
    const bumped = this.world.tick - (this.last.get(`bump${pair}`) ?? -Infinity) < GAP.ram;
    this.last.set(`bump${pair}`, this.world.tick);
    if (!this.due(`ram${pair}`, GAP.ram)) return;
    const s = severityOf(ram), mine = attacker === this.me.id || target === this.me.id;
    this.ramCue(ram.mutual ? 'ramMutual' : s > 0.5 ? 'ramBig' : 'ram', mine ? null : { x: ram.x, z: ram.z }, 0.7 + 0.3 * s, Infinity, bumped ? 'bump' : '');
  }

  /** You earned fuel. Rewards that come together make one sound. */
  rewarded(reason: RewardReason, fuel: number) {
    if (fuel > 0 && this.due('reward', GAP.reward)) this.ramCue(REWARD_CUE[reason]);
  }

  /** A pad was taken. Call once, for each one shown. */
  padTaken(size: 'small' | 'large', fighter: number) {
    this.cue(size === 'large' ? 'padLarge' : 'padSmall', this.at(fighter));
  }

  /** A pad came back. */
  padReady(size: 'small' | 'large', at: { x: number; z: number }) {
    this.cue(size === 'large' ? 'padLargeBack' : 'padSmallBack', { x: at.x, z: at.z });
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
    // First, because a ram stands in for the bump of the same contact.
    for (const e of this.world.events) if (e.type === 'ram') this.ram(e);
    for (const e of this.world.events) this.hear(e);
    for (const f of [...this.world.fighters, ...this.doubles]) {
      const r = this.rig(f);
      const { impact, scrape } = f.contact;
      if (f.alive && impact > WALL.soft && this.due(`wall${f.id}`, GAP.wall)) {
        const hard = impact > WALL.hard;
        const material = this.surface(f.contact.px, f.contact.pz, f.kart);
        const strength = ramp(impact, WALL.soft, 20);
        this.play(hard ? material.heavy : material.light, this.at(f.id), {
          rate: vary(0.035) - 0.07 * strength,
          gain: 0.37 + 0.63 * Math.sqrt(strength),
        });
      }
      r.scrape = Math.max(r.scrape * 0.86, f.alive && impact > 0 ? ramp(scrape, 2, 14) : 0);
      const shielded = f.alive && f.shield > 0;
      if (r.shielded && !shielded && f.alive && !this.unheard(f.id)) this.play('shield_off', this.at(f.id));
      r.shielded = shielded;
    }
  }

  private hear(e: CombatEvent) {
    const me = this.me.id, news = readNews(e);
    if (news) return this.flew(news);
    const meme = readMemeNews(e, this.world);
    if (meme) this.meme.play(meme, (id) => this.at(id));
    const trick = readTrickNews(e, this.world);
    if (trick) this.tricks.play(trick, (id) => this.at(id));
    const brawl = readBrawlNews(e, this.world);
    if (brawl) this.brawl.play(brawl, (id) => this.at(id));
    const hustle = readHustleNews(e);
    if (hustle) this.hustle.play(hustle, (id) => this.at(id));
    const utha = readUthaNews(e);
    if (utha) this.utha.play(utha, (id) => this.at(id));
    const stealth = readStealthNews(e, (id) => this.world.fighters.find((f) => f.id === id)?.kart ?? null);
    if (stealth) this.stealth.play(stealth, (id) => this.at(id));
    const decoy = readDecoyNews(e);
    if (decoy) this.decoys.play(decoy, me);
    const latch = decoy && asLatch(decoy);
    if (latch) this.brawl.play(latch, (id) => this.at(id));
    const strike = decoy && asStrike(decoy);
    if (strike) this.stealth.play(strike, (id) => this.at(id));
    switch (e.type) {
      case 'pickup': this.play('crate_pickup', this.at(e.fighter), { range: 18 }); break;
      case 'padTaken': this.padTaken(this.world.pads[e.pad].kind, e.fighter); break;
      case 'boostReward': if (e.fighter === me) this.rewarded(e.reason, e.fuel); break;
      case 'padReady': this.padReady(this.world.pads[e.pad].kind, this.world.pads[e.pad]); break;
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
        this.play('gun_shot', this.at(e.fighter), { rate: vary(0.02) });
        if (e.hit !== 'none') {
          const key = e.hit === 'kart' ? 'gun_hit_kart' : this.surface(e.tx, e.tz, e.ty).bullet;
          this.play(key, { x: e.tx, z: e.tz }, { rate: vary(0.07), range: 58 });
        }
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
        else if (e.attacker === me && this.due('confirm', GAP.confirm)) this.play('hit_confirm', null, { gain: e.weapon === 'machineGun' ? 0.48 : 1 });
        break;
      case 'blocked': if (this.due(`blocked${e.target}`, GAP.blocked)) this.play('shield_block', this.at(e.target), { rate: vary() }); break;
      case 'ko':
        this.knockout(e.target);
        if (e.attacker === me && e.target !== me) { this.decoys.realKo(); this.play('ko_yours'); }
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
    this.fall(id, this.at(id), `ko${id}`);
  }

  private fall(id: number, at: At, tag: string) {
    const f = this.world.fighters.find((o) => o.id === id);
    const style = f ? this.from.flair(f).elimination : '';
    if (!isElimination(style)) return this.play('ko', at, { range: FAR });
    // Several of one kind at the same moment sound once, rather than as one very loud copy.
    if (this.due(`flair ${style}`, GAP.flair) || at === null) this.play(style, at, { range: FAR, tag });
    if (KEEPS[style].blast) this.play('ko', at, { range: FAR });
  }

  /** Revs an engine once, to show what a kart sounds like. */
  rev(body: string) {
    if (body in ENGINES) this.preview = { body: body as BodyId, age: 0 };
  }

  /** Stop sustained sounds. A connection hold also calls this, so keep the health warning until recovery. */
  silence() {
    for (const id of this.rigs.keys()) this.stop(id);
    for (const id of this.rockets) this.audio.stopStream(`rocket${id}`);
    this.audio.stopStream('wind');
    this.meme.silence();
    this.tricks.silence();
    this.brawl.silence();
    this.hustle.silence();
    this.utha.silence();
    this.stealth.silence();
    this.decoys.silence();
    this.hidden = { cloaks: [], aim: null, heart: null };
    this.stopEngine('preview');
    this.rigs.clear();
    this.rockets.clear();
    this.last.clear();
    this.preview = null;
  }

  private stop(id: number) {
    const voice = this.rigs.get(id)?.voice ?? id;
    this.stopEngine(`kart${voice}`);
    for (const part of ['scrub', 'skid', 'scrape', 'brake', 'reverse', 'shield', 'trail', 'charge', 'roar', 'shudder', 'hiss', 'jet', 'whirl']) this.audio.stopStream(`kart${voice}.${part}`);
    // A mock knockout outlives its double, for as long as it is believed.
    if (!isDouble(id)) this.audio.stopEffect(`ko${id}`);
  }

  /** Hidden from the player: no engine, and nothing else that tells who or where it is. */
  private unheard(id: number) { return unseen(this.hidden, id, this.me.id); }

  /** Call once per drawn frame, after the listener has moved. */
  frame(dt: number, paused: boolean) {
    this.showOff(dt);
    // Someone may have left the match.
    const doubles = this.doubles;
    for (const id of this.rigs.keys()) if (!this.world.fighters.some((f) => f.id === id) && !doubles.some((f) => f.id === id)) {
      this.stop(id);
      this.rigs.delete(id);
    }
    this.hidden = readStealth(this.world, this.me.id);
    for (const f of this.world.fighters) this.kart(f, dt, paused || !f.alive);
    if (doubles.length) {
      // The nearest are heard like any kart. With all of them on, eight splits would be one roar.
      const { x, z } = this.me.kart, far = (f: Fighter) => (f.kart.x - x) ** 2 + (f.kart.z - z) ** 2;
      const near = doubles.length > HEARD ? [...doubles].sort((a, b) => far(a) - far(b)).slice(0, HEARD) : doubles;
      for (const f of doubles) this.kart(f, dt, paused || !near.includes(f));
    }
    this.stealth.frame(dt, this.hidden, this.me.id, paused, (id) => this.at(id));
    this.decoys.frame(dt, paused);
    this.flights(paused);
    this.meme.frame(readMeme(this.world), this.me.id, paused, (id) => this.at(id));
    this.tricks.frame(readTricks(this.world, this.me), this.me.id, paused, dt);
    this.tricks.aim(readAim(this.me));
    this.brawl.frame(withFakeTows(readBrawl(this.world, this.me), this.world as DecoyWorld), this.me.id, paused, (id) => this.at(id));
    this.hustle.frame(readHustle(this.world, looseMarks(this.world)), paused, (id) => this.at(id));
    const { x, y, z } = this.me.kart;
    this.utha.frame(readUtha(this.world, this.me.id, () => slamSpot(this.world.arena, this.me.kart)), this.me.id, paused, (id) => this.at(id), y - groundBelow(this.world.arena, x, y, z));
    if (!this.me.alive || this.me.hp > LOW_HP) {
      this.warnedLow = false;
    } else if (!paused && !this.warnedLow && this.me.hp > 0) {
      this.warnedLow = true;
      this.play('low_health');
    }
  }

  private engine(id: string, body: BodyId, revs: number, load: number, loudness: number, at: At) {
    const gain = ENGINES[body].gain * loudness * (0.58 + 0.42 * revs) * (0.58 + 0.42 * load);
    const layers = blend(body, revs);
    for (const [i, layer] of layers.entries()) {
      this.audio.stream(`${id}.${i}`, layer.key, { gain: gain * layer.share, rate: layer.rate, at, bus: 'engine' });
    }
    this.stopEngine(id, layers.length);
    const rattle = body === 'checkout' ? loudness * ramp(revs, 0.12, 0.75) : 0;
    this.audio.stream(`${id}.rattle`, 'rattle', { gain: rattle, rate: 0.94 + 0.15 * revs, at, bus: 'engine' });
  }

  private stopEngine(id: string, from = 0) {
    if (!from) this.audio.stopStream(`${id}.rattle`);
    for (let i = from; i < MOST_LAYERS; i++) this.audio.stopStream(`${id}.${i}`);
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
    const faint = !mine && this.unheard(f.id), sliding = faint ? HUSHED.drift : 1;

    const { eager, gears } = ENGINES[body];
    // A respawn or a new kart starts again in first.
    r.gear = silent ? 0 : shift(Math.min(r.gear, gears - 1), speed / H.topSpeed, gears);
    const goal = silent ? 0 : targetRevs({ speed, throttle, brake, handbrake }, r.gear, gears, H.topSpeed, H.reverseSpeed);
    r.revs += (goal - r.revs) * (1 - Math.exp(-dt * (goal > r.revs ? eager : eager * 0.6)));
    const reversing = speed < -0.3;
    const pulling = !silent && ((throttle && !brake) || (brake && reversing));
    r.load += (Number(pulling) - r.load) * (1 - Math.exp(-dt * 14));
    const id = `kart${r.voice}`;
    this.engine(id, body, r.revs, r.load, on * (faint ? HUSHED.engine : mine ? 1 : 0.7), at);

    // The rear tyres start to scrub before the visible skid marks at 3.6 m/s.
    // Crossfade to the higher squeal as grip breaks and ease out as the kart straightens.
    const lateral = sideSpeed(f.kart);
    const slip = Math.abs(lateral);
    // Nothing squeals in the air.
    const flying = f.kart.air > 0;
    const goalSlide = flying ? 0 : ramp(slip, 1.8, handbrake ? 7 : 9);
    const response = goalSlide > r.slide ? 25 : 9;
    r.slide = silent ? 0 : r.slide + (goalSlide - r.slide) * (1 - Math.exp(-dt * response));
    const angle = ramp(r.slide, 0.24, 0.95) * Math.PI / 2;
    const localPan = -0.35 * Math.tanh(lateral / 5);
    const { trail, boost, drift = null, heat = null, air = null } = this.from.flair(f);
    this.leap(f, r, air, dt, silent, at, faint);
    this.aloft(f, r, air, dt, silent, at, faint);
    // Steps on through a pause as well, so that resuming brings no old news.
    const news = r.drift.step(dt, drift);
    r.bite = news?.kind === 'start' ? 1 : Math.max(0, r.bite - dt / BITE.seconds);
    if (news && news.kind !== 'start' && !silent) this.cue(`${news.kind === 'tier' ? 'charge' : 'release'}${news.tier as 1 | 2 | 3}`, at, mine ? Infinity : RIVAL_RANGE, sliding);
    const rate = 0.91 + 0.1 * ramp(Math.hypot(speed, slip), 3, H.topSpeed) + 0.08 * r.slide + BITE.rate * r.bite;
    const bite = 1 + BITE.gain * r.bite;
    this.audio.stream(`${id}.scrub`, 'scrub', { gain: sliding * Math.sqrt(r.slide) * Math.cos(angle) * bite, rate, localPan, at });
    this.audio.stream(`${id}.skid`, 'skid', { gain: sliding * r.slide * Math.sin(angle) * bite, rate, localPan, at });
    const charge: Tier = drift?.sliding ? drift.tier : 0;
    this.audio.stream(`${id}.charge`, CHARGE_HUM.key, { gain: on * sliding * CHARGE_HUM.gain[charge] * (mine ? 1 : 0.6), rate: CHARGE_HUM.rate[charge], at });
    this.audio.stream(`${id}.scrape`, 'scrape', { gain: on * r.scrape, rate: 0.9 + 0.2 * r.scrape, at });
    this.audio.stream(`${id}.brake`, 'brake', { gain: on * sliding * (brake && speed > 1 && !flying ? ramp(speed, 1, 14) : 0), rate: 0.9 + 0.16 * ramp(speed, 0, 22), at });
    this.audio.stream(`${id}.reverse`, 'reverse', { gain: on * (reversing && !faint ? ramp(-speed, 0.3, 3) : 0), rate: 0.89 + 0.23 * ramp(-speed, 0, H.reverseSpeed), at, bus: 'engine' });
    const thrust = isTrail(trail) ? { key: trail, gain: 1, rate: 1 } : STOCK_THRUST;
    // Follows the boost itself rather than the pause, so resuming does not sound like a new one.
    r.ignition.step(dt, boost);
    const kick = r.ignition.level * RELEASE_KICK[drift?.burst ?? 0];
    this.audio.stream(`${id}.trail`, thrust.key, { gain: on * (faint ? HUSHED.exhaust : 1) * boost * thrust.gain * (1 + KICK.gain * kick), rate: thrust.rate * (1 + KICK.rate * kick * kick + STRAIN.trail * this.strain(f, r, heat, !!input?.boost, dt, silent || faint, at)), at });
    this.audio.stream(`${id}.shield`, 'shield_hum', { gain: on * Number(f.shield > 0 && !faint), at });
    if (mine) {
      const fast = ramp(Math.abs(speed), 7, H.topSpeed);
      this.audio.stream('wind', 'wind', { gain: on * Math.min(1, fast ** 1.5 + (flying ? (AIR_WIND + FLIGHT_WIND * (air?.flight?.thrust ?? 0)) * ramp(air?.above ?? 0, 0.3, 1.5) : 0)), rate: 0.91 + 0.18 * fast, bus: 'engine' });
    }
  }

  /** Emergency thrust, overheating and the way back. Returns how strained the engine is, from 0 to 1. */
  private strain(f: Fighter, r: Rig, heat: HeatView | null, boost: boolean, dt: number, silent: boolean, at: At) {
    const id = `kart${r.voice}`, mine = f === this.me, locked = !!heat && heat.lock > 0;
    // Steps on through a pause as well, so that resuming brings no old news.
    const cue = r.heat.step(dt, heat);
    if (cue && !silent) {
      if (cue.kind === 'over') this.ramCue('overboost', at);
      if (cue.kind === 'overheat') this.ramCue('overheat', at, mine ? 1 : 0.8);
      // Only the driver needs to know these.
      if (mine && cue.kind === 'warn') this.ramCue(`warn${cue.level}`);
      if (mine && cue.kind === 'ready') this.ramCue('ready');
    }
    if (mine && locked && boost && !r.tried && !silent && this.due('locked', GAP.locked)) this.ramCue('locked');
    r.tried = boost;
    const level = heat?.over && !locked && !silent ? 0.3 + 0.7 * ramp(heat.heat, 0, 1) : 0;
    const { roar, rattle } = STRAIN, between = ([a, b]: readonly [number, number]) => a + (b - a) * level;
    this.audio.stream(`${id}.roar`, roar.key, { gain: roar.gain * level, rate: between(roar.rate), at });
    this.audio.stream(`${id}.shudder`, rattle.key, { gain: rattle.gain * level ** 1.5, rate: between(rattle.rate), at, bus: 'engine' });
    const vent = locked && !silent ? (heat.lock / heat.lockFor) ** 2 : 0;
    this.audio.stream(`${id}.hiss`, HISS.key, { gain: HISS.gain * vent * (mine ? 1 : 0.7), rate: HISS.rate, at });
    return level;
  }

  private flights(paused: boolean) {
    const flying = new Set<number>();
    for (const p of paused ? [] : [...this.world.projectiles, ...((this.world as DecoyWorld).fakes ?? [])]) {
      if (p.kind !== 'rocket' || !this.world.fighters.some((f) => f.id === p.owner && f.alive)) continue;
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
