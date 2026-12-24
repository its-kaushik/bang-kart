import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry, TubeGeometry, Vector3, QuadraticBezierCurve3, LineCurve3, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Graphics } from '../cel';
import { Sculpt, box, cyan, disc, gold, ink, loft, plate, quarter, ring, sides, white } from '../drivers/sculpt';
import { FITS, type HeadgearId } from './fits';

/** What the wearer is doing. Omit everything for a plain idle. */
export interface HeadgearMotion {
  /** Forward speed in m/s. */
  speed?: number;
  /** Turns on the showroom-only moves. */
  garage?: boolean;
  /** Reduced motion: holds the still pose. */
  still?: boolean;
}

/** In centimetres, +Y up and +Z forward, with the origin where it touches the head. */
class Hat {
  readonly solid = new Sculpt();
  readonly marks = new Sculpt();
  /** Drawn at full brightness, for the halo only. */
  readonly glow = new Sculpt();
  readonly moving = { solid: new Sculpt(), marks: new Sculpt(), glow: new Sculpt() };
  constructor(readonly pivot: readonly [number, number, number] = [0, 0, 0]) {}
}

const red = 0xf0182d, blush = 0xff6a68, brass = 0xffb21a, amber = 0xd9780c;

function turboProp() {
  const hat = new Hat([0, 17, 0]);
  const { solid: s, marks: d, moving: m } = hat;
  s.add(disc(11, 4, 9), gold, 0, 1.5, 0);
  s.add(ring(9.4, 1.5), amber, 0, 3.4, 0);
  s.add(disc(3.6, 14, 3), gold, 0, 9, 0);
  d.add(box(1.5, 9, 1, .4), 0xffe07a, -1.4, 9, -3.1);
  d.add(box(1.5, 9, 1, .4), 0xffe07a, 1.4, 9, 3.1);
  m.solid.oval(gold, 0, 18, 0, 5.4, 5, 5.4);
  m.solid.oval(amber, 0, 22.4, 0, 2.4, 2, 2.4);
  for (const side of sides) {
    // Broad paddles, narrow at the hub, each pitched the opposite way like a real prop.
    const blade = plate([[2, -2.4], [9, -5.6], [19, -8.6], [28, -8.2], [33.4, -4.4], [34.6, 0],
      [33.4, 4], [28, 6.8], [19, 6.6], [9, 4.4], [2, 2.4]], 2.2, .9).rotateX(quarter);
    m.solid.add(side > 0 ? blade : blade.rotateY(Math.PI), red, 0, 18, 0, 0, side * .46);
    const shine = plate([[13, 1.4], [27, 2.4], [30, .6], [27, -.4], [13, -.6]], .5, 0).rotateX(quarter);
    m.marks.add(side > 0 ? shine : shine.rotateY(Math.PI), blush, 0, 19.7, 0, 0, side * .46);
  }
  return hat;
}

/** One curved block of the halo, as a box section swept round part of a circle. */
function arc(from: number, to: number, inner: number, outer: number, height: number) {
  const shape: [number, number][] = [];
  const steps = Math.max(2, Math.ceil((to - from) / .16));
  for (let i = 0; i <= steps; i++) {
    const a = from + (to - from) * i / steps;
    shape.push([Math.cos(a) * outer, Math.sin(a) * outer]);
  }
  for (let i = steps; i >= 0; i--) {
    const a = from + (to - from) * i / steps;
    shape.push([Math.cos(a) * inner, Math.sin(a) * inner]);
  }
  return plate(shape, height, 0).rotateX(quarter);
}

function glitchHalo() {
  const hat = new Hat();
  const deep = 0x0aa3bd, pale = 0xb4fbff;
  // Radians. The gaps differ on purpose, so it looks broken rather than dashed.
  const pieces = [[.08, .92, 0], [1.08, 1.72, 1.6], [1.86, 2.9, 0], [3.08, 3.6, -1.7], [3.76, 4.62, 0], [4.76, 5.3, 1.3], [5.46, 6.12, -.6]] as const;
  for (const [i, [from, to, lift]] of pieces.entries()) {
    const into = i === 4 ? hat.moving.glow : hat.glow;
    into.add(arc(from, to, 20, 26, 6), i % 3 === 1 ? deep : cyan, 0, lift, 0);
    into.add(arc(from + .07, to - .07, 25.8, 26.7, 2.2), i % 3 === 1 ? cyan : pale, 0, lift + .7, 0);
  }
  for (const [angle, r, y, size, colour] of [[.2, 32, 5, 5, cyan], [1, 30, -4, 3.4, deep], [2.5, 32, -3, 4.6, cyan], [2.95, 33, 5.5, 3.2, pale],
    [3.7, 32, 4, 5, deep], [4.35, 31, -4.5, 3.6, cyan], [5.15, 32, 5, 4, pale], [5.9, 33, -3, 4.4, cyan]] as const) {
    hat.glow.box(colour, size, size, size, Math.cos(angle) * r, y, Math.sin(angle) * r, .2 - angle);
  }
  return hat;
}

