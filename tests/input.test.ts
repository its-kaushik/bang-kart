import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Keyboard } from '../src/client/input';

/** Just enough of a page for held keys. */
let page: EventTarget;
beforeEach(() => {
  page = new EventTarget();
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('HTMLElement', class {});
});
afterEach(() => vi.unstubAllGlobals());
const key = (type: string, code: string, repeat = false) => page.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat }));

it('E boosts while held, alongside driving, sliding and firing', () => {
  const k = new Keyboard({ reset: vi.fn(), menu: vi.fn() });
  for (const code of ['KeyW', 'KeyD', 'ShiftLeft', 'Space', 'KeyE']) key('keydown', code);
  expect(k.read()).toEqual({ throttle: true, brake: false, steer: 1, handbrake: true, fire: true, boost: true, jump: false });
  key('keyup', 'KeyE');
  expect(k.read()).toMatchObject({ throttle: true, fire: true, boost: false });
});

it('losing focus or opening a menu lets go of E until it is pressed again', () => {
  const k = new Keyboard({ reset: vi.fn(), menu: vi.fn() });
  key('keydown', 'KeyE');
  page.dispatchEvent(new Event('blur'));
  expect(k.read().boost).toBe(false);
  key('keydown', 'KeyE', true);
  expect(k.read().boost).toBe(false);
  key('keydown', 'KeyE');
  expect(k.read().boost).toBe(true);
  k.clear();
  k.enabled = false;
  key('keydown', 'KeyE');
  expect(k.read().boost).toBe(false);
});

it('keys taken away are marked for one tick, so a drift is lost instead of paid. Letting go is not', () => {
  const k = new Keyboard({ reset: vi.fn(), menu: vi.fn() });
  key('keydown', 'ShiftLeft');
  key('keyup', 'ShiftLeft');
  expect(k.read().dropped).toBeUndefined();
  key('keydown', 'ShiftLeft');
  page.dispatchEvent(new Event('blur'));
  expect(k.read()).toMatchObject({ handbrake: false, dropped: true });
  // A second look before the tick, such as another drawn frame, still sees it.
  expect(k.read().dropped).toBe(true);
  k.ticked();
  expect(k.read().dropped).toBeUndefined();
});
