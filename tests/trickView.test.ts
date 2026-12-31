import { Fog, Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Graphics } from '../src/client/cel';
import { TrickAudio } from '../src/client/audio/trickAudio';
import { TRICK_SOUNDS } from '../src/client/audio/trickSounds';
import { AimControl, RETICLE, type AimKeys } from '../src/client/tricks/aim';
import { extentOf, topAt } from '../src/client/tricks/ground';
import { LaneMark, SpotMarks } from '../src/client/tricks/lanes';
import { SKY, SkyView } from '../src/client/tricks/skyView';
import { StrikeFx } from '../src/client/tricks/strikeFx';
import { FlairKit } from '../src/client/flair/kit';
import { fromLane, inLane, jetAt, OnceOnly, QUIET, wayOut, type AimNow } from '../src/client/tricks/view';
import { BELLSHOT_BAY } from '../src/shared/arenas/bellshot/layout';
import { DEPOT_07 } from '../src/shared/map';
import { fakeRules, laneAt, legalOn, strikeAt } from './trickFixture';

const NOW: AimNow = { yaw: Math.PI / 2, left: 5, total: 5 };
function hand() {
  const page = new EventTarget(), order = vi.fn(), dropFire = vi.fn(), keys: AimKeys = { arrows: true, order, dropFire }, rules = fakeRules(DEPOT_07, () => ({ x: 0, z: 0 }));
  const aim = new AimControl(rules, keys, (px, py) => ({ x: px, z: py }), () => ({ right: { x: 1, z: 0 }, up: { x: 0, z: -1 } }), page as unknown as Window);
  /** Returns whether anyone else would still have heard it. */
  const send = (type: string, props: object = {}) => {
    const later = vi.fn();
    page.addEventListener(type, later, { once: true });
    page.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { repeat: false, ...props }));
    page.removeEventListener(type, later);
    return later.mock.calls.length > 0;
  };
  const open = (settle = true) => { rules.state = NOW; aim.update(1 / 60); if (settle) aim.update(RETICLE.settle); };
  return { aim, rules, keys, order, dropFire, send, open };
}

describe('the hand on the target', () => {
  it('opens where the rules say, and takes the arrows from the wheel until it closes', () => {
    const h = hand();
    h.open();
    expect(h.aim.at!.x).toBeCloseTo(12);
    expect(h.keys.arrows).toBe(false);
    h.rules.state = null;
    expect(h.aim.update(1 / 60)).toBe('closed');
    expect(h.keys.arrows).toBe(true);
    expect(h.order).not.toHaveBeenCalled();
  });
  it('sends one order, where the target is, when Space is let go', () => {
    const h = hand();
    h.open();
    h.send('pointermove', { clientX: 0, clientY: 0 });
    h.send('pointermove', { clientX: 20, clientY: -9 });
    h.send('keyup', { code: 'Space' });
    h.send('keyup', { code: 'Space' });
    expect(h.order.mock.calls).toEqual([[20, -9]]);
  });
  it('never fires for a slow tap, Escape, a lost window, or anything that ended the aim first', () => {
    const tap = hand();
    tap.open(false);
    tap.send('keyup', { code: 'Space' });
    expect(tap.order).not.toHaveBeenCalled();
    for (const how of ['Escape', 'blur', 'rules'] as const) {
      const h = hand();
      h.open();
      if (how === 'rules') { h.rules.state = null; h.aim.update(1 / 60); } else {
        if (how === 'blur') h.send('blur');
        else expect(h.send('keydown', { code: 'Escape' }), 'the menu must not hear it').toBe(false);
        expect(h.dropFire).toHaveBeenCalledOnce();
      }
      h.send('keyup', { code: 'Space' });
      expect(h.order, how).not.toHaveBeenCalled();
    }
  });
  it('lets a second Escape through to the menu', () => {
    const h = hand();
    h.open();
    h.send('keydown', { code: 'Escape' });
    expect(h.send('keydown', { code: 'Escape' })).toBe(true);
  });
  it('moves with a fresh arrow, not one still down from driving, and stays on the map', () => {
    const h = hand();
    h.open();
    const { x } = h.aim.at!;
    expect(h.send('keydown', { code: 'ArrowRight', repeat: true })).toBe(false);
    h.aim.update(.2);
    expect(h.aim.at!.x).toBe(x);
    h.send('keydown', { code: 'ArrowRight' });
    h.aim.update(.2);
    expect(h.aim.at!.x).toBeGreaterThan(x + 2);
    for (let i = 0; i < 120; i++) h.aim.update(1 / 30);
    expect(h.aim.legal).toBe(true);
    expect(h.aim.at!.x).toBeLessThan(DEPOT_07.halfX);
  });
  it('hears nothing once put away for good', () => {
    const h = hand();
    h.open();
    h.aim.dispose();
    h.send('keyup', { code: 'Space' });
    expect(h.order).not.toHaveBeenCalled();
    expect(h.keys.arrows).toBe(true);
  });
});

