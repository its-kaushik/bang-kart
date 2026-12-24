import { BackSide, Box3, Color, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, Euler } from 'three';
import { mountHeadgear } from '../cosmetics';
import { copyDriver, copyKart, ghostInk, ghostMaterial, haunt } from './actor';
import { SHOW, type EliminationId } from './catalog';
import type { FlairKit, Show } from './kit';
import * as S from './shapes';

type Frame = (t: number, dt: number) => void;
export type Scenes = Record<EliminationId, (kit: FlairKit, show: Show) => Frame>;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
/** How far `t` is from `a` to `b`, 0 to 1. */
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (n: number) => n * n * (3 - 2 * n);
/** Overshoots, then settles. */
const pop = (n: number) => 1 + 2.7 * (n - 1) ** 3 + 1.7 * (n - 1) ** 2;
const TURN = Math.PI * 2;
const WHITE = new Color(0xffffff);
const m = new Matrix4(), part4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), e = new Euler(), c = new Vector3();

/** Hides rather than flattens, since a zero scale has no normals. */
function size(o: Object3D, n: number) {
  o.visible = n > .01;
  o.scale.setScalar(Math.max(.01, n));
}
const towardEye = (kit: FlairKit, show: Show) => Math.atan2(kit.eye.x - show.at.x, kit.eye.z - show.at.z);

const comicBoom: Scenes['comic-boom'] = (kit, show) => {
  const { x, z } = show.at, { random, spread } = kit;
  const card = new Group();
  card.position.y = 1.75;
  show.root.add(card);
  const bursts = S.BURSTS.map((shape, i) => {
    const mesh = kit.prop(shape(), false, true);
    mesh.position.z = i * .09;
    card.add(mesh);
    return mesh;
  });
  const word = [S.LETTERS.B, S.LETTERS.O, S.LETTERS.O, S.LETTERS.M].map((shape, i) => {
    const mesh = kit.prop(shape(), false, true);
    mesh.position.set([-1.27, -.4, .44, 1.36][i], [-.08, .1, .1, -.04][i], .5);
    card.add(mesh);
    return mesh;
  });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TURN, v = 4.5 + random() * 2.5;
    kit.pool('puff').add(show.owner, { x: x + Math.cos(a) * .5, y: .45, z: z + Math.sin(a) * .5, vx: Math.cos(a) * v, vy: .8 + random() * 1.6, vz: Math.sin(a) * v, drag: 3.6, size: .6, grow: 1.9,
      yaw: random() * 6, spin: spread(1.5), life: .85 + random() * .35, color: kit.pick([0xffffff, 0xfff0c8, 0xffd64a]) });
  }
  for (let i = 0; i < 22; i++) {
    const a = random() * TURN, v = 6 + random() * 6;
    kit.pool('spark').add(show.owner, { x, y: 1, z, vx: Math.cos(a) * v, vy: 2 + random() * 7, vz: Math.sin(a) * v, mode: 'along', size: .42, gravity: 15, life: .45 + random() * .3, color: kit.pick([0xfff2a8, 0xffa21c, 0xff4a2a]) });
  }
  return (t) => {
    card.lookAt(kit.eye);
    const out = 1 - part(t, 1.5, SHOW) ** 2;
    // Printed frames: the whole card jogs a little on twos.
    const jog = kit.calm ? 0 : Math.floor(t * 12);
    card.rotateZ(-.06 + .02 * Math.sin(jog * 2.1));
    bursts.forEach((b, i) => {
      size(b, pop(part(t, i * .045, .2 + i * .045)) * out * (1 + .025 * Math.sin(jog * 1.7 + i)));
      b.rotation.z = [.1, -.14, .05][i] + (1 - pop(part(t, 0, .25))) * .8;
    });
    word.forEach((l, i) => {
      const k = part(t, .1 + i * .06, .3 + i * .06);
      size(l, (k ? 1 + (1 - k) ** 2 * 1.4 : 0) * [1.06, .98, .98, 1.02][i] * .92 * out);
      l.rotation.z = [.13, -.07, .08, -.12][i] + (kit.calm ? 0 : .02 * Math.sin(jog * 2.3 + i * 2));
    });
  };
};

