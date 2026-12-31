import { describe, expect, it } from 'vitest';
import { looseMarks, strikeOrder } from '../../src/shared/combat/airstrike';
import { AIRSTRIKE, GRENADE, RUKO, ticks } from '../../src/shared/combat/config';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import type { CombatEvent, CombatInput, Fighter } from '../../src/shared/combat/types';
import { field, join } from './helpers';

/** Everything here is fired, called and caught with the keys that people have. */
function arena() {
  const w = field();
  const log: (CombatEvent & { tick: number })[] = [];
  const step = (n: number, keys: [Fighter, Partial<CombatInput>][] = []) => {
    for (let i = 0; i < n; i++) {
      stepWorld(w, new Map(keys.map(([f, k]) => [f.id, { ...NO_COMBAT_INPUT, ...k }])));
      for (const e of w.events) log.push({ ...e, tick: w.tick });
    }
  };
  const tap = (f: Fighter) => { step(2, [[f, { fire: true }]]); step(1); };
  const all = <T extends CombatEvent['type']>(type: T) => log.filter((e) => e.type === type) as (Extract<CombatEvent, { type: T }> & { tick: number })[];
  return { w, step, tap, all };
}

describe('Ruko with real weapons', () => {
  it('holds a rocket, a confusion shot, a grenade and bombs of a real strike at once, and sends every one back in a volley', () => {
    const { w, step, tap, all } = arena();
    const [me, foe, caller] = [join(w, 0, 0), join(w, 0, 24, Math.PI), join(w, -50, 0)];
    // It lies across the kart, so that the bombs come down close by.
    equip(caller, 'airstrike');
    step(20, [[caller, { fire: true }]]);
    step(1, [[caller, { strike: strikeOrder(w, caller, 0, 0)! }]]);
    step(ticks(AIRSTRIKE.warning) - 40);
    equip(me, 'ruko');
    tap(me);
    for (const item of ['rocket', 'controlUday', 'grenade'] as const) {
      equip(foe, item);
      foe.kart.z = item === 'grenade' ? 16 : 24;
      tap(foe);
      step(item === 'grenade' ? 30 : 14);
    }
    while (w.strikes.length) step(1);
    const { shots } = me.ruko!, kinds = new Set(shots.map((h) => h.kind)), ids = shots.map((h) => h.id);
    expect([...kinds].sort()).toEqual(['bomb', 'controlUday', 'grenade', 'rocket']);
    expect(ids.length).toBeLessThanOrEqual(RUKO.capacity);
    expect(all('rukoCatch').map((e) => e.shot)).toEqual(ids);
    expect(me.hp).toBe(100);
    // Up the field, where nobody is.
    me.kart.yaw = -Math.PI / 2;
    caller.kart.z = 90;
    step(16, [[me, { fire: true }]]);
    expect(all('rukoRelease')).toMatchObject([{ mode: 'all', shots: ids }]);
    expect(w.projectiles.map((p) => p.id).sort()).toEqual([...ids].sort());
    expect(looseMarks(w)).toHaveLength(all('rukoCatch').filter((e) => e.kind === 'bomb').length);
    expect(me.weapon).toBeNull();
    step(300);
    const ended = [...all('explosion').map((e) => e.source), ...all('controlMiss').map((e) => e.shot), ...all('controlHit').map((e) => e.shot)];
    for (const id of ids) expect(ended.filter((e) => e === id), `${id}`).toHaveLength(1);
    expect(w.projectiles).toHaveLength(0);
    expect(all('activate').filter((e) => e.weapon === 'ruko')).toHaveLength(1);
  });

  it('a grenade nearly out of time goes off when it always would have, and hurts whoever let it go', () => {
    const { w, step, tap, all } = arena();
    const [me, foe] = [join(w, 0, 0), join(w, 0, 16, Math.PI)];
    equip(foe, 'grenade');
    tap(foe);
    const FUSE = ticks(GRENADE.fuse), g = w.projectiles[0];
    // Kept in the air until its last moments: the throw itself is over long before.
    while (g.age < FUSE - 9) { Object.assign(g, { x: 0, y: 3, z: 8, vx: 0, vy: 0, vz: 0 }); step(1); }
    Object.assign(g, { z: 6.05, y: 1.4, vz: -14 });
    equip(me, 'ruko');
    step(1, [[me, { fire: true }]]);
    const [h] = me.ruko!.shots;
    expect(h).toMatchObject({ id: g.id, kind: 'grenade', from: foe.id });
    const { age } = h;
    foe.kart.z = 60;
    step(120);
    expect(me.ruko!.shots[0].age).toBe(age);
    step(3, [[me, { fire: true }]]);
    step(1);
    const out = w.tick;
    step(40);
    const [bang] = all('explosion');
    expect(bang.source).toBe(g.id);
    expect(bang.tick - out).toBe(FUSE - age - 1);
    expect(all('damage')).toMatchObject([{ target: me.id, attacker: me.id, weapon: 'grenade' }]);
  });
});
