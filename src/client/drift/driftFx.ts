import { Color, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp } from '../../shared/math';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote } from '../flair/pool';
import { zap, type BoltLook, type Sparker } from '../flair/trails';
import { feetOf, type Feet } from './feet';
import { RUBBER, SkidMarks, type Tread } from './skids';
import type { DriftView, Tier } from './view';
import { DriftWatch } from './watch';

/** The drawn kart. `KartState` fits. */
export interface DriftPose { x: number; y: number; z: number; yaw: number; vx: number; vz: number; air: number }

/** Sideways speed at which smoke and marks begin, in m/s, as before drifting had a charge. */
const SLIDE = 3.6;
/** Someone else's effects thin out with distance from the camera, in metres, and stop at the last. */
const FAR = { full: 14, thin: 40, gone: 62 } as const;
const POOLS: PoolId[] = ['smoke', 'grit', 'ember', 'lick', 'arc', 'flare', 'hoop', 'twinkle', 'puff'];

interface Look {
  /** Sparks. The first is the colour of the tier, the last nearly white. */
  colors: readonly number[];
  smoke: readonly number[];
  /** Height and width of the hot spot at each wheel. */
  flare: readonly [number, number];
  /** Pieces thrown when the tier is reached, and when it is let go. */
  reach: number; release: number;
}
export const LOOKS: Record<Exclude<Tier, 0>, Look> = {
  1: { colors: [0x1f9dff, 0x62d0ff, 0xeafaff], smoke: [0xdcf1ff, 0xb2dcf8], flare: [.5, .95], reach: 10, release: 12 },
  2: { colors: [0xff7a0a, 0xffbe1c, 0xfff3b0], smoke: [0xffe6c2, 0xf7c88c], flare: [.9, .95], reach: 14, release: 18 },
  3: { colors: [0x9a2cff, 0xd27cff, 0xfbeaff], smoke: [0xeedcff, 0xcfb0f2], flare: [1.15, 1.1], reach: 20, release: 26 },
};
const SMOKE = [0xf6f1e6, 0xddd6ca], WASH = [0xe2fbff, 0xb5eef7], GRIT = [0x6d6258, 0x4f4943, 0x8b7d6c];
const PURPLE_BOLT: BoltLook = { pool: 'arc', colors: [0xffffff, 0xe3b0ff] };
const TREADS: Record<Feet['kind'], Tread> = {
  tyre: RUBBER,
  // Not rubber: a cool scorch from the pads.
  hover: { width: 0.24, color: [0.42, 0.78, 0.86] },
  track: { width: 0.27, color: [0.09, 0.07, 0.055], ribbed: true },
};
const MARK: Record<Feet['kind'], number> = { tyre: 1, hover: 0.55, track: 1.1 };

const sides = [-1, 1] as const;
const p = new Vector3(), a = new Vector3(), b = new Vector3(), up = new Vector3(0, 1, 0), dir = new Vector3(), s = new Vector3();
const m = new Matrix4(), q = new Quaternion(), turn = new Quaternion(), tint = new Color(), FORWARD = new Vector3(0, 0, 1);

/** One kart's drift. The key of everything it has in the air. */
class Rig implements Sparker {
  readonly owner = this;
  floor = 0;
  readonly watch = new DriftWatch();
  readonly due = new Map<string, number>();
  pose: DriftPose = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, air: 0 };
  slope = 0;
  /** Share of the full effect to draw. */
  share = 1;
  feet = feetOf('apex');
  constructor(readonly kit: FlairKit, readonly id: number) {}

  /** Kart metres to world. Heights are from the road under that spot. */
  world(out: Vector3, x: number, y: number, z: number) {
    const [sn, c] = [Math.sin(this.pose.yaw), Math.cos(this.pose.yaw)];
    const dx = x * c + z * sn;
    return out.set(this.pose.x + dx, y + dx * this.slope, this.pose.z - x * sn + z * c);
  }

  /** World velocity: a share of the kart's own, plus `side`, `up` and `back` in kart space. */
  push(keep: number, side: number, rise: number, back: number) {
    const { yaw, vx, vz } = this.pose, [sn, c] = [Math.sin(yaw), Math.cos(yaw)];
    return { vx: vx * keep + side * c - back * sn, vy: rise, vz: vz * keep - side * sn - back * c };
  }

  /** Runs `make` about `rate` times a second. */
  each(key: string, rate: number, dt: number, make: () => void) {
    const due = (this.due.get(key) ?? this.kit.random()) + rate * this.share * dt * (this.kit.calm ? .45 : 1);
    const n = Math.floor(due);
    this.due.set(key, due - n);
    for (let i = 0; i < n; i++) make();
  }

  add(pool: PoolId, o: Partial<Mote>) { this.kit.pool(pool).add(this, o); }
}

