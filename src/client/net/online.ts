import { Group, type Scene, type WebGLRenderer } from 'three';
import type { CombatInput } from '../../shared/combat/types';
import { NO_COMBAT_INPUT } from '../../shared/combat/world';
import { FixedLoop } from '../../shared/fixedLoop';
import { cleanLook } from '../../shared/net/looks';
import { findMap } from '../../shared/maps';
import type { RoomView, ServerToClient } from '../../shared/net/protocol';
import { endTick, packInput } from '../../shared/net/rules';
import { CombatAudio } from '../audio/combatAudio';
import { GameAudio } from '../audio/gameAudio';
import type { AudioManager } from '../audio/manager';
import type { Graphics } from '../cel';
import type { ChaseCamera } from '../chaseCamera';
import { CombatView } from '../combat/combatView';
import { Cues } from '../combat/cues';
import type { CombatHud } from '../combat/hud';
import type { Effects } from '../effects';
import type { Keyboard } from '../input';
import { seatOf } from '../screens/colours';
import type { Connection } from './connection';
import { MatchHud } from './matchHud';
import { Predictor } from './predictor';

interface Parts {
  scene: Scene; graphics: Graphics; chase: ChaseCamera; hud: CombatHud; effects: Effects; audio: AudioManager;
  keyboard: Keyboard; connection: Connection;
  /** The server confirmed that someone took this crate. Once per pickup. */
  taken(pickup: number): void;
}

/** Most effects kept while the page is not being drawn. */
const BACKLOG = 40;

/**
 * One player's view of online matches. The same drawing, sound and effects as practice, fed by the predictor
 * instead of a local match. Built once and reused for every match and room.
 */
export class Online {
  readonly root = new Group();
  readonly predictor = new Predictor();
  readonly hud = new MatchHud();
  readonly heard: string[] = [];
  /** Test hook: replaces the keyboard. */
  script: ((tick: number) => Partial<CombatInput>) | null = null;
  private combat: CombatView;
  private cues: Cues;
  private sound: CombatAudio;
  private driving: GameAudio;
  private loop = new FixedLoop();
  private match = 0;
  private code = '';
  private input: CombatInput;
  private effectTick = 0;

  constructor(private p: Parts) {
    const { world, me } = this.predictor;
    p.scene.add(this.root);
    this.root.visible = false;
    const seat = (id: number) => p.connection.room?.members.find((m) => m.fighter === id);
    this.combat = new CombatView(this.root, p.graphics, world, me, p.chase, p.hud, (f) => seatOf(seat(f.id)?.slot ?? 0));
    this.combat.steer(p.keyboard);
    this.combat.offset = (id) => this.predictor.offsets.get(id);
    this.combat.boost = (f) => Number(this.predictor.firing(f));
    this.combat.driving = (f) => this.predictor.shown(f);
    this.predictor.onShift = (f, dx, dy, dz, dyaw) => this.combat.shift(f, dx, dy, dz, dyaw);
    this.predictor.onShiftDouble = (d, dx, dy, dz, dyaw) => this.combat.shift({ id: -d.id }, dx, dy, dz, dyaw);
    this.predictor.onTaken = (pickup) => { if (this.playing && this.predictor.ready) p.taken(pickup); };
    this.cues = new Cues(world, me.id);
    this.cues.listen((cue) => {
      this.heard.push(`${cue.kind}:${cue.id}:${cue.phase}:${cue.mine ? 'me' : 'other'}`);
      if (this.heard.length > 200) this.heard.shift();
    });
    this.sound = new CombatAudio(p.audio, world, me, this.cues, (f) => this.combat.shownKart(f));
    this.driving = new GameAudio(p.audio, world, me, {
      body: (f) => this.combat.bodyOf(f), shown: (f) => this.combat.shownKart(f), input: (f) => this.combat.inputOf(f), doubles: () => this.combat.doubles,
      flair: (f) => this.combat.flairOf(f),
    });
    this.combat.onTrade = (a, b) => this.driving.trade(a, b);
    this.input = p.keyboard.read();
    document.addEventListener('visibilitychange', () => {
      this.cues.silence();
      this.predictor.pause();
    });
    addEventListener('blur', () => this.cues.silence());
  }

  get playing() {
    return this.root.visible;
  }

  /** Follows the room: starts, restarts and ends matches as the server says. */
  follow(room: RoomView) {
    const { p } = this;
    const { connection } = p;
    const fighter = connection.me?.fighter ?? 0;
    if (room.phase !== 'playing' || !fighter) {
      this.stop();
      return;
    }
    if (room.match !== this.match || room.code !== this.code || !this.playing) {
      this.stop();
      this.match = room.match;
      this.code = room.code;
      const map = findMap(room.map);
      this.predictor.begin(fighter, map);
      this.combat.remap();
      p.chase.use(map);
      p.effects.use(map);
      this.cues.me = fighter;
      this.cues.reset();
      this.sound.series += 1000;
      this.driving.silence();
      this.combat.sync();
      this.combat.clear();
      this.p.effects.clear();
      this.loop.reset();
      this.hud.reset();
      this.p.keyboard.clear();
      this.hud.visible = true;
      this.root.visible = true;
    }
    this.dress(room);
  }

