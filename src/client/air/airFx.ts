import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import { smoothstep } from '../../shared/math';
import { feetOf } from '../drift/feet';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote } from '../flair/pool';
import { KartRig, type RigPose } from '../kartRig';
import { AXIS, PIVOT, type AirPose } from './pose';
import { rideOf } from './ride';
import { landingForce, type AirView, type Flip } from './view';
import type { AirCue } from './watch';
import { trade } from '../trade';

const POOLS: PoolId[] = ['smoke', 'grit', 'ember', 'chip', 'shock', 'pow', 'gust'];
const DUST = [0xf6ecd8, 0xe2d3b8, 0xd2bf9f], WASH = [0xe2fbff, 0xb5eef7], GRIT = [0x6d6258, 0x4f4943, 0x8b7d6c];
const WHITE = 0xffffff, INK = 0x14172e, CREAM = 0xfff6e3, CYAN = 0x4fe3ff;
/** The second jump is mint and yellow, which no drift tier, boost or heat uses. */
const PUFF = [0x3df0b0, 0xc9ffe9, 0xffe14a];
const GUST: Record<Flip, number> = { front: 0xffd83a, back: 0x7fdcff, left: 0x6ff2c0, right: 0x6ff2c0 };
/** Wind lines start at this speed, in m/s. */
const WINDY = 9;

const wheels = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
const p = new Vector3(), v = new Vector3(), up = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const m = new Matrix4(), q = new Quaternion(), plane = new Quaternion(), yawed = new Quaternion(), s = new Vector3(), tint = new Color();

/**
 * Dust, rings, wind and bursts of every jumping kart. Purely visual, and all of it comes from the shared particle
 * pools, so eight karts in the air cost the same few draw calls as one.
 */
export class AirFx {
  private rigs = new Map<number, KartRig>();

  constructor(private kit: FlairKit) {
    // Made now, so their shaders are built before play.
    for (const id of POOLS) kit.pool(id);
  }

  /** Call once per drawn frame for each living kart, before `kit.update`. `spin` is the flip as the kart is drawn. */
  update(dt: number, id: number, pose: RigPose, body: string, air: AirView | null, cue: AirCue | null, spin: Pick<AirPose, 'flip' | 'angle'>, mine: boolean) {
    if (!air || (!air.up && !cue && !spin.flip)) return;
    let rig = this.rigs.get(id);
    if (!rig) this.rigs.set(id, rig = new KartRig(this.kit, id));
    rig.place(pose, air.slope, mine);
    // Heights here are from the road, not from the wheels.
    rig.floor = pose.y - air.above;
    if (!rig.share) return;
    if (cue?.kind === 'jump') this.takeoff(rig, body);
    if (cue?.kind === 'double' || cue?.kind === 'flip') this.second(rig, air.above, cue.kind === 'flip' ? cue.flip : null);
    if (cue?.kind === 'land') this.land(rig, body, landingForce(cue.fall));
    if (dt <= 0) return;
    if (spin.flip) this.gusts(rig, spin.flip, spin.angle, air.above);
    if (air.up && !this.kit.calm) this.wind(rig, air, Math.min(dt, .1));
  }

  private ring(rig: KartRig, y: number, size: number, grow: number, life: number, color: number, rise = 0) {
    rig.world(p, 0, y, 0);
    rig.add('shock', { x: p.x, y: p.y, z: p.z, ...rig.push(rise ? .9 : .12, 0, rise, 0), mode: 'along', dir: up, size, grow, life, color });
  }

  /** Low puffs rolling away from each wheel along the ground. */
  private dust(rig: KartRig, body: string, amount: number, force: number, keep: number) {
    const { kit } = rig, { random, spread, pick } = kit, feet = feetOf(body), hover = feet.kind === 'hover', size = rideOf(body).dust;
    const n = Math.ceil(amount * rig.share * (kit.calm ? .4 : 1));
    for (let i = 0; i < n; i++) {
      const [sx, sz] = wheels[i % 4], out = (1.1 + random() * 1.5) * (.7 + force);
      rig.world(p, sx * feet.x + spread(.12), .12, sz * Math.abs(feet.z) + spread(.12));
      rig.add('smoke', { x: p.x, y: p.y, z: p.z, ...rig.push(keep, sx * out, (hover ? .1 : .35) + random() * .5 * (1 + force), -sz * out * .8), sy: hover ? .45 : .85,
        size: (.2 + random() * .13) * (.75 + .5 * force) * size, grow: 2.2, spin: spread(1.8), yaw: random() * 6, drag: 2.4, life: .3 + random() * .16 + .12 * force, color: pick(hover ? WASH : DUST) });
    }
  }

  private takeoff(rig: KartRig, body: string) {
    this.dust(rig, body, 10, .25, .2);
    this.ring(rig, .07, .95, 2.5, .26, feetOf(body).kind === 'hover' ? CYAN : CREAM);
  }

