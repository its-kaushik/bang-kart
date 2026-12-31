import { readdirSync, readFileSync, statSync } from 'node:fs';
import { InstancedMesh, Object3D, Scene, Texture, Vector3, type Mesh } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { MemeAudio } from '../src/client/audio/memeAudio';
import { MEME_CUES, MEME_SOUNDS } from '../src/client/audio/memeSounds';
import { GAME_SOUNDS } from '../src/client/audio/gameSounds';
import { Graphics } from '../src/client/cel';
import { ICONS } from '../src/client/combat/icons';
import { WeaponModels } from '../src/client/combat/models';
import { FlairKit } from '../src/client/flair';
import { ChappalFx } from '../src/client/meme/chappalFx';
import { arrowFor } from '../src/client/meme/hud';
import { beatBetween, digits, PULSE_HZ, stageOf, swell } from '../src/client/meme/panic';
import { ParcelFx, type ParcelScene } from '../src/client/meme/parcelFx';
import { bomb, chappal, goldChappal } from '../src/client/meme/shapes';
import { Once, type MemeNews } from '../src/client/meme/view';
import { carry, pass, stick, throwAt, type Moment } from './memeFixture';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture(), FONT: 'x' }));
beforeAll(() => {
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});
const DT = 1 / 60;

describe('the countdown', () => {
  it('has the stages of the brief and never shrinks', () => {
    expect([8, 5.01, 5, 3.01, 3, 1.01, 1, 0].map(stageOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    let last = 0;
    for (let t = 8; t >= 0; t -= .05) { expect(swell(t)).toBeGreaterThanOrEqual(last); last = swell(t); }
    expect([digits(7.41), digits(.95), digits(.001), digits(0)]).toEqual(['7.5', '1.0', '0.1', '0.0']);
    expect(PULSE_HZ).toBeLessThan(3);
  });
  it.each([20, 60, 144])('ticks the same number of times at %i fps, ever faster', (fps) => {
    const beats: number[] = [];
    for (let i = 0; i < 8 * fps; i++) { const b = beatBetween(8 - i / fps, 8 - (i + 1) / fps); if (b !== null) beats.push(b); }
    expect(new Set(beats).size).toBe(beats.length);
    const within = (hi: number, lo: number) => beats.filter((b) => b <= hi && b > lo).length;
    expect([within(8, 5), within(5, 3), within(3, 1), within(1, 0)]).toEqual([3, 4, expect.any(Number), 8]);
    expect(within(3, 1) / 2).toBeGreaterThan(within(5, 3) / 2);
  });
});

describe('news', () => {
  it('is shown once, but a second pass between the same two is news', () => {
    const once = new Once(), e = pass().news[0].e as Extract<MemeNews, { kind: 'pass' }>;
    expect([e, e, { ...e, n: 2 }].map((n) => once.first(n))).toEqual([true, false, true]);
  });
});

describe('the arrow to a returning chappal', () => {
  it('is only for what is out of view, and points at it', () => {
    expect(arrowFor({ x: .2, y: 0, behind: false })).toBeNull();
    expect(arrowFor({ x: 3, y: 0, behind: false })!.x).toBeGreaterThan(.5);
    // Behind and to the right comes out of the projection mirrored.
    const back = arrowFor({ x: -.5, y: .1, behind: true })!;
    expect(back.x).toBeGreaterThan(0);
    expect(back.y).toBeLessThan(0);
  });
});

function stage(calm = false) {
  const scene = new Scene(), kit = new FlairKit(scene, new Graphics(), { seed: 3 }), mounts = new Map<number, Object3D>();
  kit.calm = calm;
  const chappals = new ChappalFx(scene, kit), parcels = new ParcelFx(scene, kit), eye = new Vector3(-30, 3, 30);
  let now: Moment, t = 0;
  const alive = (id: number) => (now.out && t >= now.out.at && now.out.ids.includes(id) ? undefined : now.karts(t)[id]);
  const world: ParcelScene = {
    me: 1, slope: () => 0, kart: (id) => { const p = alive(id); return p ? { ...p, y: 0 } : null; },
    mount: (id) => { const p = alive(id); if (!p) return null; const o = mounts.get(id) ?? new Object3D(); mounts.set(id, o); o.position.set(p.x, 1, p.z); return o; },
  };
  const run = (m: Moment, until = m.to) => {
    now = m;
    let peak = 0;
    for (t = m.from; t < until; t += DT) {
      for (const n of m.news) if (Math.round(n.at / DT) === Math.round(t / DT)) { chappals.play(n.e, world); parcels.play(n.e, world); }
      const view = m.view(t);
      chappals.update(DT, view.chappals, 0, world);
      parcels.update(DT, view.parcels, view.shots, 0, world);
      kit.update(DT, eye);
      peak = Math.max(peak, kit.stats().motes);
    }
    return peak;
  };
  const visible = () => { let n = 0; scene.traverseVisible((o) => { if ((o as Mesh).isMesh && !(o as InstancedMesh).isInstancedMesh) n++; }); return n; };
  return { scene, kit, chappals, parcels, run, visible, eye };
}

describe('effects', () => {
  it('play through every moment and leave nothing behind', () => {
    const s = stage();
    for (const m of [throwAt(), throwAt({ level: 4 }), throwAt({ level: 5, end: 'gold' }), throwAt({ end: 'miss' }), throwAt({ end: 'batted' }), stick(), pass(), carry({ left: 1 })]) expect(s.run(m)).toBeGreaterThan(0);
    s.chappals.clear(); s.parcels.clear(); s.kit.clear();
    expect(s.kit.stats().motes).toBe(0);
    expect(s.visible()).toBe(0);
  });
  it('make no new objects when repeated', () => {
    const s = stage(), all = () => { let n = 0; s.scene.traverse(() => n++); return n; };
    s.run(throwAt({ level: 4 })); s.run(carry({ left: 1 }));
    const before = all();
    for (let i = 0; i < 3; i++) { s.run(throwAt({ level: 4 })); s.run(carry({ left: 1 })); }
    expect(all()).toBe(before);
  });
  it('are fewer with reduced motion', () => {
    expect(stage(true).run(carry({ left: 1 }))).toBeLessThan(stage().run(carry({ left: 1 })) * .75);
  });
  it('follow the carrier at once', () => {
    const s = stage();
    s.run(pass({ to: 2 }), .02);
    expect([s.parcels.carried(1), s.parcels.carried(2)]).toEqual([false, true]);
  });
  it('do not celebrate a parcel that was there on arrival', () => {
    const s = stage();
    s.run({ ...carry({ left: 6 }), news: [] }, .05);
    expect(s.kit.pool('wham').size).toBe(0);
    expect(s.parcels.carried(1)).toBe(true);
  });
});

describe('sounds', () => {
  const ears = () => {
    const heard: string[] = [], loops = new Set<string>();
    return { heard, loops, audio: new MemeAudio((key) => { heard.push(key); }, (id, _k, { gain }) => { if (gain) loops.add(id); }, (id) => { loops.delete(id); }) };
  };
  const hear = (m: Moment, from = m.from) => {
    const e = ears(), at = (id: number) => (id === 1 ? null : { x: 0, z: 0 });
    for (let t = from; t < m.to; t += DT) {
      // Each piece twice, as if it were guessed first and then confirmed.
      for (const n of m.news) if (Math.round(n.at / DT) === Math.round(t / DT)) { e.audio.play(n.e, at); e.audio.play(n.e, at); }
      e.audio.frame(m.view(t), 1, false, at);
    }
    return e;
  };
  const times = (list: string[], key: string) => list.filter((k) => k === key).length;
  it('come once each, even when reported twice, and the spin stops', () => {
    const { heard, loops } = hear(throwAt({ level: 4 }));
    for (const key of ['chappal_whoosh', 'chappal_slap', 'chappal_catch', 'chappal_gold']) expect(times(heard, key), key).toBe(1);
    expect(loops.size).toBe(0);
  });
  it('tick faster and faster, warn once and bang once', () => {
    const { heard } = hear(carry({ left: 8, time: 8 }));
    expect([times(heard, 'parcel_final'), times(heard, 'parcel_boom')]).toEqual([1, 1]);
    expect(times(heard, 'parcel_tick')).toBeGreaterThan(18);
  });
  it('do not repeat what a late arrival missed', () => {
    const { heard } = hear({ ...carry({ left: 8, time: 4 }), news: [] }, 2);
    expect(heard.every((k) => k === 'parcel_tick')).toBe(true);
    expect(heard.length).toBeLessThan(4);
  });
  it('never speak: the lines belong to the activation', () => {
    for (const cues of Object.values(MEME_CUES)) for (const { key } of cues) expect(key in MEME_SOUNDS || key in GAME_SOUNDS, key).toBe(true);
  });
  it('are sound waves without clicks or gaps', () => {
    for (const [key, s] of Object.entries(MEME_SOUNDS)) {
      const wave = s.make();
      expect(wave.every(Number.isFinite), key).toBe(true);
      expect(Math.max(...Array.from(wave.subarray(0, 40000), Math.abs)), key).toBeGreaterThan(.3);
      if (!s.loop) expect(Math.abs(wave.at(-1)!), key).toBeLessThan(.01);
    }
  });
});

describe('models and icons', () => {
  it('exist for both, at a reasonable cost', () => {
    const models = new WeaponModels(new Graphics());
    for (const id of ['chappal', 'parcel'] as const) {
      expect(ICONS[id]).toContain('<svg');
      expect(models.mounted(id).geometry.getAttribute('position').count).toBeLessThan(12000);
    }
    for (const g of [chappal(), goldChappal(), bomb()]) { expect(g.getAttribute('position').count / 3).toBeLessThan(7000); expect(chappal()).toBe(chappal()); }
  });
});

it('the game never imports the fixture or the preview', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = `${dir}/${f}`; return statSync(p).isDirectory() ? walk(p) : [p]; });
  for (const f of walk('src').filter((p) => p.endsWith('.ts'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/memeFixture|phase-3d1\/preview/);
});