const rip: Scenes['rip'] = (kit, show) => {
  const { x, z, kart } = show.at, { random, spread } = kit;
  const stone = kit.prop(S.tombstone()), earth = kit.prop(S.mound()), bloom = kit.prop(S.flower());
  bloom.position.set(.66, .1, .34);
  const top = new Group();
  show.root.add(earth, stone, bloom);
  // The equipped hat is left on the stone.
  let hat: ReturnType<typeof mountHeadgear> = null;
  let seat = 0;
  if (kart && kart.style.headgear !== 'none') {
    hat = mountHeadgear(kart.style.headgear, 'rookie', top, kit.graphics);
    if (hat) {
      // Measured before it joins the scene, so these are local distances.
      const box = new Box3().setFromObject(top);
      seat = -box.min.y;
      hat.root.position.x -= (box.min.x + box.max.x) / 2;
      hat.root.position.z -= (box.min.z + box.max.z) / 2;
      show.root.add(top);
      show.undo.push(() => hat!.release());
    }
  }
  show.root.rotation.y = towardEye(kit, show);
  const dirt = (n: number, v: number) => {
    for (let i = 0; i < n; i++) {
      const a = random() * TURN;
      kit.pool('clod').add(show.owner, { x: x + Math.cos(a) * .6, y: .15, z: z + Math.sin(a) * .5, vx: Math.cos(a) * v * random(), vy: 2 + random() * v, vz: Math.sin(a) * v * random(), gravity: 14, bounce: .3,
        size: .1 + random() * .14, spin: spread(9), yaw: random() * 6, life: .6 + random() * .4, color: kit.pick([0x7a4b35, 0x91593d, 0x5e3a2c]) });
      if (i % 3 === 0) kit.pool('puff').add(show.owner, { x: x + Math.cos(a) * .7, y: .2, z: z + Math.sin(a) * .7, vx: Math.cos(a) * 2, vy: .5, vz: Math.sin(a) * 2, drag: 3, size: .35, grow: 1.7, yaw: a, life: .6, color: 0xd9c9b6 });
    }
  };
  let beat = 0;
  return (t, dt) => {
    if (beat === 0 && t > .06) { beat = 1; dirt(16, 4.5); }
    if (beat === 1 && t > 1.5) { beat = 2; dirt(7, 2.5); }
    const sink = smooth(part(t, 1.5, SHOW - .03));
    const rise = pop(part(t, .08, .34));
    size(earth, pop(part(t, 0, .2)) * (1 - sink));
    stone.visible = t > .08 && sink < 1;
    stone.position.y = -1.35 * (1 - rise) - 1.4 * sink;
    const wobble = kit.calm ? 0 : Math.max(0, 1 - part(t, .3, .95)) ** 2 * Math.sin((t - .3) * 24);
    stone.rotation.z = -.05 + wobble * .09;
    stone.rotation.x = -.06;
    size(bloom, pop(part(t, .55, .85)) * 1.15 * (1 - sink));
    bloom.rotation.z = -.12 + (kit.calm ? 0 : .13 * Math.sin(t * 5));
    if (!hat) return;
    const fall = part(t, .42, .68);
    top.visible = fall > 0;
    top.position.set(-.04, 1.3 + seat + (1 - fall * fall) * 1.6 + stone.position.y + (fall < 1 ? 0 : .09 * Math.max(0, Math.sin(part(t, .68, .84) * Math.PI))), 0);
    top.rotation.z = -.12 + (1 - fall) * .7;
    top.scale.setScalar(Math.max(.01, 1 - sink));
    hat.update(dt, { still: kit.calm });
  };
};

const beamMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, uniforms: { time: { value: 0 }, open: { value: 1 } },
  vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */ `
    varying vec3 vP; uniform float time; uniform float open;
    void main() {
      // Rings climb the beam in clean bands. The floor disc has none.
      float ring = step(.62, fract(vP.y * 5. - time * 2.6));
      vec3 c = mix(vec3(.18, .95, .42), vec3(.8, 1., .62), ring);
      gl_FragColor = vec4(c, (.24 + .26 * ring) * open);
      #include <colorspace_fragment>
    }`,
});
const HOVER = 3.45;
const alienAbduction: Scenes['alien-abduction'] = (kit, show) => {
  const { x, z, yaw, kart } = show.at, { random, spread } = kit;
  const ship = new Group();
  ship.add(kit.prop(S.saucer()));
  const glass = kit.lend(show, 'dome', () => new MeshBasicMaterial({ color: 0xa8ecff, transparent: true, opacity: .32, depthWrite: false, toneMapped: false }));
  const lit = [0, 1].map((i) => kit.lend(show, 'lamp' + i, () => new MeshBasicMaterial({ toneMapped: false })));
  const dome = new Mesh(S.dome(), glass);
  dome.position.y = .24;
  ship.add(dome);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * TURN, lamp = new Mesh(S.lamp(), lit[i % 2]);
    lamp.position.set(Math.cos(a) * .93, -.045, Math.sin(a) * .93);
    kit.graphics.outline(lamp, S.lamp());
    ship.add(lamp);
  }
  const light = kit.lend(show, 'beam', beamMaterial);
  const beam = new Mesh(S.beam(), light);
  beam.renderOrder = 4;
  beam.position.y = HOVER - .2;
  const cargo = kart ? copyKart(kart) : new Group();
  cargo.rotation.order = 'YXZ';
  show.root.add(ship, beam, cargo);
  // Leaves sideways across the view, so the exit is always seen.
  const side = towardEye(kit, show) + Math.PI / 2;
  let motes = 0;
  return (t, dt) => {
    const arrive = 1 - (1 - part(t, 0, .3)) ** 3, leave = part(t, 1.38, SHOW - .05) ** 2.4;
    const bob = kit.calm ? 0 : .06 * Math.sin(t * 9);
    ship.position.set(-Math.sin(side) * (1 - arrive) * 5 + Math.sin(side) * leave * 9, HOVER + (1 - arrive) * 4 + leave * 6 + bob, -Math.cos(side) * (1 - arrive) * 5 + Math.cos(side) * leave * 9);
    ship.rotation.set(0, t * 3, 0);
    ship.rotation.z = (1 - arrive) * .4 - leave * .5;
    size(ship, .25 + .75 * Math.min(1, arrive * 1.6) - leave * .7);
    const on = Math.floor(t * (kit.calm ? 2 : 7)) % 2;
    lit.forEach((l, i) => l.color.setHex(i === on ? 0xfff04a : 0xff4f8e));
    const open = smooth(part(t, .24, .38)) * (1 - smooth(part(t, 1.24, 1.38)));
    beam.visible = open > .01;
    beam.scale.set(open, HOVER - .24, open);
    light.uniforms.time.value = kit.calm ? 0 : t;
    light.uniforms.open.value = open;
    const lift = part(t, .34, 1.26), up = lift ** 1.7;
    size(cargo, lift < 1 ? 1 - .86 * lift ** 2.2 : 0);
    cargo.position.y = up * (HOVER - .3);
    cargo.rotation.set(.22 * Math.sin(t * 7) * Math.min(1, lift * 4), yaw + lift * lift * 6, .2 * Math.sin(t * 5.3) * Math.min(1, lift * 4));
    for (motes += dt * open * 34; motes > 1; motes--) {
      const a = random() * TURN, r = .3 + random() * .85;
      kit.pool('twinkle').add(show.owner, { x: x + Math.cos(a) * r, y: .1, z: z + Math.sin(a) * r, vy: 2.5 + random() * 2.5, vx: -Math.cos(a) * r * .8, vz: -Math.sin(a) * r * .8, size: .13 + random() * .12,
        mode: 'face', spin: spread(3), life: .5, color: kit.pick([0xd8ff8a, 0x7dffa0, 0xffffff]) });
    }
  };
};

