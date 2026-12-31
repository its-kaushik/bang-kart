import { Box3, Group, Scene, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BrawlAudio } from '../src/client/audio/brawlAudio';
import { BRAWL_CUES, BRAWL_SOUNDS } from '../src/client/audio/brawlSounds';
import { voiceForPower } from '../src/client/audio/catalog';
import { askOf, type BrawlHud } from '../src/client/brawl/hud';
import { BrawlShow, type BrawlScene } from '../src/client/brawl/show';
import { CALM, type BrawlNews, type BrawlView } from '../src/client/brawl/view';
import { Graphics } from '../src/client/cel';
import { ICONS } from '../src/client/combat/icons';
import { WeaponModels } from '../src/client/combat/models';
import { FlairKit } from '../src/client/flair/kit';
import { KartView } from '../src/client/kartView';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { bank, miss, tow, type Moment } from './brawlFixture';

vi.mock('../src/client/textures', () => ({ sign: () => new Texture(), contactPatch: () => new Texture(), FONT: 'x' }));
beforeAll(() => {
  const ink: unknown = new Proxy(() => ink, { get: (_, key) => (key === 'measureText' ? () => ({ width: 40 }) : key === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : ink), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) });
});

const DT = 1 / 60, graphics = new Graphics();
/** Plays a moment on the real effects, with the page left out. */
function stage() {
  const root = new Group(), kit = new FlairKit(new Scene(), graphics, { seed: 5 }), views = new Map([1, 2, 3].map((id) => [id, new KartView(0xff0000, graphics, 0xff0000, ['apex', 'bunker', 'viper'][id - 1])]));
  const karts = new Map<number, KartState>(), hud = { play: vi.fn(), update: vi.fn(), reset: vi.fn() }, shaken = vi.fn();
  const show = new BrawlShow(root, kit, hud as unknown as BrawlHud, String, shaken);
  const scene: BrawlScene = { me: 1, kart: (id) => karts.get(id) ?? null, mount: (id) => views.get(id)!.mount, slope: () => 0, body: (id) => views.get(id)!, flying: () => false };
  const run = (m: Moment, to = m.to, each?: (t: number, now: BrawlView) => void) => {
    for (let t = m.from; t <= to; t += DT) {
      for (const [id, p] of Object.entries(m.karts(t))) {
        const k = Object.assign(createKart(p!.x, p!.z, p!.yaw), { vx: p!.vx, vz: p!.vz, y: p!.y ?? 0 }), v = views.get(+id)!;
        karts.set(+id, k);
        v.update(k, NO_INPUT, DT, t);
        v.root.updateMatrixWorld(true);
      }
      for (const n of m.news) if (n.at > t - DT / 2 && n.at <= t + DT / 2) show.play(n.e, scene);
      show.update(DT, m.view(t), 0, scene);
      show.frame(DT, 1);
      each?.(t, m.view(t));
    }
  };
  return { show, scene, run, views, hud, shaken };
}
const IDLE = { links: 0, loose: 0, comets: 0, arrow: false, banks: 0, cores: 0, lances: 0, walls: 0, guide: false };

describe('effects', () => {
  it('leaves nothing on screen after any ending', () => {
    for (const m of [tow(), tow({ way: -1 }), tow({ how: 'letgo' }), tow({ how: 'snap' }), tow({ owner: 2 }), miss(), miss(true), bank(), bank({ how: 'blast', press: 1.4 }), bank({ how: 'fizzle', hits: [] }), bank({ who: 2 })]) {
      const { run, show, views } = stage();
      run(m, m.to + 1);
      expect(show.stats).toMatchObject(IDLE);
      for (const v of views.values()) expect(v.puff).toBe(0);
    }
  });
  it('gives a throw, a safe release and a cut each their own look', () => {
    const at = (how: 'fling' | 'letgo' | 'snap') => { const s = stage(); s.run(tow({ how, third: false }), 2.3); return s; };
    const [fling, letgo] = [at('fling'), at('letgo')];
    expect(fling.show.stats).toMatchObject({ links: 0, loose: 1, comets: 1 });
    expect(letgo.show.stats).toMatchObject({ links: 0, loose: 1, comets: 0, words: 0 });
    const shakes = (s: ReturnType<typeof stage>) => s.shaken.mock.calls.length;
    expect(shakes(fling)).toBe(shakes(letgo) + 1);
  });
  it('bursts all round or fires one beam, never both', () => {
    const at = (o: Parameters<typeof bank>[0]) => { const s = stage(); s.run(bank(o), 2.1); return s.show.stats; };
    expect(at({})).toMatchObject({ walls: 1, lances: 0 });
    expect(at({ how: 'blast', press: 1.4 })).toMatchObject({ walls: 0, lances: 1 });
    expect(at({ how: 'fizzle', hits: [] })).toMatchObject({ walls: 0, lances: 0 });
  });
  it('shows the arrow to the owner and the guide to whoever aims, and the tell to all', () => {
    const seen = (m: Moment, t: number) => { const s = stage(); s.run(m, t); return s.show.stats; };
    expect(seen(tow(), 1)).toMatchObject({ links: 1, arrow: true });
    expect(seen(tow({ owner: 2 }), 1)).toMatchObject({ links: 1, arrow: false });
    expect(seen(bank({ how: 'blast', press: 1.4 }), 1.9)).toMatchObject({ cores: 1, guide: true });
    expect(seen(bank({ who: 2, how: 'blast', press: 1.4 }), 1.9)).toMatchObject({ cores: 1, guide: false });
  });
  it('plays each piece of news once', () => {
    const { show, scene, hud } = stage(), e: BrawlNews = { kind: 'burst', id: 3, fighter: 1, charge: .5, radius: 8, x: 0, y: 0, z: 0 };
    expect([show.play(e, scene), show.play(e, scene)]).toEqual([true, false]);
    expect(hud.play).toHaveBeenCalledOnce();
  });
  it('is wiped at once in the middle of anything', () => {
    for (const m of [tow(), bank({ how: 'blast', press: 1.4 })]) {
      const { run, show, scene, views } = stage();
      run(m, 1.9);
      show.clear(scene);
      expect(show.stats).toMatchObject({ ...IDLE, words: 0 });
      expect(views.get(1)!.puff).toBe(0);
    }
  });
});