/**
 * Smoke, marks, sparks and the release of every kart's drift. Purely visual. Shares the particle pools of the
 * trails, so all karts together cost a fixed number of draw calls.
 */
export class DriftFx {
  private rigs = new Map<number, Rig>();
  readonly marks: SkidMarks;

  constructor(parent: Object3D, private kit: FlairKit) {
    this.marks = new SkidMarks(parent, 900);
    // Made now, so their shaders are built with everything else before play.
    for (const id of POOLS) kit.pool(id);
  }

  /** Call once per drawn frame for each kart in play, before `kit.update`. `slope` is the rise of the road per metre towards +x. */
  update(dt: number, id: number, pose: DriftPose, body: string, drift: DriftView | null, mine: boolean, slope = 0) {
    dt = Math.min(dt, .1);
    let rig = this.rigs.get(id);
    if (!rig) this.rigs.set(id, rig = new Rig(this.kit, id));
    const { eye } = this.kit;
    const far = Math.hypot(pose.x - eye.x, pose.z - eye.z);
    rig.share = mine ? 1 : .7 * clamp(1 - .75 * (far - FAR.full) / (FAR.thin - FAR.full), .25, 1) * (far < FAR.gone ? 1 : 0);
    rig.pose = pose;
    rig.floor = pose.y;
    rig.slope = slope;
    rig.feet = feetOf(body);

    const cue = rig.watch.step(dt, drift);
    const side = pose.vx * Math.cos(pose.yaw) - pose.vz * Math.sin(pose.yaw);
    const slide = pose.air ? 0 : Math.max(0, Math.abs(side) - SLIDE);
    this.lay(rig, slide);
    if (!rig.share || dt <= 0) return;
    const tier = drift?.sliding ? drift.tier : 0;
    if (slide > 0) this.smoke(rig, Math.min(1, slide / 3.5), tier, dt);
    if (cue?.kind === 'start' && !pose.air) this.bite(rig);
    if (cue?.kind === 'tier') this.reach(rig, cue.tier as 1 | 2 | 3);
    if (cue?.kind === 'release') this.release(rig, cue.tier as 1 | 2 | 3);
    if (tier && !pose.air) SPARK[tier](rig, dt, drift!.toNext);
    if (tier && !pose.air) this.hot(rig, tier);
    if (drift?.burst && drift.firing && !pose.air) this.streaks(rig, drift.burst, drift.left, dt);
  }

  /** Marks on the road. Deeper with a harder slide. */
  private lay(rig: Rig, slide: number) {
    const { x, z, kind } = rig.feet, strength = Math.min(.62, slide * .12) * MARK[kind];
    sides.forEach((s, i) => {
      rig.world(p, s * x, 0, z);
      this.marks.mark(rig.id * 2 + i, p.x, rig.floor + p.y, p.z, rig.share ? strength : 0, TREADS[kind]);
    });
  }