const chickenBurst: Scenes['chicken-burst'] = (kit, show) => {
  const { x, z } = show.at, { random, spread } = kit;
  const count = kit.calm ? 5 : 7;
  const birds = Array.from({ length: count }, (_, i) => {
    const a = (i + random() * .5) / count * TURN, v = 2.3 + random() * 1.5;
    return { x: Math.cos(a) * .35, y: .75, z: Math.sin(a) * .35, vx: Math.cos(a) * v, vy: 5.2 + random() * 2.6, vz: Math.sin(a) * v, a, size: .78 + random() * .24, beat: random() * 6, roll: spread(1) };
  });
  for (let i = 0; i < 42; i++) {
    const a = random() * TURN, v = 2 + random() * 5;
    kit.pool('feather').add(show.owner, { x, y: .9, z, vx: Math.cos(a) * v, vy: 3 + random() * 6, vz: Math.sin(a) * v, drag: 2.4, gravity: 5, size: .26 + random() * .22, spin: spread(6), yaw: random() * 6,
      life: 1.1 + random() * .65, color: kit.pick([0xffffff, 0xfff1d8, 0xffe0b0]) });
  }
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TURN;
    kit.pool('puff').add(show.owner, { x, y: .7, z, vx: Math.cos(a) * 4, vy: 1 + random() * 2, vz: Math.sin(a) * 4, drag: 4, size: .5, grow: 1.9, yaw: a, life: .5, color: 0xfffaf0 });
  }
  let last = 0;
  return (t) => {
    const dt = t - last;
    last = t;
    const shrink = Math.min(1, part(t, 0, .12) + .2) * (1 - part(t, 1.55, SHOW - .03) ** 2);
    if (shrink < .02) return;
    for (const b of birds) {
      b.vy -= 13.5 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const rest = b.size * .54;
      const down = b.y < rest;
      // Lands running, with little hops.
      if (down) { b.y = rest; b.vy = 1.9 + 1.2 * Math.abs(b.roll); }
      const air = clamp((b.y - rest) / .8);
      const flap = kit.calm ? .4 : Math.sin(t * 34 + b.beat) * (.55 + .5 * air);
      const run = .16 * Math.sin(t * 26 + b.beat) * (1 - air);
      q.setFromEuler(e.set(-.35 * air * Math.sign(b.vy), Math.PI / 2 - b.a, run + b.roll * .3 * air, 'YXZ'));
      m.compose(p.set(x + b.x, b.y, z + b.z), q, s.setScalar(b.size * shrink));
      kit.pool('chicken').draw(show.owner, m, WHITE);
      for (const side of [0, 1]) {
        part4.compose(p.set(side ? -.25 : .25, .05, -.02), q.setFromEuler(e.set(0, side ? Math.PI : 0, flap + .25, 'YXZ')), s.setScalar(1));
        kit.pool('wing').draw(show.owner, part4.premultiply(m), WHITE);
      }
    }
  };
};

const vortexMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, uniforms: { time: { value: 0 } },
  vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */ `
    varying vec2 vP; uniform float time;
    void main() {
      float r = length(vP);
      float a = atan(vP.y, vP.x);
      // Spiral arms in flat inks, with ragged tips.
      float arm = sin(a * 3. + 9. * log(r + .05) + time * 11.);
      float fine = sin(a * 5. + 14. * log(r + .05) + time * 15.);
      float reach = .84 + .12 * arm + .04 * fine;
      if (r > reach) discard;
      vec3 c = vec3(.05, .008, .16);
      if (arm > -.25) c = vec3(.23, .03, .62);
      if (arm > .3) c = vec3(.75, .08, .85);
      if (arm > .72) c = r < .62 ? vec3(1., .5, .12) : vec3(.2, .62, 1.);
      if (r < .5 && fine > .55) c = vec3(1., .85, .45);
      if (r > reach - .045) c = vec3(.012, .008, .05);
      gl_FragColor = vec4(c, .97);
      #include <colorspace_fragment>
    }`,
});
const disc = new PlaneGeometry(2, 2);
const HOLE = 1.9;
const blackHole: Scenes['black-hole'] = (kit, show) => {
  const { x, z, yaw, kart } = show.at, { random, spread } = kit;
  const swirl = kit.lend(show, 'vortex', vortexMaterial);
  const dark = kit.lend(show, 'dark', () => new MeshBasicMaterial({ color: 0x030108, toneMapped: false }));
  const edge = kit.lend(show, 'edge', () => new MeshBasicMaterial({ color: 0xffe9b0, side: BackSide, toneMapped: false }));
  const eye = new Group();
  eye.position.y = HOLE;
  const plane = new Mesh(disc, swirl), core = new Mesh(S.orb(), dark), rim = new Mesh(S.orb(), edge);
  rim.scale.setScalar(1.13);
  core.add(rim);
  plane.renderOrder = 4;
  eye.add(plane, core);
  // Outer group turns round the hole and stretches, inner keeps the kart's own heading.
  const pull = new Group(), cargo = kart ? copyKart(kart) : new Group();
  cargo.rotation.y = yaw;
  pull.add(cargo);
  show.root.add(eye, pull);
  const bits = Array.from({ length: kit.calm ? 14 : 34 }, () => ({ a: random() * TURN, r: 1.5 + random() * 1.7, start: random() * .75, tilt: spread(.5), size: .12 + random() * .2, color: new Color(kit.pick([0xffd04a, 0xff7ad9, 0x7ff0ff, 0xffffff, 0xb68cff])) }));
  let popped = false;
  return (t) => {
    const open = pop(part(t, 0, .24)), shut = part(t, 1.2, 1.42);
    const k = Math.max(0, open * (1 - shut * shut));
    eye.lookAt(kit.eye);
    // Tipped back, so it reads as a disc round a ball.
    plane.rotation.x = -.62;
    size(plane, k * 1.95 * (1 - .15 * shut));
    size(core, k * .5 * (1 + .06 * Math.sin(t * 20) * (kit.calm ? 0 : 1)));
    swirl.uniforms.time.value = (kit.calm ? .3 : 1) * t * (1 + t * .5);
    const fall = part(t, .14, 1.16), near = fall ** 2.1;
    pull.visible = fall < 1;
    if (pull.visible) {
      // Swings round the hole in the plane facing the camera, thinner and longer as it falls in.
      const swing = near * TURN * 1.15, r = HOLE * (1 - near) ** .8;
      c.set(kit.eye.x - x, 0, kit.eye.z - z).normalize();
      const right = p.set(c.z, 0, -c.x);
      pull.position.set(right.x * Math.sin(swing) * r, HOLE - Math.cos(swing) * r, right.z * Math.sin(swing) * r);
      pull.quaternion.setFromAxisAngle(c, -swing).multiply(q.setFromAxisAngle(s.set(0, 1, 0), near * 4));
      const small = Math.max(.02, (1 - near) ** .9);
      pull.scale.set(small * (1 - .35 * near), small * (1 + 1.4 * near), small * (1 - .35 * near));
    }
    for (const b of bits) {
      const f = part(t, b.start, b.start + .5);
      if (f <= 0 || f >= 1 || shut > 0) continue;
      const a = b.a + f * f * 5, r = b.r * (1 - f * f);
      m.compose(p.set(x + Math.cos(a) * r, HOLE + Math.sin(a * 1.3) * r * .55 + b.tilt * (1 - f), z + Math.sin(a) * r), q.setFromEuler(e.set(a, a * 1.3, 0)), s.setScalar(b.size * Math.min(1, f * 6) * (1 - .5 * f)));
      kit.pool('twinkle').draw(show.owner, m, b.color);
    }
    if (t < 1.4 || popped) return;
    popped = true;
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * TURN, v = 7 + random() * 3;
      kit.pool('spark').add(show.owner, { x, y: HOLE, z, vx: Math.cos(a) * v, vy: spread(3.5), vz: Math.sin(a) * v, drag: 3, mode: 'along', size: .5, life: .24 + random() * .14, color: kit.pick([0xffffff, 0xff9df0, 0x9ae8ff]) });
    }
    kit.pool('twinkle').add(show.owner, { x, y: HOLE, z, size: 2.6, mode: 'face', life: .24, color: 0xffffff });
    for (let i = 0; i < 7; i++) kit.pool('glowPuff').add(show.owner, { x, y: HOLE, z, vx: spread(3), vy: spread(2.4), vz: spread(3), drag: 3, size: .3, grow: 1.6, yaw: random() * 6, life: .4, color: kit.pick([0x5a2be0, 0xc23ce0]) });
  };
};

