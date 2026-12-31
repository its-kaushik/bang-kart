import { Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Object3D } from 'three';
import { exitsOf } from '../flair/catalog';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { thinned } from '../kartRig';
import { Ribbon, type Swoosh } from '../meme/ribbon';
import type { Words } from '../meme/words';
import { DashWatch, type AimView, type CloakView, type StealthNews, type StealthScene } from './view';
import { RULES } from './link';

const POOLS: PoolId[] = ['dart', 'jest', 'sheen', 'gleam', 'mist'];
const TEAL = 0x35e6ff, WHITE = 0xffffff, RED = 0xff2436, INK = 0x14172e, STEEL = [0xffffff, 0x9fe6ff, 0x2f9dff], MIST = [0x5a5f8f, 0x7f86b8, 0x43476f];
/** Everyone's is the same, so that it says that somebody dashed and not who. */
const STREAK: Swoosh = { edge: RED, core: WHITE, width: .95, hang: .34, dash: false }, OWN: Swoosh = { ...STREAK, width: .5 };
const UP = new Vector3(0, 1, 0), FORWARD = new Vector3(0, 0, 1);
const d = new Vector3(), a = new Vector3(), side = new Vector3(), q = new Quaternion();

class Burst implements Owner { readonly floor = 0 }
interface Run { ribbon: Ribbon; use: number; fighter: number; idle: number }

