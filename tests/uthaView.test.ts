import { Group, Scene, Texture } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { landingSpot } from '../src/client/air/landingSpot';
import { voiceForPower } from '../src/client/audio/catalog';
import { UthaAudio } from '../src/client/audio/uthaAudio';
import { UTHA_CUES, UTHA_SOUNDS } from '../src/client/audio/uthaSounds';
import { Graphics } from '../src/client/cel';
import { ICONS } from '../src/client/combat/icons';
import { WeaponModels } from '../src/client/combat/models';
import { FlairKit } from '../src/client/flair/kit';
import { KartView } from '../src/client/kartView';
import { floorUnder, roofAbove } from '../src/client/utha/ground';
import { askOf, type UthaHud } from '../src/client/utha/hud';
import { readUtha, readUthaNews } from '../src/client/utha/link';
import { UthaShow } from '../src/client/utha/show';
import { DiveWatch, GROUNDED, OnceOnly, REACH, ringOf, stageOf, ticksBetween, type UthaScene } from '../src/client/utha/view';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { MAPS } from '../src/shared/maps';
import { crowd, lift, type Ending, type Moment } from './uthaFixture';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture(), FONT: 'x' }));
beforeAll(() => {
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'measureText' ? () => ({ width: 40 }) : key === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const DT = 1 / 60, graphics = new Graphics(), [DEPOT, BAY] = MAPS, ENDINGS: Ending[] = ['slam', 'fade', 'cancel', 'interrupt', 'abort', 'late'];
const due = (m: Moment, t: number) => m.news.filter((n) => n.at > t - DT / 2 && n.at <= t + DT / 2).map((n) => n.e);
/** Plays a moment on the real effects, with the page left out. */
function stage(map = DEPOT) {
  const kit = new FlairKit(new Scene(), graphics, { seed: 5 }), views = new Map([1, 2, 3, 4, 5, 6, 7, 8].map((id) => [id, new KartView(0xff0000, graphics, 0xff0000)])), karts = new Map<number, KartState>(), alive = new Set<number>(), shakes: number[] = [];
  const hud = { play: vi.fn(), update: vi.fn(), reset: vi.fn() }, show = new UthaShow(new Group(), kit, hud as unknown as UthaHud, String, () => map, (_x, _y, _z, n) => shakes.push(n));
  const scene: UthaScene = { me: 1, kart: (id) => (alive.has(id) && karts.get(id)) || null, last: (id) => karts.get(id) ?? null, mount: (id) => views.get(id)!.mount, slope: () => 0, body: (id) => views.get(id)!, flying: () => false };
  const run = (m: Moment, to = m.to, each?: (t: number) => void) => {
    for (let t = m.from; t <= to; t += DT) {
      alive.clear();
      for (const [id, p] of Object.entries(m.karts(t))) { alive.add(+id); karts.set(+id, Object.assign(createKart(p!.x, p!.z, p!.yaw), { y: p!.y, vx: p!.vx, vz: p!.vz })); views.get(+id)!.update(karts.get(+id)!, NO_INPUT, DT, t); }
      for (const e of due(m, t)) show.play(e, scene);
      show.update(DT, m.view(t), scene);
      show.frame(DT, scene, 0);
      kit.update(DT, { x: -36, y: 4, z: 30 } as never);
      each?.(t);
    }
  };
  return { show, scene, run, hud, shakes, kit };
}
const GONE = { auras: 0, crowns: 0, beams: 0, beacons: 0, zones: 0, cracks: 0, surges: 0, comets: 0, rings: 0, aim: false, words: 0 };

describe('pictures', () => {
  it('leaves nothing on screen after any ending, for the caster and for the lifted', () => {
    for (const who of [1, 2]) for (const how of ENDINGS) {
      const { run, show } = stage(), m = lift({ who, how });
      run(m, m.to + 3);
      expect(show.stats, `${who} ${how}`).toEqual(GONE);
    }
  }, 20_000);
  it('lights all eight, through their landings, and crowns only the caster', () => {
    const { run, show } = stage();
    run(lift({ who: 2, how: 'fade' }), 3.9, (t) => { if (t > .5) expect(show.stats).toMatchObject({ auras: 8, crowns: 1, beacons: 1 }); });
  });
  it('clears the big beam in under a second', () => {
    const { run, show } = stage();
    run(lift({ who: 2, how: 'fade' }), .9);
    expect(show.stats).toMatchObject({ beams: 0, rings: 0 });
  });
  it('draws the mark only for the caster, and swaps it for the danger zone as it locks', () => {
    const own = stage(), foe = stage();
    own.run(lift(), .9); foe.run(lift({ who: 2 }), .9);
    expect([own.show.stats.aim, foe.show.stats.aim, own.show.stats.zones]).toEqual([true, false, 0]);
    own.run({ ...lift(), from: .9, news: [] }, 1.1); foe.run({ ...lift({ who: 2 }), from: .9, news: [] }, 1.1);
    expect([own.show.stats, foe.show.stats]).toMatchObject([{ aim: false, zones: 1 }, { aim: false, zones: 1 }]);
  });
  it('makes a crater only for a landing', () => {
    for (const how of ENDINGS) {
      const { run, show, shakes } = stage(), m = lift({ who: 2, how }), end = m.news.at(-1)!.at, landed = how === 'slam' || how === 'late';
      run(m, end + .05);
      expect([show.stats.surges, show.stats.cracks, show.stats.zones], how).toEqual(landed ? [1, 1, 0] : [0, 0, 0]);
      expect(shakes.filter((n) => n > .9), how).toHaveLength(landed ? 1 : 0);
    }
  });
  it('shows a lift to somebody who joins in the middle, without the cast', () => {
    const { run, show, hud, shakes } = stage();
    run({ ...lift({ who: 2, how: 'fade' }), from: 2, news: [] }, 2.5);
    expect(show.stats).toMatchObject({ auras: 8, crowns: 1, beams: 0, rings: 0, words: 0 });
    expect([hud.play.mock.calls.length, shakes.length]).toEqual([0, 0]);
  });
  it('takes eight casts at once, and stops at once when cleared', () => {
    const { run, show } = stage();
    run(crowd(), 1.6);
    expect(show.stats).toMatchObject({ auras: 8, crowns: 8 });
    show.clear();
    expect(show.stats).toEqual(GONE);
  });
});

describe('levels', () => {
  const { top } = BAY.relief!.deck;
  it('puts a mark on the deck it belongs to and nowhere else', () => {
    expect(floorUnder(BAY, 0, 0, 0)).toBe(0);
    expect(floorUnder(BAY, 0, top, 0)).toBeCloseTo(top);
    expect(floorUnder(BAY, 0, top, 17), 'over the side it drops to the ground').toBe(0);
  });
  it('ends a beam at the first thing overhead, on both maps', () => {
    const under = roofAbove(BAY, 0, 0, 0);
    expect(under).toBeGreaterThan(3); expect(under).toBeLessThan(top);
    expect(roofAbove(BAY, 0, top, 0)).toBeGreaterThan(top + 3);
    expect(roofAbove(DEPOT, 46, 0, 12)).toBeCloseTo(6.9);
    expect(roofAbove(DEPOT, -30, 0, 30)).toBe(Infinity);
  });
  it('looks further ahead on reduced gravity, and as before without it', () => {
    const k = { x: 0, y: 3, z: 0, vx: 0, vy: 0, vz: 12 }, full = landingSpot(k, 3, () => 0)!, light = landingSpot(k, 3, () => 0, 8.8)!;
    expect(light.z / full.z).toBeCloseTo(1 / Math.sqrt(.4), 1);
    expect(landingSpot(k, 3, () => 0, 22)).toEqual(full);
  });
});

describe('what is said', () => {
  it('asks for what can be done now', () => {
    const mark = (aim: 'ready' | 'low') => ({ x: 0, y: 0, z: 0, aim }), slam = (left: number) => ({ x: 0, y: 0, z: 0, left, warn: .35 });
    expect([askOf({ slam: null, mark: mark('ready') }), askOf({ slam: null, mark: mark('low') }), askOf({ slam: null, mark: null }), askOf({ slam: slam(.2), mark: null }), askOf({ slam: slam(0), mark: null })]).toEqual(['slam', 'low', 'low', 'locked', 'diving']);
  });
  it('measures both rings in three dimensions', () => {
    const at = { x: 0, y: 0, z: 0 }, k = (x: number, y: number) => ringOf(at, { x, y, z: 0 });
    expect([k(3.9, 0), k(4.1, 0), k(7.9, 0), k(8.1, 0), k(3, 3), k(6, 6)]).toEqual(['near', 'far', 'far', null, 'far', null]);
    expect(REACH).toEqual({ cast: 12, near: 4, far: 8 });
  });
});

describe('link', () => {
  const l = { id: 9, owner: 1, until: 220, members: [1, 2, 3], slam: null }, none = () => null;
  it('makes nothing while nobody is up', () => { expect(readUtha({ tick: 1 }, 1, none)).toBe(GROUNDED); expect(readUtha({ tick: 1, lifts: [] }, 1, none)).toBe(GROUNDED); });
  it('asks the shared predictor for the player alone, once a tick, and not once it is locked', () => {
    const predict = vi.fn(() => ({ x: 1, y: 2, z: 3, ready: true })), world = { tick: 100, lifts: [l] };
    expect(readUtha(world, 1, predict).lifts[0]).toMatchObject({ left: 2, riders: [2, 3], mark: { x: 1, aim: 'ready' } });
    readUtha(world, 1, predict);
    expect(readUtha(world, 2, predict).lifts[0].mark).toBeNull();
    expect(readUtha({ tick: 100, lifts: [{ ...l, slam: { x: 0, y: 0, z: 0, at: 91, go: 112 } }] }, 1, predict).lifts[0]).toMatchObject({ mark: null, slam: { left: .2 } });
    expect(predict).toHaveBeenCalledTimes(1);
    world.tick++;
    expect(readUtha(world, 1, () => ({ x: 1, y: 2, z: 3, ready: false })).lifts[0].mark!.aim).toBe('low');
  });
  it('keeps a slam that outlives the four seconds, with nobody else in it', () => { const v = readUtha({ tick: 230, lifts: [{ ...l, slam: { x: 0, y: 0, z: 0, at: 204, go: 225 } }] }, 1, none).lifts[0]; expect([v.left, v.riders, stageOf(v)]).toEqual([0, [], 'dive']); });
  it('makes one ending of each', () => {
    const at = { use: 1, fighter: 1, members: [1, 2], x: 0, y: 0, z: 0 }, of = (type: string, reason?: string) => readUthaNews({ type, reason, ...at } as never)?.kind ?? null;
    expect(['timeout', 'slam', 'ko', 'lost'].map((r) => of('liftEnd', r))).toEqual(['fade', null, 'cancel', 'cancel']);
    expect(['ko', 'lost', 'landed', 'thrown', 'spent'].map((r) => of('slamCancel', r))).toEqual([null, null, 'abort', 'abort', 'abort']);
    expect(of('fire')).toBeNull();
  });
  it('lets a second slam of the same lift through, and a repeated one not', () => {
    const once = new OnceOnly(), lock = (go: number) => once.first({ kind: 'lock', use: 1, fighter: 1, go, x: 0, y: 0, z: 0 });
    expect([lock(50), lock(50), lock(90)]).toEqual([true, false, true]);
  });
  it('notices a dive once, and not one that was under way at first sight', () => {
    const m = lift(), a = new DiveWatch(), b = new DiveWatch();
    let [n, late] = [0, 0];
    for (let t = 0; t < 2; t += DT) { n += a.step(m.view(t).lifts).length; if (t > 1.4) late += b.step(m.view(t).lifts).length; }
    expect([n, late]).toEqual([1, 0]);
  });
});

describe('sound', () => {
  function listen(me = 1) {
    const heard: string[] = [], on = new Set<string>(), cut: string[] = [];
    let time = 0;
    const where = (id: number) => (id === me ? null : { x: 0, z: 0 }), audio = new UthaAudio((key) => heard.push(key), (id) => on.add(id), (id) => on.delete(id), () => time, (tag) => cut.push(tag));
    const run = (m: Moment, to = m.to) => { for (let t = m.from; t <= to; t += DT) { time = t; for (const e of due(m, t)) audio.play(e, where); audio.frame(m.view(t), me, false, where, 2); } };
    return { audio, heard, on, cut, run, where, count: (key: string) => heard.filter((k) => k === key).length };
  }
  it('has every sound it asks for, all in range', () => {
    for (const cues of Object.values(UTHA_CUES)) for (const { key } of cues) expect(key in UTHA_SOUNDS, key).toBe(true);
    for (const [key, s] of Object.entries(UTHA_SOUNDS)) { const out = s.make(); expect(out.every(Number.isFinite), key).toBe(true); expect(out.reduce((a, v) => Math.max(a, Math.abs(v)), 0), key).toBeLessThanOrEqual(.91); }
  });
  it('plays each moment once for eight karts, and ends every loop', () => {
    for (const me of [1, 2]) for (const how of ENDINGS) {
      const { run, on, count } = listen(me);
      run(lift({ how }));
      const landed = how === 'slam' || how === 'late';
      expect([count('utha_lift'), count('utha_slam'), count('utha_cancel'), count('utha_fade')], how).toEqual([1, Number(landed), Number(['cancel', 'interrupt'].includes(how)), Number(how === 'fade' || how === 'abort')]);
      expect(on.size, how).toBe(0);
    }
  });
  it('hears a replayed event once', () => {
    const { audio, heard, where } = listen(), [first] = lift().news;
    for (let i = 0; i < 3; i++) audio.play(first.e, where);
    expect(heard).toEqual(['utha_lift']);
  });
  it('says that a slam is ready to the caster alone', () => {
    const own = listen(1), foe = listen(2);
    own.run(lift({ how: 'fade' })); foe.run(lift({ how: 'fade' }));
    expect(own.count('utha_target')).toBeGreaterThan(0);
    expect(foe.count('utha_target')).toBe(0);
  });
  it('stops on a pause, on silence and when a dive is cut short', () => {
    const a = listen(); a.run(lift({ how: 'fade' }), 2); expect(a.on.size).toBe(2);
    a.audio.frame(lift({ how: 'fade' }).view(2), 1, true, a.where); expect(a.on.size).toBe(0);
    const b = listen(); b.run(lift({ how: 'fade' }), 2); b.audio.silence(); expect(b.on.size).toBe(0);
    const c = listen(); c.run(lift({ how: 'interrupt' })); expect(c.cut).toContain('utha dive 500'); expect(c.count('utha_dive')).toBe(0);
  });
  it('ticks the same at any frame rate', () => { for (const fps of [30, 60, 144]) { let n = 0; for (let t = 4; t > 0; t -= 1 / fps) if (ticksBetween(t, t - 1 / fps)) n++; expect(n).toBe(3); } });
  it('leaves the spoken line to the activation cue', () => {
    expect(voiceForPower(10)?.key).toBe('lift');
    for (const cues of Object.values(UTHA_CUES)) for (const { key } of cues) expect(key).not.toBe('lift');
  });
});

it('has an icon and a mounted model of a sensible size', () => {
  expect(ICONS.utha).toContain('<svg');
  const g = new WeaponModels(graphics).mounted('utha').geometry; g.computeBoundingBox();
  const b = g.boundingBox!; expect(b.max.y - b.min.y).toBeLessThan(1.5); expect(b.max.x - b.min.x).toBeLessThan(1.1);
});
