import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import { clamp } from '../../shared/math';
import { exitsOf } from '../flair/catalog';
import type { FlairKit, PoolId } from '../flair/kit';
import { KartRig, type RigPose } from '../kartRig';
import type { HeatView } from './view';
import { HeatWatch } from './watch';
import { trade } from '../trade';

const POOLS: PoolId[] = ['ember', 'lick', 'shock', 'steam', 'waft', 'pow', 'chip', 'twinkle'];
const GLOW = [new Color(0x7a1408), new Color(0xe8300c), new Color(0xff8a1c), new Color(0xfff0b8)];
const SPARKS = [0xff3a10, 0xff7a12, 0xffc02a], SOOT = [0x4a4f68, 0x62677f], STEAM = [0xffffff, 0xe6eef6], BACK = [0x62d0ff, 0xffffff, 0xffe14a];
const INK = 0x14172e;
/** Seconds over which most of the steam escapes. A wisp stays for the rest of the lock. */
const VENT = 2;

class Rig extends KartRig { readonly watch = new HeatWatch(); vent = 0 }

const p = new Vector3(), d = new Vector3(), s = new Vector3(), m = new Matrix4(), q = new Quaternion(), tint = new Color(), FORWARD = new Vector3(0, 0, 1);

/** From dull red to nearly white. */
function glow(heat: number) {
  const t = clamp(heat, 0, 1) * (GLOW.length - 1), i = Math.min(GLOW.length - 2, Math.floor(t));
  return tint.copy(GLOW[i]).lerp(GLOW[i + 1], t - i);
}

/**
 * Emergency thrust and overheating on every kart. It keeps to the pipes and beside the kart, so the equipped trail
 * behind it stays in view. Purely visual, and built from the same fixed pools as the trails.
 */
export class HeatFx {
  private rigs = new Map<number, Rig>();

  constructor(private kit: FlairKit) {
    for (const id of POOLS) kit.pool(id);
  }

  /** Call once per drawn frame for each living kart, before `kit.update`. */
  update(dt: number, id: number, pose: RigPose, body: string, heat: HeatView | null, mine: boolean, slope = 0) {
    dt = Math.min(dt, .1);
    let rig = this.rigs.get(id);
    if (!rig) {
      if (!heat) return;
      this.rigs.set(id, rig = new Rig(this.kit, id));
    }
    rig.place(pose, slope, mine);
    const cue = rig.watch.step(dt, heat);
    if (!heat || !rig.share || dt <= 0) return;
    if (cue?.kind === 'overheat') { rig.vent = VENT; this.backfire(rig, body); }
    if (cue?.kind === 'ready') this.ready(rig, body);
    const locked = heat.lock > 0, level = locked ? clamp(heat.lock / heat.lockFor, 0, 1) * .75 : heat.heat;
    if (level > .04) this.pipes(rig, body, level, heat.over);
    if (heat.over && !locked) this.strain(rig, body, clamp(heat.heat, 0, 1), dt);
    if (locked) this.steam(rig, body, dt);
    rig.vent = Math.max(0, rig.vent - dt);
    if (level > .45) this.shimmer(rig, body, level, dt);
  }

  /** A glowing collar round each pipe. The trail comes out through the middle of it. */
  private pipes(rig: Rig, body: string, level: number, over: boolean) {
    const { kit } = rig, beat = Math.floor(kit.time * 14), flicker = kit.calm || !over ? 1 : 1 + .12 * level * Math.sin(beat * 2.7 + rig.id);
    for (const o of exitsOf(body)) {
      const back = rig.push(0, 0, o.rise, 1);
      q.setFromUnitVectors(FORWARD, d.set(back.vx, back.vy, back.vz).normalize());
      for (const [z, k] of [[.05, 1], [-.05, .82]] as const) {
        rig.world(p, o.x, o.y - z * o.rise, o.z + z);
        // The ring is a metre wide and very thin, so stretching it along the pipe makes a band.
        const size = o.size * (.23 + .05 * level) * k * flicker;
        kit.pool('shock').draw(rig, m.compose(p, q, s.set(size, size, 1.1)), glow(level * (k < 1 ? 1 : .8)));
      }
    }
  }

  /** Sparks to the sides and short red licks, both more frequent as it heats up. */
  private strain(rig: Rig, body: string, heat: number, dt: number) {
    const { random, spread, pick } = rig.kit, exits = exitsOf(body);
    rig.each('spark', 16 + 66 * heat, dt, () => {
      const o = pick(exits), side = Math.sign(o.x) || 1;
      rig.world(p, o.x + side * .08, o.y + spread(.05), o.z - .05);
      rig.add('ember', { x: p.x, y: p.y, z: p.z, ...rig.push(.78, side * (.9 + random() * (1.4 + 1.8 * heat)), .4 + random() * (1.2 + 1.6 * heat), .3 + random() * 1.6), mode: 'along', size: .16 + .1 * heat + random() * .06, sz: 1.7,
        gravity: 9, life: .24 + random() * .22, color: pick(heat > .6 ? SPARKS.slice(0, 2) : SPARKS) });
    });
    rig.each('lick', 10 + 22 * heat, dt, () => {
      const o = pick(exits), side = Math.sign(o.x) || 1;
      rig.world(p, o.x + side * (.06 + random() * .08), o.y + spread(.08), o.z - .08);
      rig.add('lick', { x: p.x, y: p.y, z: p.z, ...rig.push(.93, side * (.5 + random() * .7), .5 + random() * .6, .8), mode: 'along', size: .24 + .16 * heat + random() * .08, sz: 1.3, life: .13 + random() * .08, color: pick([0xff2c0c, 0xff6a10]) });
    });
  }

