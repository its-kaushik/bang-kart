import { BackSide, Color, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Object3D } from 'three';
import { clamp } from '../../shared/math';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { layFlat } from '../geometry';
import { thinned } from '../kartRig';
import { Ribbon, type Swoosh } from './ribbon';
import { chappal, chappalRim, goldChappal } from './shapes';
import { catchable, GOLD, type ChappalView, type MemeNews } from './view';
import type { Word, Words } from './words';

/** Particles are placed in world heights, so their own ground is put far below everything. */
const DEEP = -60;
const UP = new Vector3(0, 1, 0);
/** One for each of eight karts. */
const MOST = 8;

/** How each level looks. The rules alone decide its size, speed and damage. */
const LEVELS: readonly { edge: number; core: number; width: number; hang: number; rim: number | null; streaks: number; motes: number }[] = [
  { edge: 0x9fdcf5, core: 0xffffff, width: .26, hang: .2, rim: null, streaks: 0, motes: 0 },
  { edge: 0x5fd0f5, core: 0xffffff, width: .42, hang: .27, rim: null, streaks: 8, motes: 0 },
  { edge: 0x22b8ff, core: 0xffffff, width: .44, hang: .3, rim: 0xbdf3ff, streaks: 26, motes: 0 },
  { edge: 0x16e0ff, core: 0xeaffff, width: .52, hang: .34, rim: 0x35f0ff, streaks: 26, motes: 26 },
  { edge: 0x9a3dff, core: 0xf3d9ff, width: .68, hang: .42, rim: 0xb45cff, streaks: 34, motes: 34 },
  { edge: 0xffae00, core: 0xfff6b8, width: .86, hang: .5, rim: 0xffd21c, streaks: 34, motes: 50 },
];
/** On the way home the stroke turns warm and breaks into chevrons. Off a bat it is red and white, whoever threw it. */
const HOME = { edge: 0xff5a7a, core: 0xfff0d8 }, BATTED = { edge: 0xff3322, core: 0xffffff };

/** Turns a second, in radians, for each way of flying. */
const SPIN = { out: 21, back: -25, batted: 31 } as const;
/** Seconds before the catch at which the ring appears. */
export const RING_LEAD = .9;
/** How long the change to gold takes. */
const GILD = .95;

export interface MemeKart { x: number; y: number; z: number; yaw: number; vx: number; vz: number }
export interface MemeScene {
  /** Where a kart is drawn now, or null when it is not on the track. */
  kart(id: number): MemeKart | null;
  /** Slope of the ground, rising towards +x. */
  slope(x: number, y: number, z: number): number;
  me: number;
}

class Crowd implements Owner { readonly floor = DEEP }
class Flyer extends Crowd {
  readonly root = new Group();
  readonly rim: Mesh<typeof rimShape, MeshBasicMaterial>;
  spin = 0;
  id = -1;
  level = 0;
  leg: ChappalView['leg'] = 'out';
  size = 1;
  due = new Map<string, number>();
  constructor(readonly plain: Mesh, readonly gold: Mesh, readonly trails: Ribbon[]) {
    super();
    this.rim = new Mesh(rimShape, new MeshBasicMaterial({ side: BackSide, toneMapped: false }));
    this.root.add(plain, gold, this.rim);
    this.root.visible = false;
  }
  look(level: number, rim: number | null) {
    this.plain.visible = level < GOLD;
    this.gold.visible = level >= GOLD;
    this.rim.visible = rim !== null;
    if (rim !== null) this.rim.material.color.setHex(rim);
  }
}
const rimShape = chappalRim();
/** One that has done its work and only falls over now. */
class Flop extends Flyer { vx = 0; vy = 0; vz = 0; age = 9; ground = 0 }
class Gilding extends Crowd { fighter = -1; age = 9; flashed = false }
class Dizzy extends Crowd { fighter = -1; age = 9 }

const n = new Vector3(), a = new Vector3(), tip = new Vector3(), q = new Quaternion(), turn = new Quaternion(), m4 = new Matrix4(), size3 = new Vector3(), tint = new Color();

