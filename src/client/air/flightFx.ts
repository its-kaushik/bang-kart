import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import { smoothstep } from '../../shared/math';
import { exitsOf } from '../flair/catalog';
import type { FlairKit, PoolId } from '../flair/kit';
import { KartRig, type RigPose } from '../kartRig';
import type { FlightCue } from './flightWatch';
import type { Miss } from './nearMiss';
import { AXIS, PIVOT, type AirPose } from './pose';
import type { AirView } from './view';
import { trade } from '../trade';

const POOLS: PoolId[] = ['chip', 'shock', 'puff', 'gust', 'twinkle', 'pow'];
/** Two colours of each trail, for the streaks it leaves in the air. */
const STREAK: Record<string, readonly [number, number]> = {
  none: [0xfff2d8, 0xffc25a], afterburner: [0xff8a10, 0x35c4ff], 'live-wire': [0x6fe9ff, 0xf2ffff], starfall: [0xb68cff, 0xffe45c],
  'pixel-rush': [0xff2e88, 0x19e3ff], 'ink-splash': [0x15152a, 0xfff6e6], 'quack-attack': [0xffd21c, 0x8fe6ff],
};
const WHITE = 0xffffff, SOOT = [0x62677f, 0x8b90a6], SLICE = [0xffffff, 0x7fe9ff];
/** Radians per second at which a turning kart starts to draw wind round itself, and at which it is all there. */
const WHIRL = [2.6, 5.5] as const;

const p = new Vector3(), v = new Vector3(), d = new Vector3(), UP = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const m = new Matrix4(), q = new Quaternion(), plane = new Quaternion(), yawed = new Quaternion(), stroke = new Quaternion(), s = new Vector3(), tint = new Color();

/**
 * What powered flight adds to the trail and to the wind of a jump: a kick as the rocket lights, long streaks off the
 * tail, wind round a rolling kart, a cough when the allowance is gone, and the cut in the air of a dodge. Purely visual, from the shared pools.
 */
export class FlightFx {
  private rigs = new Map<number, KartRig>();
  constructor(private kit: FlairKit) { for (const id of POOLS) kit.pool(id); }

  private rig(id: number) {
    let rig = this.rigs.get(id);
    if (!rig) this.rigs.set(id, rig = new KartRig(this.kit, id));
    return rig;
  }

  /** Call once per drawn frame for each living kart, before `kit.update`. `pose` is the kart as it is drawn. */
  update(dt: number, id: number, at: RigPose, body: string, trail: string, air: AirView | null, cues: readonly FlightCue[], pose: AirPose, spin: number, mine: boolean) {
    const f = air?.flight;
    if (!air?.up || !f) return;
    const rig = this.rig(id);
    rig.place(at, 0, mine);
    rig.floor = at.y - air.above;
    if (!rig.share) return;
    const colors = STREAK[trail] ?? STREAK.none;
    for (const c of cues) {
      if (c.kind === 'ignite') this.ignite(rig, body, air, pose, colors);
      if (c.kind === 'dry') this.cough(rig, body, air, pose);
    }
    if (dt <= 0) return;
    if (f.thrust > 0) this.streaks(rig, body, air, pose, colors, Math.min(dt, .1));
    // A scripted flip draws its own wind.
    if (!pose.flip && spin > WHIRL[0]) this.whirl(rig, air.above, pose, smoothstep(WHIRL[0], WHIRL[1], spin), colors[0]);
  }

  /** A point on the drawn kart, turned over with it. */
  private on(rig: KartRig, x: number, y: number, z: number, above: number, pose: AirPose) {
    v.set(x, y, z).applyQuaternion(pose.turn).add(pose.shift);
    return rig.world(p, v.x, v.y + above, v.z);
  }
  /** World velocity that keeps up with the kart, and `back` against the thrust. */
  private away(rig: KartRig, air: AirView, keep: number, back: number) {
    const { push } = air.flight!, { vx, vz } = rig.pose;
    return { vx: vx * keep - push.x * back, vy: air.rise * keep - push.y * back, vz: vz * keep - push.z * back };
  }

  private ignite(rig: KartRig, body: string, air: AirView, pose: AirPose, colors: readonly [number, number]) {
    const { kit } = rig, { random, spread, calm } = kit, { push } = air.flight!, exits = exitsOf(body);
    const [o] = exits, dir = d.copy(push).clone();
    this.on(rig, 0, o.y, o.z - .25, air.above, pose);
    for (const [size, grow, life, color] of [[.55, 3.2, .24, WHITE], [.8, 2.2, .2, colors[0]]] as const) rig.add('shock', { x: p.x, y: p.y, z: p.z, ...this.away(rig, air, .85, 2), mode: 'along', dir, size, grow, life, color });
    const n = Math.ceil(16 * rig.share * (calm ? .35 : 1));
    for (let i = 0; i < n; i++) {
      const e = exits[i % exits.length], out = this.away(rig, air, .55, 7 + random() * 6);
      this.on(rig, e.x, e.y, e.z - .1, air.above, pose);
      rig.add('chip', { x: p.x, y: p.y, z: p.z, vx: out.vx + spread(3), vy: out.vy + spread(3), vz: out.vz + spread(3), mode: 'along', size: .24, sz: 2, life: .2 + random() * .14, color: colors[i % 2] });
    }
  }