  /** Drawn heat, as a comic would show it: thin waves rising off the engine. */
  private shimmer(rig: Rig, body: string, level: number, dt: number) {
    const { random, spread } = rig.kit, exits = exitsOf(body);
    rig.each('waft', 7 * level, dt, () => {
      const o = rig.kit.pick(exits);
      rig.world(p, o.x * 1.5 + spread(.2), o.y + .3, o.z + .15);
      rig.add('waft', { x: p.x, y: p.y, z: p.z, ...rig.push(.93, spread(.2), 1.1 + random() * .4, 0), mode: 'face', size: .42 + random() * .16, grow: 1.35, sx: random() < .5 ? 1 : -1, life: .42 + random() * .16, color: 0xffc58a });
    });
  }

  /** One bang out of every pipe. */
  private backfire(rig: Rig, body: string) {
    const { kit } = rig, { random, spread, pick, eye } = kit;
    for (const o of exitsOf(body)) {
      rig.world(p, o.x, o.y + o.rise * .3, o.z - .3);
      d.set(eye.x - p.x, eye.y - rig.floor - p.y, eye.z - p.z).normalize();
      const v = rig.push(.95, 0, .2, 1);
      ([[1.22, INK], [1, 0xff6a14], [.58, 0xfff3c0]] as const).forEach(([k, color], i) =>
        rig.add('pow', { x: p.x + d.x * i * .05, y: p.y + d.y * i * .05, z: p.z + d.z * i * .05, ...v, mode: 'face', size: .62 * k, grow: 1.15, life: .16, color }));
      for (let i = 0; i < (kit.calm ? 3 : 8); i++) {
        rig.add('chip', { x: p.x, y: p.y, z: p.z, ...rig.push(.7, spread(3), random() * 2.6, 3 + random() * 4), mode: 'along', size: .2 + random() * .08, sz: 1.8, gravity: 9, life: .24 + random() * .16, color: pick(SPARKS) });
      }
      for (let i = 0; i < (kit.calm ? 1 : 3); i++) {
        rig.add('steam', { x: p.x, y: p.y, z: p.z, ...rig.push(.72, spread(.9), .5 + random() * .7, 1.8 + random()), size: .2 + random() * .1, grow: 1.9, spin: spread(3), yaw: random() * 6, life: .3 + random() * .16, color: pick(SOOT) });
      }
    }
  }

  /** Puffs out of both sides of the engine, low enough to see over. */
  private steam(rig: Rig, body: string, dt: number) {
    const { random, spread, pick } = rig.kit, [o] = exitsOf(body), hard = rig.vent / VENT;
    rig.each('steam', 5 + 30 * hard, dt, () => {
      const side = random() < .5 ? -1 : 1;
      rig.world(p, side * .42, Math.min(o.y, .75) + spread(.08), -.72);
      rig.add('steam', { x: p.x, y: p.y, z: p.z, ...rig.push(.86, side * (.5 + 1.7 * hard * random()), 1 + random() * (.5 + .7 * hard), .2 + random() * .5), size: .13 + .1 * hard + random() * .06, grow: 2, spin: spread(2), yaw: random() * 6,
        drag: 1, life: .34 + random() * .22, color: pick(STEAM) });
    });
  }

  private ready(rig: Rig, body: string) {
    const { kit } = rig, { random, spread, pick } = kit;
    for (const o of exitsOf(body)) {
      const back = rig.push(0, 0, o.rise, 1);
      rig.world(p, o.x, o.y, o.z - .1);
      rig.add('shock', { x: p.x, y: p.y, z: p.z, ...rig.push(1, 0, 0, .8), mode: 'along', dir: d.set(back.vx, back.vy, back.vz), size: .3, grow: 2.6, life: .26, color: BACK[0] });
      for (let i = 0; i < (kit.calm ? 2 : 5); i++) {
        rig.add('twinkle', { x: p.x, y: p.y, z: p.z, ...rig.push(.92, spread(1.6), .6 + random() * 1.4, .4 + random()), mode: 'face', size: .16 + random() * .12, spin: spread(4), life: .28 + random() * .16, color: pick(BACK) });
      }
    }
  }

  /** These two bodies have changed drivers, and keep what is theirs. */
  trade(a: number, b: number) { trade(this.rigs, a, b); }

  /** Takes a kart's effects away at once, for a respawn or when it leaves. */
  drop(id: number) {
    const rig = this.rigs.get(id);
    if (rig) this.kit.wipe(rig);
    this.rigs.delete(id);
  }

  clear() { for (const id of [...this.rigs.keys()]) this.drop(id); }
}

/** How hard the engine shakes the kart, for `KartView.rattle`. */
export const rattleOf = (v: HeatView | null) => (v?.over && !v.lock ? .3 + .7 * clamp(v.heat, 0, 1) : 0);
