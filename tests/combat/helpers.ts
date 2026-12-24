import type { Solid } from '../../src/shared/map';
import type { ArenaMap } from '../../src/shared/map';
import type { CombatEvent, CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';

export const FIRE: CombatInput = { ...NO_COMBAT_INPUT, fire: true };

export const field = (solids: Solid[] = [], pickups: { x: number; z: number }[] = []): World => {
  const map: ArenaMap = {
    id: 'test', revision: 1, name: 'Test', halfX: 200, halfZ: 200, solids, pickups,
    spawns: [{ x: -90, z: -90, yaw: 0 }, { x: 90, z: 90, yaw: 0 }],
  };
  return createWorld(map, 1);
};
export const box = (x: number, z: number, hx: number, hz: number, height: number, kind: Solid['kind'] = 'barrier'): Solid =>
  ({ kind, x, z, yaw: 0, hx, hz, height });
export const join = (w: World, x: number, z: number, yaw = 0): Fighter => addFighter(w, { name: `k${x},${z}`, at: { x, z, yaw } });

/** Runs ticks with one fighter's input and returns every event, tagged with its tick. */
export function run(w: World, n: number, f?: Fighter, input: CombatInput | ((i: number) => CombatInput) = FIRE) {
  const log: (CombatEvent & { tick: number })[] = [];
  for (let i = 0; i < n; i++) {
    const now = typeof input === 'function' ? input(i) : input;
    stepWorld(w, new Map(f ? [[f.id, now]] : []));
    for (const e of w.events) log.push({ ...e, tick: w.tick });
  }
  return log;
}
export const tap = (i: number) => (i === 0 ? FIRE : NO_COMBAT_INPUT);
export const of = <T extends CombatEvent['type']>(log: (CombatEvent & { tick: number })[], type: T) =>
  log.filter((e) => e.type === type) as (Extract<CombatEvent, { type: T }> & { tick: number })[];