function duckPilot() {
  const hat = new Hat([0, 13, -8]);
  const { solid: s, marks: d, moving: m } = hat;
  const yellow = 0xffd21c, shade = 0xf5ab08, orange = 0xff7415, leather = 0x7b3f26, lens = 0x4bb9ff, scarf = 0xf01f38;
  s.oval(yellow, 0, 6.5, -1, 14.5, 8, 17);
  s.add(loft([[0, 6, 6, 0], [6, 4.4, 3.6, -3], [10, 1, 1, -6]], 12), yellow, 0, 8, -14);
  for (const x of sides) {
    s.oval(shade, 13 * x, 7.5, -3, 3, 5, 9.5, 0, x * .12, .14);
    d.oval(ink, 6.6 * x, 24, 11, 1.7, 2.5, 1.3, 0, x * .5);
    d.oval(white, 6.3 * x, 25, 12.1, .7, .8, .5);
    // Goggles pushed up on the forehead, clear of the eyes.
    s.add(disc(5.3, 3.6).rotateX(quarter), gold, 5.4 * x, 31.4, 8.4, x * .3, -.6);
    d.add(disc(3.9, 4.4).rotateX(quarter), lens, 5.4 * x, 31.5, 8.7, x * .3, -.6);
    d.oval(white, 4.4 * x, 33.6, 10.4, 1.1, 1.3, .7);
  }
  s.oval(yellow, 0, 23, 2, 11.4, 11, 11.4);
  s.add(new TorusGeometry(11.3, 1.9, 6, 24).rotateX(quarter), leather, 0, 27.6, .6, 0, -.36);
  s.oval(orange, 0, 21.5, 14.4, 5.4, 1.7, 5.2, 0, 0, -.12);
  s.oval(0xe95408, 0, 19.4, 13, 3.9, 1.3, 3.8);
  s.add(ring(8.6, 2.9), scarf, 0, 13.6, 1);
  m.solid.oval(scarf, 0, 13, -9, 3.6, 3.4, 3);
  // Both stream to one side, clear of the body, so they read from behind and in front.
  for (const [angle, length, back, colour] of [[.2, 25, .5, scarf], [-.32, 20, .75, 0xc70f2b]] as const) {
    m.solid.add(plate([[0, -2.2], [length * .5, -3.4], [length, -5.6], [length - 4.4, -.4], [length + 1, 4.6], [length * .5, 3], [0, 2.2]], 1.6, .4)
      .rotateZ(angle).rotateY(back), colour, 1, 13.4, -9);
  }
  return hat;
}

