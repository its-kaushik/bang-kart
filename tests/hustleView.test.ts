import { Group, Scene, Texture } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { voiceForPower } from '../src/client/audio/catalog';
import { HustleAudio } from '../src/client/audio/hustleAudio';
import { whistleOf } from '../src/client/audio/trickAudio';
import { HUSTLE_CUES, HUSTLE_SOUNDS } from '../src/client/audio/hustleSounds';
import { TRICK_SOUNDS } from '../src/client/audio/trickSounds';
import { Graphics } from '../src/client/cel';
import { ICONS } from '../src/client/combat/icons';
import { WeaponModels } from '../src/client/combat/models';
import { FlairKit } from '../src/client/flair/kit';
import { askOf, ENDS, type HustleHud } from '../src/client/hustle/hud';
import { onOffer, readHustle, readHustleNews } from '../src/client/hustle/link';
import { placeOf } from '../src/client/hustle/rukoFx';
import { HustleShow } from '../src/client/hustle/show';
import { beatsAt, CHANCES, greed, STILL, ticksBetween, type HustleNews, type HustleScene } from '../src/client/hustle/view';
import { KartView } from '../src/client/kartView';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { curve, queue, stake, type Moment } from './hustleFixture';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture(), FONT: 'x' }));
beforeAll(() => {
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'measureText' ? () => ({ width: 40 }) : key === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const DT = 1 / 60, graphics = new Graphics();
/** Plays a moment on the real effects, with the page left out. */
function stage(step = DT) {
  const kit = new FlairKit(new Scene(), graphics, { seed: 5 }), views = new Map([1, 2].map((id) => [id, new KartView(0xff0000, graphics, 0xff0000)])), karts = new Map<number, KartState>(), alive = new Set<number>();
  const hud = { play: vi.fn(), update: vi.fn(), reset: vi.fn() }, show = new HustleShow(new Group(), kit, hud as unknown as HustleHud, () => 0);
  const scene: HustleScene = { me: 1, kart: (id) => (alive.has(id) && karts.get(id)) || null, last: (id) => karts.get(id) ?? null, mount: (id) => views.get(id)!.mount, slope: () => 0, body: (id) => views.get(id)!, flying: () => false };
  const run = (m: Moment, to = m.to, each?: (t: number) => void) => {
    for (let t = m.from; t <= to; t += step) {
      alive.clear();
      for (const [id, p] of Object.entries(m.karts(t))) { alive.add(+id); karts.set(+id, Object.assign(createKart(p!.x, p!.z, p!.yaw), { vx: p!.vx, vz: p!.vz, y: p!.y ?? 0 })); views.get(+id)!.update(karts.get(+id)!, NO_INPUT, step, t); }
      for (const n of m.news) if (n.at > t - step / 2 && n.at <= t + step / 2) show.play(n.e, scene);
      show.update(step, m.view(t), scene);
      show.frame(step, 1);
      kit.update(step, { x: -40, y: 4, z: 30 } as never);
      each?.(t);
    }
  };
  return { show, scene, run, hud, karts };
}
const GONE = { queues: 0, held: 0, lumps: 0, pulses: 0, landings: 0, signs: 0, thief: false, crash: false, rain: false };

describe('Ruko Zara', () => {
  it('leaves nothing on screen after any ending', () => {
    for (const m of [queue(), queue({ shots: [] }), queue({ taps: [2, 2.5], all: 4 }), queue({ who: 2 })]) {
      const { run, show } = stage();
      run(m, m.to + 1);
      expect(show.stats).toMatchObject(GONE);
    }
  });
  it('draws every held shot, up to eight, and closes up as they leave', () => {
    const { run, show } = stage();
    run(queue({ every: .1, taps: [2, 2.4], all: 4 }), 3, (t) => { if (t > 1.6 && t < 1.95) expect(show.stats).toMatchObject({ queues: 1, held: 8, lumps: 8 }); });
    expect(show.stats).toMatchObject({ held: 6, lumps: 6 });
  });
  it('keeps its own queue behind the kart and out of the way of the road', () => {
    for (let n = 1; n <= 8; n++) for (let i = 0; i < n; i++) {
      const p = placeOf(i, n, true, i, { x: 0, y: 0, z: 0 });
      expect(p.z).toBeLessThan(-.3);
      expect(Math.hypot(p.x, p.z), 'well short of the camera, which is 6 m back').toBeLessThan(3.2);
      expect(p.y).toBeLessThan(1.2);
    }
  });
  it('never jumps in a bend or a leap, and draws the same at 30 and 120 frames a second', () => {
    const leap = (t: number) => ({ ...curve(-8, -8, 11, t, 1.5, .95), y: t > 2 && t < 3.2 ? 9 * (t - 2) * (3.2 - t) : 0 }), end = (step: number) => {
      const { run, show } = stage(step), was = new Map<number, { x: number; y: number; z: number }>();
      run({ ...queue({ who: 2, every: .1, other: leap }), from: 0 }, 3.001, (t) => { for (let id = 800; id < 808; id++) { const p = show.ruko.drawn(id), o = was.get(id); if (!p || t < 1.9) continue; if (o) expect(Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z)).toBeLessThan(step * 26); was.set(id, { ...p }); } });
      return was.get(807)!;
    };
    const [slow, fast] = [end(1 / 30), end(1 / 120)];
    expect(Math.hypot(slow.x - fast.x, slow.y - fast.y, slow.z - fast.z)).toBeLessThan(.6);
  });
  it('gives every released bomb a ring of its own, which outlives the queue', () => {
    const { run, show } = stage();
    run(queue({ shots: ['bomb', 'bomb', 'rocket', 'bomb'], every: .1, all: 2 }), 2.3);
    expect(show.stats).toMatchObject({ queues: 0, landings: 3 });
  });
  it('ticks faster and faster in the last second, whatever the frame rate', () => {
    for (const fps of [30, 60, 144]) { let n = 0; for (let t = 5; t > 0; t -= 1 / fps) if (ticksBetween(t, t - 1 / fps)) n++; expect(n).toBe(7); }
    expect(ticksBetween(3, 2)).toBe(false);
  });
});

describe('Paisa Double', () => {
  it('leaves nothing on screen after any ending', () => {
    for (const who of [1, 2]) for (const how of ['jackpot', 'safe', 'scammed', 'bankrupt', 'bank', 'early'] as const) {
      const { run, show, scene } = stage(), m = stake({ who, how });
      run(m);
      for (let i = 0; i < 90; i++) show.update(DT, STILL, scene);
      expect(show.stats, how).toMatchObject({ ...GONE, tables: 0 });
    }
  });
  it('gives each end its own look', () => {
    const at = (how: 'jackpot' | 'safe' | 'scammed' | 'bankrupt') => { const s = stage(); s.run(stake({ how, who: 2 }), 7.4); const { thief, crash, rain } = s.show.stats; return [thief, crash, rain].map(Number).join(''); };
    expect(['jackpot', 'safe', 'scammed', 'bankrupt'].map((h) => at(h as 'safe'))).toEqual(['001', '000', '100', '010']);
    expect(new Set(Object.values(ENDS).map(([title]) => title)).size).toBe(4);
  });
  it('gets steadily more ridiculous, and only while it is held', () => {
    expect(CHANCES.map((c) => c.percent)).toEqual([40, 30, 20, 10]);
    expect(greed({ stage: 'offer', held: 5, needs: 5 })).toBe(0);
    for (let t = 0; t < 5; t += .5) expect(beatsAt(t + 1) - beatsAt(t)).toBeGreaterThan(t ? beatsAt(t) - beatsAt(t - .5) : 0);
  });
  it('marks a rival who has copies left, and leaves the player to the weapon card', () => {
    const count = (who: number) => { const s = stage(); s.run(stake({ who, how: 'jackpot' })); return s.show.stats.signs; };
    expect([count(1), count(2)]).toEqual([0, 1]);
  });
});

describe('link', () => {
  const world = (more: object) => ({ tick: 100, fighters: [{ id: 1, alive: true, weapon: 'rocket' as const, ...more }] });
  it('makes nothing while neither weapon is on', () => { expect(readHustle(world({ ruko: null, stack: null }))).toBe(STILL); expect(readHustle(world({}))).toBe(STILL); });
  it('shows a volley only for a press that can become one', () => {
    const ruko = (held: number) => readHustle(world({ ruko: { id: 9, until: 160, held, shots: [] } })).queues[0];
    expect(ruko(0)).toMatchObject({ left: 1, held: null });
    expect(ruko(255).held).toBeNull();
    expect(ruko(6).held).toBeCloseTo(.1);
  });
  it('does not flash the odds at a tap', () => {
    const at = (stage: string, held: number, copies = 2) => readHustle(world({ stack: { id: 9, stage, copies, held } }));
    expect([at('armed', 0).stakes[0], at('offer', 0).stakes[0], at('offer', 8).stakes[0], at('offer', 30).stakes[0]].map((s) => s.stage)).toEqual(['armed', 'offer', 'offer', 'risk']);
    expect(at('armed', 0).stakes[0].weapon).toBeNull();
    expect(at('kept', 0, 3)).toMatchObject({ stakes: [], copies: [{ left: 3, weapon: 'rocket' }] });
  });
  it('says when the fire key does not fire, and when a stacked airstrike has to wait', () => {
    expect([onOffer({ id: 1, stack: { stage: 'offer' } } as never), onOffer({ id: 1, stack: { stage: 'kept' } } as never), onOffer({ id: 1 })]).toEqual([true, false, false]);
    const waits = (strikes: { owner: number }[]) => readHustle({ tick: 1, strikes, fighters: [{ id: 1, alive: true, weapon: 'airstrike', stack: { id: 2, stage: 'kept', copies: 2, held: 0 } }] }).copies[0].waits;
    expect([waits([{ owner: 1 }]), waits([{ owner: 2 }])]).toEqual([true, false]);
  });
  it('tells one, all and nothing apart', () => {
    const go = (mode: string, shots: number[]) => readHustleNews({ type: 'rukoRelease', use: 1, fighter: 1, mode, shots, x: 0, y: 0, z: 0 } as never)?.kind;
    expect([go('one', [4]), go('all', [4, 5]), go('auto', [4]), go('auto', [])]).toEqual(['loose', 'volley', 'volley', 'thaw']);
    expect(readHustleNews({ type: 'fire', fighter: 1, weapon: 'rocket', shot: 3 } as never)).toBeNull();
  });
});

describe('sound', () => {
  function listen() {
    const heard: string[] = [], on = new Set<string>();
    let time = 0;
    const audio = new HustleAudio((key) => heard.push(key), (id) => on.add(id), (id) => on.delete(id), () => time);
    const run = (m: Moment, to = m.to, paused = false) => { for (let t = m.from; t <= to; t += DT) { time = t; for (const n of m.news) if (n.at > t - DT / 2 && n.at <= t + DT / 2) audio.play(n.e, () => null); audio.frame(m.view(t), paused, () => null); } };
    return { audio, heard, on, run, count: (key: string) => heard.filter((k) => k === key).length };
  }
  it('has every sound it asks for, all in range', () => {
    for (const cues of Object.values(HUSTLE_CUES)) for (const { key } of cues) expect(key in HUSTLE_SOUNDS || key in TRICK_SOUNDS, key).toBe(true);
    for (const [key, s] of Object.entries(HUSTLE_SOUNDS)) { const out = s.make(); expect(out.every(Number.isFinite), key).toBe(true); expect(out.reduce((a, v) => Math.max(a, Math.abs(v)), 0), key).toBeLessThanOrEqual(.91); }
  });
  it('plays one volley however many leave, and stops its loop', () => {
    const { run, on, count } = listen();
    run(queue());
    expect([count('ruko_freeze'), count('ruko_catch'), count('ruko_full'), count('ruko_volley'), count('ruko_launch'), count('ruko_tick')]).toEqual([1, 8, 1, 1, 0, 7]);
    expect(on.size).toBe(0);
  });
  it('cuts the whistle of a bomb as it is caught, and of no other', () => {
    const tags: (string | undefined)[] = [], cut: string[] = [];
    const audio = new HustleAudio((key, _, { tag }) => { if (key === 'strike_whistle') tags.push(tag); }, () => undefined, () => undefined, () => 0, (tag) => cut.push(tag));
    const fall = (left: number) => audio.frame({ ...STILL, landings: [{ id: 31, x: 0, y: 0, z: 0, yaw: 0, radius: 4, left }] }, false, () => null);
    fall(.6); fall(.4);
    expect(tags).toEqual([whistleOf(31)]);
    audio.play({ kind: 'catch', use: 1, fighter: 1, shot: 31, count: 1, x: 0, y: 0, z: 0 }, () => null);
    expect(cut).toEqual([whistleOf(31)]);
  });
  it('stops everything on a pause, on silence and as a gamble ends', () => {
    const a = listen();
    a.run(stake(), 5);
    expect([...a.on]).toEqual(['paisa900']);
    a.audio.frame(stake().view(5), true, () => null);
    expect(a.on.size).toBe(0);
    const b = listen(); b.run(queue(), 3); b.audio.silence(); expect(b.on.size).toBe(0);
    const c = listen(); c.run(stake()); expect(c.on.size).toBe(0); expect(c.count('cash_jackpot')).toBe(1); expect(c.count('cash_beat')).toBeGreaterThan(9);
  });
  it('hears and shows each piece of news once', () => {
    const { audio, heard } = listen(), { show, scene, run, hud } = stage(), e: HustleNews = { kind: 'result', id: 3, fighter: 1, outcome: 'jackpot', weapon: 'rocket' };
    run({ ...queue(), news: [], view: () => STILL } as Moment, 0);
    for (let i = 0; i < 3; i++) { audio.play(e, () => null); show.play(e, scene); }
    expect(heard).toEqual(['cash_jackpot']);
    expect(hud.play).toHaveBeenCalledTimes(1);
  });
  it('leaves both spoken lines to the activation cue, and names neither itself', () => {
    expect([voiceForPower(1)?.key, voiceForPower(4)?.key]).toEqual(['freeze', 'double']);
    for (const cues of Object.values(HUSTLE_CUES)) for (const { key } of cues) expect(['freeze', 'double']).not.toContain(key);
  });
});

describe('models and words', () => {
  it('has an icon and a mounted model of a sensible size for both', () => {
    const models = new WeaponModels(graphics);
    for (const id of ['ruko', 'paisa'] as const) {
      expect(ICONS[id]).toContain('<svg');
      const g = models.mounted(id).geometry; g.computeBoundingBox();
      const b = g.boundingBox!; expect(b.max.y - b.min.y).toBeLessThan(1.4); expect(b.max.x - b.min.x).toBeLessThan(1.1);
    }
  });
  it('asks for what can be done now', () => {
    const v = (n: number, left: number) => askOf({ shots: Array.from({ length: n }, (_, id) => ({ id, kind: 'rocket' as const })), left, most: 8 });
    expect([v(0, 4), v(3, 4), v(8, 4), v(3, .5), v(0, .5)]).toEqual(['empty', 'choose', 'full', 'last', 'empty']);
  });
});
