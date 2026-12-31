import { Vector3 } from 'three';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import type { DecoyNews } from './view';

const POOLS: PoolId[] = ['party', 'jest', 'toot', 'haze'];
const PAPER = [0xff4f8b, 0xffc21c, 0x18b8d8, 0x9a4be0, 0x3fcf6a, 0xffffff], SMOKE = [0xf3e9ff, 0xd9c6f2, 0xffe6f2];
const UP = new Vector3(0, 1, 0), a = new Vector3();

/** What a double leaves in the air. None of it follows a kart, so nothing here can point at the real one. */
export class DecoyFx {
  private burst: Owner = { floor: 0 };
  constructor(private kit: FlairKit) { for (const id of POOLS) kit.pool(id); }

  private add(pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(this.burst, m); }
  private share(x: number, z: number) { return Math.max(.2, thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }

  /** The same puff over all four, or over one that came late. */
  split(x: number, y: number, z: number, vx = 0, vz = 0) {
    const { random, spread, pick } = this.kit, share = this.share(x, z);
    for (const [size, grow, life, color] of [[.7, 3.6, .3, 0xffffff], [.5, 3.2, .42, 0xff4f8b]]) this.add('toot', { x, y: y + .12, z, vx: vx * .7, vz: vz * .7, mode: 'along', dir: UP, size, grow, life, color });
    for (let i = 0; i < 9 * share; i++) { const w = i / (9 * share) * 6.283; this.add('haze', { x: x + Math.sin(w) * .9, y: y + .3 + random() * .5, z: z + Math.cos(w) * .9, vx: vx * .7 + Math.sin(w) * 3, vy: .6 + random(), vz: vz * .7 + Math.cos(w) * 3, size: .42 + random() * .2, grow: 1.7, drag: 2.4, yaw: random() * 6, spin: spread(2), life: .32 + random() * .16, color: pick(SMOKE) }); }
    this.paper(x, y + 1, z, 7 * share, 4, vx * .5, vz * .5);
  }

  private paper(x: number, y: number, z: number, n: number, force: number, vx = 0, vz = 0) {
    const { random, spread, pick } = this.kit;
    for (let i = 0; i < n; i++) {
      const w = random() * 6.283, s = force * (.35 + random() * .75);
      this.add('party', { x: x + spread(.4), y: y + spread(.4), z: z + spread(.4), vx: vx + Math.cos(w) * s, vy: force * (.5 + random() * .8), vz: vz + Math.sin(w) * s, mode: 'spin', size: .13 + random() * .1, sx: 1.5, sy: .16, sz: 1, yaw: random() * 6, spin: spread(16), gravity: 7.5, drag: 1.5, life: .8 + random() * .6, color: pick(PAPER) });
    }
  }

  /** Scam ho gaya: a printed star, streamers and a shower of paper. */
  confetti(x: number, y: number, z: number, big = true) {
    const { eye, random, spread, pick } = this.kit, share = this.share(x, z), high = y + 1;
    a.set(eye.x - x, eye.y - high, eye.z - z).normalize();
    const size = big ? 2.6 : 1.3;
    ([[1.22, 0x14172e, .4], [1.06, 0x9a4be0, .5], [.86, 0xffc21c, .6], [.5, 0xffffff, .7]] as const).forEach(([k, color, out]) => this.add('jest', { x: x + a.x * out, y: high + a.y * out, z: z + a.z * out, mode: 'face', size: size * k, grow: 1.2, spin: .7, life: .22, color }));
    this.add('toot', { x, y: y + .1, z, mode: 'along', dir: UP, size: size * .5, grow: 3.4, life: .38, color: 0xffffff });
    this.paper(x, high, z, (big ? 34 : 12) * share, big ? 7.5 : 4.5);
    for (let i = 0; i < (big ? 6 : 3) * share; i++) this.add('haze', { x: x + spread(.6), y: y + .5 + random() * .6, z: z + spread(.6), vx: spread(4), vy: 1.2 + random(), vz: spread(4), size: .5 + random() * .2, grow: 1.8, drag: 2.4, yaw: random() * 6, life: .4 + random() * .15, color: pick(SMOKE) });
  }

  /** A mock hook lets go, or time is up: a small puff, with no star. */
  vanish(x: number, y: number, z: number) {
    const { random, spread, pick } = this.kit, share = this.share(x, z);
    this.add('toot', { x, y: y + .4, z, mode: 'along', dir: UP, size: 1.6, grow: .3, life: .24, color: 0xff4f8b });
    for (let i = 0; i < 6 * share; i++) this.add('haze', { x: x + spread(.8), y: y + .4 + random() * .6, z: z + spread(.8), vx: spread(2), vy: 1 + random(), vz: spread(2), size: .4 + random() * .2, grow: 1.7, drag: 2, yaw: random() * 6, life: .34 + random() * .14, color: pick(SMOKE) });
    this.paper(x, y + .8, z, 8 * share, 4);
  }

  /** `bodies` are where all four of a split stand. Pops wait for `Hoaxes`, so they are not played from the news. */
  play(e: DecoyNews, bodies: readonly { x: number; y: number; z: number; vx: number; vz: number }[]) {
    if (e.kind === 'split') for (const k of bodies.length ? bodies : [{ x: e.x, y: e.y, z: e.z, vx: 0, vz: 0 }]) this.split(k.x, k.y, k.z, k.vx, k.vz);
    else if (e.kind === 'late') this.split(e.x, e.y, e.z);
    else if (e.kind === 'dud' && e.seen) this.confetti(e.x, e.y - .8, e.z, false);
  }
  clear() { this.kit.wipe(this.burst); }
}