describe('the view from above', () => {
  for (const map of [DEPOT_07, BELLSHOT_BAY]) for (const [w, h] of [[1280, 720], [1920, 1080], [390, 844]]) it(`shows all of ${map.id} clear of the HUD at ${w}×${h}, and points back at the right place`, () => {
    const sky = new SkyView(), half = extentOf(map), p = new Vector3();
    sky.aim(half, 1, w, h);
    for (const x of [-half.x, half.x]) for (const z of [-half.z, half.z]) {
      p.set(x, 0, z).project(sky.goal);
      const [px, py] = [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h];
      expect(px).toBeGreaterThan(SKY.side - 1);
      expect(px).toBeLessThan(w - SKY.side + 1);
      expect(py).toBeGreaterThan(SKY.top - 1);
      expect(py).toBeLessThan(h - (w <= 640 ? SKY.narrow : SKY.bottom) + 1);
    }
    p.set(7, 0, -5).project(sky.goal);
    const back = sky.under(p.x, p.y, () => 0);
    expect(Math.hypot(back.x - 7, back.z + 5)).toBeLessThan(.05);
  });
  it('gives the camera and the haze back exactly, and cuts for reduced motion', () => {
    const scene = new Scene(), camera = new PerspectiveCamera(62, 16 / 9, .1, 420), sky = new SkyView();
    scene.fog = new Fog(0, 32, 190);
    camera.position.set(3, 4, 5);
    camera.rotation.set(.1, .2, 0);
    const was = [camera.position.toArray(), camera.quaternion.toArray(), camera.fov, camera.near, 32, 190], now = () => [camera.position.toArray(), camera.quaternion.toArray(), camera.fov, camera.near, (scene.fog as Fog).near, (scene.fog as Fog).far];
    sky.aim({ x: 50, z: 40 }, 0, 1280, 720);
    sky.apply(camera, 1 / 60, true, scene);
    expect(sky.share, 'no swoop').toBe(1);
    expect(camera.position.y).toBeGreaterThan(80);
    expect((scene.fog as Fog).near).toBeGreaterThan(camera.position.y);
    sky.release(camera);
    expect(now()).toEqual(was);
    sky.leave();
    for (let i = 0; i < 60; i++) { sky.apply(camera, 1 / 60, false, scene); sky.release(camera); }
    expect(sky.share).toBe(0);
    expect(now()).toEqual(was);
  });
});