  /** Two long lines off the tail and a few loose ones, which lie along the real path. */
  private streaks(rig: KartRig, body: string, air: AirView, pose: AirPose, colors: readonly [number, number], dt: number) {
    const { vx, vz } = rig.pose, speed = Math.hypot(vx, air.rise, vz), { random, spread, calm } = rig.kit;
    if (speed < 5) return;
    const path = () => ({ mode: 'along' as const, dir: d.set(vx, air.rise, vz) }), [o] = exitsOf(body);
    rig.each('streak', 34, dt, () => {
      const side = random() < .5 ? -1 : 1;
      this.on(rig, side * .8, .45 + spread(.05), o.z - .1, air.above, pose);
      rig.add('chip', { x: p.x, y: p.y, z: p.z, ...this.away(rig, air, .12, 0), ...path(), size: .17, sz: 9, life: .3 + random() * .12, color: colors[0] });
    });
    if (calm) return;
    rig.each('gale', 12, dt, () => {
      const a = random() * Math.PI * 2, out = 1.7 + random() * .9;
      // Round the kart but never in the lane straight ahead of it.
      rig.world(p, Math.cos(a) * out, air.above + PIVOT + Math.sin(a) * out * .8, 1 + random() * 1.4);
      rig.add('chip', { x: p.x, y: p.y, z: p.z, ...this.away(rig, air, .2, 0), ...path(), size: .13, sz: 10, life: .16 + random() * .08, color: random() < .3 ? colors[1] : WHITE });
    });
  }

  /** Two strokes that chase each other round the nose while the kart rolls or tumbles. */
  private whirl(rig: KartRig, above: number, pose: AirPose, strength: number, color: number) {
    const { kit } = rig;
    if (kit.calm || strength < .05) return;
    plane.setFromUnitVectors(Z, AXIS.right);
    yawed.setFromAxisAngle(UP, rig.pose.yaw).multiply(pose.held);
    for (const phase of [0, Math.PI]) {
      rig.world(p, 0, above + PIVOT, 0);
      for (const [size, back, c] of [[1.35, 0, WHITE], [1.2, .5, color]] as const) {
        q.copy(yawed).multiply(plane).multiply(stroke.setFromAxisAngle(Z, phase - back));
        kit.pool('gust').draw(rig, m.compose(p, q, s.setScalar(size * strength)), tint.set(c));
      }
    }
  }

  /** The allowance is gone: smoke instead of fire. */
  private cough(rig: KartRig, body: string, air: AirView, pose: AirPose) {
    const { kit } = rig, { random, spread, pick, calm } = kit;
    for (const e of exitsOf(body)) for (let i = 0; i < (calm ? 1 : 4); i++) {
      const out = this.away(rig, air, .75, 1.5 + random() * 2);
      this.on(rig, e.x, e.y, e.z - .1, air.above, pose);
      rig.add('puff', { x: p.x, y: p.y, z: p.z, vx: out.vx + spread(.8), vy: out.vy + spread(.6), vz: out.vz + spread(.8), size: .14 + random() * .07, grow: 2, spin: spread(3), yaw: random() * 6, life: .3 + random() * .16, color: pick(SOOT) });
    }
  }

  /** The air cut open along the line the rocket took, beside the kart it missed. */
  dodge(id: number, miss: Miss, at: RigPose, mine: boolean) {
    const rig = this.rig(id), { kit } = rig, { random, spread, calm } = kit, { dx, dz } = miss;
    rig.place(at, 0, mine);
    rig.floor = 0;
    if (!rig.share) return;
    const dir = new Vector3(dx, 0, dz), n = Math.ceil(9 * rig.share * (calm ? .35 : 1));
    for (let i = 0; i < n; i++) {
      // Nose to tail along the path, and thin across it.
      const along = (i / n - .5) * 5, off = spread(.16);
      rig.add('chip', { x: miss.x + dx * along - dz * off, y: miss.y + spread(.14), z: miss.z + dz * along + dx * off, vx: dx * 9, vy: 0, vz: dz * 9, mode: 'along', dir, size: .16 + random() * .1, sz: 10, life: .2 + .14 * i / n, color: SLICE[i % 2] });
    }
    if (!calm) rig.add('shock', { x: miss.x, y: miss.y, z: miss.z, vx: dx * 4, vz: dz * 4, mode: 'along', dir, size: .5, grow: 2.4, life: .22, color: SLICE[1] });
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
