import { AdditiveBlending, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Object3D } from 'three';
import { clamp, smoothstep } from '../../shared/math';
import { pulse } from '../meme/panic';
import { Ribbon, type Swoosh } from '../meme/ribbon';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import type { ParcelScene } from '../meme/parcelFx';
import { JetShadow, LaneMark, SpotMarks } from './lanes';
import { jet, strikeBomb } from './shapes';
import { fromLane, jetAt, type BombView, type Lane, type Spot, type StrikeView, type ThreatView, type TrickNews } from './view';

const DEEP = -60, UP = new Vector3(0, 1, 0), AHEAD = new Vector3(0, 0, 1);
const SMOKE: Swoosh = { edge: 0xdfe6f2, core: 0xffffff, width: .24, hang: .24, dash: false };
const TURNED: Swoosh = { edge: 0x9a2bff, core: 0xffd9ff, width: .5, hang: .34, dash: false };
/** Saffron from one wing and green from the other, so that it stands out from the clouds. */
const WAKES: Swoosh[] = [0xff8a1c, 0x2f9e63].map((edge) => ({ edge, core: 0xffffff, width: 1.1, hang: .9, dash: false }));
/** The jet flies this far above where the bombs start. */
const OVER = 1.8;
/** Times the size of the model. A kart's camera only sees it from far away. */
const BIG = 1.5;
/** Smoke of a bomb falling closer to the eye than this is left out: it would fill the screen. */
const CLOSE = 5;
/** Metres either side of the lane between which it is drawn. */
const COMES = 170, GOES = 230;

class Falling implements Owner {
  readonly floor = DEEP;
  readonly root = new Group();
  readonly ribbon: Ribbon;
  id = -1;
  age = 0;
  constructor(kit: FlairKit, parent: Object3D) {
    this.root.add(kit.prop(strikeBomb()));
    this.root.visible = false;
    parent.add(this.root);
    this.ribbon = new Ribbon(parent);
  }
}
type Flight = Pick<StrikeView, 'lane' | 'first' | 'last' | 'drop' | 'age'>;
type Height = (x: number, z: number) => number;
type Legal = (x: number, z: number) => boolean;
class Flyer {
  readonly root = new Group();
  readonly flames: Mesh[];
  readonly wakes: Ribbon[];
  readonly shadow: JetShadow;
  id = -1;
  /** Its own copy: the strike is over with its last blast, and the jet still has to fly off. */
  flight: Flight | null = null;
  constructor(kit: FlairKit, parent: Object3D, top: Height, legal: Legal) {
    this.root.scale.setScalar(BIG);
    this.shadow = new JetShadow(parent, top, legal);
    // The sun's shadow would fall somewhere else than right below.
    this.root.add(kit.prop(jet(), false));
    this.flames = [-1, 1].map((s) => {
      const f = new Mesh(FLAME, FIRE);
      f.position.set(s * .36, 0, -4.3);
      this.root.add(f);
      return f;
    });
    this.root.visible = false;
    parent.add(this.root);
    this.wakes = [-1, 1].map(() => new Ribbon(parent));
  }
  hide() {
    this.id = -1;
    this.flight = null;
    this.root.visible = false;
    this.shadow.hide();
  }
}
const FLAME = new PlaneGeometry(.62, 3.4).translate(0, -1.7, 0).rotateX(Math.PI / 2);
const FIRE = new ShaderMaterial({
  transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending,
  vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */ `
    varying vec2 p;
    void main() {
      float w = abs(p.x - .5) * 2., t = 1. - p.y;
      if (w > 1. - t) discard;
      gl_FragColor = vec4(w < .45 - t * .5 ? vec3(.8, .95, 1.) : w < .8 - t * .7 ? vec3(1., .72, .1) : vec3(1., .2, .02), 1.);
      #include <colorspace_fragment>
    }`,
});

const q = new Quaternion(), a = new Vector3(), m4 = new Matrix4(), v3 = new Vector3();
const MOST = 5;

/** Everything seen of the Airstrike outside the HUD. Lanes, marks, bombs and the jet all follow the state. Blasts follow the news. */
export class StrikeFx {
  private lanes: { mark: LaneMark; id: number }[];
  /** The lane that is still being aimed. */
  private draft: LaneMark;
  private spots: SpotMarks;
  private bombs: Falling[];
  private jets: Flyer[];
  private burst: Owner = { floor: DEEP };
  private halos: InstancedMesh;
  private time = 0;
  /** When the last few blasts were, so that a string of them does not hide the road. */
  private recent: number[] = [];

