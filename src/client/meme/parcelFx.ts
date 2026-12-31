import { BackSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import { clamp, damp, smoothstep } from '../../shared/math';
import type { FlairKit, PoolId } from '../flair/kit';
import type { Mote, Owner } from '../flair/pool';
import { layFlat } from '../geometry';
import { thinned } from '../kartRig';
import type { MemeScene } from './chappalFx';
import { panel, setFace, tag } from './faces';
import { HUES, pulse, stageOf, swell, twitch } from './panic';
import { Ribbon, type Swoosh } from './ribbon';
import { BOMB as BELLY, bomb, bombRim, FUSE, fuse } from './shapes';
import type { MemeNews, ParcelShotView, ParcelView } from './view';

const DEEP = -60, MOST = 8;
/** Every kart and every double carrying one. */
const PARADE = 32;
const UP = new Vector3(0, 1, 0);
/** Seconds the bomb takes to hop from one kart to the next. The rules have moved it already. */
export const HOP = .26;
/** Where it holds on, from the kart's weapon mount: the other rear corner, beside the driver and below their head. */
const PERCH = { x: 1.3, y: -.34, z: -.2 } as const;
const TRAIL: Swoosh = { edge: 0xff8a14, core: 0xfff6b8, width: .7, hang: .24, dash: false };
const SHOT: Swoosh = { edge: 0x6a37d8, core: 0xffe14a, width: .34, hang: .2, dash: false };

export interface ParcelScene extends MemeScene {
  /** The weapon mount of a kart on screen, which the bomb leans and jumps with. Null when there is none. */
  mount(id: number): Object3D | null;
}

const rimShape = bombRim();
class Bomb implements Owner {
  readonly floor = DEEP;
  readonly root = new Group();
  readonly body = new Group();
  readonly fuse: Mesh;
  readonly rim = new Mesh(rimShape, new MeshBasicMaterial({ side: BackSide, toneMapped: false }));
  readonly face = panel();
  readonly tag = tag();
  readonly ribbon: Ribbon;
  id = 0;
  carrier: number | null = null;
  /** Seconds into a hop, and where it began. */
  hop = 9;
  readonly from = new Vector3();
  /** Seconds since it last landed on someone, for the squash. */
  landed = 9;
  due = 0;
  constructor(kit: FlairKit, parent: Object3D) {
    this.fuse = kit.prop(fuse());
    this.fuse.position.set(...FUSE.root);
    this.body.add(kit.prop(bomb()), this.fuse, this.rim, this.face);
    this.root.add(this.body);
    this.ribbon = new Ribbon(parent);
    parent.add(this.root, this.tag);
    this.show(false);
  }
  show(on: boolean) { this.root.visible = on; if (!on) this.tag.visible = false; }
}
class Blast implements Owner { constructor(readonly floor: number) {} age = 9; radius = 6 }

const p = new Vector3(), a = new Vector3(), tip = new Vector3();

/** Everything seen of Pass the Parcel outside the HUD. Size, colour and number all come from the time the rules say is left. */
export class ParcelFx {
  private bombs: Bomb[];
  private shots: Bomb[];
  private burst: Owner = { floor: DEEP };
  private blasts: { owner: Blast; ball: Mesh<SphereGeometry, ShaderMaterial> }[];
  private nextBlast = 0;
  private zones: Mesh<PlaneGeometry, ShaderMaterial>[];

  constructor(private parent: Object3D, private kit: FlairKit) {
    for (const id of ['wham', 'fleck', 'ripple', 'fume', 'shard'] as PoolId[]) kit.pool(id);
    this.bombs = Array.from({ length: MOST }, () => new Bomb(kit, parent));
    this.shots = Array.from({ length: 4 }, () => new Bomb(kit, parent));
    const sphere = new SphereGeometry(1, 28, 18);
    this.blasts = Array.from({ length: 3 }, () => {
      const ball = new Mesh(sphere, new ShaderMaterial({
        uniforms: { t: { value: 0 } }, side: 2,
        vertexShader: 'varying vec3 n; varying vec3 e; varying vec3 q; void main(){ vec4 c = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-c.xyz); q = position; gl_Position = projectionMatrix * c; }',
        fragmentShader: /* glsl */ `
          varying vec3 n; varying vec3 e; varying vec3 q; uniform float t;
          void main() {
            // A hard ball of light, as in anime: white heart, burning rim, then torn open from the top.
            float rim = 1. - abs(dot(n, e)), torn = sin(q.x * 9. + q.y * 5.) * sin(q.z * 8. - q.y * 6.) * .5 + .5;
            if (torn < (t - .35) * 1.9 || (t > .5 && !gl_FrontFacing)) discard;
            vec3 c = rim < .42 - t * .5 ? vec3(1., .96, .74) : rim < .74 - t * .5 ? vec3(1., .78, .12) : rim < .9 - t * .2 ? vec3(1., .27, .02) : vec3(.5, .02, .1);
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
      }));
      ball.visible = false;
      parent.add(ball);
      return { owner: new Blast(0), ball };
    });
    this.zones = Array.from({ length: 3 }, () => this.zone());
  }

  private flat = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private zone() {
    const zone = new Mesh(this.flat, new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { fill: { value: 0 }, light: { value: 1 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float fill; uniform float light;
        void main() {
          float r = length(p);
          if (r > 1.) discard;
          float stripe = step(.5, fract((p.x + p.y) * 3.4));
          float alpha = r > .955 ? .95 : r > .925 ? .9 : r < fill ? .2 + .14 * stripe + .08 * light : .08;
          vec3 c = r > .955 ? vec3(.007, .009, .027) : vec3(1., .05, .05);
          gl_FragColor = vec4(c, alpha);
          #include <colorspace_fragment>
        }`,
    }));
    zone.visible = false;
    this.parent.add(zone);
    return zone;
  }

  private add(o: Owner, pool: PoolId, m: Partial<Mote>) { this.kit.pool(pool).add(o, { ...m, y: (m.y ?? 0) - (o.floor ?? 0) }); }
  private share(x: number, z: number, mine: boolean) { return (mine ? 1 : .75 * thinned(Math.hypot(x - this.kit.eye.x, z - this.kit.eye.z))) * (this.kit.calm ? .4 : 1); }

  /** Call once per drawn frame, after the karts are posed and before `kit.update`. `back` as in ChappalFx. */
  update(dt: number, parcels: readonly ParcelView[], shots: readonly ParcelShotView[], back: number, scene: ParcelScene) {
    // Doubles have negative numbers, so what is free is 0. More bombs are made only when doubles carry copies of one.
    const take = (pool: Bomb[], id: number) => pool.find((b) => b.id === id) ?? pool.find((b) => !b.id);
    while (this.bombs.length < Math.min(PARADE, parcels.length)) this.bombs.push(new Bomb(this.kit, this.parent));
    for (const [pool, views] of [[this.bombs, parcels], [this.shots, shots]] as const) for (const b of pool) {
      if (!b.id || views.some((v) => v.id === b.id)) continue;
      b.id = 0;
      b.show(false);
    }
    for (const s of shots) {
      const b = take(this.shots, s.id);
      if (b) this.shoot(b, s, back, dt, scene);
    }
    for (const v of parcels) {
      const b = take(this.bombs, v.id);
      if (b) this.carry(b, v, dt, scene);
    }
    for (const b of [...this.bombs, ...this.shots]) if (!b.id && b.ribbon.mesh.visible) b.ribbon.update(dt, this.kit.eye, TRAIL);
    this.danger(parcels, scene);
    for (const { owner, ball } of this.blasts) {
      if (!ball.visible) continue;
      owner.age += dt;
      const t = owner.age / .4;
      ball.visible = t < 1;
      ball.material.uniforms.t.value = t;
      ball.scale.setScalar(owner.radius * (.35 + .5 * (1 - (1 - Math.min(1, t)) ** 4)));
    }
  }

  private shoot(b: Bomb, s: ParcelShotView, back: number, dt: number, { me }: ParcelScene) {
    if (!b.id) { b.id = s.id; b.ribbon.clear(); b.show(true); b.tag.visible = b.rim.visible = false; b.root.rotation.set(0, Math.atan2(s.vx, s.vz), 0); }
    p.set(s.x - s.vx * back, s.y - s.vy * back, s.z - s.vz * back);
    b.root.position.set(p.x, p.y - BELLY, p.z);
    b.root.scale.setScalar(1);
    // Wobbles through the air belly first, claws out.
    b.landed += dt;
    b.body.rotation.set(-.55 + Math.sin(b.landed * 17) * .12, 0, Math.sin(b.landed * 21) * .2);
    b.fuse.scale.set(1, 1, 1);
    setFace(b.face, null, 1);
    b.ribbon.update(dt, this.kit.eye, SHOT, p.x, p.y, p.z);
    this.sparks(b, 26 * this.share(p.x, p.z, s.owner === me), dt, s.vx * .4, s.vz * .4);
  }

  private carry(b: Bomb, v: ParcelView, dt: number, scene: ParcelScene) {
    const { kit } = this, mount = v.carrier === null ? null : scene.mount(v.carrier);
    if (mount) { mount.updateWorldMatrix(true, false); p.set(PERCH.x, PERCH.y, PERCH.z).applyMatrix4(mount.matrixWorld); }
    else p.set(v.x, v.y, v.z);
    if (!b.id) {
      Object.assign(b, { id: v.id, carrier: v.carrier, hop: 9, landed: 0 });
      b.ribbon.clear();
      b.show(true);
    } else if (b.carrier !== v.carrier) {
      b.from.copy(b.root.position);
      // Too far to be a pass: a correction, or a round that began again.
      b.hop = b.from.distanceTo(p) > 14 ? 9 : 0;
      b.carrier = v.carrier;
    }
    const mine = v.carrier === scene.me, stage = stageOf(v.left), size = swell(v.left), k = v.carrier === null ? null : scene.kart(v.carrier), glow = pulse(v.left, kit.calm);
    if (b.hop < HOP) {
      b.hop += dt;
      const t = Math.min(1, b.hop / HOP), go = smoothstep(0, 1, t);
      p.lerpVectors(b.from, p, go);
      p.y += Math.sin(Math.PI * t) * 1.5;
      b.ribbon.update(dt, kit.eye, TRAIL, p.x, p.y + BELLY * size, p.z);
      if (b.hop >= HOP) { b.landed = 0; if (v.carrier !== null) this.latch(p, k, mine); }
    } else {
      b.landed += dt;
      if (b.ribbon.mesh.visible) b.ribbon.update(dt, kit.eye, TRAIL);
      // As it grows it leans out, away from the driver.
      if (mount) p.addScaledVector(a.set(1, 0, -.35).transformDirection(mount.matrixWorld), .36 * (size - 1));
    }
    b.root.position.copy(p);
    b.root.scale.setScalar(size);
    // The display always looks at whoever is looking at it.
    const face = Math.atan2(kit.eye.x - p.x, kit.eye.z - p.z);
    b.root.rotation.y = b.hop < HOP ? b.root.rotation.y + dt * 22 : b.landed < .02 ? face : b.root.rotation.y + Math.atan2(Math.sin(face - b.root.rotation.y), Math.cos(face - b.root.rotation.y)) * damp(20, dt);

    // Lands with a squash, hops on each tick, and cannot hold still near the end.
    const beat = twitch(v.left) * (kit.calm ? .3 : 1), splat = b.landed < .4 ? Math.exp(-b.landed * 9) * Math.cos(b.landed * 26) * .38 : 0;
    const wobble = kit.calm ? 0 : [0, .03, .1, .15][stage];
    const high = 1 - splat + beat * [.05, .06, .07, .05][stage];
    b.body.scale.set(1 + splat * .7 + beat * .03, Math.max(.3, high), 1 + splat * .7 + beat * .03);
    b.body.rotation.set(0, 0, Math.sin(v.left * (stage === 3 ? 27 : 17)) * wobble);
    b.fuse.scale.setScalar(clamp(.3 + v.left / 8 * .8, .3, 1.1));

    b.rim.visible = stage > 0;
    b.rim.material.color.setHex(HUES[stage]);
    b.rim.scale.setScalar(stage === 1 ? .97 : stage === 2 ? .99 + .05 * glow : 1.03 + .06 * glow);
    b.rim.position.y = BELLY * (1 - b.rim.scale.x);
    setFace(b.face, v.left, glow);

    // Everyone else also gets the number on a card above it. The carrier has the HUD, and needs the view.
    b.tag.visible = !mine && b.hop >= HOP * .5;
    if (b.tag.visible) {
      if (k) b.tag.position.set(k.x, k.y + 2.75, k.z);
      else b.tag.position.set(p.x, p.y + 1.25 * size, p.z);
      setFace(b.tag, v.left, glow);
      b.tag.material.uniforms.rise.value = k ? 64 / (typeof innerHeight === 'number' ? innerHeight : 720) : 0;
    }
    this.sparks(b, [12, 26, 48, 80][stage] * this.share(p.x, p.z, mine), dt, k?.vx ?? 0, k?.vz ?? 0);
  }

  /** The burning end of the fuse. */
  private sparks(b: Bomb, rate: number, dt: number, vx: number, vz: number) {
    b.due += rate * dt;
    if (b.due < 1) return;
    const { random, spread, pick } = this.kit;
    b.root.updateMatrixWorld(true);
    tip.set(...FUSE.tip).applyMatrix4(b.fuse.matrixWorld);
    for (; b.due >= 1; b.due--) this.add(b, 'fleck', {
      x: tip.x, y: tip.y, z: tip.z, vx: vx + spread(2.2), vy: 1 + random() * 2.6, vz: vz + spread(2.2), mode: 'along', size: .13 + random() * .1, sz: 1.5, gravity: 7, life: .2 + random() * .2, color: pick([0xffffff, 0xffe14a, 0xff8a14]),
    });
  }

  /** In the last second, the reach of the blast is marked on the ground around whoever has it. */
  private danger(parcels: readonly ParcelView[], scene: ParcelScene) {
    let i = 0;
    for (const v of parcels) {
      if (stageOf(v.left) < 3) continue;
      // One for every bomb: a double without its mark would be found out.
      if (i >= this.zones.length) this.zones.push(this.zone());
      const zone = this.zones[i++], k = v.carrier === null ? v : scene.kart(v.carrier) ?? v;
      zone.visible = true;
      zone.position.set(k.x, k.y + .045, k.z);
      layFlat(zone, 0, scene.slope(k.x, k.y, k.z));
      zone.scale.setScalar(v.radius);
      zone.material.uniforms.fill.value = clamp(1 - v.left, 0, 1);
      zone.material.uniforms.light.value = pulse(v.left, this.kit.calm);
    }
    for (; i < this.zones.length; i++) this.zones[i].visible = false;
  }

  /** The claws bite: a ring, a puff and a few bolts. */
  private latch(at: Vector3, k: { vx: number; vz: number } | null, mine: boolean) {
    const { burst, kit } = this, { spread } = kit, [vx, vz] = [k?.vx ?? 0, k?.vz ?? 0], share = this.share(at.x, at.z, mine), y = at.y + BELLY;
    this.add(burst, 'wham', { x: at.x, y, z: at.z, vx, vz, mode: 'face', size: 1.7, grow: 1.2, spin: .6, life: .16, color: 0xffc928 });
    this.add(burst, 'ripple', { x: at.x, y, z: at.z, vx, vz, mode: 'face', size: .8, grow: 2.8, life: .28, color: 0xff3322 });
    this.add(burst, 'ripple', { x: at.x, y: at.y, z: at.z, vx, vz, mode: 'along', dir: UP, size: .7, grow: 2.2, life: .24, color: 0xffffff });
    for (let i = 0; i < 9 * share; i++) this.add(burst, 'fleck', { x: at.x, y, z: at.z, vx: vx + spread(6), vy: 2 + kit.random() * 3, vz: vz + spread(6), mode: 'along', size: .22, sz: 2, gravity: 12, life: .3, color: i % 2 ? 0xffe14a : 0xffffff });
  }

  /** Something happened. Call once for each piece of news. A pass shows its latch when the bomb lands, a moment later. */
  play(e: MemeNews, scene: ParcelScene) {
    if (e.kind === 'launch') {
      const k = scene.kart(e.fighter);
      if (!k) return;
      const [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)];
      for (let i = 0; i < 4; i++) this.add(this.burst, 'fume', { x: k.x + s * 1.1, y: k.y + 1.1, z: k.z + c * 1.1, vx: k.vx + s * 4 + this.kit.spread(1.6), vy: .6 + this.kit.spread(.8), vz: k.vz + c * 4 + this.kit.spread(1.6), size: .17, grow: 1.8, drag: 3, life: .36, yaw: i, color: i % 2 ? 0xfff6e3 : 0xc9b2ff });
    } else if (e.kind === 'stick') {
      const k = scene.kart(e.target), mount = scene.mount(e.target);
      if (!k || !mount) return;
      mount.updateWorldMatrix(true, false);
      this.latch(p.set(PERCH.x, PERCH.y, PERCH.z).applyMatrix4(mount.matrixWorld), k, e.target === scene.me);
    } else if (e.kind === 'whiff') {
      for (let i = 0; i < 6; i++) this.add(this.burst, 'fume', { x: e.x, y: e.y, z: e.z, vx: this.kit.spread(2), vy: 1, vz: this.kit.spread(2), size: .24, grow: 2, life: .4, yaw: i, color: 0x8a86a0 });
    } else if (e.kind === 'blast') this.blast(e.x, e.y, e.z, e.radius, e.carrier === scene.me);
  }

  private blast(x: number, y: number, z: number, radius: number, mine: boolean) {
    const { kit } = this, { random, spread, eye, calm, pick } = kit, slot = this.blasts[this.nextBlast];
    this.nextBlast = (this.nextBlast + 1) % this.blasts.length;
    // Its own owner, so that shards can bounce on the ground it went off over.
    kit.wipe(slot.owner);
    const o = slot.owner = new Blast(y), s = radius / 6, share = Math.max(.4, this.share(x, z, mine)), high = y + 1;
    Object.assign(o, { age: 0, radius: radius * (mine ? .5 : .72) });
    slot.ball.position.set(x, high, z);
    slot.ball.visible = true;
    slot.ball.material.uniforms.t.value = 0;
    slot.ball.scale.setScalar(radius * .25);
    // One big printed star behind the ball, away from the camera, and rings on the ground and standing up.
    a.set(x - eye.x, 0, z - eye.z).normalize();
    for (const [k, color, d] of [[1.3, 0x14172e, .5], [1.18, 0xff2f1c, .4], [1, 0xffb01c, .3]]) this.add(o, 'wham', { x: x + a.x * d, y: high + .3, z: z + a.z * d, mode: 'face', size: radius * (mine ? 1.1 : 1.55) * k, grow: 1.12, spin: .5, life: .3, color });
    for (const [k, life, color] of [[1, .42, 0xffffff], [.72, .56, 0xffb01c]]) this.add(o, 'ripple', { x, y: y + .12, z, mode: 'along', dir: UP, size: radius * .5 * k, grow: 3.6, life, color });
    // Straight speed lines, longer than any other explosion's.
    const lines = Math.ceil((calm ? 10 : 30) * share);
    for (let i = 0; i < lines; i++) {
      const w = i / lines * 6.283 + spread(.1), v = (17 + random() * 13) * s, up = random() * .8;
      this.add(o, 'fleck', { x: x + Math.cos(w) * 1.4, y: high + up, z: z + Math.sin(w) * 1.4, vx: Math.cos(w) * v, vy: up * v * .8, vz: Math.sin(w) * v, mode: 'along', size: .34 + random() * .2, sz: 6, drag: 3.5, life: .34 + random() * .2, color: pick([0xffffff, 0xffe14a, 0xff8a14]) });
    }
    // A mushroom: a skirt that rolls out, a stalk, and a cap that swells as it climbs. Dark, with a warm heart.
    const cloud = (n: number, make: (i: number) => Partial<Mote>) => { for (let i = 0; i < Math.ceil(n * share); i++) this.add(o, 'fume', { mode: 'spin', yaw: random() * 6, spin: spread(1.2), drag: 2.6, ...make(i / Math.ceil(n * share)) }); };
    cloud(13, (t) => ({ x, y: y + .5, z, vx: Math.cos(t * 6.283) * 11 * s, vy: .5, vz: Math.sin(t * 6.283) * 11 * s, size: 1.1 * s, grow: 1.9, life: .75 + random() * .25, color: t * 13 % 2 < 1 ? 0xfff0d8 : 0xe3d3c4 }));
    cloud(5, (t) => ({ x: x + spread(.3), y: y + 1 + t * 2, z: z + spread(.3), vy: 3 + t * 4, size: 1 * s, grow: 1.5, life: .85, color: 0xff8a14 }));
    cloud(11, (t) => ({ x: x + Math.cos(t * 6.283) * .7, y: y + 2, z: z + Math.sin(t * 6.283) * .7, vx: Math.cos(t * 6.283) * 3.6 * s, vy: 7.4 + random() * 2, vz: Math.sin(t * 6.283) * 3.6 * s, size: 1.35 * s, grow: 1.7, life: 1 + random() * .3, color: t * 11 % 3 < 1 ? 0xffb347 : 0x6b6684 }));
    // Pieces of the shell, some with their warning paint.
    for (let i = 0; i < 16 * share; i++) {
      const w = random() * 6.283, v = 5 + random() * 8;
      this.add(o, 'shard', { x, y: high, z, vx: Math.cos(w) * v, vy: 6 + random() * 7, vz: Math.sin(w) * v, size: .2 + random() * .24, sx: 1.4, sz: .5, gravity: 19, bounce: .42, spin: spread(14), life: .95 + random() * .5, color: pick([0x2b2f4a, 0x2b2f4a, 0xffc928, 0xf03a28]) });
    }
  }

  /** Whether a kart carries one on screen. */
  carried(fighter: number) { return this.bombs.some((b) => b.id !== 0 && b.carrier === fighter); }

  clear() {
    for (const b of [...this.bombs, ...this.shots]) { b.id = 0; b.show(false); b.ribbon.clear(); this.kit.wipe(b); }
    for (const { owner, ball } of this.blasts) { ball.visible = false; this.kit.wipe(owner); }
    for (const z of this.zones) z.visible = false;
    this.kit.wipe(this.burst);
  }

  dispose() {
    this.clear();
    for (const b of [...this.bombs, ...this.shots]) this.parent.remove(b.root, b.tag, b.ribbon.mesh);
    this.parent.remove(...this.zones, ...this.blasts.map((o) => o.ball));
  }
}
