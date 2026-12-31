import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Object3D,
} from 'three';
import { fromLane, type Lane } from './view';

/** What a lane is for: still being aimed, accepted, or about to hit the player. */
export type Mood = 'aim' | 'bad' | 'set' | 'peril';
const CELL = 1.05;

/**
 * The danger area, laid over whatever is on top: the floor, a roof or the deck. Built from separate tiles, so that it steps
 * cleanly up a container. One draw call.
 */
export class LaneMark {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private pos: BufferAttribute;
  private place: BufferAttribute;
  private size = { along: 0, across: 0 };
  private from = '';

  constructor(parent: Object3D, private top: (x: number, z: number) => number, private legal: (x: number, z: number) => boolean) {
    this.pos = this.place = new BufferAttribute(new Float32Array(0), 3);
    this.mesh = new Mesh(new BufferGeometry(), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      uniforms: {
        time: { value: 0 }, extent: { value: [1, 1] }, reach: { value: 4 }, hue: { value: new Color() }, pale: { value: new Color() }, strong: { value: 1 }, pulse: { value: 0 },
        passed: { value: -999 }, ink: { value: .16 },
      },
      vertexShader: 'attribute vec2 place; varying vec2 p; void main(){ p = place; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float time; uniform vec2 extent; uniform float reach; uniform vec3 hue; uniform vec3 pale; uniform float strong; uniform float pulse; uniform float passed; uniform float ink;
        void main() {
          // p is (along, across) in metres from the middle.
          vec2 q = abs(p);
          float ends = q.x - extent.x, edge = max(ends, q.y - extent.y), wide = ink * 2.4;
          // Beyond the ends there is only splash: a thin hatch as far as it reaches.
          if (ends > 0.) {
            float far = length(vec2(ends, q.y * .9));
            if (far > reach) discard;
            // The point of the arrow: this is where the run is going.
            float tip = (reach - ends) * 1.05 - q.y;
            if (p.x > 0. && tip > 0.) {
              gl_FragColor = tip < ink * 1.8 || ends < ink ? vec4(.007, .009, .027, 1.) : vec4(pale, p.x < passed ? .3 : .9);
              #include <colorspace_fragment>
              return;
            }
            float line = step(.62, fract((p.x + p.y) * .55));
            gl_FragColor = vec4(hue, max(far > reach - ink ? .75 : 0., line * .26 * strong));
            #include <colorspace_fragment>
            return;
          }
          // Broad arrows that run the way the jet flies.
          float chevron = fract((p.x + q.y * .8) / 4.4 - time * 1.1);
          float arrow = step(chevron, .3);
          float hazard = step(.5, fract((p.x - p.y) * .42));
          vec3 c = hue; float a = (.16 + .16 * pulse) * strong;
          if (arrow > .5) { c = pale; a = (.42 + .2 * pulse) * strong; }
          if (p.x < passed) a *= .35;
          if (edge > -wide * 1.9) { c = hazard > .5 ? pale : vec3(.007, .009, .027); a = .95; }
          if (edge > -ink) { c = vec3(.007, .009, .027); a = 1.; }
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
    parent.add(this.mesh);
  }

  /** Lays the tiles again if the lane has moved. */
  lay(l: Lane) {
    const key = `${l.x.toFixed(2)} ${l.z.toFixed(2)} ${l.yaw.toFixed(3)} ${l.long} ${l.wide} ${l.reach}`;
    if (key === this.from) return;
    this.from = key;
    const along = l.long / 2 + l.reach, across = Math.max(l.wide / 2, l.reach);
    const [n, m] = [Math.ceil(2 * along / CELL), Math.ceil(2 * across / CELL)], tiles = n * m;
    if (this.size.along !== n || this.size.across !== m) {
      this.size = { along: n, across: m };
      this.mesh.geometry.dispose();
      const g = this.mesh.geometry = new BufferGeometry(), index: number[] = [];
      this.pos = new BufferAttribute(new Float32Array(tiles * 12), 3).setUsage(DynamicDrawUsage) as BufferAttribute;
      this.place = new BufferAttribute(new Float32Array(tiles * 8), 2).setUsage(DynamicDrawUsage) as BufferAttribute;
      for (let i = 0; i < tiles; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      g.setAttribute('position', this.pos);
      g.setAttribute('place', this.place);
      g.setIndex(index);
    }
    // Heights at the corners first, shared by the tiles round each.
    const high = new Float32Array((n + 1) * (m + 1)), at = (i: number, j: number) => fromLane(l, -along + 2 * along * i / n, -across + 2 * across * j / m);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const o = at(i, j); high[i * (m + 1) + j] = this.top(o.x, o.z); }
    // Every map's edge bulges outwards, so with all four corners on it there is no need to ask about each tile.
    const whole = [[0, 0], [n, 0], [0, m], [n, m]].every(([i, j]) => { const o = at(i, j); return this.legal(o.x, o.z); });
    let v = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const mid = at(i + .5, j + .5), on = whole || this.legal(mid.x, mid.z);
      const four = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => ({ a, b, y: high[a * (m + 1) + b] }));
      const steep = Math.max(...four.map((o) => o.y)) - Math.min(...four.map((o) => o.y)) > .7, flat = steep ? this.top(mid.x, mid.z) : 0;
      for (const { a, b, y } of four) {
        const o = at(on ? a : i, on ? b : j);
        this.pos.setXYZ(v, o.x, (steep ? flat : y) + .07, o.z);
        this.place.setXY(v++, -along + 2 * along * a / n, -across + 2 * across * b / m);
      }
    }
    this.pos.needsUpdate = this.place.needsUpdate = true;
    const u = this.mesh.material.uniforms;
    u.extent.value = [l.long / 2, l.wide / 2];
    u.reach.value = l.reach;
  }

