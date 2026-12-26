import { readdirSync, readFileSync, statSync } from 'node:fs';
import { Quaternion, Scene, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { flying, type Flying } from './flightFixture';
import { attitudeOf, noseOf, readFlight } from '../src/client/air/flight';
import { FlightFx } from '../src/client/air/flightFx';
import { FlightWatch, type FlightCue } from '../src/client/air/flightWatch';
import { liftState, thrustState } from '../src/client/air/gauge';
import { landingSpot, LAND_RING } from '../src/client/air/landingSpot';
import { NearMisses } from '../src/client/air/nearMiss';
import { readNews, type FlightEvent } from '../src/client/air/news';
import { AirPose } from '../src/client/air/pose';
import { noticeFor, tryNotice } from '../src/client/air/stunts';
import { Airs, type AirView } from '../src/client/air/view';
import { FLIGHT_CUES } from '../src/client/audio/airSounds';
import { GameAudio } from '../src/client/audio/gameAudio';
import type { AudioManager } from '../src/client/audio/manager';
import { BODIES } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { ChaseCamera } from '../src/client/chaseCamera';
import { FlairKit, TRAILS } from '../src/client/flair';
import { KartView } from '../src/client/kartView';
import { BELLSHOT_BAY } from '../src/shared/arenas/bellshot/layout';
import { segmentHitsBox } from '../src/shared/collision';
import type { CombatEvent } from '../src/shared/combat/types';
import { addFighter, createWorld } from '../src/shared/combat/world';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture() }));
beforeAll(() => {
  const pixels = (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'getImageData' ? pixels : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const DT = 1 / 60, UP = new Quaternion();
const viewOf = (k: Flying, above = 5): AirView => new Airs().update(DT, 1, k, above, 0, true).view!;

describe('reading the rules', () => {
  it('has nothing to say about a kart without flight', () => expect(readFlight({ ...createKart(0, 0, 0), pitch: undefined } as unknown as KartState)).toBeNull());
  it('agrees with them about nose up, right side down and where the thrust pushes', () => {
    for (const [yaw, pitch, roll] of [[0, .6, 0], [1.2, -.9, 2], [-2, 2.5, -1]]) {
      const f = readFlight(flying({ yaw, pitch, roll, boosting: 4, airThrust: .4 }))!, flat = Math.cos(pitch);
      expect(f.push.toArray()).toEqual([Math.sin(yaw) * flat, Math.sin(pitch), Math.cos(yaw) * flat].map((v) => expect.closeTo(v, 6)));
      expect(f).toMatchObject({ thrust: 1, left: .4, auto: true });
    }
    // +X is the driver's left, so with the right side down the left goes up.
    expect(new Vector3(1, 0, 0).applyQuaternion(attitudeOf(0, .5)).y).toBeGreaterThan(.4);
    expect(noseOf(0, attitudeOf(.5, 1)).y).toBeCloseTo(Math.sin(.5));
  });
  it('blends the short way round when an angle wraps between two ticks', () => {
    const a = flying({ roll: Math.PI - .05 }), b = flying({ roll: Math.PI + .05 });
    const v = new Airs().update(DT, 1, b, 5, 0, true, a, .5).view!;
    expect(v.flight!.attitude.angleTo(attitudeOf(0, Math.PI))).toBeLessThan(1e-4);
  });
});

describe('the drawn attitude', () => {
  it('follows rolls, loops and both together all the way round without a jump', () => {
    for (const [p, r] of [[4.5, 0], [0, 6.5], [4.5, 6.5]]) {
      const pose = new AirPose(), last = new Quaternion();
      for (let t = 0; t < 3; t += DT) {
        const v = viewOf(flying({ pitch: p * t, roll: r * t }));
        pose.update(DT, v, 'apex', false);
        expect(pose.held.angleTo(v.flight!.attitude)).toBeLessThan(.01);
        expect(pose.held.angleTo(last)).toBeLessThan((p + r) * DT + .02);
        last.copy(pose.held);
      }
    }
  });
  it('eases a correction, a touchdown and a respawned attitude instead of snapping', () => {
    const pose = new AirPose(), last = new Quaternion();
    const run = (n: number, k: Flying, above: number) => {
      let most = 0;
      for (let i = 0; i < n; i++) { last.copy(pose.turn); pose.update(DT, viewOf(k, above), 'apex', false); most = Math.max(most, pose.turn.angleTo(last)); }
      return most;
    };
    run(30, flying({ roll: 1 }), 5);
    expect(run(60, flying({ roll: 2 }), 5)).toBeLessThan(.25);
    expect(pose.held.angleTo(attitudeOf(0, 2))).toBeLessThan(.01);
    // Touchdown: the rules are level on the same tick.
    expect(run(40, { ...flying(), air: 0 }, 0)).toBeLessThan(.6);
    expect(pose.turn.angleTo(UP)).toBeLessThan(.01);
  });
  it('takes over from a scripted flip that is still turning', () => {
    const pose = new AirPose(), last = new Quaternion();
    let most = 0;
    for (let i = 0; i < 90; i++) {
      const k = flying(i < 20 ? { flip: 3, flipTime: i } : { pitch: (i - 20) * .05, roll: (i - 20) * .06 });
      last.copy(pose.turn);
      pose.update(DT, viewOf(k), 'apex', false);
      if (i) most = Math.max(most, pose.turn.angleTo(last));
    }
    expect(most).toBeLessThan(.5);
  });
  it('turns kart, driver and running gear as one on every body', () => {
    for (const { id } of BODIES) {
      const kart = new KartView(0xff0000, new Graphics(), 0xff0000, id), k = flying({ roll: 1.4, pitch: .6 });
      kart.settle(k);
      for (let i = 0; i < 40; i++) { kart.air = viewOf(k); kart.update(k, NO_INPUT, DT, i * DT); }
      const [chassis, base] = [kart.mount.parent!, kart.root.children.find((o) => o !== kart.mount.parent && o.quaternion.angleTo(UP) > .5)!];
      expect(base, id).toBeDefined();
      expect(chassis.quaternion.angleTo(base.quaternion), id).toBeLessThan(.12);
      kart.release();
    }
  });
});

describe('moments of a flight', () => {
  const watch = (at: (t: number) => Flying, seconds: number, fps = 60) => {
    const w = new FlightWatch(), out: FlightCue[] = [];
    for (let i = 0; i <= seconds * fps; i++) out.push(...w.step(1 / fps, viewOf(at(i / fps))));
    return out;
  };
  it.each([30, 60, 144])('count each whole turn once at %i fps', (fps) => {
    expect(watch((t) => flying({ roll: 6.5 * t }), 2.1, fps)).toEqual([{ kind: 'trick', trick: 'right', times: 1 }, { kind: 'trick', trick: 'right', times: 2 }]);
    expect(watch((t) => flying({ roll: -6.5 * t }), 1.1, fps)).toEqual([{ kind: 'trick', trick: 'left', times: 1 }]);
    expect(watch((t) => flying({ pitch: 4.5 * t }), 1.5, fps)).toEqual([{ kind: 'trick', trick: 'back', times: 1 }]);
    expect(watch((t) => flying({ pitch: -4.5 * t }), 1.5, fps)).toEqual([{ kind: 'trick', trick: 'front', times: 1 }]);
    expect(watch((t) => flying({ roll: 2 * Math.sin(3 * t) }), 4, fps)).toEqual([]);
  });
  it('count a scripted flip once, and not a correction', () => {
    expect(watch((t) => flying(t < .45 ? { flip: 1, flipTime: Math.floor(t * 60) } : {}), 1)).toEqual([{ kind: 'trick', trick: 'front', times: 1 }]);
    expect(watch((t) => flying({ roll: t > .5 && t < .54 ? 3 : 0 }), 1)).toEqual([]);
  });
  it('light once through a flickering correction, not for a boost carried off the ground, and run dry once', () => {
    const burn = (t: number) => flying({ boosting: t > .3 && !(t > .5 && t < .55) ? 4 : 0, airThrust: Math.max(0, 1 - Math.max(0, t - .3) / 1) });
    expect(watch(burn, 2).map((c) => c.kind)).toEqual(['ignite', 'dry']);
    expect(watch((t) => (t < .5 ? { ...flying({ boosting: 1 }), air: 0 } : flying({ boosting: 4 })), 1)).toEqual([]);
  });
});

describe('camera', () => {
  /** A long flight: up at 9 m/s, then falling, while the kart does `spin`. */
  const film = (spin: (t: number) => Partial<Flying>, fps = 60) => {
    const cam = new ChaseCamera([]), out = { roll: 0, turn: 0, step: 0, sees: true, settle: 0 }, dir = new Vector3();
    cam.camera.aspect = 16 / 9;
    const kart = (t: number): Flying => {
      const up = t > 0 && t < 2.6, y = !up ? 0 : t < 1 ? 9 * t : Math.max(0, 9 + 9 * (t - 1) - 11 * (t - 1) ** 2), vy = !up ? 0 : t < 1 ? 9 : 9 - 22 * (t - 1);
      const on = up && y > 0;
      return on ? flying({ x: 0, z: 20 * t, y, vy, vz: 20, boosting: t < 1 ? 4 : 0, ...spin(t) }) : { ...flying({ z: 20 * t, y: 0, vz: 20 }), air: 0 };
    };
    cam.snap(kart(-1));
    let yaw = 0, y = cam.camera.position.y;
    for (let t = -.5; t < 5; t += 1 / fps) {
      const k = kart(t), f = k.air ? readFlight(k)! : null;
      cam.flight = f && { thrust: f.thrust > 0, level: new Vector3(0, 0, 1).applyQuaternion(f.attitude).z, tipped: f.attitude.angleTo(UP), above: k.y };
      cam.update(k, 1 / fps);
      cam.camera.updateMatrixWorld();
      out.roll = Math.max(out.roll, Math.abs(new Vector3(1, 0, 0).transformDirection(cam.camera.matrixWorld).y));
      cam.camera.getWorldDirection(dir);
      const now = Math.atan2(dir.x, dir.z);
      out.turn = Math.max(out.turn, Math.abs(Math.atan2(Math.sin(now - yaw), Math.cos(now - yaw))) * fps);
      out.step = Math.max(out.step, Math.abs(cam.camera.position.y - y) * fps);
      [yaw, y] = [now, cam.camera.position.y];
      const p = new Vector3(k.x, k.y + .75, k.z).project(cam.camera);
      if (Math.abs(p.x) > .8 || Math.abs(p.y) > .85 || p.z > 1) out.sees = false;
    }
    out.settle = y;
    return out;
  };
  it('never rolls, whips or loses the kart, whatever the kart does', () => {
    const still = film(() => ({})).settle;
    for (const spin of [() => ({}), (t: number) => ({ roll: 6.5 * t }), (t: number) => ({ pitch: 4.5 * t }), (t: number) => ({ pitch: 4.5 * t, roll: 6.5 * t, yaw: 2.6 * Math.sin(2 * t) })]) for (const fps of [30, 60]) {
      const f = film(spin, fps);
      expect(f.roll).toBeLessThan(1e-6);
      expect(f.turn).toBeLessThan(2.9);
      // The kart comes down at 22 m/s here. The view must be calmer than that.
      expect(f.step).toBeLessThan(22 * .75);
      expect(f.sees).toBe(true);
      expect(Math.abs(f.settle - still)).toBeLessThan(.05);
    }
  });
  it('is the camera of Build 04 for a plain jump', () => {
    const run = (flight: boolean) => {
      const cam = new ChaseCamera(DEPOT_07.solids);
      cam.snap(createKart(0, 0, 0));
      for (let t = 0; t < 1; t += DT) {
        const y = Math.max(0, 8.1 * t - 11 * t * t), k = flying({ y, z: 20 * t, vz: 20, vy: 8.1 - 22 * t, air: Number(y > 0) });
        cam.flight = flight && y > 0 ? { thrust: false, level: 1, tipped: 0, above: y } : null;
        cam.update(k, DT);
      }
      return [...cam.camera.position.toArray(), cam.camera.fov];
    };
    expect(run(true)).toEqual(run(false));
  });
  it('stays out of the ship while karts fly under, up and over it', () => {
    const solids = [...BELLSHOT_BAY.solids, ...BELLSHOT_BAY.overhead!];
    for (const x of [-12, 0, 9]) for (const [y0, climb] of [[.8, 0], [2, 0], [7.5, 0], [1, 9]]) for (const yaw of [0, .4]) {
      const cam = new ChaseCamera([]);
      cam.use(BELLSHOT_BAY);
      const at = (t: number) => flying({ x: x + 18 * Math.sin(yaw) * t, z: -26 + 18 * Math.cos(yaw) * t, y: climb ? Math.min(9, y0 + Math.max(0, climb * (t - .1))) : y0, yaw, vx: 18 * Math.sin(yaw), vz: 18 * Math.cos(yaw), boosting: 4 });
      cam.snap({ ...at(0), y: 0, air: 0 });
      for (let t = 0; t < 2.6; t += DT) {
        const k = at(t);
        // One of these routes ends at the hull. No kart gets past that.
        if (solids.some((s) => segmentHitsBox(k.x, k.y + .75, k.z, k.x, k.y + .751, k.z, s, .5))) break;
        cam.flight = { thrust: true, level: 1, tipped: 0, above: k.y };
        cam.update(k, DT);
        const { x: cx, y: cy, z: cz } = cam.camera.position;
        for (const s of solids) expect(segmentHitsBox(cx, cy, cz, cx, cy + 1e-3, cz, s, .03), `x ${x}, y ${y0}, yaw ${yaw}, ${t.toFixed(2)} s, in a ${s.kind}`).toBe(false);
      }
    }
  });
});

describe('trails and effects', () => {
  const setup = () => { const scene = new Scene(), kit = new FlairKit(scene, new Graphics(), { seed: 5 }); return { kit, fx: new FlightFx(kit) }; };
  it('leave the tail against the thrust for every trail, at the height of the kart', () => {
    for (const id of ['none', ...TRAILS.map((t) => t.id)]) {
      const { kit } = setup(), trail = kit.trail(id, 'apex') ?? kit.stock('apex'), pose = new AirPose();
      const k = flying({ y: 8, pitch: Math.PI / 2, boosting: 4 }), out = new Vector3();
      for (let i = 0; i < 30; i++) {
        const v = viewOf(k, 8);
        pose.update(DT, v, 'apex', false);
        trail.update(DT, k, 1, { above: 8, rise: 0, turn: pose.turn, shift: pose.shift, held: pose.held, push: v.flight!.push });
      }
      // Nose straight up: a metre behind the kart is a metre below it.
      const high = trail.world(out, 0, .75, -1).y, low = trail.world(out, 0, .75, -3).y;
      expect(high - low, id).toBeCloseTo(2, 1);
      expect(high, id).toBeGreaterThan(6.5);
      expect(trail.push(0, 0, 0, 5).vy, id).toBeCloseTo(-5, 1);
      expect(trail.floor, id).toBe(0);
      expect(kit.stats().motes, id).toBeGreaterThan(0);
    }
  });
  it('keep the flames steady while a scripted flip turns the kart', () => {
    const { kit } = setup(), trail = kit.trail('afterburner', 'viper')!, pose = new AirPose();
    for (let i = 0; i < 26; i++) {
      const v = viewOf(flying({ flip: 1, flipTime: i, boosting: 4 }));
      pose.update(DT, v, 'viper', false);
      trail.update(DT, flying(), 1, { above: 5, rise: 0, turn: pose.turn, shift: pose.shift, held: pose.held, push: v.flight!.push });
      expect(trail.push(0, 0, 0, 1).vz).toBeCloseTo(-1, 1);
    }
  });
  it('stay within bounds for eight karts, thin out with reduced motion, and clear', () => {
    const most = (calm: boolean) => {
      const { kit, fx } = setup(), karts = BODIES.concat(BODIES).slice(0, 8).map((b) => ({ body: b.id, pose: new AirPose(), watch: new FlightWatch() }));
      kit.calm = calm;
      let n = 0;
      for (let i = 0; i < 200; i++) {
        karts.forEach((o, id) => {
          const k = flying({ x: id * 3, vz: 25, roll: 6 * i * DT, boosting: i > 20 ? 4 : 0 }), v = viewOf(k);
          o.pose.update(DT, v, o.body, calm);
          fx.update(DT, id, k, o.body, 'starfall', v, o.watch.step(DT, v), o.pose, o.watch.spin, id === 0);
        });
        kit.update(DT, new Vector3(0, 8, -8));
        n = Math.max(n, kit.stats().motes);
      }
      fx.dodge(0, { x: 0, y: 3, z: 0, dx: 0, dz: 1 }, flying(), true);
      fx.clear();
      expect(kit.stats().motes).toBe(0);
      return n;
    };
    const full = most(false);
    expect(full).toBeLessThan(420);
    expect(most(true)).toBeLessThan(full * .6);
  });
});

describe('what is confirmed', () => {
  const stunt = (o: object): FlightEvent => ({ type: 'stunt', fighter: 1, trick: 'roll', clean: true, fuel: 15, share: 1, capped: false, ...o } as FlightEvent);
  it('is read from the events of the rules, and nothing else', () => {
    expect(readNews(stunt({}))).toEqual({ kind: 'stunt', fighter: 1, trick: 'roll', clean: true, fuel: .15, none: null });
    expect(readNews({ type: 'dodge', fighter: 2, rocket: 9, fuel: 15 })).toMatchObject({ kind: 'dodge', rocket: 9 });
    expect(readNews({ type: 'boostReward', fighter: 1, reason: 'ko', fuel: 30, air: true })).toMatchObject({ kind: 'airKo', fuel: .3 });
    expect(readNews({ type: 'boostReward', fighter: 1, reason: 'ko', fuel: 30 } as CombatEvent)).toBeNull();
    expect(readNews({ type: 'respawn', fighter: 1 })).toBeNull();
  });
  it('looks different from an attempt, and shows the fuel really added', () => {
    expect(tryNotice('left', 2)).toEqual({ look: 'try', title: 'Barrel roll ×2', extra: '', fuel: '' });
    expect(noticeFor(readNews(stunt({ trick: 'double', fuel: 25 }))!)).toEqual({ look: 'paid', title: 'DOUBLE ROTATION!', extra: 'PERFECT LANDING!', fuel: '+25 fuel' });
    expect(noticeFor(readNews(stunt({ clean: false }))!).extra).toBe('');
  });
  it('says why nothing was paid, and calls the tank full only when it is', () => {
    const says = (o: object) => noticeFor(readNews(stunt(o))!);
    expect(says({ fuel: 0 }).fuel).toBe('Tank full');
    expect(says({ fuel: 0, share: 0 }).fuel).toBe('Repeated trick');
    expect(says({ fuel: 0, capped: true }).fuel).toBe('Stunt reward limit reached');
    expect(says({ fuel: 0, share: .5, capped: true }).fuel).toBe('Stunt reward limit reached');
    // Some of it was paid, so that is what counts.
    expect(says({ fuel: 2.5, share: .25, capped: true }).fuel).toBe('+3 fuel');
    expect(says({ fuel: 1e-9, capped: true }).fuel).toBe('Stunt reward limit reached');
    for (const o of [{ share: 0 }, { capped: true }, {}]) expect(says({ fuel: 0, ...o })).toMatchObject({ look: 'paid', title: 'BARREL ROLL!', extra: 'PERFECT LANDING!' });
    expect(noticeFor({ kind: 'dodge', fighter: 1, rocket: 2, fuel: 0 }).fuel).toBe('Tank full');
  });
  it('remembers where a rocket passed after it has gone', () => {
    const m = new NearMisses(), kart = { id: 1, kart: { x: 0, y: 1.5, z: 0 } };
    for (let z = -20; z < 20; z++) m.watch([{ id: 7, kind: 'rocket', x: .5, y: .75, z, vx: 0, vz: 40 }], [kart]);
    m.watch([], [kart]);
    expect(m.of(7, 1)).toMatchObject({ x: .5, z: 0, dz: 1 });
    expect(m.of(8, 1)).toBeNull();
  });
});

it('tells a spent allowance from an empty tank', () => {
  expect(thrustState(0, .8, false)).toBe('used');
  expect(thrustState(.5, 0, false)).toBe('nofuel');
  expect(thrustState(0, 0, false)).toBe('used');
  expect(thrustState(.5, .5, true)).toBe('burning');
});
it('shows the allowance coming back on the ground, and leaves once it is all there', () => {
  const down = (airThrust: number) => viewOf({ ...flying({ airThrust }), air: 0 }, 0);
  expect(liftState(down(.4), 0, 1)).toBe('refill');
  expect(liftState(down(0), 0, 0)).toBe('refill');
  expect(liftState(down(1), 0, 1)).toBeNull();
  // A bump neither hides it nor brings it out.
  expect(liftState(viewOf(flying({ airThrust: .4 }), .1), .02, 1)).toBe('refill');
  expect(liftState(viewOf(flying(), .1), .02, 1)).toBeNull();
  expect(liftState(viewOf(flying({ airThrust: .4 })), 1, 1)).toBe('ready');
  expect(liftState(null, 0, 1)).toBeNull();
});
it('marks where a coasting kart comes down, and only when that is somewhere else', () => {
  const k = { x: 0, y: 9, z: 0, vx: 0, vy: 0, vz: 20 }, spot = landingSpot(k, 9, () => 0)!;
  expect(spot.y).toBe(LAND_RING);
  expect(Math.abs(spot.z - 20 * Math.sqrt(18 / 22))).toBeLessThan(1);
  expect(landingSpot({ ...k, vz: 1 }, 9, () => 0)).toBeNull();
  expect(landingSpot({ ...k, y: 1 }, 1, () => 0)).toBeNull();
});

describe('sound', () => {
  const setup = () => {
    const effects: { key: string; at: unknown }[] = [], streams = new Map<string, number>();
    const audio = new Proxy({}, { get: (_, n) => (...a: unknown[]) => {
      if (n === 'effect') effects.push({ key: a[0] as string, at: a[1] });
      if (n === 'stream') streams.set(a[0] as string, (a[2] as { gain: number }).gain);
      if (n === 'stopStream') streams.delete(a[0] as string);
    } }) as unknown as AudioManager;
    const world = createWorld(DEPOT_07, 1);
    for (let i = 0; i < 2; i++) addFighter(world, { name: String(i), at: DEPOT_07.spawns[i] });
    const [me, rival] = world.fighters, now = { k: flying(), who: me };
    const sound = new GameAudio(audio, world, me, { body: () => 'apex', shown: (f) => f.kart, input: () => NO_INPUT, flair: (f) => ({ trail: 'none', elimination: 'standard', boost: 0, air: f === now.who ? viewOf(now.k) : null }) });
    return { effects, streams, world, me, rival, now, sound };
  };
  it('lights once, hums while it burns, rushes in a roll and stops with the flight', () => {
    const s = setup(), id = `kart${s.me.id}`;
    for (let i = 0; i < 60; i++) { s.now.k = flying({ boosting: i > 20 ? 4 : 0, roll: i * .1 }); s.sound.frame(DT, false); s.world.tick++; }
    expect(s.effects.map((e) => e.key)).toEqual(FLIGHT_CUES.ignite.map((c) => c.key));
    expect(s.streams.get(`${id}.jet`)).toBeGreaterThan(.3);
    expect(s.streams.get(`${id}.whirl`)).toBeGreaterThan(.3);
    s.now.k = { ...flying(), air: 0 };
    s.sound.frame(DT, false);
    expect([s.streams.get(`${id}.jet`), s.streams.get(`${id}.whirl`)]).toEqual([0, 0]);
  });
  it('keeps the rewards of others to themselves', () => {
    const s = setup();
    const hear = (e: FlightEvent) => { s.effects.length = 0; s.world.events.length = 0; s.world.events.push(e as CombatEvent); s.sound.tick(); return s.effects.map((o) => o.key); };
    expect(hear({ type: 'stunt', fighter: s.me.id, trick: 'roll', clean: true, fuel: 15, share: 1, capped: false })).toEqual([...FLIGHT_CUES.stunt, ...FLIGHT_CUES.perfect].map((c) => c.key));
    expect(hear({ type: 'stunt', fighter: s.rival.id, trick: 'roll', clean: true, fuel: 15, share: 1, capped: false })).toEqual([]);
    expect(hear({ type: 'dodge', fighter: s.rival.id, rocket: 3, fuel: 15 })).toEqual(['swing']);
  });
});
it('keeps the fixture out of the game', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(`${dir}/${n}`).isDirectory() ? walk(`${dir}/${n}`) : [`${dir}/${n}`]));
  for (const file of walk('src').filter((f) => f.endsWith('.ts'))) expect(readFileSync(file, 'utf8')).not.toMatch(/flightFixture/);
});
