import { Group, Vector3, type Object3D } from 'three';
import { clamp } from '../../shared/math';
import { Crates } from '../combat/crates';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import type { ParcelScene } from '../meme/parcelFx';
import { Ribbon, type Swoosh } from '../meme/ribbon';
import { Laughs } from './faces';
import { mark } from './shapes';
import type { DazeView, DecoyView, TrickNews, UdayShotView } from './view';

const DEEP = -60, UP = new Vector3(0, 1, 0);
const COILS: readonly Swoosh[] = [
  { edge: 0xff3fa4, core: 0xffd9ee, width: .5, hang: .3, dash: false },
  { edge: 0x19b8f0, core: 0xe2fbff, width: .5, hang: .3, dash: false },
];
/** Metres the ribbons swing out from the real path, and turns a second. */
const COIL = { out: .72, turns: 3.1 } as const;
const STARS = [0xffe14a, 0xff6fbb, 0x5fe3ff] as const;

class Shot implements Owner {
  readonly floor = DEEP;
  readonly root = new Group();
  readonly ribbons: Ribbon[];
  id = -1;
  age = 0;
  due = 0;
  constructor(kit: FlairKit, parent: Object3D) {
    this.root.add(kit.prop(mark(), true, true));
    this.root.visible = false;
    parent.add(this.root);
    this.ribbons = COILS.map(() => new Ribbon(parent));
  }
}
class Dizzy implements Owner {
  readonly floor = DEEP;
  readonly root = new Group();
  fighter = -1;
  id = -1;
  age = 0;
  due = 0;
  constructor(kit: FlairKit, parent: Object3D) {
    this.root.add(kit.prop(mark(), false, true));
    this.root.visible = false;
    parent.add(this.root);
  }
}
interface Fake { x: number; y: number; z: number; id: number; wait: number; holds: null }

const a = new Vector3();

/** Everything seen of Control Uday outside the HUD. */
export class UdayFx {
  private shots: Shot[];
  private dizzy: Dizzy[];
  private burst: Owner = { floor: DEEP };
  private laughs: Laughs;
  private crates: Crates;
  private fakes: Fake[] = [];
  private laid = -1;
  private left = 0;
  private time = 0;

  constructor(parent: Object3D, private kit: FlairKit) {
    for (const id of ['bang', 'streak', 'wave', 'billow', 'confetti'] as PoolId[]) kit.pool(id);
    this.shots = Array.from({ length: 5 }, () => new Shot(kit, parent));
    this.dizzy = Array.from({ length: 8 }, () => new Dizzy(kit, parent));
    this.laughs = new Laughs(parent);
    // The very same crates as the real ones, so that nothing gives them away.
    this.crates = new Crates(parent, [], kit.graphics);
  }

