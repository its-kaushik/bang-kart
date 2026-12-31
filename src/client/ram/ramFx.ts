import { Vector3 } from 'three';
import { clamp } from '../../shared/math';
import { feetOf } from '../drift/feet';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { KartRig, thinned, type RigPose } from '../kartRig';
import { severityOf, type RamView } from './view';
import { trade } from '../trade';

const POOLS: PoolId[] = ['pow', 'chip', 'shock', 'smoke'];
/** Seconds before the same two karts can show another ram. The rules pay once per approach. This only stops a repeated message. */
const AGAIN = .35;
/** Rams that can be on screen at once. The oldest gives way. */
const MOST = 6;
/** Seconds of streaks and tyre smoke behind a kart that was thrown. */
const THROWN = .42;
const INK = 0x14172e, WHITE = 0xffffff;
const COLORS = { ram: [0xffd21c, 0xff8a14, 0xfff6cf], over: [0xff4a16, 0xffb01c, 0xffe9b0] } as const;
const SMOKE = [0xf6f1e6, 0xddd6ca], WASH = [0xe2fbff, 0xb5eef7];

/** Everything one ram has in the air. */
class Clash implements Owner { floor = 0; key = ''; age = Infinity }
/** A kart that was hit, for as long as it slides away. */
class Thrown extends KartRig { left = 0; force = 0; colors: readonly number[] = COLORS.ram }

const p = new Vector3(), a = new Vector3(), up = new Vector3(0, 1, 0), along = new Vector3();

/**
 * The look of a boosted ram: a printed star, sparks thrown the way of the hit, shock rings, then streaks and tyre
 * smoke behind whoever was shoved. Over within half a second. Purely visual, and built from fixed pools.
 */
export class RamFx {
  private clashes = Array.from({ length: MOST }, () => new Clash());
  private next = 0;
  private thrown = new Map<number, Thrown>();

  constructor(private kit: FlairKit) {
    // Made now, so their shaders are built before play.
    for (const id of POOLS) kit.pool(id);
  }

  /**
   * `mine` when the player is one of the two. `carry` is the attacker's velocity after the hit, which the star rides
   * along with, or the attacker would drive over it. False when it was already shown.
   */
  play(ram: RamView, mine: boolean, carry: { vx: number; vz: number } = { vx: 0, vz: 0 }) {
    const key = [ram.attacker, ram.target].sort((m, n) => m - n).join('-');
    if (this.clashes.some((c) => c.key === key && c.age < AGAIN)) return false;
    const c = this.clashes[this.next];
    this.next = (this.next + 1) % MOST;
    this.kit.wipe(c);
    Object.assign(c, { key, age: 0, floor: ram.y });
    const s = severityOf(ram);
    this.burst(c, ram, s, mine, carry.vx, carry.vz);
    for (const [id, force] of [[ram.target, s], [ram.attacker, ram.mutual ? s : 0]] as const) {
      if (!force) continue;
      let t = this.thrown.get(id);
      if (!t) this.thrown.set(id, t = new Thrown(this.kit, id));
      t.left = THROWN;
      t.force = force;
      t.colors = ram.over ? COLORS.over : COLORS.ram;
    }
    return true;
  }