describe('the inflated kart', () => {
  for (const id of ['apex', 'bunker']) it(`swells ${id} and gives its shape back, without moving the driver or the weapon`, () => {
    const v = new KartView(0xff0000, graphics, 0xff0000, id), k = createKart(0, 0, 0), shell = (v as unknown as { body: { shell: Group } }).body.shell;
    const step = () => { v.update(k, NO_INPUT, DT, 0); v.root.updateMatrixWorld(true); }, size = () => new Box3().setFromObject(shell).getSize(new Vector3()), mount = () => v.mount.getWorldPosition(new Vector3()).toArray();
    step();
    const [was, held] = [size(), mount()];
    v.puff = 1;
    step();
    expect(size().x).toBeGreaterThan(was.x * 1.4);
    mount().forEach((n, i) => expect(n).toBeCloseTo(held[i], 2));
    expect(new Box3().setFromObject(shell).max.y, 'fits under the lowest roof').toBeLessThan(2.6);
    v.puff = 0;
    step();
    expect(size().distanceTo(was)).toBeLessThan(.02);
  });
});

describe('sounds', () => {
  const ears = () => {
    let clock = 0;
    const effect = vi.fn(), stream = vi.fn(), stop = vi.fn(), audio = new BrawlAudio(effect, stream, stop, () => clock);
    const run = (m: Moment, to = m.to) => { for (let t = m.from; t <= to; t += DT) { clock = t; for (const n of m.news) if (n.at > t - DT / 2 && n.at <= t + DT / 2) { audio.play(n.e, () => null); audio.play(n.e, () => null); } audio.frame(m.view(t), 1, false, () => null); } };
    return { audio, stream, stop, run, heard: (key: string) => effect.mock.calls.filter(([k]) => k === key).length };
  };
  it('latches with one siren, and stops the cable however it ends', () => {
    for (const how of ['fling', 'letgo', 'snap'] as const) {
      const { run, heard, stop } = ears();
      run(tow({ how }));
      expect([heard('tow_shoot'), heard('tow_siren'), heard('tow_fling'), heard('tow_letgo'), heard('tow_snap')]).toEqual([1, 1, Number(how === 'fling'), Number(how === 'letgo'), Number(how === 'snap')]);
      expect(stop.mock.calls.flat()).toEqual(['hook5', 'chain5']);
    }
  });
  it('swallows, fills up once, locks once and lets go once', () => {
    const { run, heard, stop } = ears();
    run(bank({ how: 'blast', press: 1.6 }));
    expect([heard('bank_soak'), heard('bank_full'), heard('bank_lock'), heard('bank_blast'), heard('bank_burst')]).toEqual([4, 1, 1, 1, 0]);
    expect(stop.mock.calls.flat()).toEqual(['bank7']);
  });
  it('gives someone who joins late the loop, and nothing that is over', () => {
    const { audio, stream, heard } = ears(), m = bank({ how: 'blast', press: 1.4 });
    audio.frame(m.view(1.9), 1, false, () => null);
    expect(stream).toHaveBeenCalledOnce();
    expect(heard('bank_lock') + heard('bank_brace')).toBe(0);
  });
  it('stops every loop on a pause, on silence and when the state is gone', () => {
    for (const end of ['pause', 'silence', 'calm']) {
      const { audio, stop } = ears(), now = tow().view(1), where = () => null;
      audio.frame(now, 1, false, where);
      if (end === 'silence') audio.silence(); else audio.frame(end === 'pause' ? now : CALM, 1, end === 'pause', where);
      expect(stop.mock.calls.flat(), end).toEqual(['chain5']);
    }
  });
  it('has the cues exist, and builds each sound without silence, clipping or a broken number', () => {
    for (const [key, s] of Object.entries(BRAWL_SOUNDS)) {
      const peak = s.make().reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak, key).toBeGreaterThan(.5);
      expect(peak, key).toBeLessThanOrEqual(1);
    }
    for (const { key } of Object.values(BRAWL_CUES).flat()) expect(key in BRAWL_SOUNDS || key === 'shield_block', key).toBe(true);
  });
  it('maps the powers to their recordings', () => {
    expect(voiceForPower(5)).toMatchObject({ key: 'tow', voice: 'audio/vo_original/tow.wav' });
    expect(voiceForPower(9)).toMatchObject({ key: 'absorb', voice: 'audio/vo_original/absorb.wav' });
  });
});

it('asks for the right key at each point of the bank', () => {
  const ask = (left: number, held: number | null) => askOf({ left, total: 4, charge: 0, held, needs: .25 });
  expect([ask(3, null), ask(3, .1), ask(3, .3), ask(.4, .3)]).toEqual(['choose', 'wait', 'aim', 'last']);
});
it('has an icon and a model for both', () => {
  const models = new WeaponModels(graphics);
  for (const id of ['tow', 'maaro'] as const) { expect(ICONS[id]).toContain('<svg'); expect(models.mounted(id).geometry.getAttribute('position').count).toBeGreaterThan(50); }
});