const soulDeparture: Scenes['soul-departure'] = (kit, show) => {
  const { x, z, yaw, kart } = show.at, { random, spread } = kit;
  const skin = kit.lend(show, 'ghost', ghostMaterial), line = kit.lend(show, 'ghostInk', ghostInk);
  const soul = new Group();
  if (kart) soul.add(copyDriver(kart));
  const robe = new Mesh(S.robe(), skin);
  robe.scale.setScalar(.01);
  soul.add(robe);
  kit.graphics.outline(robe, S.robe());
  haunt(soul, skin, line);
  // Rests above whatever the driver is wearing.
  const top = kart ? new Box3().setFromObject(soul).max.y : 1.6;
  const ring = new Mesh(S.halo(), kit.lend(show, 'halo', () => new MeshBasicMaterial({ color: 0xffe45c, transparent: true, toneMapped: false })));
  ring.position.set(0, top + .14, -.2);
  ring.rotation.x = .22;
  ring.renderOrder = 6;
  soul.add(ring);
  show.root.add(soul);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TURN;
    kit.pool('puff').add(show.owner, { x: x + Math.cos(a) * .4, y: .3, z: z + Math.sin(a) * .4, vx: Math.cos(a) * 2.6, vy: .5, vz: Math.sin(a) * 2.6, drag: 3.2, size: .4, grow: 1.8, yaw: a, life: .7, color: 0xd8f6ff });
  }
  let motes = 0;
  return (t, dt) => {
    const face = towardEye(kit, show);
    const turn = smooth(part(t, .05, .5));
    const away = Math.atan2(Math.sin(face - yaw), Math.cos(face - yaw));
    const float = kit.calm ? 0 : Math.sin(t * 5);
    soul.position.y = -.1 + 1.85 * smooth(part(t, 0, SHOW)) + .25 * part(t, 1.2, SHOW) ** 2;
    soul.position.x = float * .1 * Math.cos(face);
    soul.position.z = -float * .1 * Math.sin(face);
    soul.rotation.set(0, yaw + away * turn, float * .07);
    const thin = part(t, 1.35, SHOW - .04);
    soul.scale.set(1.3 * (1 - .35 * thin), 1.3 * (1 + .25 * thin), 1.3 * (1 - .35 * thin));
    // The tail trails behind the sway.
    robe.rotation.z = kit.calm ? 0 : -.16 * Math.sin(t * 5 - .9);
    const fade = smooth(part(t, 0, .16)) * (1 - thin);
    skin.uniforms.fade.value = line.uniforms.fade.value = fade;
    skin.uniforms.time.value = kit.calm ? 0 : t;
    (ring.material as MeshBasicMaterial).opacity = fade;
    for (motes += dt * 16; motes > 1; motes--) {
      kit.pool('twinkle').add(show.owner, { x: x + spread(.45), y: soul.position.y + .1 + random() * .5, z: z + spread(.45), vy: .5, size: .12 + random() * .12, mode: 'face', life: Math.min(.55, SHOW - t), spin: spread(2), color: kit.pick([0xffffff, 0xa8f2ff]) });
    }
  };
};

export const BUILD: Scenes = {
  'comic-boom': comicBoom, rip, 'alien-abduction': alienAbduction, 'chicken-burst': chickenBurst, 'black-hole': blackHole, 'soul-departure': soulDeparture,
};