  private burst(c: Clash, ram: RamView, s: number, mine: boolean, vx: number, vz: number) {
    const { kit } = this, { random, spread, pick, calm, eye } = kit, { x, z, nx, nz } = ram;
    const share = mine ? 1 : .75 * thinned(Math.hypot(x - eye.x, z - eye.z));
    if (!share) return;
    const colors = ram.over ? COLORS.over : COLORS.ram;
    const add = (pool: PoolId, o: Partial<Mote>) => kit.pool(pool).add(c, o);

    // The star sits between the karts and the camera, or they would hide it. Three flat layers make its outline.
    // High enough to be seen over the attacker from its own chase camera.
    const high = 1.3;
    a.set(eye.x - x, eye.y - ram.y - high, eye.z - z).normalize();
    const size = (1.15 + .85 * s) * (calm ? .8 : 1), life = .15 + .07 * s, tilt = spread(1.6);
    ([[1.2, INK], [1, colors[0]], [.6, WHITE]] as const).forEach(([k, color], i) => {
      const out = .7 + i * .05;
      add('pow', { x: x + a.x * out, y: high + a.y * out, z: z + a.z * out, vx, vz, mode: 'face', size: size * k, grow: 1.12, spin: tilt, life, color });
    });

    // Sparks go where the hit went. A head-on sprays to both sides instead.
    const n = Math.ceil((12 + 20 * s) * share * (calm ? .4 : 1));
    for (let i = 0; i < n; i++) {
      // Down both flanks of whoever was hit, not through the middle of the kart.
      const flank = i % 2 ? 1 : -1, way = ram.mutual ? (i % 4 < 2 ? 1 : -1) * .35 : .8, side = flank * (ram.mutual ? random() : .3 + random() * .6), v = (6 + 9 * s) * (.55 + random() * .6);
      add('chip', { x: x - nz * flank * .55, y: .55 + random() * .6, z: z + nx * flank * .55, vx: vx * .5 + (nx * way - nz * side) * v, vy: 1 + random() * (2.5 + 2.5 * s), vz: vz * .5 + (nz * way + nx * side) * v, mode: 'along',
        size: .27 + .11 * s + random() * .1, sz: 1.9 + s, gravity: 11, life: .22 + .12 * s + random() * .14, color: pick(colors) });
    }

    // One ring stands across the hit and runs with it. A hard one adds another along the road.
    along.set(nx, 0, nz);
    add('shock', { x, y: .7, z, vx: vx + nx * 2.5 * Number(!ram.mutual), vz: vz + nz * 2.5 * Number(!ram.mutual), mode: 'along', dir: along, size: .8 + .3 * s, grow: 2.3 + .5 * s, life: .24 + .06 * s, color: WHITE });
    if (s > .4) add('shock', { x, y: .08, z, vx: vx * .6, vz: vz * .6, mode: 'along', dir: up, size: .9, grow: 3 + 1.8 * s, life: .32, color: colors[0] });
    if (ram.mutual) add('shock', { x, y: .7, z, mode: 'along', dir: along, size: .6, grow: 4, life: .34, color: colors[1] });
  }

  /** Call once per drawn frame for each living kart, before `kit.update`. */
  update(dt: number, id: number, pose: RigPose, body: string, mine: boolean, slope = 0) {
    const t = this.thrown.get(id);
    if (!t || t.left <= 0 || dt <= 0) return;
    t.left -= dt;
    t.place(pose, slope, mine);
    const speed = Math.hypot(pose.vx, pose.vz), { random, spread, pick, calm } = this.kit;
    if (speed < 3 || pose.air) return;
    const [dx, dz] = [pose.vx / speed, pose.vz / speed], fade = clamp(t.left / THROWN, 0, 1), feet = feetOf(body);
    if (!calm) t.each('streak', (26 + 40 * t.force) * fade, dt, () => {
      // Either side of the kart and behind the way it is going, never in front of it.
      const side = (random() < .5 ? -1 : 1) * (.95 + random() * .45), back = .6 + random() * .9;
      t.add('chip', { x: pose.x - dz * side - dx * back, y: .25 + random() * 1, z: pose.z + dx * side - dz * back, vx: pose.vx * .35, vz: pose.vz * .35, mode: 'along',
        size: .2 + .07 * t.force, sz: 5.5, life: .18 + random() * .1, color: random() < .5 ? WHITE : pick(t.colors) });
    });
    t.each('smoke', (22 + 22 * t.force) * fade, dt, () => {
      t.world(p, (random() < .5 ? -1 : 1) * feet.x, .12, (random() < .5 ? -1 : 1) * Math.abs(feet.z));
      t.add('smoke', { x: p.x, y: p.y, z: p.z, vx: pose.vx * .25 + spread(.8), vy: .4 + random() * .7, vz: pose.vz * .25 + spread(.8), size: .22 + .14 * t.force * random(), grow: 1.9, spin: spread(2), yaw: random() * 6, drag: 1.4,
        life: .3 + random() * .2, color: pick(feet.kind === 'hover' ? WASH : SMOKE) });
    });
  }

  /** Call once per drawn frame. */
  frame(dt: number) { for (const c of this.clashes) c.age += dt; }

  /** These two bodies have changed drivers, and keep what is theirs. */
  trade(a: number, b: number) { trade(this.thrown, a, b); }

  /** Takes a kart's effects away at once, for a respawn or when it leaves. */
  drop(id: number) {
    const t = this.thrown.get(id);
    if (t) this.kit.wipe(t);
    this.thrown.delete(id);
  }

  clear() {
    for (const c of this.clashes) { this.kit.wipe(c); c.age = Infinity; }
    for (const id of [...this.thrown.keys()]) this.drop(id);
  }
}