  private smoke(rig: Rig, strength: number, tier: Tier, dt: number) {
    const { kit, feet } = rig, { random, spread, pick } = kit;
    const hover = feet.kind === 'hover', track = feet.kind === 'track';
    const tones = tier ? LOOKS[tier].smoke : hover ? WASH : SMOKE;
    // Charged slides trade smoke for sparks, so the picture never fills up.
    rig.each('smoke', (34 - tier * 6) * strength, dt, () => {
      const s = pick(sides);
      rig.world(p, s * (feet.x + spread(.08)), .13, feet.z - .1 + spread(.12));
      rig.add('smoke', { x: p.x, y: p.y, z: p.z, ...rig.push(.3, s * (hover ? 1.8 + random() * 1.6 : .3 + random() * .9), hover ? .15 : .45 + random() * .7, .6 + random()), sy: hover ? .5 : 1,
        size: (.24 + random() * .18) * (.7 + .3 * strength), grow: 2.1, spin: spread(1.6), yaw: random() * 6, drag: 1.4, life: .38 + random() * .24, color: pick(tones) });
    });
    if (hover) return;
    rig.each('grit', (track ? 26 : 11) * strength, dt, () => {
      const s = pick(sides);
      rig.world(p, s * feet.x + spread(.1), .08, feet.z - .1);
      rig.add('grit', { x: p.x, y: p.y, z: p.z, ...rig.push(.42, s * random() * 1.6, 1.3 + random() * 1.7, .8 + random() * 1.6), size: (track ? .1 : .055) + random() * .05,
        gravity: 11, bounce: .3, spin: spread(12), yaw: random() * 6, life: .34 + random() * .2, color: pick(GRIT) });
    });
  }

  /** The tyres bite: one low puff to each side. */
  private bite(rig: Rig) {
    const { kit, feet } = rig, { random, spread } = kit;
    for (const s of sides) for (let i = 0; i < 3; i++) {
      rig.world(p, s * feet.x, .12, feet.z);
      rig.add('smoke', { x: p.x, y: p.y, z: p.z, ...rig.push(.4, s * (1.2 + random() * 1.4), .3 + random() * .5, spread(1)), size: .2 + random() * .1, grow: 1.9, yaw: random() * 6, spin: spread(2),
        life: .26 + random() * .12, color: kit.pick(feet.kind === 'hover' ? WASH : SMOKE) });
    }
  }

  /** A star where each wheel meets the road, redrawn in steps like animation frames. */
  private hot(rig: Rig, tier: 1 | 2 | 3) {
    const { kit, feet, id } = rig, { flare, colors } = LOOKS[tier];
    const beat = Math.floor(kit.time * (kit.calm ? 4 : 15));
    const size = kit.calm ? .85 : .82 + .18 * Math.sin(beat * 2.4 + id);
    for (const side of sides) {
      rig.world(p, side * (feet.x + .02), flare[0] * .32, feet.z - .3);
      dir.set(kit.eye.x - p.x, kit.eye.y - rig.floor - p.y, kit.eye.z - p.z).normalize();
      q.setFromUnitVectors(FORWARD, dir);
      p.addScaledVector(dir, .12);
      // Blue lies low and flat. Purple spins.
      const spin = tier === 3 && !kit.calm ? beat * .9 * side : tier === 2 ? (beat % 2) * .45 : 0;
      q.multiply(turn.setFromAxisAngle(FORWARD, spin));
      for (const [k, color] of [[1, colors[0]], [.56, colors[2]]] as const) {
        kit.pool('flare').draw(rig, m.compose(p, q, s.set(flare[1] * size * k, flare[0] * size * k, 1)), tint.set(color));
        p.addScaledVector(dir, .04);
      }
    }
  }

  private ring(rig: Rig, y: number, z: number, size: number, grow: number, life: number, color: number, along: Vector3, keep = 1) {
    rig.world(p, 0, y, z);
    rig.add('hoop', { x: p.x, y: p.y, z: p.z, ...rig.push(keep, 0, 0, 0), mode: 'along', dir: along, size, grow, life, color });
  }