/** A flared band with a shaped top edge, closed on both sides so the inside is visible too. */
function crownWall(radius: number, flare: number, thickness: number, top: (angle: number) => number, segments = 60) {
  const pos: number[] = [];
  const at = (i: number, high: boolean, inside: boolean) => {
    const a = i / segments * 2 * Math.PI;
    const y = high ? top(a) : 0;
    const r = radius + flare * y - (inside ? thickness : 0);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const quad = (a: number[], b: number[], c: number[], e: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...e);
  for (let i = 0; i < segments; i++) {
    quad(at(i, false, false), at(i + 1, false, false), at(i + 1, true, false), at(i, true, false));
    quad(at(i + 1, false, true), at(i, false, true), at(i, true, true), at(i + 1, true, true));
    quad(at(i, true, false), at(i + 1, true, false), at(i + 1, true, true), at(i, true, true));
    quad(at(i, false, true), at(i + 1, false, true), at(i + 1, false, false), at(i, false, false));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function crookedCrown() {
  const hat = new Hat([0, 0, 0]);
  const { solid: s, marks: d } = hat.moving;
  const points = 5, radius = 20, flare = .24;
  const peak = (a: number) => {
    // Straight flanks to a sharp point at the front, with one at each fifth of a turn.
    const t = Math.abs(((a * points / (2 * Math.PI) + .5) % 1 + 1) % 1 - .5) * 2;
    return 25 - 15 * Math.min(1, t * 1.12);
  };
  s.add(crownWall(radius, flare, 2.6, peak), gold);
  s.add(ring(radius + .2, 2.1), brass, 0, 1.6, 0);
  d.add(ring(radius + 1.6, .8), 0xffe27a, 0, 7.4, 0);
  for (let i = 0; i < points; i++) {
    const a = i / points * 2 * Math.PI;
    const r = radius + flare * 25 - 1;
    s.oval(brass, Math.sin(a) * r, 26.4, Math.cos(a) * r, 3.7, 3.7, 3.7);
  }
  // The chase camera only ever sees the back, so the stone is repeated there.
  for (const turn of [0, Math.PI]) {
    const y = turn ? 9 : 12, r = radius + flare * y;
    const gem = (size: number) => plate([[0, 7.4], [5, 3.6], [5, -3.6], [0, -7.4], [-5, -3.6], [-5, 3.6]].map(([x, v]) => [x * size, v * size]), 2.6, .8);
    const sin = Math.sin(turn), cos = Math.cos(turn);
    s.add(gem(1.12), 0xb3081f, sin * r, y, cos * r, turn, -.23);
    d.add(gem(.76), 0xff2338, sin * (r + 1.5), y + .2, cos * (r + 1.5), turn, -.23);
    d.add(plate([[-2.6, 3.6], [.4, 4.8], [-1, 1], [-3, .4]], .4, 0), 0xffa3a4, sin * (r + 3.8), y + .6, cos * (r + 3.8), turn, -.23);
  }
  return hat;
}

function windUp() {
  const hat = new Hat([0, 0, 0]);
  const { solid: s } = hat, { solid: m, marks: d } = hat.moving;
  const key = 0xff9712;
  s.add(disc(9.4, 4, 8), gold, 0, 1.4, 0);
  s.add(disc(6.4, 3.4), amber, 0, 4.4, 0);
  m.add(disc(3.7, 14), gold, 0, 11, 0);
  m.add(ring(4, 1.2), amber, 0, 15.6, 0);
  m.add(box(9, 9, 7, 2), key, 0, 23.4, 0);
  for (const x of sides) {
    m.add(new TorusGeometry(9.2, 4.2, 8, 24).scale(1.08, 1, .9), key, x * 12.4, 25, 0);
    for (const z of sides) d.add(new TorusGeometry(9.4, .8, 5, 12, 1.5), 0xffd45c, x * 12.4, 25.4, z * 3.4, 0, 0, z > 0 ? 1.1 : 1);
  }
  return hat;
}

function periscope() {
  const hat = new Hat([0, 0, 0]);
  const { solid: s } = hat, { solid: m, marks: d } = hat.moving;
  s.add(disc(12.6, 4, 11.4), white, 0, 1.4, 0);
  s.add(ring(11.2, 1.1), 0xc9b9a4, 0, 3.4, 0);
  for (let i = 0; i < 6; i++) hat.marks.oval(0x3976ff, Math.sin(i * Math.PI / 3) * 9.4, 3.6, Math.cos(i * Math.PI / 3) * 9.4, 1.5, 1, 1.5);
  const r = 6.6;
  const stripe = (i: number) => i % 2 ? white : red;
  for (let i = 0; i < 3; i++) m.add(disc(r, 6), stripe(i), 0, 6 + i * 6, 0);
  // Quarter bend in three stripes, then the eyepiece looking forward.
  const bend = new QuadraticBezierCurve3(new Vector3(0, 21, 0), new Vector3(0, 31.6, 0), new Vector3(0, 31.6, 10));
  for (let i = 0; i < 3; i++) {
    const cut = [i / 3, (i + 1) / 3].map(t => bend.getPoint(t));
    const middle = bend.getPoint((i + .5) / 3).multiplyScalar(2).addScaledVector(cut[0], -.5).addScaledVector(cut[1], -.5);
    m.add(new TubeGeometry(new QuadraticBezierCurve3(cut[0], middle, cut[1]), 4, r, 16), stripe(i + 1));
  }
  m.add(new TubeGeometry(new LineCurve3(new Vector3(0, 31.6, 10), new Vector3(0, 31.6, 15)), 1, r, 16), red);
  m.add(disc(8.6, 6.4, 9.2).rotateX(quarter), brass, 0, 31.6, 17);
  m.add(new TorusGeometry(8.1, 1.7, 8, 24), gold, 0, 31.6, 20.4);
  d.add(disc(7, 1).rotateX(quarter), 0x1746b8, 0, 31.6, 20.2);
  d.oval(0x2f9bff, 0, 31.6, 20.4, 6.2, 6.2, 1.8);
  d.oval(0xc8f0ff, -2.2, 34, 21.9, 1.9, 2.5, .6, -.6);
  return hat;
}

const BUILD: Record<HeadgearId, () => Hat> = {
  'turbo-prop': turboProp, 'glitch-halo': glitchHalo, 'duck-pilot': duckPilot,
  'crooked-crown': crookedCrown, 'wind-up': windUp, periscope,
};

// Both materials are shared by every hat on every kart. Graphics turns the first into its toon version.
const paint = new MeshStandardMaterial({ vertexColors: true });
const bright = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });

interface Layer { all: BufferGeometry; hull: BufferGeometry; bright: boolean }

function layers({ solid, marks, glow }: { solid: Sculpt; marks: Sculpt; glow: Sculpt }, at: readonly number[]) {
  const out: Layer[] = [];
  const build = (s: Sculpt) => s.build().translate(-at[0], -at[1], -at[2]);
  if (!solid.empty) {
    const hull = build(solid);
    out.push({ all: marks.empty ? hull : mergeGeometries([hull, build(marks)]), hull, bright: false });
  }
  if (!glow.empty) {
    const all = build(glow);
    out.push({ all, hull: all, bright: true });
  }
  return out;
}

function bake(id: HeadgearId) {
  const hat = BUILD[id]();
  return { pivot: hat.pivot, still: layers(hat, [0, 0, 0]), moving: layers(hat.moving, hat.pivot) };
}

// As with drivers, one lazy set of shapes per design for the life of the page.
const shapes = new Map<HeadgearId, ReturnType<typeof bake>>();
let lid: BufferGeometry | undefined;

const PROP_IDLE = 5, PROP_CAP = 17;
/** Decaying swing from 1 to 0. */
const settle = (t: number, seconds: number, swings: number) =>
  t < seconds ? Math.cos(t / seconds * Math.PI * 2 * swings) * (1 - t / seconds) ** 2 : 0;
const KNOCK = .8;
const ease = (w: number) => w * w * (3 - 2 * w);

function move(id: HeadgearId, part: Object3D, pivot: readonly number[], t: number, spin: number, m: HeadgearMotion, knock = KNOCK) {
  part.position.set(pivot[0], pivot[1], pivot[2]);
  part.rotation.set(0, 0, 0);
  if (m.still) return;
  // 1 just after a hit, swinging back to 0.
  const shaken = settle(knock, KNOCK, 2.5);
  if (id === 'turbo-prop') part.rotation.y = spin;
  else if (id === 'glitch-halo') {
    // Slides out along its own direction and back, never quickly.
    const out = 1.6 + 1.6 * Math.sin(t * 1.7) + 4 * Math.abs(shaken);
    part.position.set(Math.cos(4.19) * out, .6 * Math.sin(t * 1.1), Math.sin(4.19) * out);
  } else if (id === 'duck-pilot') {
    const rush = Math.min(1, Math.abs(m.speed ?? 0) / 20);
    part.rotation.x = .3 * rush + .05 * Math.sin(t * (2 + 7 * rush));
    part.rotation.z = .05 * Math.sin(t * 1.6) + .3 * shaken;
  } else if (id === 'crooked-crown') {
    part.rotation.z = .16 * settle(t, .8, 1.5) + .14 * shaken;
  } else if (id === 'wind-up') {
    // A quick quarter turn, held for a moment, then unwinding.
    const w = t % 6 - 1;
    part.rotation.z = .14 * shaken;
    part.rotation.y = quarter * (w < 0 ? 0 : w < .3 ? ease(w / .3) : w < .6 ? 1 : w < 3.4 ? 1 - ease((w - .6) / 2.8) : 0);
  } else if (id === 'periscope') {
    // Ducks after a hit.
    part.position.y = -4 * Math.abs(shaken);
    if (!m.garage) return;
    const w = t % 7;
    part.rotation.y = w > 1 && w < 5 ? .55 * Math.sin((w - 1) / 4 * Math.PI * 2) * Math.sin((w - 1) / 4 * Math.PI) : 0;
  }
}

/**
 * Puts a hat on a driver. `head` is the group the kart turns: the rider's `head`, or KartView's
 * own head for Rookie. Null for None and unknown IDs, which leave the driver untouched.
 */
export function mountHeadgear(id: string, driverId: string, head: Object3D, graphics: Graphics) {
  if (!Object.hasOwn(BUILD, id)) return null;
  const key = id as HeadgearId;
  let shape = shapes.get(key);
  if (!shape) shapes.set(key, shape = bake(key));
  const wearer = Object.hasOwn(FITS, driverId) ? FITS[driverId as keyof typeof FITS] : FITS.rookie;
  const fit = { ...wearer.seat, ...wearer.hats?.[key] };

  // Riders gesture with their face group, so hats go inside it. Rookie has only the enlarged head.
  const face = head.children.find(o => o instanceof Group && !(o.name.startsWith('headgear'))) ?? null;
  const root = new Group();
  root.name = 'headgear:' + key;
  const scale = face ? .01 : .01 / head.scale.x;
  root.scale.setScalar(scale);
  if (!face) root.position.set(0, 17 * scale, 5 * scale);
  // Capybara's hats that perch on the fruit wobble with it.
  const perch = fit.perch && face ? face.children.find(o => o instanceof Group) : undefined;
  if (perch) root.position.copy(perch.position).negate();
  (perch ?? face ?? head).add(root);

  const seat = new Group();
  seat.position.set(fit.x ?? 0, fit.y, fit.z ?? 0);
  seat.rotation.set(fit.pitch ?? 0, fit.yaw ?? 0, fit.roll ?? 0);
  seat.scale.setScalar(fit.scale ?? 1);
  const part = new Group();
  seat.add(part);
  root.add(seat);

  const skin: Mesh[] = [];
  const attach = (parent: Group, all: BufferGeometry, hull: BufferGeometry, glow = false) => {
    const mesh = new Mesh(all, glow ? bright : paint);
    mesh.castShadow = mesh.receiveShadow = !glow;
    parent.add(mesh);
    skin.push(mesh);
    graphics.outline(mesh, hull);
  };
  for (const l of shape.still) attach(seat, l.all, l.hull, l.bright);
  for (const l of shape.moving) attach(part, l.all, l.hull, l.bright);
  if (wearer.lid && key !== 'crooked-crown' && key !== 'glitch-halo') {
    lid ??= new Sculpt().add(disc(24.6, 3.4, 23).scale(1, 1, .9), white, 0, 26.4, 0).build();
    attach(root, lid, lid);
  }
  graphics.shade(root);

  // Hide the pieces, not their group: a driver's idle pose switches the group back on every frame.
  const hidden = fit.hideAccent && face
    ? face.children.filter(o => o instanceof Group && o !== root).flatMap(o => o.children).map(object => ({ object, visible: object.visible }))
    : [];
  for (const { object } of hidden) object.visible = false;

  let time = 0, spin = 0, knock = KNOCK, released = false;
  move(key, part, shape.pivot, 0, 0, { still: true });
  const { pivot } = shape;
  return {
    id: key, root, skin,
    /** Advances the hat's own motion by `dt` seconds. */
    update(dt: number, motion: HeadgearMotion = {}) {
      time += dt;
      knock += dt;
      spin = (spin + dt * Math.min(PROP_CAP, PROP_IDLE + Math.abs(motion.speed ?? 0) * .7)) % (Math.PI * 2);
      move(key, part, pivot, time, spin, motion, knock);
    },
    /** Rattles the hat after a hit. */
    jolt() { knock = 0; },
    /** Takes the hat off and puts back anything it hid. Safe to call twice. */
    release() {
      if (released) return;
      released = true;
      root.removeFromParent();
      for (const { object, visible } of hidden) object.visible = visible;
    },
  };
}
