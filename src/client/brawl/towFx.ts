import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';
import { clamp, damp, smoothstep } from '../../shared/math';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import { Ribbon, type Swoosh } from '../meme/ribbon';
import type { Words } from '../meme/words';
import { Cable } from './cable';
import type { BrawlScene } from './maaroFx';
import { beacon, clampHead, jaw } from './shapes';
import { LaunchArrow } from './strips';
import type { BrawlNews, BrawlView, FlungView, HookView, TowView } from './view';

const DEEP = -60, UP = new Vector3(0, 1, 0);
/** One link for each pair of eight karts, and as many more still letting go. */
const LINKS = 6;
const STARS = [0xffe14a, 0xff6fbb, 0x5fe3ff] as const, FIRE = [0xffe14a, 0xff8a14, 0xff3322] as const;
/** The stroke a captive draws through the air: white, then yellow, then red with speed. */
const SWINGS: readonly Swoosh[] = [[0xbfe9ff, 0xffffff, .8], [0xffb414, 0xfff6b8, 1.2], [0xff3a1c, 0xffe14a, 1.6]].map(([edge, core, width]) => ({ edge, core, width, hang: .5, dash: false }));
const COMET: readonly Swoosh[] = [{ edge: 0xff3a1c, core: 0xffe14a, width: 2.2, hang: .42, dash: false }, { edge: 0xffffff, core: 0x5fe3ff, width: .5, hang: .6, dash: false }];