/** Everything of Mr. India in the world, apart from the cloth itself: vanishing, the private guide, the dash and the four ways it can end. */
export class StealthFx {
  private burst = new Burst();
  private runs: Run[];
  private watch = new DashWatch();
  private stalls = new Map<number, { left: number; due: number }>();
  private lane: Mesh<PlaneGeometry, ShaderMaterial>;
  private lock: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(parent: Object3D, private kit: FlairKit, private words: Words) {
    for (const id of POOLS) kit.pool(id);
    this.runs = Array.from({ length: 8 }, () => ({ ribbon: new Ribbon(parent), use: 0, fighter: -1, idle: 9 }));
    this.lane = new Mesh(new PlaneGeometry(2, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), new ShaderMaterial({
      transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      uniforms: { span: { value: 12 }, time: { value: 0 }, hot: { value: 0 }, walled: { value: 0 } },
      vertexShader: 'varying vec2 p; uniform float span; void main(){ p = vec2(position.x, position.z * span); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float span; uniform float time; uniform float hot; uniform float walled;
        void main() {
          float across = abs(p.x), left = span - p.y;
          // Narrows to a blade at the far end. The road between the edges stays clear.
          float wide = mix(.92, .5, clamp(p.y / 12., 0., 1.));
          if (across > wide || p.y < 1.3) discard;
          float rail = step(wide - .13, across), line = step(wide - .09, across) * step(across, wide - .04);
          float chevron = step(.78, fract((p.y - time * 9. + across * 1.1) / 2.4)) * step(across, wide - .22);
          float cap = step(left, .16);
          vec3 c = hot > .5 ? vec3(1., .1, .14) : walled > .5 ? vec3(1., .62, .1) : vec3(.12, .82, 1.);
          float a = max(max(rail * .55, chevron * (.34 + .3 * hot)), cap * .95);
          if (line > .5) { c = vec3(1.); a = .9; }
          a *= smoothstep(1.3, 2.6, p.y);
          if (a < .02) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.lock = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, uniforms: { time: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = uv * 2. - 1.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); gl_Position = projectionMatrix * (c + vec4(position.xy * 1.45, 0., 0.)); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float time;
        void main() {
          // Four corners that breathe in on whoever stands in the lane.
          vec2 q = abs(p) * (1. + .1 * sin(time * 9.));
          float far = max(q.x, q.y), near = min(q.x, q.y);
          if (far > .96 || far < .74 || near < .46) discard;
          bool ink = far > .92 || far < .78 || near < .51;
          gl_FragColor = vec4(ink ? vec3(.007, .009, .027) : vec3(1., .1, .14), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    for (const m of [this.lane, this.lock]) { m.visible = false; m.frustumCulled = false; parent.add(m); }
    this.lane.renderOrder = 2;
    this.lock.renderOrder = 8;
  }

  private add(pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(this.burst, m); }
  private share(x: number, z: number, mine: boolean) { return (mine ? 1 : .8 * thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }

  play(e: StealthNews, scene: StealthScene) {
    const mine = e.fighter === scene.me, k = scene.last(e.fighter);
    const share = this.share(e.x, e.z, mine), vx = k?.vx ?? 0, vz = k?.vz ?? 0;
    switch (e.kind) {
      case 'vanish': this.swirl(e.x, e.y, e.z, share, mine, vx, vz, false); break;
      case 'fade': this.swirl(e.x, e.y, e.z, share, mine, vx, vz, true); break;
      case 'lock': this.warn(e, share, mine); break;
      case 'strike': this.strike(e, scene, share); break;
      case 'stopped': this.rebound(e, scene, share); break;
      case 'fooled': break;
      case 'miss': this.miss(e, share, mine, vx, vz); break;
    }
  }

  /** A twist of air closes over the kart, or opens. It stays where that was, and does not follow whoever is inside. */
  private swirl(x: number, y: number, z: number, share: number, mine: boolean, vx: number, vz: number, back: boolean) {
    const { random, spread, pick } = this.kit, drift = mine ? .7 : .15;
    for (const [size, grow, life, color] of back ? [[.6, 3.4, .26, WHITE], [.5, 2.6, .34, TEAL]] : [[1.9, .3, .3, TEAL], [2.4, .45, .38, WHITE]]) this.add('sheen', { x, y: y + .1, z, vx: vx * drift, vz: vz * drift, vy: back ? 0 : 2.4, mode: 'along', dir: UP, size, grow, life, color });
    const n = Math.ceil(16 * share);
    for (let i = 0; i < n; i++) {
      const w = i / n * Math.PI * 2, r = 1.15;
      this.add('dart', { x: x + Math.sin(w) * r, y: y + .2 + random() * .7, z: z + Math.cos(w) * r, vx: vx * drift + Math.cos(w) * 4.5, vy: 2 + random() * 2.5, vz: vz * drift - Math.sin(w) * 4.5, mode: 'along', size: .2 + random() * .1, sz: 3, life: .26 + random() * .16, color: i % 3 ? TEAL : WHITE });
    }
    for (let i = 0; i < 6 * share; i++) this.add('mist', { x: x + spread(.7), y: y + .25, z: z + spread(.7), vx: vx * drift + spread(1.4), vy: .8 + random(), vz: vz * drift + spread(1.4), size: .24 + random() * .12, grow: 1.9, yaw: random() * 6, spin: spread(2), life: .34 + random() * .2, color: pick(MIST) });
  }

  /** Two eyes light up where nothing was, and a thin line shoots out the way it will go. */
  private warn({ x, y, z, dx, dy, dz }: Extract<StealthNews, { kind: 'lock' }>, share: number, mine: boolean) {
    const flat = Math.hypot(dx, dz) || 1, rx = -dz / flat, rz = dx / flat, life = RULES.warning + .06, dir = d.set(dx, dy, dz).clone();
    if (!mine) for (const s of [-1, 1]) for (const [size, color] of [[.62, INK], [.46, RED], [.2, WHITE]]) this.add('gleam', { x: x + dx * .9 + rx * s * .32, y: y + 1.15 + dy * .9, z: z + dz * .9 + rz * s * .32, mode: 'face', size, sx: 1.7, sy: .7, life, flat: true, color });
    const n = Math.ceil(14 * Math.max(.5, share));
    for (let i = 0; i < n; i++) {
      const along = 1 + i / n * (RULES.reach - 1);
      this.add('dart', { x: x + dx * along, y: y + .55 + dy * along, z: z + dz * along, vx: dx * 5, vy: dy * 5, vz: dz * 5, mode: 'along', dir, size: .16, sz: 6, life: RULES.warning + .12 * i / n, color: i % 2 ? RED : WHITE });
    }
    this.add('sheen', { x, y: y + .6, z, mode: 'along', dir, size: 1.6, grow: .25, life: RULES.warning, color: RED });
  }

  /** It is moving. `kart` is where it is drawn. */
  private go(c: CloakView, scene: StealthScene) {
    const k = scene.last(c.fighter), dash = c.dash!;
    if (!k) return;
    const share = this.share(k.x, k.z, c.fighter === scene.me), dir = d.set(dash.dx, dash.dy, dash.dz).clone(), { random, spread } = this.kit;
    this.add('sheen', { x: k.x, y: k.y + .7, z: k.z, mode: 'along', dir, size: .7, grow: 3.4, life: .26, color: WHITE });
    this.add('sheen', { x: k.x - dash.dx, y: k.y + .7, z: k.z - dash.dz, mode: 'along', dir, size: .5, grow: 4, life: .34, color: RED });
    for (let i = 0; i < 12 * share; i++) this.add('mist', { x: k.x + spread(.6), y: k.y + .2 + random() * .4, z: k.z + spread(.6), vx: -dash.dx * (3 + random() * 5) + spread(2), vy: .5 + random(), vz: -dash.dz * (3 + random() * 5) + spread(2), size: .22 + random() * .14, grow: 1.9, drag: 2, yaw: random() * 6, life: .3 + random() * .2, color: 0xe8e4f4 });
  }

  /** Two crossed cuts through the victim, and the air torn open behind them. */
  private strike(e: Extract<StealthNews, { kind: 'strike' }>, scene: StealthScene, share: number) {
    const { kit } = this, { random, spread, pick, eye } = kit, v = scene.last(e.target) ?? e, me = e.fighter === scene.me, x = (e.x + v.x) / 2, y = e.y + 1, z = (e.z + v.z) / 2;
    a.set(eye.x - x, eye.y - y, eye.z - z).normalize();
    const size = me ? 2.1 : 2.5;
    ([[1.22, INK, .5], [1, RED, .6], [.58, WHITE, .7]] as const).forEach(([k, color, out]) => this.add('jest', { x: x + a.x * out, y: y + a.y * out, z: z + a.z * out, mode: 'face', size: size * k, grow: 1.15, spin: .4, life: .2, color }));
    // Faced to whoever watches, so a cut is always a cut and never an edge.
    side.set(a.z, 0, -a.x).normalize();
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const t = (i / 8 - .5) * 2, long = 2.7;
      d.copy(side).multiplyScalar(s).addScaledVector(UP, .75).normalize();
      this.add('dart', { x: x + d.x * t * long + a.x, y: y + d.y * t * long + a.y, z: z + d.z * t * long + a.z, vx: d.x * 6, vy: d.y * 6, vz: d.z * 6, mode: 'along', dir: d.clone(), size: .3 * (1 - Math.abs(t) * .7), sz: 5, life: .16 + (s > 0 ? .1 : 0) + i * .008, color: i % 2 ? WHITE : RED });
    }
    for (const [k, life, color] of [[1, .4, WHITE], [.7, .5, RED]]) this.add('sheen', { x, y: e.y + .1, z, mode: 'along', dir: UP, size: 1.4 * k, grow: 4.2, life, color });
    for (let i = 0; i < 26 * Math.max(.4, share); i++) { const w = random() * 6.283, s = 6 + random() * 9; this.add('dart', { x, y, z, vx: Math.cos(w) * s, vy: 1 + random() * 6, vz: Math.sin(w) * s, mode: 'along', size: .24 + random() * .12, sz: 3, gravity: 13, life: .3 + random() * .3, color: pick([WHITE, RED, 0xffc21c]) }); }
    for (let i = 0; i < 8 * share; i++) this.add('mist', { x: x + spread(.6), y: e.y + .4, z: z + spread(.6), vx: spread(4), vy: 1.4 + random() * 2, vz: spread(4), size: .4, grow: 2, drag: 2, yaw: random() * 6, life: .5, color: pick(MIST) });
    // Whoever dashed has a card that says how it went, in the same place.
    if (!me) this.words.show('KHALLAS!', x, e.y + 4.1, z, .8);
  }

  /** Steel on steel: sparks come straight back at whoever dashed. */
  private rebound(e: Extract<StealthNews, { kind: 'stopped' }>, scene: StealthScene, share: number) {
    const { random, spread, pick, eye } = this.kit, v = scene.last(e.target) ?? { x: e.x, y: e.y, z: e.z + 1 }, far = Math.hypot(v.x - e.x, v.z - e.z) || 1, nx = (e.x - v.x) / far, nz = (e.z - v.z) / far, y = e.y + .9, x = e.x - nx * .6, z = e.z - nz * .6;
    const absorbed = e.by === 'absorb', colors = absorbed ? [0xffd9f2, 0xff9ad2, 0xa3134f] : STEEL;
    a.set(eye.x - x, eye.y - y, eye.z - z).normalize();
    ([[1.2, INK], [1, colors[2]], [.6, WHITE]] as const).forEach(([k, color], i) => this.add('jest', { x: x + a.x * (.5 + i * .06), y: y + a.y * (.5 + i * .06), z: z + a.z * (.5 + i * .06), mode: 'face', size: 1.7 * k, grow: absorbed ? .5 : 1.2, spin: .5, life: .2, color }));
    d.set(nx, 0, nz);
    for (const [size, grow, life] of [[1.2, 2.6, .34], [.8, 3.4, .46]]) this.add('sheen', { x, y, z, vx: nx * 3, vz: nz * 3, mode: 'along', dir: d.clone(), size: absorbed ? size * 2 : size, grow: absorbed ? .2 : grow, life, color: colors[1] });
    if (absorbed) return;
    for (let i = 0; i < 24 * Math.max(.4, share); i++) { const s = 7 + random() * 9; this.add('dart', { x, y, z, vx: nx * s + spread(5), vy: 1.5 + random() * 5, vz: nz * s + spread(5), mode: 'along', size: .22 + random() * .12, sz: 3.2, gravity: 14, life: .28 + random() * .26, color: pick(STEEL) }); }
    if (e.fighter !== scene.me) this.words.show('TANNN!', x, e.y + 3.9, z, .85, nx * 2, nz * 2);
  }

  /** Nothing there: it slides out into the open and chokes. */
  private miss(e: Extract<StealthNews, { kind: 'miss' }>, share: number, mine: boolean, vx: number, vz: number) {
    const { random, spread, pick } = this.kit;
    this.stalls.set(e.fighter, { left: RULES.stall, due: 0 });
    for (let i = 0; i < 12 * share; i++) this.add('mist', { x: e.x + spread(.8), y: e.y + .15, z: e.z + spread(.8), vx: vx * .4 + spread(3), vy: .5 + random(), vz: vz * .4 + spread(3), size: .28 + random() * .14, grow: 2, drag: 2, yaw: random() * 6, life: .4 + random() * .2, color: e.wall ? pick([0xb8b2a6, 0x8f897f]) : 0xe9e2d2 });
    if (e.wall) for (let i = 0; i < 10 * share; i++) this.add('dart', { x: e.x, y: e.y + .7, z: e.z, vx: spread(8), vy: 1 + random() * 4, vz: spread(8), mode: 'along', size: .2, sz: 2.4, gravity: 13, life: .3, color: pick([0xffe14a, 0xff8a14]) });
    if (!mine) this.words.show('HAWA!', e.x, e.y + 3.4, e.z, .66);
  }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. */
  update(dt: number, cloaks: readonly CloakView[], aim: AimView | null, scene: StealthScene) {
    for (const c of this.watch.step(cloaks)) this.go(c, scene);
    const { kit, runs } = this;
    for (const c of cloaks) {
      if (!c.dash || c.dash.tell > 0) continue;
      const k = scene.last(c.fighter);
      let r = runs.find((o) => o.use === c.id) ?? null;
      if (!r && (r = runs.find((o) => o.idle > STREAK.hang) ?? null)) { r.use = c.id; r.fighter = c.fighter; r.ribbon.clear(); }
      if (!r || !k) continue;
      r.idle = -dt;
      const mine = c.fighter === scene.me;
      r.ribbon.update(dt, kit.eye, mine ? OWN : STREAK, k.x, k.y + .75, k.z);
      if (!kit.calm) for (let i = 0; i < 2; i++) this.add('dart', { x: k.x + kit.spread(.9), y: k.y + .2 + kit.random() * 1.3, z: k.z + kit.spread(.9), vx: c.dash.dx * 6, vy: c.dash.dy * 6, vz: c.dash.dz * 6, mode: 'along', size: .15, sz: 7, life: .2, color: kit.random() < .4 ? RED : WHITE });
    }
    for (const r of runs) {
      r.idle += dt;
      if (r.idle <= 0) continue;
      r.use = 0;
      if (r.ribbon.mesh.visible) r.ribbon.update(dt, kit.eye, r.fighter === scene.me ? OWN : STREAK);
    }
    this.cough(dt, scene);
    this.guide(dt, aim, scene);
  }

  private cough(dt: number, scene: StealthScene) {
    for (const [id, s] of this.stalls) {
      const k = scene.kart(id);
      s.left -= dt;
      if (s.left <= 0 || !k) { this.stalls.delete(id); continue; }
      for (s.due += dt * 26 * this.share(k.x, k.z, id === scene.me); s.due >= 1; s.due--) {
        const o = this.kit.pick(exitsOf('apex')), sin = Math.sin(k.yaw), cos = Math.cos(k.yaw);
        this.add('mist', { x: k.x + o.x * cos + o.z * sin, y: k.y + o.y, z: k.z - o.x * sin + o.z * cos, vx: k.vx * .5 - sin * 2 + this.kit.spread(.8), vy: 1 + this.kit.random(), vz: k.vz * .5 - cos * 2 + this.kit.spread(.8), size: .17, grow: 2.2, yaw: this.kit.random() * 6, life: .36, color: this.kit.pick([0x3f4258, 0x62677f]) });
      }
    }
  }

  private guide(dt: number, aim: AimView | null, scene: StealthScene) {
    const { lane, lock } = this, k = aim && scene.kart(scene.me);
    lane.visible = !!k;
    const prey = aim?.target != null ? scene.kart(aim.target) : null;
    lock.visible = !!k && !!prey;
    if (!aim || !k) return;
    const u = lane.material.uniforms, flying = scene.flying(scene.me), slope = flying ? aim.dy : scene.slope(k.x, k.y, k.z) * aim.dx;
    lane.position.set(k.x, k.y + (flying ? .5 : .07), k.z);
    lane.quaternion.copy(q.setFromUnitVectors(FORWARD, d.set(0, slope, Math.hypot(aim.dx, aim.dz) || 1e-4).normalize())).premultiply(q.setFromAxisAngle(UP, Math.atan2(aim.dx, aim.dz)));
    lane.scale.set(1, 1, aim.reach);
    u.span.value = aim.reach;
    if (!this.kit.calm) u.time.value = (u.time.value + dt) % 100;
    u.hot.value = Number(aim.target !== null);
    u.walled.value = Number(aim.blocked);
    if (!prey) return;
    lock.position.set(prey.x, prey.y + .85, prey.z);
    if (!this.kit.calm) lock.material.uniforms.time.value = (lock.material.uniforms.time.value + dt) % 100;
  }

  get stats() { return { streaks: this.runs.filter((r) => r.ribbon.mesh.visible).length, lane: this.lane.visible, lock: this.lock.visible, stalls: this.stalls.size }; }
  drop(id: number) { this.stalls.delete(id); }
  clear() {
    this.watch.clear();
    this.stalls.clear();
    for (const r of this.runs) { r.ribbon.clear(); r.use = 0; r.idle = 9; }
    this.lane.visible = this.lock.visible = false;
    this.kit.wipe(this.burst);
  }
}
