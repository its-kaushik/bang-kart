import { Color, Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import type { FlairKit } from '../flair/kit';
import { Pool, type Owner } from '../flair/pool';
import { hoop as hoopShape, twinkle } from '../flair/shapes';
import { Glow } from './glow';
import { BASES, lightning, LIT, orb, segments } from './shapes';
import type { PadSize, PadView } from './view';

/** Most pads on one map. */
const MOST = 32;
/** Seconds a pad must hold one state before the next change is shown, so a corrected guess is not animated. */
const STEADY = 0.3;
/** Seconds of the return, and of the energy flying to whoever took it. */
const WAKE = 0.55, GULP = 0.38;
const GOLD = [0xffb40a, 0xffd93a, 0xfff6c4] as const;
/** Energy pieces fly to a kart from pads within this many metres of the camera. */
const NEAR = 55;
/** The same pad cannot be taken twice within this many seconds. The shortest cooldown is longer. */
const AGAIN = 2;

interface Spot { x: number; y: number; z: number }
interface Site extends Owner {
  floor: number;
  pad: PadView;
  tip: Quaternion;
  ready: boolean;
  /** Seconds in the current state. */
  since: number;
  /** Seconds since it came back, and since someone was shown taking it. */
  woke: number;
  taken: number;
  due: number;
}
interface Gulp { site: Site; to: () => Spot | null; age: number; pieces: number; size: number; seed: number; end: Spot }

const p = new Vector3(), s = new Vector3(), q = new Quaternion(), turn = new Quaternion(), e = new Euler(), m = new Matrix4(), tint = new Color();
const EAST_WEST = new Vector3(0, 0, 1), UPRIGHT = new Quaternion();
/** Grows past full size and settles. */
const pop = (t: number) => (t >= 1 ? 1 : Math.max(.01, 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2));

/**
 * Every boost pad on the map. Reads their state and draws it: it never decides who takes one. Shapes are instanced,
 * so the number of draw calls stays the same however many pads there are.
 */
export class BoostPads {
  private sites = new Map<number, Site>();
  private gulps: Gulp[] = [];
  private pools: Record<'small' | 'large' | 'bolt' | 'orb' | 'ring' | 'energy' | 'wave' | 'mote', Pool>;
  private discs: Glow;
  private shafts: Glow;
  private time = 0;
  /** Told once when a pad comes back while in play. For its sound. */
  onReady: (pad: PadView) => void = () => undefined;

  /** `slope` is the rise of the ground per metre towards +x. */
  constructor(parent: Object3D, private kit: FlairKit, private slope: (x: number, y: number, z: number) => number = () => 0) {
    const pool = (shape: Pool['spec']['shape'], count: number, more: Partial<Pool['spec']> = {}) => new Pool(parent, { shape, count, ...more });
    this.pools = {
      small: pool(BASES.small, MOST), large: pool(BASES.large, 12),
      bolt: pool(lightning, MOST + 12, { finish: 'glow', ink: 0x2b1a10, weight: 1.5 }),
      orb: pool(orb, 12, { ink: 0x5a2a05, weight: 1.2 }),
      ring: pool(segments, 24, { finish: 'glow', ink: 0x5a2a05 }),
      energy: pool(lightning, 90, { finish: 'glow', ink: 0x6b3a05, weight: .7 }),
      wave: pool(hoopShape, 16, { finish: 'glow', ink: null }),
      // Not the kit's own: these never end, and its count of pieces should reach zero once karts are done.
      mote: pool(twinkle, 100, { finish: 'glow', ink: 0x6b3a05, weight: .7 }),
    };
    this.discs = new Glow(parent, MOST + 12, 'disc');
    this.shafts = new Glow(parent, 12, 'shaft');
  }

  /**
   * Someone took a pad. `to` gives the drawn kart, followed while the energy flies in. False for a repeat of
   * something already shown, whether the news comes before or after the pad itself goes dark.
   */
  collect(id: number, to: () => Spot | null) {
    const site = this.sites.get(id);
    if (!site || site.taken < AGAIN) return false;
    site.taken = 0;
    if (site.ready) site.since = 0;
    site.ready = false;
    const { pad, floor } = site, { kit } = this, { random, spread, pick } = kit, big = pad.size === 'large';
    if (Math.hypot(pad.x - kit.eye.x, pad.z - kit.eye.z) > NEAR) return true;
    const from = to() ?? { x: pad.x, y: floor, z: pad.z };
    if (this.gulps.length >= 8) this.gulps.shift();
    this.gulps.push({ site, to, age: 0, pieces: Math.ceil((big ? 11 : 6) * (kit.calm ? .5 : 1)), size: big ? .42 : .3, seed: random() * 6.28, end: { ...from } });
    // Low and outwards, so the road ahead stays in view.
    for (let i = 0, n = Math.ceil((big ? 26 : 12) * (kit.calm ? .4 : 1)); i < n; i++) {
      const a = (i + random()) / n * Math.PI * 2, force = (big ? 5.5 : 3.6) + random() * 2.5;
      kit.pool(i % 3 ? 'spark' : 'twinkle').add(site, { x: pad.x + Math.sin(a) * .5, y: .2, z: pad.z + Math.cos(a) * .5, vx: Math.sin(a) * force, vy: 1 + random() * (big ? 3 : 1.8), vz: Math.cos(a) * force,
        mode: i % 3 ? 'along' : 'face', size: (big ? .34 : .26) + random() * .12, sz: i % 3 ? 1.6 : 1, spin: spread(5), gravity: 8, drag: 1.4, life: .28 + random() * (big ? .26 : .16), color: pick(GOLD) });
    }
    this.wave(site, big ? 1.6 : 1, big ? 4.4 : 3, big ? .4 : .28);
    if (big) this.wave(site, .9, 4.4, .52);
    return true;
  }

  private wave(site: Site, size: number, grow: number, life: number) {
    this.pools.wave.add(site, { x: site.pad.x, y: .12, z: site.pad.z, mode: 'along', dir: new Vector3(0, 1, 0), size, grow, life, color: GOLD[1] });
  }

  private follow(pads: readonly PadView[]) {
    if (pads.length !== this.sites.size || pads.some((o) => {
      const old = this.sites.get(o.id)?.pad;
      return !old || old.x !== o.x || old.z !== o.z || old.size !== o.size;
    })) {
      this.clear();
      for (const pad of pads) {
        const tip = new Quaternion().setFromAxisAngle(EAST_WEST, Math.atan(this.slope(pad.x, pad.y, pad.z)));
        this.sites.set(pad.id, { floor: pad.y, pad, tip, ready: pad.charge >= 1, since: STEADY, woke: 9, taken: 9, due: 0 });
      }
    }
  }

  /** Call once per drawn frame, before `kit.update`. */
  update(pads: readonly PadView[], dt: number, eye: Vector3) {
    dt = Math.min(dt, .1);
    this.time += dt;
    this.follow(pads);
    for (const pad of pads) {
      const site = this.sites.get(pad.id)!, ready = pad.charge >= 1;
      if (ready !== site.ready) {
        // Back after a real absence. Anything shorter was a guess put right.
        if (ready && site.since >= STEADY) {
          site.woke = 0;
          this.wake(site);
          this.onReady(pad);
        }
        site.ready = ready;
        site.since = 0;
      }
      site.pad = pad;
      site.since += dt;
      site.woke += dt;
      site.taken += dt;
      this.draw(site, dt, eye);
    }
    this.fly(dt);
    this.discs.flush(this.time);
    this.shafts.flush(this.time);
    for (const pool of Object.values(this.pools)) pool.update(dt, this.time, eye);
  }

  private wake(site: Site) {
    const { kit } = this, { random, pick } = kit, big = site.pad.size === 'large';
    this.wave(site, big ? 3.6 : 2.4, .35, .3);
    if (Math.hypot(site.pad.x - kit.eye.x, site.pad.z - kit.eye.z) > NEAR) return;
    for (let i = 0, n = kit.calm ? 3 : big ? 14 : 8; i < n; i++) {
      const a = i / n * Math.PI * 2, r = LIT[site.pad.size] * .8;
      kit.pool('spark').add(site, { x: site.pad.x + Math.sin(a) * r, y: .1, z: site.pad.z + Math.cos(a) * r, vy: 2.4 + random() * 2, vx: -Math.sin(a) * 1.2, vz: -Math.cos(a) * 1.2, mode: 'along', size: .28, sz: 1.8,
        life: .3 + random() * .16, color: pick(GOLD) });
    }
  }

  private draw(site: Site, dt: number, eye: Vector3) {
    const { pad, ready, tip } = site, { calm } = this.kit, big = pad.size === 'large', { pools, time } = this;
    const wake = pop(Math.min(1, site.woke / WAKE)), speed = calm ? .25 : 1;
    pools[pad.size].draw(site, m.compose(p.set(pad.x, 0, pad.z), tip, s.setScalar(1)), tint.set(ready ? 0xffffff : 0x7d8092));
    const flash = Math.max(0, 1 - site.woke / .4);
    this.discs.draw(pad.x, site.floor + .045, pad.z, tip, LIT[pad.size], 1, [ready ? 1 : Math.min(.999, pad.charge), flash, Number(big), pad.id * .37]);

    const [dx, dz] = [eye.x - pad.x, eye.z - pad.z], away = Math.hypot(dx, dz), facing = Math.atan2(dx, dz);
    // Nothing hangs in front of the lens as you drive over.
    const room = Math.min(1, Math.max(0, (away - 2.5) / 3));
    if (!big) {
      if (ready && room > .02) {
        const y = .72 + Math.sin(time * 2.6 * speed + pad.id) * .07;
        q.setFromEuler(e.set(0, facing + .35 * Math.sin(time * 1.7 * speed + pad.id), 0));
        pools.bolt.draw(site, m.compose(p.set(pad.x, y, pad.z), q, s.setScalar(.78 * wake * room)), tint.set(GOLD[1]));
      }
      this.motes(site, dt, away, 3.5);
      return;
    }
    const lift = ready ? 2.5 + Math.sin(time * 1.8 * speed + pad.id) * .1 : .42;
    const full = ready ? wake * room : .5;
    if (full > .02) {
      pools.orb.draw(site, m.compose(p.set(pad.x, lift, pad.z), UPRIGHT, s.setScalar(1.45 * full)), tint.set(ready ? 0xff9d0c : 0x4a4458));
      for (const [i, size] of [2, 2.6].entries()) {
        const way = i ? -1 : 1, spin = time * (ready ? 1.6 : 0) * speed * way;
        q.setFromEuler(e.set(ready ? .42 * way : 0, spin, ready ? .3 : 0, 'ZXY'));
        pools.ring.draw(site, m.compose(p.set(pad.x, lift, pad.z), q, s.setScalar(size * full)), tint.set(ready ? (i ? 0xffe25a : 0xffb21a) : 0x3d3a50));
      }
    }
    if (ready && room > .02) {
      // In front of the orb, whichever side you come from.
      const beat = calm ? 1 : 1 + .06 * Math.max(0, Math.sin(time * 5));
      q.setFromEuler(e.set(0, facing, 0));
      pools.bolt.draw(site, m.compose(p.set(pad.x + Math.sin(facing) * 1.12, lift, pad.z + Math.cos(facing) * 1.12), q, s.setScalar(1.3 * full * beat)), tint.set(0xfff8d8));
      this.shafts.draw(pad.x, site.floor + 2.6, pad.z, turn.setFromEuler(e.set(0, facing, 0)), .95, 2.5, [wake * room, 0, 1, 0]);
    }
    this.motes(site, dt, away, 9);
  }

  /** Energy drifting up off a ready pad. */
  private motes(site: Site, dt: number, away: number, rate: number) {
    if (!site.ready || away > 38) return;
    const { kit } = this, { random, pick } = kit, { pad } = site;
    site.due += rate * dt * (kit.calm ? .4 : 1);
    for (; site.due >= 1; site.due--) {
      const a = random() * 6.28, r = Math.sqrt(random()) * LIT[pad.size] * .9;
      this.pools.mote.add(site, { x: pad.x + Math.sin(a) * r, y: .15, z: pad.z + Math.cos(a) * r, vy: .7 + random() * .7, mode: 'face', size: .11 + random() * .08, life: .8 + random() * .5, spin: 1, color: pick(GOLD) });
    }
  }

  /** Small bolts curl from the pad into the kart. */
  private fly(dt: number) {
    for (const g of [...this.gulps]) {
      g.age += dt;
      const { pad, floor } = g.site, to = g.to();
      if (to) Object.assign(g.end, { x: to.x, y: to.y, z: to.z });
      // A knockout, a respawn or a correction took the kart elsewhere.
      if (g.age > GULP * 1.5 || !to || Math.hypot(to.x - pad.x, to.z - pad.z) > 24) { this.gulps.splice(this.gulps.indexOf(g), 1); continue; }
      for (let i = 0; i < g.pieces; i++) {
        const t = (g.age - i / g.pieces * GULP * .5) / GULP;
        if (t <= 0 || t >= 1) continue;
        const k = t * t * (3 - 2 * t), a = g.seed + i * 2.4 + t * 5, wide = 1.1 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * .5);
        p.set(pad.x + (g.end.x - pad.x) * k + Math.sin(a) * wide, .35 + (g.end.y - floor + .55 - .35) * k + Math.sin(Math.PI * t) * .5, pad.z + (g.end.z - pad.z) * k + Math.cos(a) * wide);
        q.setFromEuler(e.set(0, a, t * 6));
        this.pools.energy.draw(g.site, m.compose(p, q, s.setScalar(g.size * (1 - .55 * t))), tint.set(GOLD[i % 3]));
      }
    }
  }

  /** What is in the air, for tests. */
  get busy() { return this.gulps.length + this.pools.wave.size; }

  /** Ends every animation and forgets the pads. The next `update` sets them out again. */
  clear() {
    for (const site of this.sites.values()) this.kit.wipe(site);
    this.sites.clear();
    this.gulps.length = 0;
    for (const pool of Object.values(this.pools)) pool.clear();
  }

  dispose() {
    this.clear();
    for (const pool of Object.values(this.pools)) pool.dispose();
    this.discs.dispose();
    this.shafts.dispose();
  }
}
export type { PadSize };
