import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Keyboard } from '../src/client/input';
import { isAiming } from '../src/shared/combat/airstrike';
import { addFighter, createWorld, equip, stepWorld } from '../src/shared/combat/world';
import { DEPOT_07 } from '../src/shared/map';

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

it('arrow keys leave the wheel while aiming, and must be pressed afresh on the way in and out', () => {
  const k = new Keyboard({ reset: vi.fn(), menu: vi.fn() });
  key('keydown', 'ArrowRight');
  key('keydown', 'KeyW');
  k.arrows = false;
  expect(k.read()).toMatchObject({ steer: 0, throttle: true });
  key('keydown', 'ArrowRight', true);
  key('keydown', 'ArrowLeft');
  key('keydown', 'KeyD');
  expect(k.read().steer).toBe(1);
  key('keyup', 'KeyD');
  k.arrows = true;
  key('keydown', 'ArrowLeft', true);
  expect(k.read().steer).toBe(0);
  key('keyup', 'ArrowLeft');
  key('keydown', 'ArrowLeft');
  expect(k.read().steer).toBe(-1);
});

it('an airstrike goes out for one tick, and never after a cancel or lost focus', () => {
  const w = createWorld(DEPOT_07, 1);
  const me = addFighter(w, { name: 'me', at: DEPOT_07.spawns[0] });
  const k = new Keyboard({ reset: vi.fn(), menu: vi.fn() });
  const tick = () => { stepWorld(w, new Map([[me.id, k.read(w, me)]])); k.ticked(); };
  const aim = () => {
    equip(me, 'airstrike');
    tick();
    key('keydown', 'Space');
    for (let i = 0; i < 20; i++) tick();
    expect(isAiming(me)).toBe(true);
  };
  // Escape, with Space still down: no strike, and no new aim from the repeats.
  aim();
  k.dropFire();
  for (let i = 0; i < 30; i++) { key('keydown', 'Space', true); tick(); }
  expect([me.aim, me.weapon, w.strikes.length]).toEqual([null, 'airstrike', 0]);
  key('keyup', 'Space');
  aim();
  k.order(0, 0);
  page.dispatchEvent(new Event('blur'));
  tick();
  expect([me.weapon, w.strikes.length]).toEqual(['airstrike', 0]);
  key('keyup', 'Space');
  aim();
  key('keyup', 'Space');
  k.order(3, 4);
  // A second look before the tick still has it.
  expect(k.read(w, me)).toEqual(k.read(w, me));
  tick();
  expect(w.strikes).toMatchObject([{ x: 3, z: 4 }]);
  expect(k.read(w, me).strike).toBeUndefined();
});
