import { Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { clamp, damp, lerp } from '../../shared/math';
import type { FlairSlot } from '../../shared/net/looks';
import type { KartInput, KartState } from '../../shared/kart';
import { Fanfare } from '../audio/flairSounds';
import type { AudioManager } from '../audio/manager';
import type { Graphics } from '../cel';
import { CombatFx } from '../combat/fx';
import { Wreck } from '../combat/wreck';
import { FlairKit, isElimination, KEEPS, SHOW, type Trail } from '../flair';
import type { KartView } from '../kartView';
import { playVictory, type Victory } from '../victory';

/** Everything about how the animated cosmetics are shown. Metres, seconds and degrees. */
const RUN = {
  /** Pretend speed behind a trail, and how quickly the kart gets there, per second. */
  speed: 16, pickUp: 3.5,
  /** Seconds a trail is seen from behind, then from the side, and so on. */
  hold: 3.6,
  /** A moment with the kart whole before it goes, and one with it gone before it is back. */
  before: 0.4, after: 0.15,
  /** Smaller than the 5 of a match. The camera is much closer here, and the effect has to show through it. */
  blast: 2.2,
} as const;
/** Kart angles for each preview. A trail swings between rear and side by itself. */
export const YAWS = { rear: -148, side: -100, front: -36 } as const;
const TAGS = { knockout: 'garage.knockout', crash: 'garage.crash', victory: 'garage.victory' };
const LOOP = 'garage.trail';

/**
 * Drives a trail behind a kart that stays where it is. The effect believes the kart is moving,
 * and everything it leaves is drawn that much further back.
 */
export class Treadmill {
  private x = 0;
  private z = 0;
  private eye = new Vector3();

  constructor(private kit: FlairKit) {}

  reset() {
    this.x = this.z = 0;
    this.kit.root.position.set(0, 0, 0);
  }

  roll(trail: Trail | null, kart: KartState, power: number, dt: number, eye: Vector3) {
    // Without a trail the kart is only slowing down, and other effects belong exactly where it stands.
    if (trail) {
      this.x += kart.vx * dt;
      this.z += kart.vz * dt;
    }
    this.kit.root.position.set(-this.x, 0, -this.z);
    trail?.update(dt, { x: this.x, z: this.z, yaw: kart.yaw, vx: kart.vx, vz: kart.vz }, power);
    this.kit.update(dt, this.eye.set(eye.x + this.x, eye.y, eye.z + this.z));
  }
}

/** Painted lines that run past underneath, so a kart on the spot looks like it is driving. */
function road() {
  const mesh = new Mesh(new PlaneGeometry(5, 18).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    uniforms: { gone: { value: 0 }, amount: { value: 0 } },
    vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 p; uniform float gone; uniform float amount;
      void main() {
        float line = step(abs(abs(p.x) - 1.95), .07) * step(fract((p.y + gone) / 3.2), .5);
        float a = line * amount * (1. - smoothstep(4.5, 8.5, abs(p.y)));
        if (a < .01) discard;
        gl_FragColor = vec4(1., .96, .84, a * .85);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.position.y = 0.014;
  mesh.visible = false;
  return mesh;
}

type Now = { slot: FlairSlot; id: string; age: number; gone: boolean; back: boolean; trail: Trail | null; act: Victory | null };

/** Plays one animated cosmetic on the parked kart, then puts everything back. Nothing here can reach a match. */
export class Showcase {
  readonly root = new Group();
  /** Preview sounds only. The player's volume and mute settings apply on top. */
  sound = true;
  private kit: FlairKit;
  private belt: Treadmill;
  private wreck: Wreck | null = null;
  private blast: CombatFx | null = null;
  private road = road();
  private fanfare: Fanfare;
  private now: Now | null = null;
  private speed = 0;
  private run = 0;

  constructor(private kart: KartView, private graphics: Graphics, private accent: number, private audio: AudioManager) {
    this.kit = new FlairKit(this.root, graphics);
    this.belt = new Treadmill(this.kit);
    this.fanfare = new Fanfare(audio, TAGS.victory);
    this.root.add(this.road);
  }

  get slot() {
    return this.now?.slot ?? null;
  }
  /** How far through a victory animation is, 0 to 1, for the camera. */
  get progress() {
    const act = this.now?.act;
    return act ? act.time / act.seconds : 0;
  }
  /** The animation the camera should frame, or null once it has ended. */
  get shot(): FlairSlot | 'launch' | null {
    const { now } = this;
    if (!now || now.back) return null;
    return now.id === 'accidental-launch' ? 'launch' : now.slot;
  }
  /** Where the kart should face for the current preview, in degrees. Null leaves it alone. */
  get facing() {
    const { now } = this;
    if (!now || now.back) return null;
    if (now.slot !== 'trail') return YAWS.front;
    return this.kart.calm || Math.floor(now.age / RUN.hold) % 2 === 0 ? YAWS.rear : YAWS.side;
  }

  /** Starts from the top, whatever was on before. `view` is the viewer's direction from the kart's nose, in radians. */
  play(slot: FlairSlot, id: string, view: number) {
    this.stop();
    const now: Now = { slot, id, age: 0, gone: false, back: false, trail: null, act: null };
    if (slot === 'trail') now.trail = this.kit.trail(id, this.kart.bodyId);
    else if (slot === 'victory') now.act = playVictory(id, this.kart, this.graphics, { view, still: this.kart.calm });
    if (slot !== 'elimination' && !now.trail && !now.act) return;
    this.now = now;
    if (now.act && this.sound) void this.fanfare.play(now.act);
  }

  /** Ends the preview at once, silences it and gives the kart back. Safe at any moment. */
  stop() {
    this.now?.act?.release();
    this.now?.trail?.release();
    this.now = null;
    this.kit.clear();
    this.belt.reset();
    this.wreck?.clear();
    this.blast?.clear();
    this.kart.root.visible = true;
    this.hush();
  }

  mute(on: boolean) {
    this.sound = !on;
    if (on) this.hush();
    else if (this.now?.act?.running) void this.fanfare.play(this.now.act);
  }

  private hush() {
    this.fanfare.stop();
    this.audio.stopStream(LOOP);
    this.audio.stopEffect(TAGS.knockout);
    this.audio.stopEffect(TAGS.crash);
  }

  /** Pretend driving for the parked kart, before it is drawn. */
  drive(kart: KartState, input: KartInput, dt: number) {
    const on = this.now?.slot === 'trail';
    this.speed = lerp(this.speed, on ? RUN.speed : 0, damp(RUN.pickUp * (on ? 1 : 2), dt));
    if (!on && this.speed < 0.05) this.speed = 0;
    kart.vx = Math.sin(kart.yaw) * this.speed;
    kart.vz = Math.cos(kart.yaw) * this.speed;
    input.throttle = on;
    this.run += this.speed * dt;
    this.road.visible = this.speed > 0.4;
    this.road.rotation.y = kart.yaw;
    this.road.material.uniforms.gone.value = this.run % 3.2;
    this.road.material.uniforms.amount.value = clamp(this.speed / 8, 0, 1);
  }

  /** Call once per drawn frame, after the kart itself has been posed. */
  update(kart: KartState, dt: number, eye: Vector3) {
    const { now, kit } = this;
    kit.calm = this.kart.calm;
    if (now) {
      now.age += dt;
      if (now.act && !now.act.update(dt)) this.finish(now);
      if (now.slot === 'elimination') this.knockOut(now, kart);
    }
    const power = now?.trail ? clamp((this.speed / RUN.speed - 0.15) / 0.7, 0, 1) : 0;
    this.belt.roll(now?.trail ?? null, kart, power, dt, eye);
    if (now?.trail) this.audio.stream(LOOP, now.id, { gain: this.sound ? power : 0 });
    this.wreck?.update(dt);
    this.blast?.update(dt);
  }

  private knockOut(now: Now, kart: KartState) {
    if (!now.gone && now.age >= RUN.before) {
      now.gone = true;
      const still = { ...kart, vx: 0, vz: 0 };
      const show = this.kit.eliminate(now.id, { x: 0, z: 0, yaw: kart.yaw, kart: this.kart, own: true });
      const keeps = isElimination(now.id) ? KEEPS[now.id] : { wreck: true, blast: true };
      if (keeps.wreck) (this.wreck ??= new Wreck(this.root, this.accent, this.graphics)).burst(still, 0, 0, this.kart.bodyId, this.kart.debris());
      this.blast ??= new CombatFx(this.root);
      if (keeps.blast) this.blast.explosion(0, 0.7, 0, RUN.blast);
      this.kart.root.visible = false;
      if (this.sound && show) this.audio.effect(now.id, null, { tag: TAGS.knockout });
      if (this.sound && keeps.blast) this.audio.effect('ko', null, { tag: TAGS.crash });
    } else if (now.gone && !now.back && now.age >= RUN.before + SHOW + RUN.after) {
      this.finish(now);
      this.wreck?.clear();
      this.kart.settle(kart);
      this.kart.root.visible = true;
      // The ring that marks a respawn in a match.
      this.blast?.ring(0, 0, 0, 2.6, 0xffffff, 0x7fe9ff);
    }
  }

  private finish(now: Now) {
    now.back = true;
    this.fanfare.stop();
  }

  /** For tests. */
  state() {
    const { now } = this;
    return {
      now: now && { slot: now.slot, id: now.id, age: now.age, gone: now.gone, done: now.back, act: now.act?.running ? now.act.time : null },
      kart: this.kart.root.visible, speed: this.speed, sound: this.sound, ...this.kit.stats(),
      wreck: !!this.wreck && this.root.children.some((o) => o instanceof Group && o !== this.kit.root && o.visible),
    };
  }
}