  /** Builds the shaders of whatever this room has equipped. Call as a match starts. */
  prepare(renderer: WebGLRenderer, room: RoomView) {
    this.combat.prepare(renderer, this.p.scene, room.members.map((m) => cleanLook(m.look)));
  }

  stop() {
    if (!this.playing) return;
    this.cues.silence();
    this.driving.silence();
    this.combat.clear();
    this.p.effects.clear();
    this.root.visible = false;
    this.hud.visible = false;
  }

  /** The line dropped. Everything holds still until it is back. */
  hold() {
    this.combat.putAway();
    this.cues.silence();
    this.driving.silence();
    this.predictor.rejoin();
  }

  receive: ServerToClient['s'] = (match, waiting, missed, data, firstEvent, events) => {
    if (match !== this.match || !this.playing) return;
    const { predictor, combat } = this;
    const fresh = !predictor.ready;
    const count = predictor.world.fighters.length;
    predictor.receive(data, waiting, missed, firstEvent, events, this.p.connection.ping, performance.now());
    if (document.hidden) predictor.trim(BACKLOG);
    if (fresh || count !== predictor.world.fighters.length || predictor.world.fighters.some((f) => !combat.has(f))) {
      combat.sync();
      if (this.p.connection.room) this.dress(this.p.connection.room);
    }
    if (fresh) {
      for (const f of predictor.world.fighters) combat.snap(f);
      this.loop.reset();
      this.p.chase.snap(predictor.me.kart);
    }
  };

  private dress(room: RoomView) {
    for (const m of room.members) {
      const f = this.predictor.world.fighters.find((o) => o.id === m.fighter);
      if (!f) continue;
      f.name = m.name;
      this.combat.setLook(f, cleanLook(m.look));
    }
  }

  private tick = () => {
    const { predictor, combat, cues, p } = this;
    const { world, me } = predictor;
    const room = p.connection.room!;
    if (world.tick >= endTick(room.seconds)) return;
    combat.beforeTick();
    const input = this.script ? { ...IDLE, ...this.script(world.tick) } : this.input;
    predictor.tick(packInput(input), performance.now(), input.strike, input.swap);
    for (const e of world.events) if (e.type === 'ko') this.hud.knockout(room, e.attacker, e.target, e.weapon, p.connection.you);
    combat.afterTick(predictor.inputs);
    cues.tick();
    this.driving.tick();
    if (me.alive) p.effects.tick(me.kart, predictor.inputs.get(me.id) ?? IDLE, me.contact, this.effectTick++);
    p.keyboard.ticked();
    this.input = p.keyboard.read(world, me);
  };

  /** Call once per drawn frame. */
  frame(dt: number, now: number, cameraYaw: () => number) {
    const { predictor, combat, p } = this;
    const { room } = p.connection;
    if (!this.playing || !room || !predictor.ready || !predictor.world.fighters.includes(predictor.me)) return;
    let alpha = 1;
    if (!predictor.stalled) {
      this.input = p.keyboard.read(predictor.world, predictor.me);
      alpha = this.loop.advance(predictor.elapsed(dt), this.tick);
      const strike = predictor.collectStrike();
      if (strike) p.connection.send('strike', this.match, ...strike);
      const swap = predictor.collectSwap();
      if (swap) p.connection.send('swap', this.match, ...swap);
      const out = predictor.collect();
      if (out) p.connection.send('i', this.match, out.first, out.bits);
    }
    combat.update(alpha, dt);
    p.effects.frame(dt);
    p.chase.update(combat.shownKart(predictor.me), dt);
    combat.afterCamera(dt);
    this.hud.tag(room.members, predictor.world, predictor.me, (f) => combat.shownKart(f), p.chase.camera, (id) => combat.hides(id), combat.tagged);
    this.hud.update(room, predictor.world, p.connection.you, p.connection.pings, now);
    // The room keeps running while this client is in the pause menu.
    const pauseAudio = predictor.stalled || !p.keyboard.enabled;
    this.sound.frame(cameraYaw(), pauseAudio);
    this.driving.frame(dt, pauseAudio);
    // After drawing, so a correction is seen in full first and then fades.
    predictor.smooth(dt);
  }

  /** For tests. */
  state() {
    const { world, me, stats, offsets, ready } = this.predictor;
    const { arena: _, ...plain } = world;
    return structuredClone({
      ...plain, events: [], me, stats, ready, match: this.match,
      looks: Object.fromEntries(world.fighters.map((f) => [f.id, this.combat.lookOf(f)])),
      shown: Object.fromEntries(world.fighters.map((f) => [f.id, { x: this.combat.shownKart(f).x, y: this.combat.shownKart(f).y, z: this.combat.shownKart(f).z, yaw: this.combat.shownKart(f).yaw }])),
      offsets: Object.fromEntries(offsets), flair: this.combat.flair.stats(), tricks: this.combat.trickStats, brawl: this.combat.brawlStats, hustle: this.combat.hustleStats, utha: this.combat.uthaStats, dangers: this.combat.uthaDangers,
      stealth: this.combat.stealthStats, decoys: this.combat.decoyStats, bodies: this.combat.bodiesOn(), marks: this.combat.tyreMarks,
    });
  }
}

const IDLE = NO_COMBAT_INPUT;
