import { readdirSync, readFileSync, statSync } from 'node:fs';
import { Box3, InstancedMesh, Mesh, Quaternion, Scene, Texture, Vector3, type Object3D } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { airAt, FLIP, landsAt, SECOND, type AirKind } from './airFixture';
import { AirFx } from '../src/client/air/airFx';
import { LandingMark, markLook } from '../src/client/air/landingMark';
import { AirPose, AXIS, lowest, swing } from '../src/client/air/pose';
import { rideOf } from '../src/client/air/ride';
import { Airs, landingForce, readAir, type AirView, type Flip } from '../src/client/air/view';
import { AirWatch, type AirCue } from '../src/client/air/watch';
import { AIR_CUES } from '../src/client/audio/airSounds';
import { GameAudio } from '../src/client/audio/gameAudio';
import type { AudioManager } from '../src/client/audio/manager';
import { BODIES } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { ChaseCamera } from '../src/client/chaseCamera';
import { DRIVERS } from '../src/client/drivers';
import { FlairKit } from '../src/client/flair';
import { KartView } from '../src/client/kartView';
import { BAY, BELLSHOT_BAY, deckHeight } from '../src/shared/arenas/bellshot/layout';
import { addFighter, createWorld } from '../src/shared/combat/world';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { segmentHitsBox } from '../src/shared/collision';
import { floorAt } from '../src/shared/relief';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));
beforeAll(() => {
  const pixels = (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'getImageData' ? pixels : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const DT = 1 / 60, FLIPS: Flip[] = ['front', 'back', 'left', 'right'];
const viewAt = (kind: AirKind, t: number): AirView => { const { pose, rules } = airAt(kind, t); return { ...rules, above: pose.y, slope: 0 }; };
const stateAt = (kind: AirKind, t: number): KartState => { const { pose, rules } = airAt(kind, t); return { ...createKart(0, 0, 0), ...pose, vy: rules.rise }; };
const name = (c: AirCue) => (c.kind === 'flip' ? c.flip : c.kind);

describe('the moments of a jump', () => {
  const heard = (kind: AirKind, fps = 60, spoil: (v: AirView, t: number) => AirView | null = (v) => v, from = -.5) => {
    const watch = new AirWatch(), out: string[] = [];
    for (let i = Math.round(from * fps); i < fps * 2; i++) {
      const cue = watch.step(1 / fps, spoil(viewAt(kind, i / fps), i / fps));
      if (cue) out.push(name(cue));
    }
    return out;
  };
  it.each([20, 30, 60, 144])('are each reported once at %i fps', (fps) => {
    expect(heard('jump', fps)).toEqual(['jump', 'land']);
    expect(heard('double', fps)).toEqual(['jump', 'double', 'land']);
    for (const f of FLIPS) expect(heard(f, fps)).toEqual(['jump', f, 'land']);
    expect(heard('drop', fps, (v) => v, 0)).toEqual(['land']);
  });
  it('are not repeated when corrections put the kart back on the ground or give the action back for a moment', () => {
    const ground = (v: AirView, t: number) => (t > .1 && t < .14 ? { ...v, up: false, rise: 0 } : v);
    expect(heard('double', 60, ground)).toEqual(['jump', 'double', 'land']);
    const action = (v: AirView, t: number) => (t > .45 && t < .6 ? { ...v, spare: true } : v);
    expect(heard('double', 60, action)).toEqual(['jump', 'double', 'land']);
    // Landed by the guess, then a tick more of falling from the server.
    const end = landsAt('jump'), again = (v: AirView, t: number) => (t > end + .05 && t < end + .09 ? { ...v, up: true, rise: -8 } : v);
    expect(heard('jump', 60, again)).toEqual(['jump', 'land']);
  });
  it('are not claimed for a jump that was already under way, apart from its landing', () => {
    expect(heard('double', 60, (v) => v, .5)).toEqual(['land']);
  });
  it('forget everything at a knockout', () => {
    expect(heard('jump', 60, (v, t) => (t > .3 && t < 1 ? null : v))).toEqual(['jump']);
  });
  it('call rolling off a ledge nothing', () => {
    expect(heard('kerb')).not.toContain('jump');
    expect(landingForce(1.5)).toBe(0);
    expect(landingForce(8.1)).toBeLessThan(landingForce(11.5));
    expect(landingForce(40)).toBe(1);
  });
});

/** Plays a strip through one pose and calls `look` on every frame. */
function pose(kind: AirKind, look: (p: AirPose, t: number, v: AirView) => void, { fps = 60, body = 'apex', calm = false, to = 2.5, spoil = (v: AirView, _t: number) => v } = {}) {
  const p = new AirPose(), watch = new AirWatch();
  for (let i = -10; i < to * fps; i++) {
    const t = i / fps, v = spoil(viewAt(kind, t), t), cue = watch.step(1 / fps, v);
    if (cue) p.cue(cue, body, calm);
    p.update(1 / fps, v, body, calm);
    look(p, t, v);
  }
  return p;
}
const nose = new Vector3(0, 0, 1), top = new Vector3(0, 1, 0);

describe('flips', () => {
  it('go the way they are called', () => {
    const quarter = (f: Flip) => new Quaternion().setFromAxisAngle(AXIS[f], Math.PI / 2);
    expect(nose.clone().applyQuaternion(quarter('front')).y).toBeCloseTo(-1);
    expect(nose.clone().applyQuaternion(quarter('back')).y).toBeCloseTo(1);
    // +X is the driver's left.
    expect(top.clone().applyQuaternion(quarter('left')).x).toBeCloseTo(1);
    expect(top.clone().applyQuaternion(quarter('right')).x).toBeCloseTo(-1);
  });
  it.each(FLIPS)('%s turns once all the way, without a jerk, and ends upright', (kind) => {
    for (const fps of [30, 60, 144]) {
      const was = new Quaternion(), total = { angle: 0, step: 0, over: 0 };
      const p = pose(kind, (a) => {
        const step = was.angleTo(a.turn);
        total.angle += step;
        total.step = Math.max(total.step, step * fps);
        total.over = Math.min(total.over, top.clone().applyQuaternion(a.turn).y);
        was.copy(a.turn);
      }, { fps });
      expect(total.angle).toBeGreaterThan(6);
      expect(total.angle).toBeLessThan(7.6);
      expect(total.over).toBeLessThan(-.95);
      // Fastest at the start: 1.6 turns per flip length.
      expect(total.step).toBeLessThan(2.4 * Math.PI * 2 / FLIP);
      expect(p.moved || p.busy).toBe(false);
    }
  });
  it('keeps to the clock of the rules', () => {
    pose('front', (p, t) => {
      const share = (t - SECOND) / FLIP;
      if (share > .3 && share < .95) expect(p.angle / (Math.PI * 2)).toBeCloseTo(swing(share), 0.8);
    });
  });
  it('finds its feet when the ground comes too early', () => {
    const end = landsAt('early'), was = new Quaternion();
    let most = 0, done = Infinity;
    const p = pose('early', (a, t) => {
      most = Math.max(most, was.angleTo(a.turn));
      was.copy(a.turn);
      if (t > end && !a.flip) done = Math.min(done, t - end);
    });
    expect(most * 60).toBeLessThan(30);
    expect(done).toBeLessThan(.35);
    expect(p.busy).toBe(false);
  });
  it('goes back the way it came when the server refuses it', () => {
    let far = 0;
    const p = pose('refused', (a) => { far = Math.max(far, a.angle); });
    expect(far).toBeGreaterThan(.2);
    expect(far).toBeLessThan(Math.PI);
    expect(p.flip).toBeNull();
  });
  it('never turns any corner of the kart into the ground', () => {
    for (const kind of [...FLIPS, 'early', 'jump', 'double'] as AirKind[]) pose(kind, (p, t, v) => {
      expect(v.above + liftOf(p) + lowest(p.turn), `${kind} at ${t.toFixed(2)}`).toBeGreaterThan(-1e-6);
    });
  });
});
/** Height added on top of turning about the middle. */
const liftOf = (p: AirPose) => p.shift.y - (.75 - new Vector3(0, .75, 0).applyQuaternion(p.turn).y);

describe('springs', () => {
  const dip = (body: string, calm = false, kind: AirKind = 'jump') => {
    let low = 0, high = 0;
    const end = landsAt(kind);
    pose(kind, (p, t) => { if (t > end) low = Math.min(low, p.ride); else high = Math.max(high, p.ride); }, { body, calm });
    return { low, high };
  };
  it.each(BODIES.map((b) => b.id))('%s hangs from its springs, sinks on landing and settles', (body) => {
    const { low, high } = dip(body), ride = rideOf(body);
    expect(high).toBeGreaterThan(ride.up * .6);
    expect(low).toBeLessThan(-ride.down * .25);
    expect(low).toBeGreaterThanOrEqual(-ride.down * 1.15);
    expect(pose('jump', () => {}, { body }).busy).toBe(false);
  });
  it('differ between bodies, grow with the fall and hold back with reduced motion', () => {
    expect(dip('ruckus').low).toBeLessThan(dip('viper').low * 2);
    expect(dip('apex', false, 'drop').low).toBeLessThan(dip('apex').low);
    expect(dip('apex', true).low).toBeGreaterThan(dip('apex').low * .8);
    let shimmy = 0, others = 0;
    pose('double', (p) => { shimmy = Math.max(shimmy, Math.abs(p.shimmy)); }, { body: 'checkout' });
    pose('double', (p) => { others = Math.max(others, Math.abs(p.shimmy)); }, { body: 'bunker' });
    expect(shimmy).toBeGreaterThan(.1);
    expect(others).toBe(0);
  });
  it('ignore a kerb', () => expect(Math.abs(dip('ruckus', false, 'kerb').low)).toBeLessThan(.02));
});

describe('the whole kart', () => {
  const graphics = new Graphics();
  const look = { headgear: 'wizard', wheels: 'donut' };
  const chassis = (v: KartView) => v.mount.parent!;
  const show = (v: KartView, kind: AirKind, t: number, calm = false) => {
    const watch = new AirWatch();
    v.calm = calm;
    for (let i = -5; i <= Math.round(t * 60); i++) {
      v.air = viewAt(kind, i / 60);
      const cue = watch.step(DT, v.air);
      if (cue) v.airCue(cue);
      v.update(stateAt(kind, i / 60), NO_INPUT, DT, i / 60);
    }
    v.root.updateMatrixWorld(true);
  };
  /** Where the parts of a kart are, seen from its chassis. */
  const parts = (v: KartView) => {
    const inverse = chassis(v).matrixWorld.clone().invert(), out: Vector3[] = [];
    chassis(v).traverse((o: Object3D) => { if (o instanceof Mesh) out.push(new Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inverse)); });
    return out;
  };
  it.each(DRIVERS.map((d) => d.id))('%s, hat and kart turn over as one', (driver) => {
    for (const { id } of driver === 'rookie' ? BODIES : BODIES.slice(0, 1)) {
      const v = new KartView(0xffffff, graphics, 0xffffff, id);
      v.setDriver(driver);
      v.dress(look);
      v.root.updateMatrixWorld(true);
      const still = parts(v), base = v.root.children.find((o) => o.type === 'Group' && o !== chassis(v))!;
      show(v, 'front', SECOND + FLIP * .3);
      expect(top.clone().transformDirection(chassis(v).matrixWorld).y).toBeLessThan(0);
      // Same turn for the running gear, give or take the lean of the springs.
      const [a, b] = [chassis(v), base].map((o) => o.getWorldQuaternion(new Quaternion()));
      expect(a.angleTo(b)).toBeLessThan(.12);
      parts(v).forEach((p, i) => expect(p.distanceTo(still[i])).toBeLessThan(.12));
      v.release();
    }
  });
  it('leaves nothing behind on the ground or after a reset in mid-air', () => {
    const v = new KartView(0xffffff, graphics), fresh = new KartView(0xffffff, graphics);
    const values = (k: KartView) => { const out: number[] = []; k.root.updateMatrixWorld(true); k.root.traverse((o) => out.push(...o.matrixWorld.elements)); return out; };
    show(v, 'left', SECOND + .2);
    v.settle(createKart(0, 0, 0));
    v.root.position.set(0, 0, 0);
    v.root.rotation.set(0, 0, 0);
    const [a, b] = [values(v), values(fresh)];
    // Only the head and the wheels may have turned.
    expect(chassis(v).position.length()).toBe(0);
    expect(chassis(v).quaternion.angleTo(new Quaternion())).toBeLessThan(1e-6);
    expect(a.length).toBe(b.length);
    expect(new Box3().setFromObject(v.root, true).min.y).toBeCloseTo(new Box3().setFromObject(fresh.root, true).min.y, 1);
  });
  it('keeps the shadow on the ground, smaller the higher it is', () => {
    const v = new KartView(0xffffff, graphics), blob = v.root.children.find((o) => o instanceof Mesh)!;
    show(v, 'jump', .36);
    const at = new Vector3().setFromMatrixPosition(blob.matrixWorld);
    expect(at.y).toBeCloseTo(.02, 3);
    expect(blob.scale.x).toBeLessThan(.75);
    show(v, 'jump', 2);
    expect(blob.position.toArray()).toEqual([0, .02, 0]);
    expect(blob.scale.x).toBe(.83);
  });
});

describe('effects', () => {
  const run = (kind: AirKind, { calm = false, body = 'apex', from = -.1, to = 2 } = {}) => {
    const scene = new Scene(), kit = new FlairKit(scene, graphics0, { seed: 5 }), fx = new AirFx(kit), airs = new Airs(() => rules), p = new AirPose();
    kit.calm = calm;
    let rules = airAt(kind, 0).rules, most = 0, smokeUp = 0, dustAfterSecond = 0;
    for (let t = from; t < to; t += DT) {
      const f = airAt(kind, t);
      rules = f.rules;
      const { view, cue } = airs.update(DT, 1, stateAt(kind, t), f.pose.y, 0, true);
      if (cue) p.cue(cue, body, calm);
      p.update(DT, view, body, calm);
      const before = kit.pool('smoke').size;
      fx.update(DT, 1, f.pose, body, view, cue, p, true);
      if (cue && cue.kind !== 'jump' && cue.kind !== 'land') dustAfterSecond += Math.max(0, kit.pool('smoke').size - before);
      kit.update(DT, new Vector3(f.pose.x - 6, 3.5, f.pose.z));
      most = Math.max(most, kit.stats().motes);
      smokeUp = Math.max(smokeUp, kit.pool('smoke').size);
    }
    return { scene, kit, fx, most, smokeUp, dustAfterSecond };
  };
  const graphics0 = new Graphics();
  it('grow from a kerb to a long drop, and end by themselves', () => {
    expect(run('kerb').smokeUp).toBe(0);
    expect(run('jump').most).toBeLessThan(run('drop', { from: 0 }).most + 40);
    for (const kind of ['jump', 'double', ...FLIPS] as AirKind[]) expect(run(kind).kit.stats().motes, kind).toBe(0);
  });
  it('throw no dust for a second jump or a flip', () => {
    for (const kind of ['double', ...FLIPS] as AirKind[]) expect(run(kind).dustAfterSecond).toBe(0);
  });
  it('hold back with reduced motion', () => expect(run('double', { calm: true }).most).toBeLessThan(run('double').most * .7));
  it('go at once when a kart is dropped or the match resets', () => {
    const a = run('double', { to: SECOND + .1 });
    expect(a.kit.stats().motes).toBeGreaterThan(0);
    a.fx.drop(1);
    expect(a.kit.stats().motes).toBe(0);
  });
  it('stay within bounds for eight karts, add no objects as they go, and free them all', () => {
    const scene = new Scene(), kit = new FlairKit(scene, graphics0, { seed: 5 }), fx = new AirFx(kit), p = new AirPose();
    const watches = Array.from({ length: 8 }, () => new AirWatch());
    let before = 0, after = 0, most = 0;
    scene.traverse(() => before++);
    for (let i = 0; i < 400; i++) {
      for (let k = 0; k < 8; k++) {
        const t = (i * DT + k * .1) % 1.3 - .2, f = airAt(FLIPS[k % 4], t), v = { ...f.rules, above: f.pose.y, slope: 0 };
        p.update(DT, v, 'apex', false);
        fx.update(DT, k, { ...f.pose, x: k * 2 }, BODIES[k % 6].id, v, watches[k].step(DT, v), p, k === 0);
      }
      kit.update(DT, new Vector3(0, 3.5, 25));
      most = Math.max(most, kit.stats().motes);
    }
    scene.traverse(() => after++);
    expect(after).toBe(before);
    expect(most).toBeLessThan(330);
    kit.dispose();
    let left = 0;
    scene.traverse((o) => { if (o instanceof InstancedMesh) left++; });
    expect(left).toBe(0);
  });
});

describe('landing mark', () => {
  it('shows only with real height, and closes in on the way down', () => {
    expect(markLook(.2).alpha).toBe(0);
    expect(markLook(1.5).alpha).toBeGreaterThan(.6);
    expect(markLook(3).radius).toBeGreaterThan(markLook(1).radius);
  });
  it('lies on the deck above the ship and on the sand under it, and is freed', () => {
    const scene = new Scene(), mark = new LandingMark(scene), D = BAY.deck;
    const lay = (y: number) => {
      const ground = floorAt(BELLSHOT_BAY, 0, y, 0);
      for (let i = 0; i < 30; i++) mark.update(DT, { x: 0, y, z: 0 }, { ...viewAt('jump', .3), above: y - ground }, BELLSHOT_BAY);
      return { y: mark.mesh.position.y, side: mark.mesh.material.uniforms.edge.value.w as number };
    };
    expect(lay(D.top + 1.5).y).toBeCloseTo(deckHeight(0) + .035);
    expect(lay(D.top + 1.5).side).toBe(D.halfZ);
    expect(lay(1.5).y).toBeCloseTo(.035);
    expect(lay(1.5).side).toBeGreaterThan(1000);
    // On a container it stops at the edge of the roof.
    const box = DEPOT_07.solids.find((s) => s.kind === 'container' && s.colors!.length === 1)!;
    for (let i = 0; i < 30; i++) mark.update(DT, { x: box.x, y: box.height + 1, z: box.z }, { ...viewAt('jump', .3), above: 1 }, DEPOT_07);
    expect(mark.mesh.material.uniforms.edge.value.toArray()).toEqual([box.x, box.z, box.hx, box.hz]);
    mark.clear();
    expect(mark.mesh.visible).toBe(false);
    mark.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

describe('camera', () => {
  const film = (kind: AirKind, fps = 60) => {
    const cam = new ChaseCamera(DEPOT_07.solids), out = { step: 0, roll: 0, climb: 0, sees: true, still: 0 }, watch = new AirWatch();
    cam.camera.aspect = 16 / 9;
    const at = (t: number) => { const k = stateAt(kind, t); k.x -= 20; return k; };
    cam.snap(at(-1));
    let last = 0;
    for (let i = -fps; i < fps * 3; i++) {
      const t = i / fps, k = at(t), cue = watch.step(1 / fps, viewAt(kind, t));
      if (cue?.kind === 'land') cam.land(cue.fall);
      cam.flipping = !!viewAt(kind, t).flip;
      cam.update(k, 1 / fps);
      cam.camera.updateMatrixWorld();
      cam.camera.updateProjectionMatrix();
      const { y } = cam.camera.position;
      if (i === -1) out.still = y;
      if (i >= 0) {
        out.step = Math.max(out.step, Math.abs(y - last) * fps);
        out.climb = Math.max(out.climb, y - out.still);
      }
      last = y;
      out.roll = Math.max(out.roll, Math.abs(new Vector3(1, 0, 0).transformDirection(cam.camera.matrixWorld).y), 1 - Math.min(1, top.clone().transformDirection(cam.camera.matrixWorld).y / .7));
      // The kart, and the road well ahead of it, both stay in the picture.
      for (const p of [new Vector3(k.x, k.y + .7, k.z), new Vector3(k.x + 14, 0, k.z)]) {
        p.project(cam.camera);
        if (Math.abs(p.x) > 1 || Math.abs(p.y) > .95) out.sees = false;
      }
    }
    return { ...out, end: last };
  };
  it.each(['jump', 'double', ...FLIPS] as AirKind[])('stays level and keeps kart and road in view through %s', (kind) => {
    for (const fps of [30, 60]) {
      const f = film(kind, fps);
      expect(f.roll).toBeLessThan(1e-6);
      expect(f.sees).toBe(true);
      expect(f.climb).toBeGreaterThan(.4);
      expect(f.climb).toBeLessThan(kind === 'double' ? 2.3 : 1.2);
      // Slower than the kart itself, which comes down at 8.1 m/s, or 11 after a double jump.
      expect(f.step).toBeLessThan(kind === 'double' ? 9.5 : 7);
      expect(Math.abs(f.end - f.still)).toBeLessThan(.02);
    }
  });
  it('stays under the planks when a kart jumps below the ship', () => {
    const solids = [...BELLSHOT_BAY.solids, ...BELLSHOT_BAY.overhead!];
    for (const kind of ['jump', 'double', 'left'] as AirKind[]) for (const speed of [0, 8, 22, 36]) for (const from of [-30, -16, -8, 0, 6]) {
      const cam = new ChaseCamera([]);
      cam.use(BELLSHOT_BAY);
      // The planks stop a kart at this height too.
      const at = (t: number): KartState => { const k = stateAt(kind, t); return { ...k, x: 0, y: Math.min(k.y, BAY.deck.soffit - 2.4), yaw: 0, vx: 0, vz: speed, z: from + speed * t }; };
      cam.snap(at(-.5));
      for (let t = -.5; t < 1.5; t += DT) {
        cam.update(at(t), DT);
        const { x, y, z } = cam.camera.position;
        for (const s of solids) expect(segmentHitsBox(x, y, z, x, y + 1e-3, z, s, .03), `${kind} at ${speed} m/s from ${from}, ${t.toFixed(2)} s, in a ${s.kind}`).toBe(false);
        if (Math.abs(z) < BAY.deck.halfZ) expect(y).toBeLessThan(BAY.deck.soffit);
      }
    }
  });
  it('does not nod or widen with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const calm = new ChaseCamera([]);
    vi.stubGlobal('matchMedia', undefined);
    calm.snap(stateAt('jump', -1));
    const { fov } = calm.camera;
    for (let t = -.5; t < 1; t += DT) { const k = stateAt('jump', t); k.vx = 0; calm.update(k, DT); expect(calm.camera.fov).toBeCloseTo(fov); }
    const { y } = calm.camera.position;
    calm.land(14);
    calm.update({ ...stateAt('jump', 1), vx: 0 }, DT);
    expect(calm.camera.position.y).toBeCloseTo(y, 2);
  });
});

describe('sound', () => {
  const setup = (mine = 1) => {
    const effects: { key: string; at: unknown; gain: number }[] = [], streams = new Map<string, number>();
    const audio = new Proxy({}, { get: (_, n) => (...a: unknown[]) => {
      if (n === 'effect') effects.push({ key: a[0] as string, at: a[1], gain: (a[2] as { gain: number }).gain });
      if (n === 'stream') streams.set(a[0] as string, Math.max(streams.get(a[0] as string) ?? 0, (a[2] as { gain: number }).gain));
    } }) as unknown as AudioManager;
    const world = createWorld(DEPOT_07, 1);
    for (let i = 0; i < 4; i++) addFighter(world, { name: String(i), at: DEPOT_07.spawns[i] });
    const [me] = world.fighters, now = { kind: 'jump' as AirKind, t: 0 };
    const jumps = (id: number) => (mine ? id === me.id : id !== me.id);
    const sound = new GameAudio(audio, world, me, {
      body: () => 'apex', shown: (f) => f.kart, input: () => NO_INPUT, flair: (f) => ({ trail: 'none', elimination: 'standard', boost: 0, air: viewAt(now.kind, jumps(f.id) ? now.t : -1) }),
    });
    const play = (kind: AirKind, silent = false) => {
      now.kind = kind;
      for (now.t = -.2; now.t < 1.5; now.t += DT) {
        for (const f of world.fighters) if (jumps(f.id)) { f.kart.air = Number(viewAt(kind, now.t).up); f.kart.vx = f.kart.air * 8; }
        sound.frame(DT, silent);
        world.tick++;
      }
      return effects.map((e) => e.key);
    };
    return { effects, streams, play, me };
  };
  const keys = (...ids: (keyof typeof AIR_CUES)[]) => ids.flatMap((id) => AIR_CUES[id].map((c) => c.key));
  it('gives every moment its own sound, once', () => {
    expect(setup().play('jump')).toEqual(keys('jump', 'landLight'));
    expect(setup().play('double')).toEqual(keys('jump', 'double', 'landHeavy'));
    expect(setup().play('front')).toEqual(keys('jump', 'flipFront', 'landLight'));
    expect(setup().play('back')).toEqual(keys('jump', 'flipBack', 'landLight'));
    expect(setup().play('left')).toEqual(keys('jump', 'flipRoll', 'landLight'));
    expect(setup().play('kerb')).toEqual([]);
  });
  it('makes one sound for three rivals who jump together, from where one of them is', () => {
    const { effects, play } = setup(0);
    expect(play('jump')).toEqual(keys('jump', 'landLight'));
    expect(effects.every((e) => e.at !== null)).toBe(true);
  });
  it('says nothing while paused, does not catch up, and keeps tyres quiet in the air', () => {
    const { effects, streams, play, me } = setup();
    play('double', true);
    expect(effects).toEqual([]);
    play('jump');
    expect(streams.get(`kart${me.id}.skid`)).toBeLessThan(.01);
  });
});

it('reads the fields of the jump rules', () => {
  const k = { ...createKart(0, 0, 0, 3), air: 1, vy: -4 };
  expect(readAir(k)).toMatchObject({ up: true, rise: -4, spare: true, flip: null });
  FLIPS.forEach((flip, i) => expect(readAir({ ...k, airActions: 0, flip: i + 1, flipTime: 9 })).toMatchObject({ spare: false, flip, turn: 9 / 27, seconds: .45 }));
});
it('keeps the fixture out of the game', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(`${dir}/${n}`).isDirectory() ? walk(`${dir}/${n}`) : [`${dir}/${n}`]));
  for (const file of walk('src').filter((f) => f.endsWith('.ts'))) expect(readFileSync(file, 'utf8')).not.toMatch(/airFixture|phase-3b4\/preview/);
});