  /** A tier is reached: one pop at each wheel. The last adds a ring round the kart. */
  private reach(rig: Rig, tier: 1 | 2 | 3) {
    const { kit, feet } = rig, { random, spread, pick } = kit, { reach, colors } = LOOKS[tier];
    const n = Math.ceil(reach * rig.share * (kit.calm ? .4 : 1));
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1, angle = random() * Math.PI;
      rig.world(p, s * feet.x, .22, feet.z - .2);
      const force = 2.6 + tier + random() * 1.6;
      rig.add('ember', { x: p.x, y: p.y, z: p.z, ...rig.push(.85, s * Math.cos(angle) * force, .6 + Math.sin(angle) * force * .8, .6 + spread(1)), mode: 'along', size: .2 + tier * .05, sz: 1.5,
        gravity: 9, life: .24 + random() * .16, color: pick(colors) });
    }
    if (tier > 1) this.ring(rig, .07, -.5, 1.1, tier === 3 ? 3.4 : 2.5, .3, colors[0], up);
    if (tier === 3) this.ring(rig, .1, -.5, .8, 3, .38, colors[1], up);
  }

  /** The charge leaves as one burst behind the kart. The equipped trail takes over from there. */
  private release(rig: Rig, tier: 1 | 2 | 3) {
    const { kit, feet, pose } = rig, { random, spread, pick } = kit, { release, colors } = LOOKS[tier];
    const n = Math.ceil(release * rig.share * (kit.calm ? .4 : 1));
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      rig.world(p, side * feet.x + spread(.15), .2 + random() * .3, feet.z - .3);
      const v = rig.push(.55, side * random() * 2.4, .5 + random() * 2.4, 3 + tier + random() * 3);
      const look = { x: p.x, y: p.y, z: p.z, ...v, life: .26 + tier * .04 + random() * .16, color: pick(colors) };
      if (tier === 2 && i % 2) rig.add('lick', { ...look, mode: 'along', size: .34 + random() * .2, sz: 1.5 });
      else if (tier === 3 && i % 3 === 0) rig.add('twinkle', { ...look, mode: 'face', size: .3 + random() * .22, spin: spread(5) });
      else rig.add('ember', { ...look, mode: 'along', size: .24 + tier * .05, sz: 1.4 + tier * .5, gravity: 5 });
    }
    a.set(Math.sin(pose.yaw), 0, Math.cos(pose.yaw));
    for (let i = 0; i < (kit.calm ? 1 : tier); i++) this.ring(rig, .62, -1.1 - i * .5, .75 + tier * .12, 2.1, .24 + i * .06, colors[i % 2], a, .72 - i * .08);
  }

  /** What is left of the charge runs off the wheels while the free boost lasts. Low and sparse: the trail is the main thing. */
  private streaks(rig: Rig, tier: 1 | 2 | 3, left: number, dt: number) {
    const { feet } = rig, { random, pick } = rig.kit;
    rig.each('streak', 8 + 10 * tier * left, dt, () => {
      const side = pick(sides);
      rig.world(p, side * feet.x, .1 + random() * .16, feet.z - .35);
      rig.add('ember', { x: p.x, y: p.y, z: p.z, ...rig.push(.45, side * random() * .7, .2 + random() * .6, 2), mode: 'along', size: .2 + .03 * tier, sz: 2.6, life: .2 + random() * .1, color: pick(LOOKS[tier].colors) });
    });
  }

  /** Takes a kart's effects away at once, for a respawn or when it leaves. */
  drop(id: number) {
    const rig = this.rigs.get(id);
    if (!rig) return;
    this.kit.wipe(rig);
    this.rigs.delete(id);
    for (const wheel of [id * 2, id * 2 + 1]) this.marks.forget(wheel);
  }

  /** Call once per drawn frame, after every kart. */
  frame(dt: number) { this.marks.update(dt); }

  clear() {
    for (const rig of this.rigs.values()) this.kit.wipe(rig);
    this.rigs.clear();
    this.marks.clear();
  }

  dispose() {
    this.clear();
    this.marks.dispose();
  }
}