  /** `passed` is in metres along the lane. `ink` is the width of its border. */
  show(l: Lane, mood: Mood, time: number, pulse: number, passed = -999, ink = .16) {
    this.lay(l);
    const u = this.mesh.material.uniforms, [hue, pale] = LOOK[mood];
    u.hue.value.setHex(hue);
    u.pale.value.setHex(pale);
    u.strong.value = mood === 'aim' || mood === 'bad' ? .95 : 1.15;
    Object.assign(u.time, { value: time });
    u.pulse.value = pulse;
    u.passed.value = passed;
    u.ink.value = ink;
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
}
const LOOK: Record<Mood, [hue: number, pale: number]> = {
  aim: [0xff7a14, 0xffe14a], bad: [0x6b7185, 0xaab0c4], set: [0xff2a1c, 0xffd21c], peril: [0xff1230, 0xffffff],
};

const FLAT = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const EAST_WEST = new Vector3(0, 0, 1);
const m4 = new Matrix4(), q = new Quaternion(), at = new Vector3(), one = new Vector3();
const MOST = 48;

/** One target ring for each bomb, closing in as it falls. All of them are one draw call. */
export class SpotMarks {
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private state = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
  private n = 0;

  constructor(parent: Object3D, private slope: (x: number, y: number, z: number) => number) {
    const g = FLAT.clone();
    g.setAttribute('state', this.state);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
      vertexShader: 'attribute vec4 state; varying vec4 s; varying vec2 p; void main(){ s = state; p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; varying vec4 s;
        void main() {
          // s: how close it is from 0 to 1, whether it was sent here by a bat, line width, and whether it is only being aimed.
          float r = length(p), w = s.z, close = mix(1., .42, s.x);
          vec3 dark = vec3(.007, .009, .027), hot = s.y > .5 ? vec3(.62, .05, 1.) : vec3(1., .03, .03), c = hot;
          float a = 0.;
          if (r < .42) { a = .3 + .5 * s.x; if (s.w > .5) a = .4; }
          // Cross hairs inside the inner ring.
          if (r < .34 && min(abs(p.x), abs(p.y)) < w * .7) { c = vec3(1.); a = 1.; }
          if (abs(r - .42) < w * 1.5) { c = dark; a = 1.; }
          if (abs(r - .42) < w * .8) { c = vec3(1.); a = 1.; }
          if (s.w < .5 && abs(r - close) < w * 1.7 && r < 1.) { c = dark; a = 1.; }
          if (s.w < .5 && abs(r - close) < w && r < 1.) { c = mix(vec3(1., .75, .02), vec3(1.), step(.8, s.x)); a = 1.; }
          if (a < .01) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }), MOST);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** Start of a frame. */
  begin() { this.n = 0; }
  /** `close` runs from 0 to 1 as the bomb arrives. */
  add(x: number, y: number, z: number, yaw: number, radius: number, close: number, turned = false, aiming = false, line = .035) {
    if (this.n >= MOST) return;
    q.setFromAxisAngle(at.set(0, 1, 0), yaw);
    const slope = this.slope(x, y + .1, z);
    if (slope) q.premultiply(tip.setFromAxisAngle(EAST_WEST, Math.atan(slope)));
    m4.compose(at.set(x, y + .1, z), q, one.setScalar(radius)).toArray(this.mesh.instanceMatrix.array, this.n * 16);
    this.state.setXYZW(this.n++, close, Number(turned), line, Number(aiming));
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.state.needsUpdate = true;
  }
}
const tip = new Quaternion();

/** Tiles along each side of the shadow, and how wide all of it is for a jet of size 1, in metres. */
const SIDE = 12, SPAN = 9.6;
/** The jet's shadow, straight below it: over the floor, roofs and the deck, on its way in, along the lane and out. One draw call. */
export class JetShadow {
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  constructor(parent: Object3D, private top: (x: number, z: number) => number, private legal: (x: number, z: number) => boolean) {
    const g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), n = SIDE * SIDE, cell = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) cell.set([Math.floor(i / SIDE), i % SIDE], i * 2);
    g.setAttribute('cell', new InstancedBufferAttribute(cell, 2));
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7,
      vertexShader: `attribute vec2 cell; varying vec2 p; void main(){ p = ((cell + position.zx + .5) / ${SIDE}. - .5) * ${SPAN.toFixed(1)}; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `
        varying vec2 p;
        void main() {
          // p is (ahead, to the side) in metres of the model.
          vec2 j = vec2(p.x, abs(p.y));
          bool body = j.y < .62 && abs(j.x) < 4.4, wing = j.y < 3.8 && j.x < 1.4 - j.y * .8 && j.x > -1.7 - j.y * .17, tail = j.y < 1.7 && j.x < -2.4 - j.y * .7 && j.x > -4.1;
          if (!(body || wing || tail)) discard;
          gl_FragColor = vec4(.012, .012, .05, .66);
          #include <colorspace_fragment>
        }`,
    }), n);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // Over the lane, and under the rings that say where the bombs land.
    this.mesh.renderOrder = 1.5;
    parent.add(this.mesh);
  }
  show(x: number, z: number, yaw: number, size: number) {
    const step = SPAN * size / SIDE, from = (1 - SIDE) / 2;
    q.setFromAxisAngle(at.set(0, 1, 0), yaw);
    let n = 0;
    for (let i = 0; i < SIDE; i++) for (let j = 0; j < SIDE; j++) {
      const o = fromLane({ x, z, yaw }, (i + from) * step, (j + from) * step), on = this.legal(o.x, o.z);
      m4.compose(at.set(o.x, on ? this.top(o.x, o.z) + .09 : 0, o.z), q, one.setScalar(on ? step : 0)).toArray(this.mesh.instanceMatrix.array, n++ * 16);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
}