/** Two flat blades of light that turn with the beacon. */
const rays = (() => {
  const g = new BufferGeometry(), p: number[] = [];
  for (const s of [1, -1]) p.push(0, 0, 0, s * 3.4, .5, 1.25, s * 3.4, .5, -1.25);
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  return g;
})();
const light = new ShaderMaterial({
  transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending,
  vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec3 p; void main(){ float r = length(p.xz) / 3.6; gl_FragColor = vec4(1., .5, .04, r < .35 ? .55 : r < .7 ? .3 : .14); \n#include <colorspace_fragment>\n }',
});

class Clamp {
  readonly root = new Group();
  private jaws: Mesh[];
  private lamp: Mesh;
  private blades = new Mesh(rays, light);
  constructor(kit: FlairKit, parent: Object3D) {
    this.jaws = [0, 1].map((i) => { const m = kit.prop(jaw()); m.position.y = i ? -.12 : .12; m.position.z = .16; return m; });
    this.lamp = kit.prop(beacon());
    this.lamp.position.set(0, .62, -.02);
    this.blades.position.y = .74;
    this.root.add(kit.prop(clampHead()), ...this.jaws, this.lamp, this.blades);
    this.root.visible = false;
    parent.add(this.root);
  }
  /** `open` runs from shut to a wide yawn. */
  pose(open: number, turn: number, lit: boolean, wide = 1) {
    this.jaws[0].rotation.set(-.12 - .75 * open, 0, 0);
    this.jaws[1].rotation.set(.12 + .75 * open, 0, Math.PI);
    this.lamp.rotation.y = this.blades.rotation.y = turn;
    this.blades.visible = lit;
    this.blades.scale.setScalar(wide);
  }
}

/** One link from the shot to the last twitch of the cable. */
class Link implements Owner {
  readonly floor = DEEP;
  readonly clamp: Clamp;
  readonly cable: Cable;
  /** The captive's half, once it has been cut. */
  readonly stub: Cable;
  readonly swoosh: Ribbon;
  id = -1;
  owner = -1;
  target = -1;
  age = 0;
  due = 0;
  tension = 0;
  swing = 0;
  latched = 9;
  /** How it is coming to an end, and for how long that has gone on. */
  leaving: 'whip' | 'drop' | 'cut' | null = null;
  left = 0;
  readonly end = new Vector3();
  constructor(kit: FlairKit, parent: Object3D) {
    this.clamp = new Clamp(kit, parent);
    this.cable = new Cable(parent);
    this.stub = new Cable(parent);
    this.swoosh = new Ribbon(parent);
  }
  hide() {
    this.id = this.owner = this.target = -1;
    this.leaving = null;
    this.clamp.root.visible = false;
    this.cable.hide();
    this.stub.hide();
  }
}
class Comet implements Owner {
  readonly floor = DEEP;
  readonly tails: Ribbon[];
  id = -1;
  due = 0;
  constructor(parent: Object3D) { this.tails = COMET.map(() => new Ribbon(parent)); }
}

const p = new Vector3(), q = new Vector3(), a = new Vector3();

/** Everything seen of Delhi Traffic Police outside the HUD. */
export class TowFx {
  private links: Link[];
  private comets: Comet[];
  private burst: Owner = { floor: DEEP };
  private arrow: LaunchArrow;
  private time = 0;

  constructor(parent: Object3D, private kit: FlairKit, private words: Words) {
    for (const id of ['slam', 'sliver', 'hoopla', 'poof', 'medal', 'bits'] as PoolId[]) kit.pool(id);
    this.links = Array.from({ length: LINKS }, () => new Link(kit, parent));
    this.comets = Array.from({ length: 4 }, () => new Comet(parent));
    this.arrow = new LaunchArrow(parent);
  }

  private add(o: Owner, pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(o, { ...m, y: (m.y ?? 0) - (o.floor ?? 0) }); }
  private share(x: number, z: number) { return Math.max(.25, thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }

  /** Shrinks what comes right up to the lens, so that it never fills the picture. */
  private near(at: Vector3) { return smoothstep(2.5, 6, Math.hypot(at.x - this.kit.eye.x, at.y - this.kit.eye.y, at.z - this.kit.eye.z)); }

  /** Where the cable leaves the owner: the winch, or the middle of a kart whose winch is not there. */
  private winch(out: Vector3, id: number, scene: BrawlScene) {
    const mount = scene.mount(id), k = scene.kart(id);
    if (mount) { mount.getWorldPosition(out); out.y += .22; return true; }
    if (k) out.set(k.x, k.y + 1.2, k.z);
    return !!k;
  }
  private link(id: number) {
    // A new one may take over a cable that is only still falling.
    const l = this.links.find((o) => o.id === id) ?? this.links.find((o) => o.id < 0) ?? this.links.find((o) => o.leaving);
    if (l && l.id !== id) { l.hide(); l.swoosh.clear(); Object.assign(l, { id, age: 0, tension: 0, swing: 0, latched: 9 }); }
    return l;
  }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. `back` is how far behind the last tick the picture is. */
  update(dt: number, { hooks, tows, flung, launch }: BrawlView, back: number, scene: BrawlScene) {
    this.time += dt;
    for (const h of hooks) { const l = this.link(h.id); if (l) this.fly(l, h, back, dt, scene); }
    for (const t of tows) { const l = this.link(t.id); if (l) this.pull(l, t, dt, scene); }
    for (const l of this.links) {
      if (l.id < 0) { if (l.swoosh.mesh.visible) l.swoosh.update(dt, this.kit.eye, SWINGS[0]); continue; }
      if (hooks.some((h) => h.id === l.id) || tows.some((t) => t.id === l.id)) continue;
      // The state says it is over. The news may have said how. Without any it is simply let down.
      if (!l.leaving) { l.leaving = 'drop'; l.left = 0; }
      this.leave(l, dt, scene);
    }
    for (const c of this.comets) if (c.id >= 0 && !flung.some((f) => f.id === c.id)) c.id = -1;
    for (const f of flung) {
      const c = this.comets.find((o) => o.id === f.id) ?? this.comets.find((o) => o.id < 0);
      if (c) this.blaze(c, f, dt, scene);
    }
    for (const c of this.comets) if (c.id < 0) c.tails.forEach((r, i) => { if (r.mesh.visible) r.update(dt, this.kit.eye, COMET[i]); });
    if (launch) this.arrow.draw(launch.path, launch.power, launch.blocked, this.kit.calm ? 0 : this.time);
    else this.arrow.hide();
  }

  private fly(l: Link, h: HookView, back: number, dt: number, scene: BrawlScene) {
    const { kit, time } = this, { clamp: c, cable } = l;
    l.owner = h.owner;
    l.age += dt;
    const x = h.x - h.vx * back, y = h.y - h.vy * back, z = h.z - h.vz * back;
    c.root.visible = true;
    c.root.position.set(x, y, z);
    // Snapping at everything it passes, and rolling with excitement.
    c.root.rotation.set(-Math.atan2(h.vy, Math.hypot(h.vx, h.vz)), Math.atan2(h.vx, h.vz), kit.calm ? 0 : Math.sin(l.age * 17) * .45, 'YXZ');
    c.root.scale.setScalar(Math.min(1.35, .5 + l.age * 9));
    c.pose(kit.calm ? .8 : .55 + .45 * Math.sin(l.age * 34), time * 13, true);
    l.end.set(x - h.vx * .009, y, z - h.vz * .009);
    if (this.winch(p, h.owner, scene)) {
      cable.a.copy(p);
      cable.b.copy(l.end);
      cable.draw(time, { sag: .12, coil: kit.calm ? 0 : Math.min(.42, l.age * 2.4), fat: .085 });
    }
    l.due += 40 * this.share(x, z) * dt;
    for (; l.due >= 1; l.due--) this.add(l, 'sliver', { x: x + kit.spread(.3), y: y + kit.spread(.3), z: z + kit.spread(.3), vx: h.vx * .3 + kit.spread(3), vy: kit.spread(3), vz: h.vz * .3 + kit.spread(3), mode: 'along', size: .3, sz: 1.6, life: .2, color: kit.pick(FIRE) });
  }

  private pull(l: Link, t: TowView, dt: number, scene: BrawlScene) {
    const { kit, time } = this, k = scene.kart(t.target), { clamp: c, cable } = l;
    if (l.target < 0) { l.target = t.target; l.swoosh.clear(); l.age = 0; }
    l.owner = t.owner;
    l.age += dt;
    l.latched += dt;
    const has = this.winch(p, t.owner, scene);
    c.root.visible = !!k && has;
    if (!k || !has) { cable.hide(); return; }
    l.tension += (clamp(t.tension, 0, 1) - l.tension) * damp(14, dt);
    l.swing = Math.abs(t.swing);
    // A captive on a short cable trails right where the chase camera is. Whoever draws the karts shows them again every frame.
    const body = scene.body(t.target);
    if (body && t.target !== scene.me && Math.hypot(k.x - kit.eye.x, k.y + .7 - kit.eye.y, k.z - kit.eye.z) < 2.7) body.root.visible = false;
    // It bites the side that faces the winch, below the driver.
    const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz) || 1, shake = kit.calm ? 0 : l.tension * .05;
    c.root.position.set(k.x + dx / d * 1.42 + kit.spread(shake), k.y + .72 + kit.spread(shake), k.z + dz / d * 1.42 + kit.spread(shake));
    c.root.rotation.set(0, Math.atan2(-dx, -dz), 0, 'YXZ');
    const bite = l.latched < .4 ? 1 + .75 * Math.exp(-l.latched * 9) * Math.cos(l.latched * 34) : 1;
    c.root.scale.set(1.2 * bite, 1.2 * (2 - bite), 1.2 * bite).multiplyScalar(Math.max(.01, this.near(c.root.position)));
    c.pose(l.latched < .4 ? .4 * Math.exp(-l.latched * 12) : .04, time * (7 + 9 * l.tension), true, t.target === scene.me ? .55 : 1);
    l.end.copy(c.root.position).addScaledVector(q.set(dx / d, 0, dz / d), .55);
    cable.a.copy(p);
    cable.b.copy(l.end);
    // Slack hangs, but never through the road.
    const low = Math.min(p.y - .4, l.end.y - k.y) - .12;
    cable.draw(time, { tension: l.tension, sag: (1 - l.tension) ** 2 * Math.min(.75, Math.max(0, low)), buzz: kit.calm ? 0 : .07 * l.tension ** 2 + .3 * Math.exp(-l.latched * 6), fat: .115 });

    const level = l.swing > 15 ? 2 : l.swing > 8 ? 1 : 0;
    if (l.swing > 3.5) l.swoosh.update(dt, kit.eye, SWINGS[level], k.x - dx / d * .7, k.y + .75, k.z - dz / d * .7);
    else l.swoosh.update(dt, kit.eye, SWINGS[0]);
    const mine = t.target === scene.me, share = this.share(k.x, k.z);
    l.due += (6 + l.swing * 1.7) * share * dt;
    for (; l.due >= 1; l.due--) {
      // Tyres dragged sideways, if they touch the road.
      if (l.swing > 5 && !scene.flying(t.target)) {
        const s = kit.random() < .5 ? -1 : 1, sn = Math.sin(k.yaw), cs = Math.cos(k.yaw), x = k.x + cs * .7 * s - sn * .6, z = k.z - sn * .7 * s - cs * .6;
        this.add(l, 'poof', { x, y: k.y + .2, z, vx: k.vx * .25 + kit.spread(1), vy: 1 + kit.random(), vz: k.vz * .25 + kit.spread(1), size: .35, grow: 2.3, drag: 2, life: .5, yaw: kit.random() * 6, color: 0xf4efe6 });
        this.add(l, 'sliver', { x, y: k.y + .15, z, vx: -k.vx * .15 + kit.spread(3), vy: 2 + kit.random() * 3, vz: -k.vz * .15 + kit.spread(3), gravity: 14, mode: 'along', size: .26, sz: 1.5, life: .34, color: kit.pick(FIRE) });
      }
      // Sparks off the clamp while the load is on.
      if (l.tension > .5) this.add(l, 'sliver', { x: l.end.x, y: l.end.y, z: l.end.z, vx: kit.spread(5), vy: kit.random() * 4, vz: kit.spread(5), gravity: 12, mode: 'along', size: .22, sz: 1.5, life: .26, color: 0xffe14a });
      if (level && !mine) {
        const w = time * 8 + kit.random();
        this.add(l, 'medal', { x: k.x + Math.cos(w) * .9, y: k.y + 2.2, z: k.z + Math.sin(w) * .9, vx: k.vx - Math.sin(w) * 5, vz: k.vz + Math.cos(w) * 5, mode: 'spin', spin: 8, yaw: w, size: .22, life: .4, color: kit.pick(STARS) });
      }
    }
  }

  /** The cable after it has let go. A fling cracks it like a whip, a cut leaves two ends, and a gentle release just drops it. */
  private leave(l: Link, dt: number, scene: BrawlScene) {
    const { kit, time } = this, { cable, stub, clamp: c, leaving } = l, life = leaving === 'drop' ? .55 : .42;
    l.left += dt;
    const t = l.left / life;
    if (l.swoosh.mesh.visible) l.swoosh.update(dt, kit.eye, SWINGS[l.swing > 15 ? 2 : l.swing > 8 ? 1 : 0]);
    if (t >= 1 || !this.winch(p, l.owner, scene)) { l.hide(); return; }
    const home = leaving === 'drop' ? t * t : 1 - (1 - t) ** 2, wild = kit.calm ? 0 : Math.sin(Math.PI * Math.min(1, t * 1.3));
    cable.a.copy(p);
    if (leaving === 'cut') {
      const k = scene.kart(l.target);
      // Each end springs back to its own side.
      cable.b.copy(p).lerp(l.end, .5 * (1 - home));
      if (k) {
        q.set(k.x, k.y + .75, k.z);
        stub.a.copy(q);
        stub.b.copy(q).lerp(p, .45 * (1 - home));
        stub.b.y += wild * .8;
        stub.draw(time, { coil: .5 * wild, fat: .1 * (1 - t) });
      } else stub.hide();
    } else cable.b.copy(l.end).lerp(p, home);
    cable.b.y += leaving === 'whip' ? 2.6 * wild : leaving === 'cut' ? wild : 0;
    cable.draw(time * (leaving === 'whip' ? 2.4 : 1), { coil: leaving === 'drop' ? 0 : .62 * wild, sag: leaving === 'drop' ? .5 * (1 - t) : 0, fat: .1 * (1 - .5 * t) });
    // The clamp comes home on the end of it, mouth open.
    c.root.position.copy(cable.b);
    c.root.rotation.x += dt * (leaving === 'drop' ? 2 : kit.calm ? 0 : 19);
    c.root.scale.setScalar(Math.max(.01, 1.2 * (1 - t * t) * this.near(c.root.position)));
    c.pose(1, time * 9, leaving !== 'drop');
  }

  private blaze(c: Comet, f: FlungView, dt: number, scene: BrawlScene) {
    const { kit } = this, k = scene.kart(f.fighter);
    if (c.id < 0) { c.id = f.id; c.due = 1; for (const r of c.tails) r.clear(); }
    if (!k) return;
    const mine = f.fighter === scene.me;
    // The player sits inside their own comet, so theirs stays low.
    c.tails.forEach((r, i) => r.update(dt, kit.eye, COMET[i], k.x, k.y + (mine ? .25 : .8) + i * .15, k.z));
    c.due += 17 * dt;
    for (; c.due >= 1; c.due--) {
      if (!mine) this.add(c, 'hoopla', { x: k.x, y: k.y + .8, z: k.z, vx: k.vx * .15, vz: k.vz * .15, mode: 'along', dir: a.set(k.vx, 0, k.vz), size: 1.5, grow: 2, life: .32, color: kit.pick(FIRE) });
      for (let i = 0; i < 3 * this.share(k.x, k.z); i++) this.add(c, i ? 'sliver' : 'medal', { x: k.x + kit.spread(.8), y: k.y + .5 + kit.random(), z: k.z + kit.spread(.8), vx: -k.vx * .2 + kit.spread(3), vy: kit.spread(2), vz: -k.vz * .2 + kit.spread(3), mode: i ? 'along' : 'spin', spin: 9, size: .32, sz: i ? 2 : 1, life: .4, color: kit.pick(i ? FIRE : STARS) });
    }
  }

  /** Something happened. Call once for each piece of news. */
  play(e: BrawlNews, scene: BrawlScene) {
    const { kit, burst, words } = this, { spread, random, pick } = kit;
    if (e.kind === 'shoot') {
      if (!this.winch(p, e.fighter, scene)) return;
      const k = scene.kart(e.fighter)!, [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)];
      this.add(burst, 'slam', { x: p.x + s * .7, y: p.y, z: p.z + c * .7, vx: k.vx, vz: k.vz, mode: 'face', size: 1.7, grow: 1.3, spin: 2, life: .15, color: 0xffd21c });
      for (let i = 0; i < 5; i++) this.add(burst, 'poof', { x: p.x, y: p.y, z: p.z, vx: k.vx - s * 4 + spread(2), vy: 1, vz: k.vz - c * 4 + spread(2), drag: 3, size: .3, grow: 2, life: .4, yaw: i, color: 0xf4efe6 });
    } else if (e.kind === 'latch') {
      const l = this.link(e.id), k = scene.kart(e.target), mine = e.target === scene.me, [vx, vz] = [k?.vx ?? 0, k?.vz ?? 0];
      if (l) l.latched = 0;
      this.add(burst, 'slam', { x: e.x, y: e.y, z: e.z, vx, vz, mode: 'face', size: mine ? 1.6 : 2.8, grow: 1.25, spin: 2, life: .2, color: 0xff8a14 });
      this.add(burst, 'slam', { x: e.x, y: e.y, z: e.z, vx, vz, mode: 'face', size: mine ? 1 : 1.8, grow: 1.25, spin: -2, life: .18, color: 0xffffff });
      this.add(burst, 'hoopla', { x: e.x, y: e.y, z: e.z, vx, vz, mode: 'face', size: 1, grow: 3.4, life: .28, color: 0xffd21c });
      for (let i = 0; i < 14 * this.share(e.x, e.z); i++) this.add(burst, 'sliver', { x: e.x, y: e.y, z: e.z, vx: vx + spread(8), vy: random() * 7, vz: vz + spread(8), gravity: 14, mode: 'along', size: .32, sz: 1.8, life: .4, color: pick(FIRE) });
    } else if (e.kind === 'miss') {
      this.add(burst, 'hoopla', { x: e.x, y: e.y, z: e.z, mode: 'face', size: .5, grow: 3, life: .22, color: e.refused ? 0x7fe9ff : 0xffffff });
      for (let i = 0; i < 7; i++) this.add(burst, i % 2 ? 'sliver' : 'poof', { x: e.x, y: e.y, z: e.z, vx: spread(4), vy: 1 + random() * 3, vz: spread(4), gravity: i % 2 ? 12 : 0, drag: i % 2 ? 0 : 3, mode: i % 2 ? 'along' : 'spin', size: .28, grow: 1.6, life: .4, yaw: i, color: i % 2 ? 0xffe14a : 0xf4efe6 });
    } else if (e.kind === 'letgo' || e.kind === 'snap') {
      const l = this.links.find((o) => o.id === e.id);
      if (l && !l.leaving) { l.leaving = e.kind === 'snap' ? 'cut' : 'drop'; l.left = 0; }
      if (!l) return;
      const { x, y, z } = l.end;
      if (e.kind === 'letgo') {
        // A tidy release: two soft puffs, and no star for anyone to mistake for a throw.
        for (let i = 0; i < 5; i++) this.add(burst, 'poof', { x, y, z, vx: spread(1.5), vy: .8, vz: spread(1.5), drag: 2, size: .28, grow: 1.8, life: .42, yaw: i, color: 0xe6f1ff });
        return;
      }
      p.copy(l.cable.a).lerp(l.cable.b, .5);
      this.add(burst, 'slam', { x: p.x, y: p.y, z: p.z, mode: 'face', size: 2, grow: 1.2, spin: 3, life: .18, color: 0xffffff });
      for (let i = 0; i < 18; i++) this.add(burst, i % 3 ? 'sliver' : 'bits', { x: p.x, y: p.y, z: p.z, vx: spread(9), vy: 2 + random() * 6, vz: spread(9), gravity: 15, mode: i % 3 ? 'along' : 'spin', spin: 11, size: i % 3 ? .32 : .18, sz: i % 3 ? 1.8 : 1, life: .5, color: i % 2 ? 0xffd21c : 0x2a303c });
    } else if (e.kind === 'fling') {
      const l = this.links.find((o) => o.id === e.id), k = scene.kart(e.target), mine = e.target === scene.me, flat = Math.hypot(e.vx, e.vz) || 1, hard = smoothstep(14, 30, flat);
      if (l) { l.leaving = 'whip'; l.left = 0; }
      const [x, y, z] = k ? [k.x, k.y + .8, k.z] : [e.x, e.y, e.z], [sx, sz] = [e.vx / flat, e.vz / flat];
      this.add(burst, 'slam', { x, y, z, mode: 'face', size: (mine ? 2 : 3.4) + hard, grow: 1.3, spin: 2, life: .22, color: 0xff3a1c });
      this.add(burst, 'slam', { x, y, z, mode: 'face', size: (mine ? 1.3 : 2.3) + hard, grow: 1.3, spin: -2, life: .2, color: 0xffe14a });
      // Hoops to be shot through, one after another.
      for (let i = 0; i < 5; i++) if (Math.hypot(x + sx * i * 1.5 - kit.eye.x, z + sz * i * 1.5 - kit.eye.z) > 5) this.add(burst, 'hoopla', { x: x + sx * i * 1.5, y: y + i * .16, z: z + sz * i * 1.5, vx: sx * 3, vz: sz * 3, mode: 'along', dir: a.set(sx, .12, sz), size: 2.5 - i * .24, grow: 1.6, life: .28 + i * .07, color: FIRE[i % 3] });
      for (let i = 0; i < 24 * this.share(x, z); i++) this.add(burst, i % 3 ? 'sliver' : 'poof', { x: x - sx, y: y - .4, z: z - sz, vx: -sx * (4 + random() * 9) + spread(5), vy: random() * 5, vz: -sz * (4 + random() * 9) + spread(5), gravity: i % 3 ? 10 : 0, drag: i % 3 ? 0 : 3, mode: i % 3 ? 'along' : 'spin', size: i % 3 ? .4 : .5, sz: i % 3 ? 2 : 1, grow: 1.7, life: .5, yaw: i, color: i % 3 ? pick(FIRE) : 0xf4efe6 });
      if (!mine) words.show('SATAAK!', x, y + 1.9, z, .8 + .4 * hard, e.vx * .35, e.vz * .35);
    } else if (e.kind === 'crash') this.crash(e.x, e.y, e.z, e.thrown === scene.me || e.target === scene.me);
  }

  private crash(x: number, y: number, z: number, close: boolean) {
    const { kit, burst } = this, { random, pick } = kit, big = close ? 2.6 : 5, share = this.share(x, z);
    for (const [size, spin, color, life] of [[big, 1.4, 0xff2d1c, .3], [big * .72, -1.8, 0xffd21c, .27], [big * .42, 2.5, 0xffffff, .2]] as const) this.add(burst, 'slam', { x, y, z, mode: 'face', size, grow: 1.25, spin, life, color });
    this.add(burst, 'hoopla', { x, y: y - .5, z, mode: 'along', dir: UP, size: 2, grow: 5.5, life: .45, color: 0xffffff });
    this.add(burst, 'hoopla', { x, y, z, mode: 'face', size: 1.4, grow: 4.5, life: .34, color: 0xff8a14 });
    const n = 30 * share;
    for (let i = 0; i < n; i++) {
      const w = i / n * 6.283, out = 5 + random() * 9;
      this.add(burst, 'sliver', { x, y, z, vx: Math.cos(w) * out, vy: 1 + random() * 8, vz: Math.sin(w) * out, gravity: 13, mode: 'along', size: .45, sz: 2.2, life: .55, color: pick(FIRE) });
      if (i % 2) this.add(burst, 'medal', { x, y: y + .4, z, vx: Math.cos(w) * out * .7, vy: 4 + random() * 5, vz: Math.sin(w) * out * .7, gravity: 14, mode: 'spin', spin: 11, yaw: w, size: .34, life: .85, color: pick(STARS) });
      else if (i % 4) this.add(burst, 'bits', { x, y, z, vx: Math.cos(w) * out * .6, vy: 4 + random() * 5, vz: Math.sin(w) * out * .6, gravity: 17, mode: 'spin', spin: 12, yaw: w, size: .24, life: .9, color: pick([0x59657a, 0xffd21c, 0x2a303c]) });
      if (i % 3 === 0) this.add(burst, 'poof', { x, y: y - .3, z, vx: Math.cos(w) * 6, vy: 1.4, vz: Math.sin(w) * 6, drag: 3, size: .7, grow: 1.9, life: .65, yaw: w, color: 0xf4efe6 });
    }
    this.words.show('DHADAAM!', x, y + 1.6, z, 1.35);
  }

  /** What is on screen now, for tests. */
  get stats() { return { links: this.links.filter((l) => l.id >= 0 && !l.leaving).length, loose: this.links.filter((l) => l.leaving).length, comets: this.comets.filter((c) => c.id >= 0).length, arrow: this.arrow.visible }; }

  clear() {
    for (const l of this.links) { l.hide(); l.swoosh.clear(); this.kit.wipe(l); }
    for (const c of this.comets) { c.id = -1; for (const r of c.tails) r.clear(); this.kit.wipe(c); }
    this.arrow.hide();
    this.kit.wipe(this.burst);
  }
}