  constructor(parent: Object3D, private kit: FlairKit, top: Height, legal: Legal, slope: (x: number, y: number, z: number) => number) {
    for (const id of ['bang', 'streak', 'wave', 'billow', 'shard'] as PoolId[]) kit.pool(id);
    this.lanes = Array.from({ length: MOST }, () => ({ mark: new LaneMark(parent, top, legal), id: -1 }));
    this.draft = new LaneMark(parent, top, legal);
    this.spots = new SpotMarks(parent, slope);
    this.bombs = Array.from({ length: 24 }, () => new Falling(kit, parent));
    this.jets = Array.from({ length: MOST }, () => new Flyer(kit, parent, top, legal));
    this.halos = new InstancedMesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -9,
      vertexShader: 'varying vec2 p; varying float me; void main(){ p = position.xz; mat4 m = instanceMatrix; me = m[1].y > 1.5 ? 1. : 0.; gl_Position = projectionMatrix * modelViewMatrix * m * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; varying float me;
        void main() {
          float r = length(p);
          if (r > 1. || r < .56) discard;
          vec3 c = r > .9 || r < .66 ? vec3(.007, .009, .027) : me > .5 ? vec3(1., .66, .01) : vec3(1.);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }), 8);
    this.halos.frustumCulled = false;
    this.halos.visible = false;
    this.halos.renderOrder = 3;
    parent.add(this.halos);
  }

  private add(o: Owner, pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(o, { ...m, y: (m.y ?? 0) - (o.floor ?? 0) }); }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. `high` is how far the view has climbed, from 0 to 1. */
  update(dt: number, strikes: readonly StrikeView[], bombs: readonly BombView[], threat: ThreatView | null, back: number, high: number) {
    this.time += dt;
    const { kit, spots } = this, line = .035 + .03 * high, ink = .16 + .16 * high;
    spots.begin();
    for (const l of this.lanes) if (l.id >= 0 && !strikes.some((s) => s.id === l.id)) { l.id = -1; l.mark.hide(); }
    for (const s of strikes) {
      const l = this.lanes.find((o) => o.id === s.id) ?? this.lanes.find((o) => o.id < 0);
      const peril = threat?.strike === s.id;
      if (l) {
        l.id = s.id;
        // Behind the last bomb the ground is safe again, and fades.
        const next = s.marks.filter((m) => !m.turned).reduce((n, m) => Math.min(n, m.n), 8), step = s.lane.long / 7;
        l.mark.show(s.lane, peril ? 'peril' : 'set', kit.calm ? 0 : this.time, kit.calm ? .6 : pulse(s.age, false), next > 0 ? -s.lane.long / 2 + (next - .5) * step : -999, ink);
      }
      for (const m of s.marks) spots.add(m.x, m.y, m.z, s.lane.yaw, s.lane.reach, clamp(1 - m.left / 2.2, 0, 1), m.turned, false, line);
      this.follow(s, s.age - back);
    }
    for (const j of this.jets) {
      if (j.flight && !strikes.some((s) => s.id === j.id)) j.flight.age += dt;
      this.fly(j, dt);
    }
    this.fall(bombs, back, dt);
  }

  /** The target in the player's hand. Call after `update`, or leave it out to put it away. */
  aim(plan: { lane: Lane; spots: readonly Spot[] } | null, legal: boolean, high: number) {
    if (!plan) this.draft.hide();
    else {
      this.draft.show(plan.lane, legal ? 'aim' : 'bad', this.kit.calm ? 0 : this.time, .5, -999, .16 + .18 * high);
      if (legal) for (const s of plan.spots) this.spots.add(s.x, s.y, s.z, plan.lane.yaw, plan.lane.reach, 0, false, true, .035 + .03 * high);
    }
    this.spots.end();
  }

  /** Rings under karts in the open, so that they can be found from above. `size` is in metres. */
  halo(karts: readonly { x: number; y: number; z: number; me: boolean }[], size: number) {
    this.halos.count = Math.min(8, karts.length);
    this.halos.visible = karts.length > 0 && size > .05;
    karts.slice(0, 8).forEach((k, i) => {
      // The height says whose it is: the shader has no use for it on something flat.
      m4.makeScale(size * (k.me ? 1.25 : 1), k.me ? 2 : 1, size * (k.me ? 1.25 : 1)).setPosition(k.x, k.y + .16, k.z);
      this.halos.setMatrixAt(i, m4);
    });
    this.halos.instanceMatrix.needsUpdate = true;
  }

  /** Gives a strike its jet once that is near enough to be drawn. */
  private follow(s: StrikeView, age: number) {
    const now: Flight = { lane: s.lane, first: s.first, last: s.last, drop: s.drop, age }, along = jetAt(now);
    let j = this.jets.find((o) => o.id === s.id);
    if (!j) {
      j = along > -COMES && along < GOES ? this.jets.find((o) => o.id < 0) : undefined;
      if (!j) return;
      j.id = s.id;
      for (const w of j.wakes) w.clear();
    }
    j.flight = now;
  }

  private fly(j: Flyer, dt: number) {
    const s = j.flight, along = s ? jetAt(s) : GOES;
    if (!s || along >= GOES) {
      if (j.id >= 0) j.hide();
      for (const [i, w] of j.wakes.entries()) if (w.mesh.visible) w.update(dt, this.kit.eye, WAKES[i]);
      return;
    }
    const p = fromLane(s.lane, along, 0), { long } = s.lane;
    // Dives in, runs level over the lane, and climbs away slowly enough to stay in the picture of whoever looks after it.
    const dive = Math.max(0, -long / 2 - 12 - along), leave = Math.max(0, along - long / 2 - 4);
    // From higher up it has to get further away first, or it would climb out of the top of the picture.
    const climb = Math.max(0, leave - Math.max(0, s.drop - 12) * 6), y = s.drop + OVER + dive * .16 + climb ** 2 * .0008;
    j.root.visible = true;
    j.root.position.set(p.x, y, p.z);
    const pitch = dive > 0 ? .16 : -Math.atan(climb * .0016) - smoothstep(0, 60, climb) * .12;
    j.root.rotation.set(pitch, s.lane.yaw, leave > 0 ? smoothstep(15, 110, leave) * 1.2 : dive > 0 ? Math.sin(dive * .05) * .35 : 0, 'YXZ');
    j.root.updateMatrixWorld();
    for (const [i, f] of j.flames.entries()) f.scale.z = 1 + (this.kit.calm ? 0 : Math.sin(this.time * 60 + i * 2) * .18) + Math.min(1, leave * .05);
    for (const [i, w] of j.wakes.entries()) {
      a.set((i ? 1 : -1) * 3.85, -.1, -2.3).applyMatrix4(j.root.matrixWorld);
      w.update(dt, this.kit.eye, WAKES[i], a.x, a.y, a.z);
    }
    j.shadow.show(p.x, p.z, s.lane.yaw, BIG);
  }

  private fall(bombs: readonly BombView[], back: number, dt: number) {
    for (const b of this.bombs) if (b.id >= 0 && !bombs.some((v) => v.id === b.id)) { b.id = -1; b.root.visible = false; }
    for (const v of bombs) {
      const b = this.bombs.find((o) => o.id === v.id) ?? this.bombs.find((o) => o.id < 0);
      if (!b) continue;
      if (b.id < 0) { b.id = v.id; b.age = 0; b.ribbon.clear(); }
      b.age += dt;
      const x = v.x - v.vx * back, y = v.y - v.vy * back, z = v.z - v.vz * back;
      b.root.visible = true;
      b.root.position.set(x, y, z);
      // Nose first, with a wag of the tail. Batted ones tumble.
      a.set(v.vx, v.vy, v.vz);
      if (a.lengthSq() > .01) b.root.quaternion.setFromUnitVectors(AHEAD, a.normalize());
      if (!this.kit.calm) b.root.quaternion.multiply(q.setFromAxisAngle(v3.set(v.turned ? 1 : 0, v.turned ? 0 : 1, 0), v.turned ? b.age * 16 : Math.sin(b.age * 13 + v.n) * .13));
      b.root.scale.setScalar(Math.min(1.15, .5 + b.age * 4));
      if (Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z) < CLOSE) b.ribbon.clear();
      else b.ribbon.update(dt, this.kit.eye, v.turned ? TURNED : SMOKE, x, y + .5, z);
    }
    for (const b of this.bombs) if (b.id < 0 && b.ribbon.mesh.visible) b.ribbon.update(dt, this.kit.eye, SMOKE);
  }

  /** Something happened. Call once for each piece of news. These blasts are complete: leave out the usual explosion. */
  play(e: TrickNews, scene: ParcelScene) {
    if (e.kind === 'boom') this.boom(e.x, e.y, e.z, e.radius, scene);
    else if (e.kind === 'turn' && e.bomb) {
      this.add(this.burst, 'bang', { x: e.x, y: e.y, z: e.z, mode: 'face', size: 2.6, grow: 1.3, spin: 2, life: .2, color: 0xffe14a });
      for (const [i, color] of [0xffffff, 0x9a2bff].entries()) this.add(this.burst, 'wave', { x: e.x, y: e.y, z: e.z, mode: 'face', size: .8 + i * .4, grow: 3.2, life: .26 + i * .08, color });
    }
  }

  private boom(x: number, y: number, z: number, radius: number, scene: ParcelScene) {
    const { kit, burst } = this, { random, spread, pick } = kit, me = scene.kart(scene.me);
    this.recent = this.recent.filter((t) => this.time - t < 1);
    // Smaller right on top of the player, and thinner in a string, so that the way out can still be seen.
    const near = Math.min(me ? clamp(Math.hypot(me.x - x, me.z - z) / 9, .55, 1) : 1, clamp(Math.hypot(kit.eye.x - x, kit.eye.z - z) / 13, .4, 1)), share = (kit.calm ? .4 : 1) * Math.max(.45, thinned(Math.hypot(x - kit.eye.x, z - kit.eye.z))) * (this.recent.length > 3 ? .7 : 1), s = radius / 4;
    this.recent.push(this.time);
    a.set(x - kit.eye.x, 0, z - kit.eye.z).normalize();
    for (const [k, color, d] of [[1.22, 0x14172e, .5], [1.1, 0xff2f1c, .4], [.86, 0xffc21c, .3]] as const) this.add(burst, 'bang', { x: x + a.x * d, y: y + 1.2, z: z + a.z * d, mode: 'face', size: radius * 1.35 * k * near, grow: 1.15, spin: .6, life: .2, color });
    this.add(burst, 'wave', { x, y: y + .14, z, mode: 'along', dir: UP, size: radius * .6, grow: 3.3, life: .34, color: 0xffffff });
    const lines = Math.ceil(11 * share);
    for (let i = 0; i < lines; i++) {
      const w = i / lines * 6.283 + spread(.2), v = (11 + random() * 9) * s, lift = random() * 1.1;
      this.add(burst, 'streak', { x: x + Math.cos(w) * .6, y: y + .6, z: z + Math.sin(w) * .6, vx: Math.cos(w) * v, vy: lift * v * .9, vz: Math.sin(w) * v, mode: 'along', size: .3 + random() * .14, sz: 5, drag: 4, life: .24 + random() * .14, color: pick([0xffffff, 0xffe14a, 0xff8a14]) });
    }
    // A column rather than a cloud: it says where without covering what is beside it.
    for (let i = 0; i < Math.ceil(5 * share); i++) this.add(burst, 'billow', { x: x + spread(.4), y: y + .6 + i * .5, z: z + spread(.4), vx: spread(.8), vy: 5.5 + i * 1.5, vz: spread(.8), drag: 2.6, size: (.85 - i * .06) * s * near, grow: 1.7, life: .55 + i * .07, yaw: i * 2, spin: spread(1.4), color: i % 3 === 0 ? 0xff9a2c : i % 3 === 1 ? 0xfff0d8 : 0x6b6684 });
    for (let i = 0; i < 3 * share; i++) { const w = random() * 6.283; this.add(burst, 'streak', { x, y: y + .5, z, vx: Math.cos(w) * 5, vy: 8 + random() * 5, vz: Math.sin(w) * 5, mode: 'along', size: .3, sz: 1.6, gravity: 20, life: .7, color: 0x3a3550 }); }
  }

  /** Where the first jet is, for tests. */
  get jet() { return this.jets.find((j) => j.root.visible)?.root.position ?? null; }
  /** What is on screen now, for tests. */
  get stats() { return { lanes: this.lanes.filter((l) => l.mark.mesh.visible).length, draft: this.draft.mesh.visible, spots: this.spots.mesh.count, bombs: this.bombs.filter((b) => b.root.visible).length, jets: this.jets.filter((j) => j.root.visible).length }; }

  clear() {
    for (const l of this.lanes) { l.id = -1; l.mark.hide(); }
    this.draft.hide();
    this.spots.begin();
    this.spots.end();
    for (const b of this.bombs) { b.id = -1; b.root.visible = false; b.ribbon.clear(); }
    for (const j of this.jets) { j.hide(); for (const w of j.wakes) w.clear(); }
    this.halos.visible = false;
    this.recent.length = 0;
    this.kit.wipe(this.burst);
  }
}