  /** The second jump pushes off the air itself. A flip only leaves the ring, because the turn is its own show. */
  private second(rig: KartRig, above: number, flip: Flip | null) {
    const { kit } = rig, { random, pick, calm } = kit, { vx, vz } = rig.pose;
    this.ring(rig, above + .1, .7, 3, .24, PUFF[0], -2.5);
    if (flip) return;
    this.ring(rig, above - .15, 1.5, .45, .16, WHITE, -1);
    // Flat printed star under the floor of the kart.
    const size = calm ? .9 : 1.25;
    ([[1.14, INK], [1, PUFF[0]], [.6, PUFF[2]]] as const).forEach(([k, color], i) => {
      // Seen from above, so the ink goes lowest.
      rig.world(p, 0, above - .2 + i * .05, 0);
      rig.add('pow', { x: p.x, y: p.y, z: p.z, vx, vy: -3.2, vz, mode: 'along', dir: up, size: size * k, grow: 1.35, life: .17, color });
    });
    const n = Math.ceil(18 * rig.share * (calm ? .4 : 1));
    for (let i = 0; i < n; i++) {
      const angle = i / n * Math.PI * 2 + random() * .3, out = 1 + random() * 1.7;
      rig.world(p, Math.cos(angle) * .55, above, Math.sin(angle) * .7);
      rig.add('ember', { x: p.x, y: p.y, z: p.z, ...rig.push(.8, Math.cos(angle) * out, -4.5 - random() * 3.5, -Math.sin(angle) * out), mode: 'along', size: .3 + random() * .12, sz: 1.7, life: .2 + random() * .12, color: pick(PUFF) });
    }
  }

  private land(rig: KartRig, body: string, force: number) {
    if (force < .05) return;
    const { kit } = rig, { random, spread, pick } = kit, feet = feetOf(body);
    this.dust(rig, body, 4 + 13 * force, force, .35);
    if (feet.kind === 'hover') {
      // The pads catch the kart: a cool ring and sparks under each one.
      this.ring(rig, .08, 1, 2 + 1.6 * force, .3, CYAN);
      for (let i = 0; i < Math.ceil(14 * force * rig.share * (kit.calm ? .4 : 1)); i++) {
        const [sx, sz] = wheels[i % 4];
        rig.world(p, sx * feet.x, .14, sz * .68);
        rig.add('ember', { x: p.x, y: p.y, z: p.z, ...rig.push(.6, sx * (1.5 + random() * 2.5), .3 + random(), spread(2.2)), mode: 'along', size: .24, sz: 1.7, life: .18 + random() * .12, color: pick([CYAN, WHITE]) });
      }
      return;
    }
    if (force > .3) this.ring(rig, .07, 1, 1.8 + 2 * force, .28, CREAM);
    const track = feet.kind === 'track';
    for (let i = 0; i < Math.ceil((track ? 18 : 10) * force * rig.share * (kit.calm ? .4 : 1)); i++) {
      const [sx, sz] = wheels[i % 4];
      rig.world(p, sx * feet.x, .08, sz * Math.abs(feet.z));
      rig.add('grit', { x: p.x, y: p.y, z: p.z, ...rig.push(.45, sx * (.6 + random() * 1.8), 1.6 + random() * 2.4 * force, spread(1.6)), size: (track ? .1 : .06) + random() * .05, gravity: 12, bounce: .3, spin: spread(12), yaw: random() * 6,
        life: .3 + random() * .2, color: pick(GRIT) });
    }
  }

  /** Two inked strokes that chase each other round the kart, in the plane it turns in and the way it turns. */
  private gusts(rig: KartRig, flip: Flip, angle: number, above: number) {
    const { kit, pose } = rig, along = flip === 'front' || flip === 'back';
    const t = angle / (Math.PI * 2), size = smoothstep(0, .14, t) * (1 - smoothstep(.7, .98, t));
    if (size < .05 || kit.calm) return;
    // The strokes face along the axis of the turn, so left and right mirror each other by themselves.
    plane.setFromUnitVectors(Z, AXIS[flip]);
    yawed.setFromAxisAngle(up, pose.yaw);
    for (const [side, phase] of [[1, 0], [-1, Math.PI]] as const) {
      const [x, z] = along ? [side * 1.12, 0] : [0, side * .95];
      rig.world(p, x, above + PIVOT, z);
      // The slope is for things on the road.
      p.y = above + PIVOT;
      for (const [k, back, color] of [[1.42, 0, WHITE], [1.24, .5, GUST[flip]]] as const) {
        q.copy(yawed).multiply(plane).multiply(v4(angle + phase - 1.2 - back));
        kit.pool('gust').draw(rig, m.compose(p, q, s.setScalar(k * size)), tint.set(color));
      }
    }
  }

  /** Thin lines past the flanks at speed, lying along the real path. */
  private wind(rig: KartRig, air: AirView, dt: number) {
    const { vx, vz } = rig.pose, speed = Math.hypot(vx, vz), { random } = this.kit;
    if (speed < WINDY) return;
    rig.each('wind', 15 * Math.min(1, speed / 22), dt, () => {
      const side = (random() < .5 ? -1 : 1) * (1.15 + random() * .6);
      rig.world(p, side, air.above + .15 + random() * 1.1, .9 + random() * .8);
      const o: Partial<Mote> = { x: p.x, y: p.y, z: p.z, vx: vx * .3, vy: air.rise * .3, vz: vz * .3, mode: 'along', size: .15, sz: 7, life: .16 + random() * .08, color: WHITE, dir: v.set(vx, air.rise, vz) };
      rig.add('chip', o);
    });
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

const turned = new Quaternion();
const v4 = (angle: number) => turned.setFromAxisAngle(Z, angle);
