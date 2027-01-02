import { describe, expect, it } from 'vitest';
import { BOT_LEVELS } from '../src/shared/bots/skills';
import { Squad } from '../src/shared/bots/squad';
import type { WeaponId } from '../src/shared/combat/config';
import { splitOf } from '../src/shared/combat/doubles';
import { addDummies, orderDummy, steerDummy } from '../src/shared/combat/practice';
import { Sparring } from '../src/shared/combat/sparring';
import type { CombatEvent, CombatInput, Fighter, World } from '../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { DEPOT_07 } from '../src/shared/map';
import { MAPS } from '../src/shared/maps';
import { unpackInput } from '../src/shared/net/rules';
import { random } from './random';

const IDLE = NO_COMBAT_INPUT;
type Drive = (w: World) => Map<number, CombatInput>;
const squadOf = (w: World, seed: number, ids: number[]): Drive => {
  const squad = new Squad(w.arena.map, random(seed));
  ids.forEach((id, i) => squad.add(id, BOT_LEVELS[2 - (i % 3)]));
  return () => new Map(ids.map((id) => [id, { ...unpackInput(squad.bits(id, w)), strike: squad.strike(id), swap: squad.swap(id) }]));
};

/** Two copies of a match that differ only in where one kart is. Whatever the drivers press, they must press it in both. */
function twins(kind: 'bots' | 'practice', hide: boolean, weapon: WeaponId | null) {
  const make = () => {
    const w = createWorld(DEPOT_07, 5);
    w.tick = 1000;
    const p = addFighter(w, { name: 'p', at: { x: -20, z: 33, yaw: 0 }, collects: false });
    let drive: Drive;
    let others: Fighter[];
    if (kind === 'bots') {
      others = [[-8, 33], [-20, 20], [2, 30]].map(([x, z]) => addFighter(w, { name: `${x}`, at: { x, z, yaw: 0 } }));
      drive = squadOf(w, 9, others.map((f) => f.id));
    } else {
      const dummies = addDummies(w);
      const spar = new Sparring(w, p, dummies, 'hard');
      others = dummies.map((d) => d.fighter);
      drive = () => new Map(dummies.map((d) => [d.fighter.id, spar.steer(d)]));
    }
    return { w, p, others, drive };
  };
  const [one, two] = [make(), make()];
  let apart = 0;
  for (let t = 0; t < 420; t++) {
    for (const [i, { w, p, others, drive }] of [one, two].entries()) {
      if (t === 90 && hide) p.cloak = { id: 9999, until: w.tick + 100_000, dash: null };
      // Above everybody's head, close by in one and on the far side in the other. Nothing touches it there.
      if (t >= 100) Object.assign(p.kart, { x: i ? 30 : others[0].kart.x + Math.sin(t / 20) * 5, z: i ? -30 : others[0].kart.z + 4, y: 4, vx: 0, vz: 0, vy: 0, air: 1 });
      p.hp = 100;
      for (const f of others) { if (weapon && !f.weapon) equip(f, weapon); f.hp = 100; }
      const inputs = drive(w);
      inputs.set(p.id, IDLE);
      // What is in a crate is drawn when anyone comes near, which would give the two matches different items.
      w.pickups.forEach((c) => { c.holds = 'rocket'; });
      last[i] = JSON.stringify([...inputs]);
      stepWorld(w, inputs);
    }
    if (t >= 100 && last[0] !== last[1]) apart++;
  }
  return apart;
}
const last = ['', ''];

describe('someone in hiding', () => {
  it.each([['bots', null], ['bots', 'machineGun'], ['bots', 'landmine'], ['practice', null], ['practice', 'machineGun'], ['practice', 'airstrike']] as const)('changes nothing that %s holding %s do, wherever it is', (kind, weapon) => {
    expect(twins(kind, true, weapon)).toBe(0);
    // In plain view it does.
    expect(twins(kind, false, weapon)).toBeGreaterThan(20);
  });

  it('leaves scripted dummies aiming where it was last seen', () => {
    const w = createWorld(DEPOT_07, 5);
    const p = addFighter(w, { name: 'p', at: { x: -20, z: 33, yaw: 0 }, collects: false });
    const [d] = addDummies(w);
    orderDummy(d, 'rocket', p);
    steerDummy(d);
    const { yaw } = d.fighter.kart;
    p.cloak = { id: 9999, until: 100_000, dash: null };
    p.kart.z = 0;
    steerDummy(d);
    expect(d.fighter.kart.yaw).toBe(yaw);
  });
});

