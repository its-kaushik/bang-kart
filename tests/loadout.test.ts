import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadLoadout, parseLoadout, saveLoadout } from '../src/client/loadout';
import { cleanRoom, DEFAULT_LOOK, LOOK_IDS, LOOK_SLOTS, type Look } from '../src/shared/net/looks';
import type { RoomView } from '../src/shared/net/protocol';

const FULL: Look = { driver: 'frog', body: 'checkout', headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'galaxy', primary: 'teal', secondary: 'pink', trail: 'starfall', elimination: 'rip', victory: 'gigachad' };
const store = (over: Partial<Storage> = {}) => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), ...over });
  return kept;
};
afterEach(() => vi.unstubAllGlobals());

describe('saved loadout', () => {
  it('starts with the defaults, then brings every slot back', () => {
    const kept = store();
    expect(loadLoadout()).toEqual(DEFAULT_LOOK);
    expect(saveLoadout(FULL)).toBe(true);
    expect(loadLoadout()).toEqual(FULL);
    // IDs only: nothing here can grow into model data.
    expect([...kept.values()].join('').length).toBeLessThan(300);
  });

  it('brings back every ID of every slot', () => {
    for (const slot of LOOK_SLOTS) for (const id of LOOK_IDS[slot]) expect(parseLoadout(JSON.stringify({ v: 1, look: { [slot]: id } }))[slot]).toBe(id);
  });

  it('survives anything damaged', () => {
    for (const text of [null, '', '{', 'null', '7', '"x"', '[]', '{}', '{"v":1}', '{"v":1,"look":null}', '{"v":1,"look":[]}', '{"v":1,"look":"frog"}', '{"v":1,"look":{"driver":{"a":1},"__proto__":{"body":"viper"}}}']) {
      expect(parseLoadout(text), String(text)).toEqual(DEFAULT_LOOK);
    }
  });

  it('replaces only a removed or unknown ID, and fills in slots that did not exist yet', () => {
    expect(parseLoadout(JSON.stringify({ v: 1, look: { ...FULL, headgear: 'removed-hat', jacket: 'denim' } }))).toEqual({ ...FULL, headgear: 'none' });
    const { victory: _, ...older } = FULL;
    expect(parseLoadout(JSON.stringify({ v: 1, look: older }))).toEqual({ ...FULL, victory: 'none' });
  });

  it('runs each step from the saved version up, and copes with odd or newer versions', () => {
    const steps = {
      1: (l: Record<string, unknown>) => ({ ...l, driver: l.rider }),
      3: (l: Record<string, unknown>) => ({ ...l, body: l.body === 'cart' ? 'checkout' : l.body }),
    };
    const read = (v: unknown, look: object) => parseLoadout(JSON.stringify({ v, look }), steps, 4);
    expect(read(1, { rider: 'frog', body: 'cart' })).toMatchObject({ driver: 'frog', body: 'checkout' });
    expect(read(3, { rider: 'frog', driver: 'shark', body: 'cart' })).toMatchObject({ driver: 'shark', body: 'checkout' });
    for (const v of [4, 99, -1e12, 1.5, 'two', undefined]) expect(read(v, { driver: 'shark', body: 'viper' }), String(v)).toMatchObject({ driver: 'shark', body: 'viper' });
    expect(parseLoadout('{"v":1,"look":{"driver":"frog"}}', { 1: () => { throw new Error('bad step'); } }, 2)).toEqual(DEFAULT_LOOK);
  });

  it('says so when the browser blocks storage', () => {
    const no = () => { throw new Error('blocked'); };
    store({ getItem: no, setItem: no });
    expect(loadLoadout()).toEqual(DEFAULT_LOOK);
    expect(saveLoadout(FULL)).toBe(false);
  });
});

it('a room with cosmetics from a newer server can still be drawn', () => {
  const strange = { ...FULL, driver: 'dragon', trail: 'comet' } as unknown as Look;
  const room = { code: 'AAAAAA', phase: 'results', members: [{ id: 1, name: 'Mia', look: strange }], results: [{ id: 1, look: strange, kos: 2 }] } as unknown as RoomView;
  const want = { ...FULL, driver: 'rookie', trail: 'none' };
  expect(cleanRoom(room)).toEqual({ ...room, members: [{ id: 1, name: 'Mia', look: want }], results: [{ id: 1, look: want, kos: 2 }] });
  expect(cleanRoom({ ...room, results: null }).results).toBeNull();
});
