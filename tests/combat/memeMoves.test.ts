import { describe, expect, it } from 'vitest';
import { deckHeight } from '../../src/shared/arenas/bellshot/layout';
import { catchTiming, thrownBy } from '../../src/shared/combat/chappal';
import type { CombatEvent, CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { forwardSpeed } from '../../src/shared/kart';
import { MAPS } from '../../src/shared/maps';
import { field, join, of } from './helpers';

/** Drives, throws once `ready` says the kart is doing it, and catches in the middle of the green window. */
function juggle(w: World, f: Fighter, drive: (t: number) => Partial<CombatInput>, ready: (f: Fighter) => boolean) {
  const log: (CombatEvent & { tick: number })[] = [];
  let ahead = -1;
  let thrown = false;
  for (let t = 0; t < 400 && !of(log, 'chappalCatch').length && !of(log, 'chappalEnd').length; t++) {
    const p = thrownBy(w, f);
    const fire = p ? catchTiming(w, p)?.ticks === 8 : !thrown && t > 5 && ready(f);
    if (fire && !p) thrown = true;
    stepWorld(w, new Map([[f.id, { ...NO_COMBAT_INPUT, ...drive(t), fire }]]));
    for (const e of w.events) log.push({ ...e, tick: w.tick });
    const q = thrownBy(w, f);
    if (q && ahead < 0) ahead = (q.vx - f.kart.vx) * Math.sin(f.kart.yaw) + (q.vz - f.kart.vz) * Math.cos(f.kart.yaw);
  }
  return { log, ahead, thrown };
}

const MOVES: [string, (t: number) => Partial<CombatInput>, (f: Fighter) => boolean][] = [
  ['standing still', () => ({}), () => true],
  ['driving', () => ({ throttle: true }), (f) => forwardSpeed(f.kart) > 15],
  ['reversing', () => ({ brake: true }), (f) => forwardSpeed(f.kart) < -4],
  ['boosting', () => ({ throttle: true, boost: true }), (f) => f.kart.boosting > 0 && forwardSpeed(f.kart) > 28],
  ['drifting', (t) => ({ throttle: true, steer: t > 60 ? 1 : 0, handbrake: t > 60 }), (f) => f.kart.drift > 10],
  ['jumping', (t) => ({ throttle: true, jump: t === 60 }), (f) => f.kart.air === 1],
  ['double jumping', (t) => ({ jump: t === 10 || t === 25 }), (f) => f.kart.air === 1 && f.kart.airActions === 0],
  ['flying', (t) => ({ throttle: t < 60, jump: t === 60, boost: t > 66, brake: t > 66 && t < 80 }), (f) => f.kart.air === 1 && f.kart.boosting === 4],
];

describe('a chappal thrown and caught while', () => {
  it.each(MOVES)('%s', (_, drive, ready) => {
    const w = field();
    const f = join(w, 0, -60);
    equip(f, 'chappal');
    const { log, ahead, thrown } = juggle(w, f, drive, ready);
    expect(thrown).toBe(true);
    // On top of the kart's own speed, so it always leaves the thrower behind.
    expect(ahead).toBeGreaterThan(24);
    expect(of(log, 'chappalCatch')).toMatchObject([{ fighter: f.id, catches: 1 }]);
    expect(f.hp).toBe(100);
    const time = of(log, 'chappalCatch')[0].tick - of(log, 'fire')[0].tick;
    expect(time).toBeGreaterThan(35);
    expect(time).toBeLessThan(80);
  });

  it('landing on the ship’s deck, and on top of a double container', () => {
    const [depot, bay] = [MAPS.find((m) => !m.relief)!, MAPS.find((m) => m.relief)!];
    const roof = depot.solids.filter((s) => s.height > 4 && Math.max(s.hx, s.hz) > 3).sort((a, b) => b.height - a.height)[0];
    const long = roof.hx > roof.hz ? roof.yaw + Math.PI / 2 : roof.yaw;
    for (const [map, at, top] of [[bay, { x: 0, z: 0, yaw: Math.PI / 2 }, deckHeight(0)], [depot, { x: roof.x, z: roof.z, yaw: long }, roof.height]] as const) {
      const w = createWorld(map, 1);
      const f = addFighter(w, { name: 'a', at: { ...at, y: top + 1.2 }, collects: false });
      Object.assign(f.kart, { air: 1 });
      equip(f, 'chappal');
      const { log } = juggle(w, f, () => ({}), (o) => o.kart.air === 1);
      expect(of(log, 'land'), map.name).toHaveLength(1);
      expect(f.kart.y).toBeCloseTo(top, 1);
      expect(of(log, 'chappalCatch'), map.name).toHaveLength(1);
    }
  });
});