it('no driver can tell which of the four is real, before or after a secret swap', () => {
  for (const kind of ['bots', 'practice'] as const) {
    const runs = [false, true].map((swaps) => {
      const w = createWorld(DEPOT_07, 5);
      w.tick = 1000;
      const p = addFighter(w, { name: 'p', at: { x: -20, z: 33, yaw: 0 }, collects: false });
      let drive: Drive;
      let others: Fighter[];
      if (kind === 'bots') {
        others = [[4, 33], [-20, 14]].map(([x, z]) => addFighter(w, { name: `${x}`, at: { x, z, yaw: 0 }, collects: false }));
        drive = squadOf(w, 9, others.map((f) => f.id));
      } else {
        const dummies = addDummies(w).slice(0, 2);
        const spar = new Sparring(w, p, dummies, 'hard');
        others = dummies.map((d) => d.fighter);
        drive = () => new Map(dummies.map((d) => [d.fighter.id, spar.steer(d)]));
      }
      equip(p, 'decoys');
      const log: string[] = [];
      for (let t = 0; t < 150; t++) {
        for (const f of others) if (!f.weapon) equip(f, 'rocket');
        const inputs = drive(w);
        const s = splitOf(w, p);
        const input = { ...IDLE, fire: t === 0, ...(swaps && t === 40 && { swap: { token: s!.id, target: s!.doubles[0].id } }) };
        inputs.set(p.id, input);
        // Nobody fires or moves, as a real kart can be hit and bumped into. Only what they see can make a difference.
        for (const f of others) { const i = inputs.get(f.id)!; log.push(JSON.stringify(i)); inputs.set(f.id, IDLE); }
        stepWorld(w, inputs);
        if (t < 1) for (const [i, d] of splitOf(w, p)!.doubles.entries()) { delete d.mind; d.input = { ...IDLE }; Object.assign(d.kart, { x: -26 + i * 5, z: 30, vx: 0, vz: 0, yaw: 0, yawRate: 0 }); }
        if (swaps && t === 41) expect(splitOf(w, p)!.swapped).toBe(true);
      }
      return log;
    });
    expect(runs[1]).toEqual(runs[0]);
  }
});

it.each(MAPS.map((m) => [m.name, m] as const))('drivers use both, and are fooled by doubles, in eight-kart matches on %s', { timeout: 60_000 }, (_, map) => {
  const n: Record<string, number> = {};
  let longest = 0;
  for (const seed of [1, 2]) {
    const w = createWorld(map, seed);
    const ids = map.spawns.slice(0, 8).map((at, i) => addFighter(w, { name: `${i}`, at }).id);
    const drive = squadOf(w, seed, ids);
    const still = new Map<number, number>();
    for (let t = 0; t < 60 * 60; t++) {
      for (const f of w.fighters) if (f.alive && !f.weapon && (t + f.id * 60) % 480 === 0) equip(f, f.id % 2 ? 'stealth' : 'decoys');
      stepWorld(w, drive(w));
      for (const e of w.events as CombatEvent[]) {
        const key = e.type === 'dashEnd' ? `dash ${e.outcome}` : e.type;
        if (['dash', 'split', 'swap', 'swapDenied', 'doubleHit', 'doublePop', 'fakeFire', 'fakePickup'].includes(e.type) || e.type === 'dashEnd') n[key] = (n[key] ?? 0) + 1;
      }
      for (const f of w.fighters) {
        const s = f.alive && Math.hypot(f.kart.vx, f.kart.vy, f.kart.vz) < 1.5 ? (still.get(f.id) ?? 0) + 1 : 0;
        still.set(f.id, s);
        longest = Math.max(longest, s);
      }
    }
  }
  console.log(map.name, JSON.stringify(n), `longest still ${(longest / 60).toFixed(1)} s`);
  expect(n['dash hit'] ?? 0).toBeGreaterThan(3);
  expect(n.split).toBeGreaterThan(8);
  expect(n.swap).toBeGreaterThan(3);
  expect(n.doubleHit).toBeGreaterThan(5);
  expect(longest / 60).toBeLessThan(4);
});