/** Sparks for each tier. Every one has its own shapes and rhythm, so it reads without its colour. */
const SPARK: Record<1 | 2 | 3, (rig: Rig, dt: number, toNext: number) => void> = {
  // Thin needles in short, separate spits.
  1: (rig, dt, toNext) => {
    const { feet } = rig, { random, spread, pick } = rig.kit;
    rig.each('spit', 13 + 5 * toNext, dt, () => {
      const side = pick(sides), fan = spread(.5);
      for (let i = 0; i < 4; i++) {
        rig.world(p, side * feet.x, .08, feet.z - .22);
        rig.add('ember', { x: p.x, y: p.y, z: p.z, ...rig.push(.74, side * (.8 + random() * 1.9) + fan, .9 + random() * 1.7, .4 + random() * 1.2), mode: 'along', size: .27, sz: 1.7, gravity: 8,
          life: .18 + random() * .14, color: pick(LOOKS[1].colors) });
      }
    });
  },
  // A steady shower: long streaks, with licks of flame among them.
  2: (rig, dt, toNext) => {
    const { feet } = rig, { random, spread, pick } = rig.kit, { colors } = LOOKS[2];
    rig.each('shower', 62 + 26 * toNext, dt, () => {
      const side = pick(sides);
      rig.world(p, side * feet.x + spread(.06), .1, feet.z - .24);
      rig.add('ember', { x: p.x, y: p.y, z: p.z, ...rig.push(.72, side * (.7 + random() * 2.6), 1.2 + random() * 2.7, .4 + random() * 1.8), mode: 'along', size: .33 + random() * .1, sz: 2.1, gravity: 10,
        life: .24 + random() * .18, color: pick(colors) });
    });
    rig.each('lick', 22, dt, () => {
      const side = pick(sides);
      rig.world(p, side * feet.x + spread(.08), .16 + random() * .12, feet.z - .34);
      rig.add('lick', { x: p.x, y: p.y, z: p.z, ...rig.push(.8, side * (.5 + random() * .8), .7 + random() * .8, 1), mode: 'along', size: .4 + random() * .18, sz: 1.35, life: .18 + random() * .1, color: pick(colors) });
    });
  },
  // Electricity: arcs jump round the wheels and to the road, and stars crackle off them.
  3: (rig, dt) => {
    const { kit, feet } = rig, { random, spread, pick } = kit, { colors } = LOOKS[3];
    const step = kit.calm ? 1 / 5 : 1 / 15, life = step * 1.4;
    rig.each('strike', 1 / step / rig.share / (kit.calm ? .45 : 1), dt, () => {
      for (const side of sides) {
        if (rig.share < .4 && random() < .5) continue;
        const from = random() * 6.28, reach = feet.hub + .1, out = side * (feet.x + .2);
        const spot = (to: Vector3, angle: number) => rig.world(to, out, Math.max(.05, feet.hub + Math.cos(angle) * reach), feet.z + Math.sin(angle) * reach);
        zap(rig, spot(a, from), spot(b, from + 1.7), 4, .09, .055, life, 0, PURPLE_BOLT);
        zap(rig, rig.world(a, side * feet.x, feet.hub, feet.z - .2), rig.world(b, side * (feet.x + .25 + random() * .7), .04, feet.z - .7 - random() * .9), 5, .13, .07, life, .3, PURPLE_BOLT);
      }
      if (random() < .4 && rig.share > .6) zap(rig, rig.world(a, -feet.x, .2, feet.z - .3), rig.world(b, feet.x, .2, feet.z - .3), 5, .12, .05, life, 0, PURPLE_BOLT);
    });
    rig.each('crackle', 48, dt, () => {
      const side = pick(sides);
      rig.world(p, side * feet.x, .12, feet.z - .25);
      rig.add('ember', { x: p.x, y: p.y, z: p.z, ...rig.push(.74, side * (.8 + random() * 2.8), 1.2 + random() * 2.8, .4 + random() * 1.8), mode: 'along', size: .29 + random() * .08, sz: 1.5, gravity: 9,
        life: .24 + random() * .2, color: pick(colors) });
    });
    rig.each('star', 15, dt, () => {
      const side = pick(sides);
      rig.world(p, side * (feet.x + .1) + spread(.2), .2 + random() * .4, feet.z - .3 - random() * .3);
      rig.add('twinkle', { x: p.x, y: p.y, z: p.z, ...rig.push(.72, side * (.4 + random()), .5 + random(), .8), mode: 'face', size: .24 + random() * .16, spin: spread(5), life: .2 + random() * .12, color: pick(colors) });
    });
  },
};