describe('the lane', () => {
  it('lies on the deck, on the sand and on container roofs, and nowhere outside', () => {
    const heights = (map: typeof DEPOT_07, x: number, z: number, yaw: number) => {
      const mark = new LaneMark(new Group(), (a, b) => topAt(map, a, b), legalOn(map));
      mark.lay(laneAt(x, z, yaw));
      const p = mark.mesh.geometry.getAttribute('position');
      return Array.from({ length: p.count }, (_, i) => ({ x: p.getX(i), y: p.getY(i), z: p.getZ(i) }));
    };
    const { top, halfZ } = BELLSHOT_BAY.relief!.deck, across = heights(BELLSHOT_BAY, 0, 0, 0);
    expect(across.some((o) => Math.abs(o.z) < halfZ - 2 && Math.abs(o.y - top) < .1)).toBe(true);
    expect(across.some((o) => Math.abs(o.z) > halfZ + 2 && o.y < .1)).toBe(true);
    const roof = DEPOT_07.solids.find((s) => s.kind !== 'wall' && s.kind !== 'slab' && s.height > 4)!;
    expect(heights(DEPOT_07, roof.x, roof.z, 0).some((o) => Math.abs(o.y - roof.height) < .1)).toBe(true);
    // Whatever hangs over the edge is folded away to nothing.
    const edge = heights(DEPOT_07, DEPOT_07.halfX - 3, 0, Math.PI / 2);
    for (let i = 0; i < edge.length; i += 4) {
      const flat = edge.slice(i, i + 4).every((o) => Math.hypot(o.x - edge[i].x, o.z - edge[i].z) < 1e-4);
      if (!flat) expect(Math.min(...edge.slice(i, i + 4).map((o) => o.x))).toBeLessThan(DEPOT_07.halfX);
    }
  });
  it('keeps every mark within its one draw call', () => {
    const marks = new SpotMarks(new Group(), () => 0);
    marks.begin();
    for (let i = 0; i < 100; i++) marks.add(i, 0, 0, 0, 4, 0);
    marks.end();
    expect(marks.mesh.count).toBe(48);
  });
  it('puts the jet over each mark as its bomb is let go', () => {
    const lane = laneAt(3, -4, .7);
    expect(jetAt({ lane, first: 2, last: 3.5, age: 2 })).toBeCloseTo(-17.5);
    expect(jetAt({ lane, first: 2, last: 3.5, age: 3.5 })).toBeCloseTo(17.5);
    let last = -Infinity;
    for (let age = 0; age < 5; age += .05) { const at = jetAt({ lane, first: 2, last: 3.5, age }); expect(at).toBeGreaterThan(last); last = at; }
  });
  it('lets the jet fly off after the last blast, in the picture of whoever is behind it, and then puts it away', () => {
    for (const map of [DEPOT_07, BELLSHOT_BAY]) {
      const root = new Group(), fx = new StrikeFx(root, new FlairKit(new Scene(), new Graphics(), { seed: 5 }), (x, z) => topAt(map, x, z), legalOn(map), () => 0);
      const eye = new PerspectiveCamera(62, 16 / 9, .1, 420), p = new Vector3();
      // A chase camera whose driver called it on the lane ahead.
      eye.position.set(-42, 3.5, 30);
      eye.lookAt(-33, .95, 30);
      eye.updateMatrixWorld();
      let seen = 0, after = 0;
      for (let age = 0; age < 8; age += 1 / 60) {
        const { strike, bombs } = strikeAt(map, laneAt(0, 30, Math.PI / 2), age), on = age < 4.2;
        fx.update(1 / 60, on ? [strike] : [], on ? bombs : [], null, 0, 0);
        const jet = fx.jet;
        if (!jet) continue;
        p.copy(jet).project(eye);
        if (age > 2 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1) seen++;
        if (!on) after++;
      }
      expect(seen / 60, map.name).toBeGreaterThan(.7);
      expect(after / 60).toBeGreaterThan(.7);
      expect(fx.stats).toMatchObject({ jets: 0, lanes: 0, bombs: 0 });
    }
  });
  it('points out by the nearer side that is free, and does not dither in the middle', () => {
    const lane = laneAt(10, 5, 1.1), at = (across: number) => fromLane(lane, 4, across), go = (across: number, last = 0, free?: () => boolean) => { const p = at(across); return wayOut(lane, p.x, p.z, last, free); };
    expect([go(3).side, go(-3).side, go(.4, -1).side, go(-.4, 1).side]).toEqual([1, -1, -1, 1]);
    const p = at(3), out = go(3), q = inLane(lane, p.x + Math.sin(out.yaw) * out.far, p.z + Math.cos(out.yaw) * out.far);
    expect(q.across).toBeCloseTo(5.2);
    let asked = 0;
    expect(go(3, 0, () => asked++ > 0).side).toBe(-1);
  });
});