  private add(o: Owner, pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(o, { ...m, y: (m.y ?? 0) - (o.floor ?? 0) }); }
  private share(x: number, z: number) { return Math.max(.25, thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. `back` is how far behind the last tick the picture is. */
  update(dt: number, shots: readonly UdayShotView[], dazes: readonly DazeView[], decoys: readonly DecoyView[], back: number, scene: ParcelScene) {
    this.time += dt;
    for (const s of this.shots) if (s.id >= 0 && !shots.some((v) => v.id === s.id)) { s.id = -1; s.root.visible = false; }
    for (const v of shots) {
      const s = this.shots.find((o) => o.id === v.id) ?? this.shots.find((o) => o.id < 0);
      if (s) this.fly(s, v, back, dt);
    }
    for (const s of this.shots) if (s.id < 0) s.ribbons.forEach((r, i) => { if (r.mesh.visible) r.update(dt, this.kit.eye, COILS[i]); });

    for (const d of this.dizzy) if (d.id >= 0 && !dazes.some((v) => v.id === d.id)) { d.id = d.fighter = -1; d.root.visible = false; }
    for (const v of dazes) {
      const d = this.dizzy.find((o) => o.id === v.id) ?? this.dizzy.find((o) => o.id < 0);
      if (d) this.spin(d, v, dt, scene);
    }
    this.lay(decoys, dt);
    this.laughs.update(dt, this.kit.calm);
  }

  private fly(s: Shot, v: UdayShotView, back: number, dt: number) {
    if (s.id < 0) { s.id = v.id; s.age = 0; for (const r of s.ribbons) r.clear(); }
    s.age += dt;
    const { kit } = this, x = v.x - v.vx * back, y = v.y - v.vy * back, z = v.z - v.vz * back, flat = Math.hypot(v.vx, v.vz) || 1, [sx, sz] = [v.vz / flat, -v.vx / flat];
    s.root.visible = true;
    s.root.position.set(x, y + .1, z);
    // Always readable: it faces the camera and rocks.
    s.root.rotation.set(0, Math.atan2(kit.eye.x - x, kit.eye.z - z), kit.calm ? 0 : Math.sin(s.age * 15) * .3);
    s.root.scale.setScalar(Math.min(1, .45 + s.age * 6) * .95);
    const out = Math.min(1, s.age * 7) * COIL.out;
    s.ribbons.forEach((r, i) => {
      const w = s.age * COIL.turns * Math.PI * 2 + i * Math.PI, c = Math.cos(w) * out;
      r.update(dt, kit.eye, COILS[i], x + sx * c, y + .1 + Math.sin(w) * out * .8, z + sz * c);
    });
    s.due += 34 * this.share(x, z) * dt;
    for (; s.due >= 1; s.due--) this.add(s, 'confetti', { x: x + kit.spread(.4), y: y + kit.spread(.4), z: z + kit.spread(.4), vx: v.vx * .2 + kit.spread(2), vy: kit.spread(2), vz: v.vz * .2 + kit.spread(2), mode: 'spin', spin: 9, yaw: kit.random() * 6, size: .2 + kit.random() * .12, life: .3 + kit.random() * .2, color: kit.pick(STARS) });
  }

  private spin(d: Dizzy, v: DazeView, dt: number, scene: ParcelScene) {
    if (d.id < 0) Object.assign(d, { id: v.id, age: v.total - v.left });
    d.fighter = v.fighter;
    d.age += dt;
    const { kit } = this, k = scene.kart(v.fighter), mine = v.fighter === scene.me;
    // The player has a banner, and needs to see the road.
    d.root.visible = !!k && !mine;
    if (!k) return;
    const calm = kit.calm, beat = d.age * 5.2, grow = Math.min(1, d.age * 5), leave = clamp(v.left / .3, 0, 1), high = mine ? 2.15 : 3.15;
    if (!mine) {
      d.root.position.set(k.x, k.y + high + .35 + (calm ? 0 : Math.abs(Math.sin(beat)) * .2), k.z);
      d.root.rotation.set(0, Math.atan2(kit.eye.x - k.x, kit.eye.z - k.z), calm ? .1 : Math.sin(beat) * .36);
      // Holds its size on screen a little way off, or nobody would know who to laugh at.
      const far = clamp(Math.hypot(kit.eye.x - k.x, kit.eye.z - k.z) / 16, 1, 2.3), squash = calm ? 0 : Math.sin(beat * 2) * .1;
      d.root.scale.set(far * grow * leave * (1 + squash), Math.max(.01, far * grow * leave * (1 - squash)), far * grow * leave);
    }
    // Stars round the head.
    d.due += (mine ? 9 : 16) * this.share(k.x, k.z) * dt;
    for (; d.due >= 1; d.due--) {
      const w = this.time * 6 + kit.random() * .6, r = mine ? 1.15 : .85, y = k.y + (mine ? 1.95 : 2.2);
      this.add(d, 'confetti', { x: k.x + Math.cos(w) * r, y, z: k.z + Math.sin(w) * r, vx: k.vx - Math.sin(w) * 5, vz: k.vz + Math.cos(w) * 5, vy: .3, mode: 'spin', spin: 8, yaw: w, size: .19, life: .42, color: kit.pick(STARS) });
    }
  }

  /** Puts out the fake crates there should be now. One that has been driven through is simply no longer in the list. */
  private lay(decoys: readonly DecoyView[], dt: number) {
    const daze = decoys[0]?.daze ?? -1;
    if (daze !== this.laid) {
      this.laid = daze;
      this.fakes = decoys.map((d) => ({ x: d.x, y: d.y, z: d.z, id: d.n, wait: 0, holds: null }));
      this.crates.place(this.fakes);
    }
    // The other one stays exactly as it was, or its twitch would give it away.
    this.fakes.forEach((f, i) => { if (!decoys.some((d) => d.n === f.id)) this.crates.hide(i); });
    this.left = decoys.length;
    if (this.fakes.length) this.crates.update(this.fakes, dt, this.time);
  }

  /** Something happened. Call once for each piece of news. */
  play(e: TrickNews, scene: ParcelScene) {
    const { kit, burst } = this, { spread, random, pick } = kit;
    if (e.kind === 'shoot') {
      const k = scene.kart(e.fighter);
      if (!k) return;
      const [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)], [x, y, z] = [k.x + s * 1.2, k.y + 1.25, k.z + c * 1.2];
      this.add(burst, 'bang', { x, y, z, vx: k.vx, vz: k.vz, mode: 'face', size: 1.5, grow: 1.3, spin: 2, life: .15, color: 0xff6fbb });
      for (let i = 0; i < 3; i++) this.add(burst, 'wave', { x: x + s * i * .5, y, z: z + c * i * .5, vx: k.vx + s * 7, vz: k.vz + c * 7, mode: 'along', dir: a.set(s, 0, c), size: .5 + i * .2, grow: 2.2, life: .22 + i * .05, color: [0xff3fa4, 0xffe14a, 0x19d3f3][i] });
    } else if (e.kind === 'daze') {
      const k = scene.kart(e.target), [x, y, z] = k ? [k.x, k.y + 1, k.z] : [e.x, e.y, e.z], [vx, vz] = [k?.vx ?? 0, k?.vz ?? 0], share = this.share(x, z), mine = e.target === scene.me;
      this.add(burst, 'bang', { x, y, z, vx, vz, mode: 'face', size: mine ? 1.8 : 3, grow: 1.2, spin: 1.5, life: .22, color: 0xff3fa4 });
      this.add(burst, 'bang', { x, y, z, vx, vz, mode: 'face', size: mine ? 1.2 : 2, grow: 1.2, spin: -1.5, life: .2, color: 0xfff6b8 });
      for (let i = 0; i < 3; i++) this.add(burst, 'wave', { x, y: y - .7 + i * .55, z, vx, vz, mode: 'along', dir: UP, size: 1.2, grow: 2.6 - i * .4, life: .34 + i * .07, color: [0x19d3f3, 0xffe14a, 0xff3fa4][i] });
      for (let i = 0; i < 18 * share; i++) { const w = i / (18 * share) * 6.283; this.add(burst, 'confetti', { x, y, z, vx: vx + Math.cos(w) * 6, vy: 2.5 + random() * 3, vz: vz + Math.sin(w) * 6, gravity: 11, mode: 'spin', spin: 10, yaw: w, size: .26 + random() * .14, life: .55, color: pick(STARS) }); }
    } else if (e.kind === 'fizzle') {
      this.add(burst, 'wave', { x: e.x, y: e.y, z: e.z, mode: 'face', size: .5, grow: 2.6, life: .22, color: e.refused ? 0x7fe9ff : 0xff8fcb });
      for (let i = 0; i < 6; i++) this.add(burst, 'billow', { x: e.x, y: e.y, z: e.z, vx: spread(2.6), vy: 1 + random(), vz: spread(2.6), size: .26, grow: 1.9, drag: 2, life: .42, yaw: i, color: i % 2 ? 0xffc4e2 : 0xc6f4ff });
    } else if (e.kind === 'pop') this.reveal(e.x, e.y, e.z);
    else if (e.kind === 'turn' && !e.bomb) {
      this.add(burst, 'bang', { x: e.x, y: e.y, z: e.z, mode: 'face', size: 2, grow: 1.3, spin: 2, life: .2, color: 0xffe14a });
      this.add(burst, 'wave', { x: e.x, y: e.y, z: e.z, mode: 'face', size: .8, grow: 3, life: .26, color: 0xff3fa4 });
    }
  }

  /** Smoke in the colours of the crate, and what was inside. */
  private reveal(x: number, y: number, z: number) {
    const { burst, kit } = this, { random, spread, pick } = kit, n = kit.calm ? 6 : 13;
    this.add(burst, 'bang', { x, y: y + 1.1, z, mode: 'face', size: 2.4, grow: 1.3, spin: 1, life: .16, color: 0xffffff });
    this.add(burst, 'wave', { x, y: y + .15, z, mode: 'along', dir: UP, size: 1.4, grow: 3, life: .34, color: 0xffe14a });
    for (let i = 0; i < n; i++) { const w = i / n * 6.283; this.add(burst, 'billow', { x, y: y + .8 + random() * .7, z, vx: Math.cos(w) * 4.6, vy: 1 + random() * 2, vz: Math.sin(w) * 4.6, drag: 3, size: .55 + random() * .3, grow: 1.8, life: .55 + random() * .2, yaw: w, spin: spread(1), color: pick([0x9a63ff, 0xffd84a, 0xfff6e3]) }); }
    for (let i = 0; i < n; i++) this.add(burst, 'confetti', { x, y: y + 1.2, z, vx: spread(6), vy: 5 + random() * 4, vz: spread(6), gravity: 14, mode: 'spin', spin: 9, yaw: i, size: .24, life: .75, color: pick(STARS) });
    this.laughs.show(x, y + 1, z);
  }

  /** What is on screen now, for tests. */
  get stats() { return { fakes: this.left, laughs: this.laughs.showing, dizzy: this.dizzy.filter((d) => d.root.visible).length, shots: this.shots.filter((s) => s.id >= 0).length }; }

  clear() {
    for (const s of this.shots) { s.id = -1; s.root.visible = false; for (const r of s.ribbons) r.clear(); this.kit.wipe(s); }
    for (const d of this.dizzy) { d.id = d.fighter = -1; d.root.visible = false; this.kit.wipe(d); }
    this.lay([], 0);
    this.laughs.clear();
    this.kit.wipe(this.burst);
  }
}