/** Everything seen of the Legendary Chappal outside the HUD. Reads the rules' state and never adds to it. */
export class ChappalFx {
  private flyers: Flyer[];
  private flops: Flop[];
  private gildings = [new Gilding(), new Gilding()];
  private gilds: Flyer;
  private dizzies = Array.from({ length: 4 }, () => new Dizzy());
  private burst = new Crowd();
  private ring: Mesh<PlaneGeometry, ShaderMaterial>;
  private nextFlop = 0;
  private lastWord = -9;
  private clock = 0;

  constructor(private parent: Object3D, private kit: FlairKit, private words: Words | null = null) {
    for (const id of ['wham', 'fleck', 'ripple', 'glint', 'zap', 'fume'] as PoolId[]) kit.pool(id);
    const parts = () => [kit.prop(chappal()), kit.prop(goldChappal())] as const;
    this.flyers = Array.from({ length: MOST }, () => new Flyer(...parts(), [new Ribbon(parent), new Ribbon(parent)]));
    this.flops = Array.from({ length: 4 }, () => new Flop(...parts(), []));
    this.gilds = new Flyer(...parts(), []);
    for (const f of [...this.flyers, ...this.flops, this.gilds]) parent.add(f.root);
    this.ring = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7,
      uniforms: { lead: { value: 1 }, open: { value: 0 }, gold: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float lead; uniform float open; uniform float gold;
        void main() {
          float r = length(p), home = .5, line = home + .46 * lead;
          vec3 ink = vec3(.007, .009, .027), ready = vec3(.045, .87, .43), wait = vec3(1., .96, .84), hot = gold > .5 ? vec3(1., .6, .01) : vec3(1., .12, .2);
          float a = 0.; vec3 c = ink;
          // The target: a pale band that fills with green the moment a press would catch.
          float band = abs(r - home);
          if (band < .06) { a = 1.; c = band < .036 ? (open > .5 ? ready : wait) : ink; }
          if (open > .5 && r < home - .06) { a = .34; c = ready; }
          // What closes in on it, in four arcs.
          float arc = abs(fract(atan(p.y, p.x) / 1.5707963 + lead * .7) - .5);
          float mark = abs(r - line);
          if (open < .5 && mark < .05 && arc < .37) { a = 1.; c = mark < .028 && arc < .345 ? hot : ink; }
          if (a < .01) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.ring.scale.setScalar(3.1);
    this.ring.visible = false;
    parent.add(this.ring);
  }

  private add(o: Owner, pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(o, { ...m, y: (m.y ?? 0) - DEEP }); }
  private share(x: number, z: number, mine: boolean) { return (mine ? 1 : .75 * thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }
  private each(f: Flyer, key: string, rate: number, dt: number, make: () => void) {
    const due = (f.due.get(key) ?? this.kit.random()) + rate * dt, whole = Math.floor(due);
    f.due.set(key, due - whole);
    for (let i = 0; i < whole; i++) make();
  }

  /** Call once per drawn frame, before `kit.update`. `back` is how far behind the last tick the picture is, in seconds. */
  update(dt: number, views: readonly ChappalView[], back: number, scene: MemeScene) {
    this.clock += dt;
    const { kit } = this;
    for (const f of this.flyers) if (f.id >= 0 && !views.some((v) => v.id === f.id)) { f.id = -1; f.root.visible = false; }
    for (const v of views) {
      let f = this.flyers.find((o) => o.id === v.id);
      if (!f) {
        f = this.flyers.find((o) => o.id < 0);
        if (!f) continue;
        f.id = v.id;
        f.spin = v.id;
        for (const t of f.trails) t.clear();
      }
      this.fly(f, v, back, dt, scene.me);
    }
    // Strokes fade out by themselves once their chappal is gone.
    for (const f of this.flyers) if (f.id < 0) for (const t of f.trails) if (t.mesh.visible) t.update(dt, kit.eye, this.stroke(f, false));
    this.catchRing(views, scene);
    for (const f of this.flops) this.tumble(f, dt);
    this.gild(dt, scene);
    for (const d of this.dizzies) this.stars(d, dt, scene);
    this.words?.update(dt, kit.calm);
  }

  private stroke({ level, leg, size }: Flyer, tipped: boolean): Swoosh {
    const l = LEVELS[clamp(level, 0, GOLD)], { edge, core } = leg === 'batted' ? BATTED : leg === 'back' && level < 4 ? HOME : l;
    return { edge, core, width: l.width * size * (tipped ? .45 : 1) * (leg === 'back' ? 1.15 : 1), hang: l.hang * (leg === 'out' ? 1 : 1.25), dash: leg === 'back' };
  }

  /** Flat towards whoever is looking, so that strap and outline can always be made out, and spinning like a thrown plate. */
  private poseSpin(f: Flyer, x: number, y: number, z: number, flat: number) {
    const { eye } = this.kit;
    n.set(eye.x - x, eye.y - y, eye.z - z).normalize().multiplyScalar(flat).addScaledVector(UP, 1 - flat).normalize();
    q.setFromUnitVectors(UP, n).multiply(turn.setFromAxisAngle(UP, f.spin));
  }

  private fly(f: Flyer, v: ChappalView, back: number, dt: number, me: number) {
    const { kit } = this, { random, spread } = kit;
    const level = clamp(v.level, 0, GOLD), look = LEVELS[level], x = v.x - v.vx * back, y = v.y - v.vy * back, z = v.z - v.vz * back;
    Object.assign(f, { level, leg: v.leg, size: v.size });
    f.spin += SPIN[v.leg] * dt * (1 + level * .06);
    this.poseSpin(f, x, y, z, .55);
    // Off a bat it goes end over end, which no throw does.
    if (v.leg === 'batted') q.multiply(turn.setFromAxisAngle(a.set(1, 0, 0), f.spin));
    f.root.position.set(x, y, z);
    f.root.quaternion.copy(q);
    f.root.scale.setScalar(v.size);
    f.root.visible = true;
    f.look(level, v.leg === 'batted' ? BATTED.edge : look.rim);

    // Toe and heel each draw a stroke from level 2, so the path winds. Before that there is one from the middle.
    const two = level >= 2 || v.leg === 'batted', swoosh = this.stroke(f, two);
    f.trails.forEach((t, i) => {
      if (!two && i) return t.update(dt, kit.eye, swoosh);
      tip.set(0, 0, two ? (i ? -.3 : .3) * v.size : 0).applyQuaternion(q);
      t.update(dt, kit.eye, swoosh, x + tip.x, y + tip.y, z + tip.z);
    });

    const share = this.share(x, z, v.thrower === me), near = .3 * v.size;
    if (look.streaks) this.each(f, 'streak', look.streaks * share, dt, () => this.add(f, 'fleck', {
      x: x + spread(.5) * v.size, y: y + spread(.4), z: z + spread(.5) * v.size, vx: v.vx * .3, vy: v.vy * .3, vz: v.vz * .3, mode: 'along', size: .1 + .02 * level, sz: 8 + level, life: .16 + random() * .1, color: random() < .5 ? 0xffffff : swoosh.edge,
    }));
    if (level === 3) this.each(f, 'mote', look.motes * share, dt, () => this.add(f, 'fleck', {
      x: x + spread(near), y: y + spread(near), z: z + spread(near), vx: spread(2), vy: spread(2) + 1, vz: spread(2), size: .13 + random() * .1, sz: 1, spin: 6, life: .3 + random() * .2, color: random() < .5 ? 0x35f0ff : 0xffffff,
    }));
    if (level === 4) this.each(f, 'arc', look.motes * share, dt, () => this.arc(f, x, y, z, v));
    if (level >= GOLD) {
      this.each(f, 'glint', look.motes * share, dt, () => this.add(f, 'glint', {
        x: x + spread(.55) * v.size, y: y + spread(.5), z: z + spread(.55) * v.size, vx: v.vx * .12 + spread(1.4), vy: spread(1.2) + .4, vz: v.vz * .12 + spread(1.4), mode: 'face', size: .2 + random() * .26, spin: spread(4), life: .4 + random() * .4, color: random() < .6 ? 0xffd21c : 0xffffff,
      }));
      this.each(f, 'aura', 7 * share, dt, () => this.add(f, 'ripple', { x, y, z, vx: v.vx * .8, vy: v.vy * .8, vz: v.vz * .8, mode: 'face', size: .9 * v.size, grow: 1.9, life: .24, color: 0xffd21c }));
    }
  }

  /** A short crooked spark that jumps from the rubber into the air. */
  private arc(f: Flyer, x: number, y: number, z: number, v: ChappalView) {
    const { spread, random } = this.kit;
    let from = tip.set(x + spread(.4) * v.size, y + spread(.3), z + spread(.5) * v.size).clone();
    for (let i = 0; i < 3; i++) {
      const to = new Vector3(spread(.34), spread(.34), spread(.34)).add(from), dir = to.clone().sub(from);
      this.add(f, 'zap', { x: from.x, y: from.y, z: from.z, vx: v.vx * .75, vy: v.vy * .75, vz: v.vz * .75, mode: 'along', dir, flat: true, size: .05, sz: dir.length(), life: .07 + random() * .05, color: random() < .5 ? 0xffffff : 0xe3b0ff });
      from = to;
    }
  }

  private catchRing(views: readonly ChappalView[], { kart, slope, me }: MemeScene) {
    const v = views.find((o) => o.thrower === me && catchable(o) && (o.open || o.arrives! <= RING_LEAD)), k = v && kart(me);
    this.ring.visible = !!k;
    if (!v || !k) return;
    this.ring.position.set(k.x, k.y + .05, k.z);
    layFlat(this.ring, k.yaw, slope(k.x, k.y, k.z));
    const u = this.ring.material.uniforms;
    u.lead.value = clamp(v.arrives! / RING_LEAD, 0, 1);
    u.open.value = Number(v.open);
    u.gold.value = Number(v.level >= GOLD - 1);
  }

  /** True when the player should see it large: it is theirs, or it happens close by. */
  private say(word: Word, x: number, y: number, z: number, size: number, k: MemeKart | null) {
    const { eye } = this.kit;
    // Sparingly: one at a time, and only for what the player can make out.
    if (this.clock - this.lastWord < .4 || Math.hypot(x - eye.x, z - eye.z) > 34) return;
    this.lastWord = this.clock;
    this.words?.show(word, x, y, z, size, k?.vx, k?.vz);
  }

  /** A comic impact: a printed star in front of whatever was hit, flat sparks and a ring. */
  private smack(x: number, y: number, z: number, size: number, colors: readonly [number, number], share: number) {
    const { kit, burst } = this, { eye, random, pick } = kit;
    a.set(eye.x - x, eye.y - y, eye.z - z).normalize();
    // Far away it is printed larger, so that a hit still reads as one.
    size *= clamp(Math.hypot(eye.x - x, eye.z - z) / 12, 1, 1.7);
    const tilt = kit.spread(1.5);
    ([[1.24, 0x14172e], [1, colors[0]], [.58, 0xffffff]] as const).forEach(([k, color], i) => {
      const out = .7 + i * .05;
      this.add(burst, 'wham', { x: x + a.x * out, y: y + a.y * out, z: z + a.z * out, mode: 'face', size: size * k, grow: 1.15, spin: tilt, life: .2, color });
    });
    const count = Math.ceil((10 + 12 * size) * share);
    for (let i = 0; i < count; i++) {
      const w = i / count * Math.PI * 2, v = (6 + 4 * size) * (.6 + random() * .6);
      this.add(burst, 'fleck', { x, y, z, vx: Math.cos(w) * v, vy: 1.5 + random() * 4, vz: Math.sin(w) * v, mode: 'along', size: .22 + .06 * size, sz: 2.2, gravity: 12, life: .24 + random() * .16, color: pick([...colors, 0xffffff]) });
    }
    this.add(burst, 'ripple', { x, y, z, mode: 'face', size: .7 * size, grow: 2.6, life: .26, color: 0xffffff });
  }

  /** Something happened. Call once for each piece of news. */
  play(e: MemeNews, scene: MemeScene) {
    const { kit, burst } = this;
    switch (e.kind) {
      case 'throw': {
        for (const g of this.gildings) if (g.fighter === e.fighter) g.age = 9;
        const k = scene.kart(e.fighter);
        if (!k) return;
        const [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)], share = this.share(k.x, k.z, e.fighter === scene.me);
        this.add(burst, 'ripple', { x: k.x + s * 1.2, y: k.y + 1.1, z: k.z + c * 1.2, vx: k.vx, vz: k.vz, mode: 'along', dir: new Vector3(s, 0, c), size: .5, grow: 3, life: .2, color: e.level >= GOLD ? 0xffd21c : 0xffffff });
        for (let i = 0; i < 6 * share; i++) this.add(burst, 'fleck', { x: k.x + s, y: k.y + 1.1 + kit.spread(.3), z: k.z + c, vx: k.vx + s * 9 + kit.spread(2.5), vy: kit.spread(1.5), vz: k.vz + c * 9 + kit.spread(2.5), mode: 'along', size: .16, sz: 5, life: .16, color: 0xffffff });
        break;
      }
      case 'slap': {
        const big = e.level >= 4, share = this.share(e.x, e.z, e.by === scene.me || e.target === scene.me);
        this.smack(e.x, e.y, e.z, 1.35 + .22 * Math.min(e.level, GOLD), e.level >= GOLD ? [0xffc21c, 0xfff0a0] : big ? [0xb45cff, 0xf0d0ff] : [0xff6a2c, 0xffe14a], share);
        this.say(big ? 'CHAPAAK!' : 'THAPP!', e.x, e.y + 1.35, e.z, big ? 1.15 : 1, scene.kart(e.target));
        break;
      }
      case 'catch': {
        const k = scene.kart(e.fighter);
        if (!k) return;
        const mine = e.fighter === scene.me, l = LEVELS[clamp(e.level, 0, GOLD)], share = this.share(k.x, k.z, mine);
        this.add(burst, 'wham', { x: k.x, y: k.y + 1.75, z: k.z, vx: k.vx, vz: k.vz, mode: 'face', size: .9, grow: 1.3, life: .16, color: 0xffffff });
        this.add(burst, 'ripple', { x: k.x, y: k.y + .15, z: k.z, vx: k.vx, vz: k.vz, mode: 'along', dir: UP, size: 1.6, grow: 2.1, life: .3, color: e.level >= GOLD ? 0xffd21c : 0x3df0b0 });
        for (let i = 0; i < 12 * share; i++) {
          const w = i / 12 * Math.PI * 2;
          this.add(burst, 'glint', { x: k.x + Math.cos(w) * .7, y: k.y + 1.2, z: k.z + Math.sin(w) * .7, vx: k.vx + Math.cos(w) * 3, vy: 2 + kit.random() * 2, vz: k.vz + Math.sin(w) * 3, mode: 'face', size: .24, gravity: 6, life: .4, color: i % 2 ? 0xffffff : l.edge });
        }
        if (e.level >= GOLD) Object.assign(this.gildings.find((g) => g.age > GILD) ?? this.gildings[0], { fighter: e.fighter, age: 0, flashed: false });
        break;
      }
      case 'miss': {
        this.smack(e.x, e.y + .3, e.z, 1.3, [0x4fb8ff, 0xffe14a], this.share(e.x, e.z, e.fighter === scene.me));
        this.say('BONK!', e.x, e.y + 1.6, e.z, 1, scene.kart(e.fighter));
        this.flop(e.x, e.y + .7, e.z, e.level, scene.kart(e.fighter), 1);
        Object.assign(this.dizzies.find((d) => d.age > 5) ?? this.dizzies[0], { fighter: e.fighter, age: 0 });
        break;
      }
      case 'lost':
        for (let i = 0; i < 5; i++) this.add(burst, 'fume', { x: e.x + kit.spread(.3), y: e.y + kit.spread(.2), z: e.z + kit.spread(.3), vx: kit.spread(1.2), vy: .6, vz: kit.spread(1.2), size: .22, grow: 1.8, life: .4, yaw: i, color: 0xf2eee6 });
        if (e.spent && e.level >= GOLD) {
          // Gold does not fall in the dirt. It goes out in a shower.
          for (let i = 0; i < 14; i++) { const w = i / 14 * 6.283; this.add(burst, 'glint', { x: e.x, y: e.y, z: e.z, vx: Math.cos(w) * 5, vy: 3 + kit.spread(2), vz: Math.sin(w) * 5, mode: 'face', size: .32, gravity: 9, spin: kit.spread(5), life: .6, color: i % 3 ? 0xffd21c : 0xffffff }); }
        } else this.flop(e.x, e.y, e.z, e.level, null, .6);
        break;
      case 'batted': {
        const gold = e.level >= GOLD, mine = e.by === scene.me, long = Math.hypot(e.dx, e.dz) || 1, [dx, dz] = [e.dx / long, e.dz / long];
        this.smack(e.x, e.y, e.z, gold ? 2.5 : 1.9, gold ? [0xffc21c, 0xffffff] : [0xff3322, 0xffe14a], this.share(e.x, e.z, mine));
        // Two rings stood across the new way out, and a fan of strokes along it.
        for (const [s, life] of [[.6, .22], [1, .3]]) this.add(burst, 'ripple', { x: e.x + dx * s, y: e.y, z: e.z + dz * s, vx: dx * 9, vz: dz * 9, mode: 'along', dir: new Vector3(dx, 0, dz), size: s, grow: 2.4, life, color: s > .8 ? 0xffe14a : 0xffffff });
        for (let i = 0; i < 14; i++) {
          const w = kit.spread(.55), v = 16 + kit.random() * 12, [s, c] = [Math.sin(w), Math.cos(w)];
          this.add(burst, 'fleck', { x: e.x, y: e.y + kit.spread(.3), z: e.z, vx: (dx * c - dz * s) * v, vy: kit.spread(2), vz: (dz * c + dx * s) * v, mode: 'along', size: .22, sz: 5.5, drag: 3, life: .26, color: i % 3 ? 0xffffff : 0xff5a3c });
        }
        break;
      }
    }
  }

  /** Lets a spent chappal bounce off and fall over. */
  private flop(x: number, y: number, z: number, level: number, k: MemeKart | null, kick: number) {
    const f = this.flops[this.nextFlop], { spread } = this.kit;
    this.nextFlop = (this.nextFlop + 1) % this.flops.length;
    Object.assign(f, { vx: (k?.vx ?? 0) * .8 + spread(1.6), vy: 4 + 2.4 * kick, vz: (k?.vz ?? 0) * .8 + spread(1.6), age: 0, spin: spread(3), ground: (k?.y ?? y - 1.2) + .1, level });
    f.root.position.set(x, y, z);
    f.root.scale.setScalar(.9);
    f.look(level, null);
    f.root.visible = true;
  }

  private tumble(f: Flop, dt: number) {
    if (!f.root.visible) return;
    f.age += dt;
    if (f.age > 1.1) { f.root.visible = false; return; }
    const p = f.root.position;
    f.vy -= 17 * dt;
    p.set(p.x + f.vx * dt, p.y + f.vy * dt, p.z + f.vz * dt);
    if (p.y < f.ground) { p.y = f.ground; f.vy = Math.abs(f.vy) * .45; f.vx *= .6; f.vz *= .6; }
    f.spin += dt * 11 * (f.age < .7 ? 1 : .3);
    f.root.rotation.set(f.spin, f.spin * .4, .4);
    f.root.scale.setScalar(.9 * clamp((1.1 - f.age) / .3, .01, 1));
  }

  /** Blue rubber rises off the kart, whirls, bursts and comes back down as gold. */
  private gild(dt: number, scene: MemeScene) {
    let shown = false;
    for (const g of this.gildings) {
      if (g.age > GILD) continue;
      g.age += dt;
      const k = scene.kart(g.fighter), t = g.age / GILD;
      if (!k || t >= 1) { g.age = 9; continue; }
      const up = Math.sin(Math.min(1, t * 1.15) * Math.PI), y = k.y + 1.5 + 1.25 * up, turned = t >= .46, { kit } = this;
      const { random, spread } = kit;
      if (!shown) {
        const f = this.gilds;
        shown = true;
        f.spin = 26 * t * t + 5 * t;
        this.poseSpin(f, k.x, y, k.z, .8);
        f.root.position.set(k.x, y, k.z);
        f.root.quaternion.copy(q);
        // Swells before it bursts, then lands on the rack.
        f.root.scale.setScalar(turned ? 1.75 - 1.05 * clamp((t - .6) / .4, 0, 1) : .7 + 1.0 * (t / .46) ** 2);
        f.look(turned ? GOLD : 0, turned ? 0xfff3b0 : t > .2 ? 0xffd21c : null);
      }
      if (!kit.calm || random() < .3) for (let i = 0; i < 2; i++) {
        const w = random() * 6.28, r = turned ? .3 : 1.7;
        this.add(g, 'glint', { x: k.x + Math.cos(w) * r, y: y + spread(.6), z: k.z + Math.sin(w) * r, vx: k.vx + Math.cos(w) * (turned ? 4 : -4.5), vy: spread(1), vz: k.vz + Math.sin(w) * (turned ? 4 : -4.5), mode: 'face', size: .16 + random() * .2, spin: spread(5), life: .36, color: random() < .7 ? 0xffd21c : 0xffffff });
      }
      if (turned && !g.flashed) {
        g.flashed = true;
        for (const [s, color] of [[3.1, 0xff8a14], [2.6, 0xffd21c], [1.7, 0xffffff]]) this.add(g, 'wham', { x: k.x, y, z: k.z, vx: k.vx, vz: k.vz, mode: 'face', size: s, grow: 1.2, spin: .8, life: .22, color });
        for (const [s, d] of [[1.4, 0], [2.2, 1]]) this.add(g, 'ripple', { x: k.x, y: k.y + .2 + d * .9, z: k.z, vx: k.vx, vz: k.vz, mode: 'along', dir: UP, size: s, grow: 3.2, life: .42, color: d ? 0xffffff : 0xffd21c });
        for (let i = 0; i < 22; i++) { const w = i / 22 * 6.28; this.add(g, 'fleck', { x: k.x, y, z: k.z, vx: k.vx + Math.cos(w) * 9, vy: spread(4) + 2, vz: k.vz + Math.sin(w) * 9, mode: 'along', size: .3, sz: 3, gravity: 9, life: .42, color: i % 2 ? 0xffd21c : 0xfff6b8 }); }
      }
    }
    this.gilds.root.visible = shown;
  }

  /** Stars go round the head of whoever was caught by their own slipper. */
  private stars(d: Dizzy, dt: number, scene: MemeScene) {
    if (d.age > 1.5) return;
    d.age += dt;
    const k = scene.kart(d.fighter);
    if (!k || d.age > 1.5) { d.age = 9; return; }
    const size = .3 * Math.min(1, d.age * 7, (1.5 - d.age) * 4), { eye } = this.kit;
    for (let i = 0; i < 5; i++) {
      const w = i / 5 * 6.283 + d.age * 5.5, x = k.x + Math.cos(w) * .62, z = k.z + Math.sin(w) * .62, y = k.y + 2.02 + Math.sin(w * 2) * .06;
      q.setFromAxisAngle(UP, Math.atan2(eye.x - x, eye.z - z)).multiply(turn.setFromAxisAngle(a.set(0, 0, 1), d.age * 4 + i));
      m4.compose(tip.set(x, y - DEEP, z), q, size3.setScalar(size));
      this.kit.pool('glint').draw(d, m4, tint.setHex(i % 2 ? 0xffffff : 0xffe14a));
    }
  }

  /** Whether the change to gold is still playing on a kart, so that the one on its rack can wait. */
  gilding(fighter: number) { return this.gildings.some((g) => g.fighter === fighter && g.age < GILD); }

  /** Takes a kart's own effects away at once, for a respawn or when it leaves. */
  drop(fighter: number) {
    for (const o of [...this.gildings, ...this.dizzies]) if (o.fighter === fighter) { o.age = 9; this.kit.wipe(o); }
  }

  clear() {
    for (const f of [...this.flyers, ...this.flops, this.gilds]) { f.id = -1; f.root.visible = false; this.kit.wipe(f); for (const t of f.trails) t.clear(); }
    for (const o of [...this.gildings, ...this.dizzies]) { o.age = 9; this.kit.wipe(o); }
    this.kit.wipe(this.burst);
    this.ring.visible = false;
    this.words?.clear();
    this.lastWord = -9;
  }

  dispose() {
    this.clear();
    for (const f of [...this.flyers, ...this.flops, this.gilds]) { this.parent.remove(f.root); for (const t of f.trails) this.parent.remove(t.mesh); }
    this.parent.remove(this.ring);
  }
}