describe('sounds', () => {
  it('carries the jet from one side to the other as it goes by', () => {
    const pan = vi.fn(), audio = new TrickAudio(vi.fn(), vi.fn(), vi.fn(), pan);
    for (let age = 0; age < 8; age += 1 / 60) audio.frame({ ...QUIET, strikes: age < 4.2 ? [strikeAt(DEPOT_07, laneAt(0, 30, Math.PI / 2), age).strike] : [] }, 1, false, 1 / 60);
    const xs = pan.mock.calls.map(([tag, at]) => { expect(tag).toBe('jet100'); return at.x as number; });
    expect(xs[0]).toBeLessThan(-20);
    expect(xs.at(-1)).toBeGreaterThan(100);
    expect(xs.every((x, i) => !i || x >= xs[i - 1])).toBe(true);
  });
  const ears = () => {
    const effect = vi.fn(), stream = vi.fn(), stop = vi.fn(), audio = new TrickAudio(effect, stream, stop);
    return { audio, stream, stop, heard: (key: string) => effect.mock.calls.filter(([k]) => k === key).length };
  };
  it('plays one jet, one siren and a few whistles for a whole strike, and stops the siren', () => {
    const { audio, heard, stream, stop } = ears();
    for (let age = 0; age < 5; age += 1 / 60) {
      const { strike, bombs } = strikeAt(DEPOT_07, laneAt(0, 30, 1), age);
      audio.frame({ ...QUIET, strikes: age < 4.6 ? [strike] : [], bombs }, 1, false);
    }
    expect(heard('strike_jet')).toBe(1);
    expect(heard('strike_whistle')).toBe(4);
    expect(new Set(stream.mock.calls.map(([id]) => id))).toEqual(new Set(['siren100']));
    expect(stop.mock.calls).toEqual([['siren100']]);
  });
  it('does not repeat the start of a strike for someone who joins in the middle', () => {
    const { audio, heard } = ears();
    audio.frame({ ...QUIET, strikes: [strikeAt(DEPOT_07, laneAt(0, 30, 1), 3).strike] }, 1, false);
    expect(heard('strike_jet') + heard('strike_whistle')).toBe(0);
  });
  it('hears each piece of news once, and only the victim hears the tyres', () => {
    const { audio, heard } = ears(), hit = { kind: 'daze', id: 4, by: 2, target: 1, x: 0, y: 0, z: 0 } as const;
    for (let i = 0; i < 2; i++) { audio.play(hit, () => null); audio.play({ ...hit, id: 5 }, () => ({ x: 1, z: 1 })); }
    expect([heard('uday_daze'), heard('uday_squeal')]).toEqual([2, 1]);
  });
  it('leaves no loop running after silence or a pause', () => {
    const { audio, stream, stop } = ears(), busy = { ...QUIET, shots: [{ id: 3, owner: 2, x: 0, y: 1, z: 0, vx: 1, vy: 0, vz: 0 }], strikes: [strikeAt(DEPOT_07, laneAt(0, 30, 1), .5).strike] };
    audio.frame(busy, 1, false);
    expect(stream).toHaveBeenCalledTimes(2);
    audio.frame(busy, 1, true);
    expect(stop.mock.calls.flat().sort()).toEqual(['siren100', 'uday3']);
    stop.mockClear();
    audio.frame(busy, 1, false);
    audio.silence();
    expect(stop.mock.calls.flat().sort()).toEqual(['siren100', 'uday3']);
  });
  it('builds every sound without silence, clipping or a broken number', () => {
    for (const [key, s] of Object.entries(TRICK_SOUNDS)) {
      const out = s.make(), peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak, key).toBeGreaterThan(.5);
      expect(peak, key).toBeLessThanOrEqual(1);
    }
  });
});

it('lets each blast of a strike through once', () => {
  const once = new OnceOnly();
  for (let i = 0; i < 8; i++) expect(once.first({ kind: 'boom', id: i, x: 0, y: 0, z: 0, radius: 4 })).toBe(true);
  expect(once.first({ kind: 'boom', id: 3, x: 9, y: 0, z: 0, radius: 4 })).toBe(false);
});
