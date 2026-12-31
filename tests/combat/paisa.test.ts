import { describe, expect, it } from 'vitest';
import { callStrike, isAiming, strikeOrder } from '../../src/shared/combat/airstrike';
import { catchTiming, thrownBy } from '../../src/shared/combat/chappal';
import { AIRSTRIKE, BAT, FLAMETHROWER, MAARO, PAISA, RUKO, SHIELD, ticks, type WeaponId } from '../../src/shared/combat/config';
import { roll } from '../../src/shared/combat/dice';
import { addDummies } from '../../src/shared/combat/practice';
import { Sparring } from '../../src/shared/combat/sparring';
import { DEPOT_07 } from '../../src/shared/map';
import { copiesLeft, HOLD, outcomeOf, riskLeft, riskShare, strikeWaits } from '../../src/shared/combat/paisa';
import type { CombatInput, Fighter, Outcome, World } from '../../src/shared/combat/types';
import { WEAPON_IDS, WEAPONS } from '../../src/shared/combat/weapons';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, revealCrates, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { field, FIRE, join, of, run, tap } from './helpers';

const PRIZES = WEAPON_IDS.filter((id) => id !== 'paisa');
/** Armed, on open ground, with a crate of this kind some way off. */
function armed(holds: WeaponId | null = 'rocket', z = 20) {
  const w = field([], [{ x: 0, z }]);
  const f = join(w, 0, 0);
  equip(f, 'paisa');
  const log = run(w, 2, f, tap);
  w.pickups[0].holds = holds;
  return { w, f, log };
}
/** On top of the crate, with the prize on offer. */
function offered(holds: WeaponId = 'rocket') {
  const { w, f, log } = armed(holds);
  f.kart.z = 20;
  log.push(...run(w, 1));
  expect(f.stack).toMatchObject({ stage: 'offer', copies: 2 });
  w.pickups[0].wait = 1e6;
  return { w, f, log };
}
/** The prize kept, with no gamble. */
function kept(holds: WeaponId, copies = 2) {
  const o = offered(holds);
  o.log.push(...run(o.w, 2, o.f, tap));
  expect(o.f.stack).toMatchObject({ stage: 'kept', copies: 2, lock: false });
  o.f.stack!.copies = copies;
  return o;
}
/** A state of the dice from which the next draw comes to this. */
function dice(outcome: Outcome): number {
  for (let rng = 0; ; rng++) if (outcomeOf(roll({ rng } as World)) === outcome) return rng;
}

describe('arming', () => {
  it('waits in the slot for a crate, and collects it although the slot is taken', () => {
    const { w, f, log } = armed();
    expect(of(log, 'activate')).toMatchObject([{ weapon: 'paisa' }]);
    expect(f).toMatchObject({ weapon: 'paisa', ammo: 0, stack: { stage: 'armed', copies: 0 } });
    expect(copiesLeft(f)).toBe(0);
    const { id } = f.stack!;
    expect(run(w, 30, f, (i) => (i % 2 ? FIRE : NO_COMBAT_INPUT)).map((e) => e.type)).toEqual([]);
    f.kart.z = 20;
    const got = run(w, 1);
    expect(got.map((e) => e.type)).toEqual(['pickup', 'paisaPrize']);
    expect(got).toMatchObject([{ weapon: 'rocket' }, { investment: id, weapon: 'rocket', copies: 2 }]);
    expect(f).toMatchObject({ weapon: 'rocket', ammo: 1, stack: { id, stage: 'offer', copies: 2, full: 1, held: 0 } });
    expect(copiesLeft(f)).toBe(2);
  });

  it('not spent, it leaves crates alone like any other item', () => {
    const w = field([], [{ x: 0, z: 0 }]);
    const f = join(w, 0, 0);
    equip(f, 'paisa');
    run(w, 5);
    expect([f.weapon, w.pickups[0].wait]).toEqual(['paisa', 0]);
  });

  it('a lost race, a fake crate and a pad leave it armed', () => {
    const { w, f } = armed();
    const rival = join(w, 0, 20.3);
    f.kart.z = 18.3;
    run(w, 1);
    expect([rival.weapon, f.weapon, f.stack?.stage]).toEqual(['rocket', 'paisa', 'armed']);
    f.control = { id: 9, attacker: rival.id, until: w.tick + 200, x: 0, y: 0, z: -12, yaw: 0, popped: 0 };
    let popped = 0;
    for (let z = -12; z < 10; z += 0.5) for (let x = -14; x <= 14; x += 3) {
      Object.assign(f.kart, { x, z });
      rival.kart.x = 80;
      w.pickups[0].wait = 100;
      popped += of(run(w, 1), 'decoyPop').length;
      f.control.until = w.tick + 200;
    }
    expect(popped).toBeGreaterThan(0);
    expect(f.stack).toMatchObject({ stage: 'armed' });
  });

  it('a crate that holds Paisa is drawn again once, only for the winner and only once won', () => {
    const seen = new Set<WeaponId>();
    for (let seed = 0; seed < 300; seed++) {
      const { w, f } = armed('paisa');
      w.rng = seed;
      f.kart.z = 12;
      revealCrates(w);
      run(w, 1);
      expect([w.pickups[0].holds, w.rng]).toEqual(['paisa', seed]);
      f.kart.z = 20;
      const after = { rng: seed } as World;
      roll(after);
      const [got] = of(run(w, 1), 'pickup');
      expect(w.rng).toBe(after.rng);
      expect(got.weapon).not.toBe('paisa');
      expect(f.weapon).toBe(got.weapon);
      seen.add(got.weapon);
    }
    expect([...seen].sort()).toEqual([...PRIZES].sort());
    // Nobody armed gets it as it is.
    const w = field([], [{ x: 0, z: 0 }]);
    const g = join(w, 0, 0);
    w.pickups[0].holds = 'paisa';
    run(w, 1);
    expect([g.weapon, g.ammo, g.stack]).toEqual(['paisa', 1, null]);
  });

  it('a browser takes a crate it knows, and waits for the server when that one holds Paisa', () => {
    for (const holds of ['rocket', 'paisa', null] as const) {
      const { w, f } = armed(holds);
      f.kart.z = 20;
      stepWorld(w, new Map(), false, f);
      expect(f.stack!.stage).toBe(holds === 'rocket' ? 'offer' : 'armed');
    }
  });
});

describe('keeping it or not', () => {
  it('left alone it stays safe and unused, whatever the weapon', () => {
    for (const id of PRIZES) {
      const { w, f } = offered(id);
      run(w, 400);
      expect(f, id).toMatchObject({ weapon: id, stack: { stage: 'offer', copies: 2, held: 0 } });
    }
  });

  it('a tap keeps two and does not touch the weapon. The next press does', () => {
    for (const id of PRIZES) {
      const { w, f } = offered(id);
      const log = run(w, 20, f, (i) => (i < 12 ? FIRE : NO_COMBAT_INPUT));
      expect(log.map((e) => e.type), id).toEqual(['paisaBank']);
      expect(of(log, 'paisaBank')).toMatchObject([{ copies: 2, cancelled: false }]);
      expect([f.aim, f.ammo]).toEqual([null, WEAPONS[id].ammo]);
      const use = run(w, 14, f);
      if (id === 'airstrike') expect(isAiming(f)).toBe(true);
      else expect(use.filter((e) => ['fire', 'shot', 'flameStart'].includes(e.type)).length, id).toBeGreaterThan(0);
    }
  });

  it('a key held while collecting decides nothing', () => {
    const { w, f } = armed();
    f.kart.z = 20;
    run(w, HOLD + 60, f);
    expect(f.stack).toMatchObject({ stage: 'offer', held: 0 });
  });

  it('one tick short of five seconds is a bank, five seconds is a draw, and it wins over a key-up right after', () => {
    for (const n of [HOLD - 1, HOLD]) {
      const { w, f } = offered();
      w.rng = dice('safe');
      run(w, n - 1, f);
      expect(riskShare(f)).toBeCloseTo((n - 1) / HOLD, 6);
      expect(riskLeft(f)).toBeCloseTo((HOLD - n + 1) / 60, 6);
      const log = run(w, 30, f, (i) => (i < 1 ? FIRE : NO_COMBAT_INPUT));
      expect(log.map((e) => e.type)).toEqual([n < HOLD ? 'paisaBank' : 'paisaResult']);
    }
  });

  it('the edges of the four outcomes', () => {
    const e = 1e-9;
    expect([0, 0.4 - e, 0.4, 0.7 - e, 0.7, 0.9 - e, 0.9, 1 - e].map(outcomeOf)).toEqual(['jackpot', 'jackpot', 'safe', 'safe', 'scammed', 'scammed', 'bankrupt', 'bankrupt']);
    expect(PAISA.odds.reduce((sum, [, share]) => sum + share, 0)).toBeCloseTo(1, 12);
    const w = { rng: 1 } as World;
    const seen: Record<string, number> = {};
    for (let i = 0; i < 20000; i++) { const o = outcomeOf(roll(w)); seen[o] = (seen[o] ?? 0) + 1; }
    for (const [o, share] of PAISA.odds) expect(seen[o] / 20000).toBeCloseTo(share, 1);
  });

  it.each([['jackpot', 4], ['safe', 2], ['scammed', 0], ['bankrupt', 0]] as const)('%s settles once, and leaves %i', (outcome, copies) => {
    const { w, f } = offered('machineGun');
    const near = join(w, 0, 22.5);
    const { id } = f.stack!;
    w.rng = dice(outcome);
    // Held on for long after, with a machine gun that would fire for as long as it is down.
    const log = run(w, HOLD + 120, f);
    expect(of(log, 'paisaResult')).toMatchObject([{ investment: id, outcome, copies, weapon: 'machineGun' }]);
    expect(of(log, 'paisaBank')).toHaveLength(0);
    expect(of(log, 'shot')).toHaveLength(0);
    expect(near.hp).toBe(100);
    if (copies) {
      expect(f.stack).toMatchObject({ id, stage: 'kept', copies, lock: true });
      run(w, 1);
      expect(of(run(w, 3, f), 'shot').length).toBeGreaterThan(0);
    } else expect([f.weapon, f.stack]).toEqual([null, null]);
    expect(of(log, 'ko')).toHaveLength(outcome === 'bankrupt' ? 1 : 0);
  });

  it('bankrupt is one plain knockout of oneself, whatever protects the kart', () => {
    const { w, f } = offered();
    const near = join(w, 0, 22.5);
    f.protection = 1000;
    f.shield = 1000;
    f.absorb = { id: 1, until: 1e6, charge: 0, held: 0 };
    w.rng = dice('bankrupt');
    run(w, HOLD - 1, f);
    // On the very tick, a rival also lands something.
    w.pending.push({ target: f.id, attacker: near.id, weapon: 'rocket', amount: 1000, x: 0, z: 0, burn: false });
    const log = run(w, 1, f);
    expect(of(log, 'ko')).toMatchObject([{ target: f.id, attacker: f.id, weapon: 'paisa' }]);
    expect(of(log, 'damage')).toMatchObject([{ target: f.id, attacker: f.id, amount: 100 }]);
    expect(of(log, 'explosion')).toHaveLength(0);
    expect(of(log, 'boostReward')).toHaveLength(0);
    expect([f.deaths, f.kos, near.kos, near.hp, near.kart.vz]).toEqual([1, 0, 0, 100, 0]);
    // Holding on through the respawn uses nothing.
    const later = run(w, 400, f);
    expect(of(later, 'ko')).toHaveLength(0);
    expect(f.weapon).toBeNull();
  });

  it('keys taken away keep two, and holding on afterwards does nothing', () => {
    const { w, f } = offered();
    run(w, 200, f);
    const log = run(w, 1, f, { ...NO_COMBAT_INPUT, dropped: true });
    expect(of(log, 'paisaBank')).toMatchObject([{ copies: 2, cancelled: true }]);
    // Down again without having been seen up, it is still the old press.
    expect(run(w, 30, f)).toEqual([]);
    run(w, 1);
    expect(f.stack).toMatchObject({ stage: 'kept', copies: 2 });
    // Not holding, there is nothing to cancel.
    const o = offered();
    run(o.w, 1, o.f, { ...NO_COMBAT_INPUT, dropped: true });
    expect(o.f.stack).toMatchObject({ stage: 'offer' });
  });

  it('a knockout clears an investment, an offer and spare copies, and the respawn press uses nothing', () => {
    for (const make of [() => armed(), () => offered(), () => kept('rocket')]) {
      const { w, f } = make();
      f.manualRespawn = true;
      w.pending.push({ target: f.id, attacker: 0, weapon: 'rocket', amount: 500, x: 0, z: 0, burn: false });
      run(w, 1);
      expect([f.alive, f.weapon, f.stack]).toEqual([false, null, null]);
      run(w, 200);
      const log = run(w, 20, f);
      expect(f.alive).toBe(true);
      expect(log.map((e) => e.type)).toEqual(['respawn']);
    }
    const { w, f } = kept('rocket');
    spawnFighter(w, f, w.arena.spawns[0]);
    expect(f.stack).toBeNull();
  });

  it('a browser never draws: it holds at the end until it is told', () => {
    const { w, f } = offered();
    for (let i = 0; i < HOLD + 60; i++) stepWorld(w, new Map([[f.id, i < HOLD + 30 ? FIRE : NO_COMBAT_INPUT]]), false, f);
    expect(f.stack).toMatchObject({ stage: 'offer', held: HOLD });
    expect(riskShare(f)).toBe(1);
  });
});

/** Presses over and over, holding for `n` ticks each time, and counts what is asked until the slot is empty. */
function spendAll(w: World, f: Fighter, input: (i: number) => CombatInput, most = 9000) {
  const log: ReturnType<typeof run> = [];
  for (let i = 0; i < most && f.weapon; i++) log.push(...run(w, 1, f, input(i)));
  expect(f.weapon).toBeNull();
  return log;
}
const every = (n: number, down = 1) => (i: number) => (i % n < down ? FIRE : NO_COMBAT_INPUT);

describe.each([2, 4])('%i copies', (n) => {
  const check = (log: ReturnType<typeof run>, id: WeaponId) => {
    expect(of(log, 'copyNext').map((e) => e.copies), id).toEqual(Array.from({ length: n - 1 }, (_, i) => n - 1 - i));
    expect(of(log, 'weaponEmpty'), id).toMatchObject([{ weapon: id }]);
    // One pickup says its line once at most.
    expect(of(log, 'activate').length, id).toBe(WEAPONS[id].power ? 1 : 0);
  };

  it.each([['rocket', 1], ['grenade', 2], ['landmine', 3], ['bat', BAT.swings], ['horn', 1], ['parcel', 1], ['controlUday', 1]] as const)('%s: each has all of its %i', (id, shots) => {
    const { w, f } = kept(id, n);
    const log = spendAll(w, f, every(30));
    expect(of(log, 'fire')).toHaveLength(shots * n);
    check(log, id);
  });

  it('machine gun: twenty rounds each, at the usual pace, and a fresh press for every magazine', () => {
    const { w, f } = kept('machineGun', n);
    const { ammo } = WEAPONS.machineGun;
    // Held for good, only the first empties.
    expect(of(run(w, 400, f), 'shot')).toHaveLength(ammo);
    expect(f).toMatchObject({ ammo, stack: { copies: n - 1, lock: true } });
    f.stack!.copies = n;
    const log = spendAll(w, f, every(200, 199));
    expect(of(log, 'shot')).toHaveLength(ammo * n);
    const gaps = of(log, 'shot').map((e, i, all) => (i ? e.tick - all[i - 1].tick : 6));
    expect(Math.min(...gaps)).toBe(6);
  });

  it('flamethrower and shield: their whole time each, never two shields at once', () => {
    const a = kept('flamethrower', n);
    let on = 0;
    for (let i = 0; a.f.weapon; i++) { run(a.w, 1, a.f, every(400, 390)(i)); on += Number(a.f.flameOn || (!a.f.weapon && true)); }
    expect(Math.abs(on - ticks(FLAMETHROWER.fuel) * n)).toBeLessThanOrEqual(n);
    const b = kept('shield', n);
    let up = 0;
    let most = 0;
    for (let i = 0; b.f.weapon; i++) { run(b.w, 1, b.f, every(20)(i)); up += Number(b.f.shield > 0); most = Math.max(most, b.f.shield); }
    expect(most).toBeLessThanOrEqual(ticks(SHIELD.duration));
    expect(Math.abs(up - ticks(SHIELD.duration) * n)).toBeLessThanOrEqual(n);
  });

  it('chappal: a catch goes on with the same copy, and a new copy starts from nothing', () => {
    const { w, f } = kept('chappal', n);
    const log: ReturnType<typeof run> = [];
    let caught = 0;
    let down = false;
    for (let i = 0; i < 4000 && f.weapon; i++) {
      const p = thrownBy(w, f);
      const due = p && catchTiming(w, p);
      // Two catches with each copy, then it is let go by.
      const wanted: boolean = !p ? !f.cooldown && f.ammo > 0 : !!due?.open && p.chappal!.catches < 2;
      down = wanted && !down;
      const before = f.stack?.copies;
      const now = run(w, 1, f, down ? FIRE : NO_COMBAT_INPUT);
      if (of(now, 'chappalCatch').length) { caught++; expect(f.stack?.copies).toBe(before); }
      if (of(now, 'copyNext').length) expect([f.catches, f.ammo]).toEqual([0, 1]);
      log.push(...now);
      f.hp = 100;
    }
    expect(caught).toBe(2 * n);
    expect(of(log, 'fire')).toHaveLength(3 * n);
    expect(of(log, 'chappalEnd').map((e) => e.catches)).toEqual(Array(n).fill(2));
    check(log, 'chappal');
  });

  it('airstrike: a cancelled one costs nothing, and the next has to wait for the last run to end', () => {
    const { w, f } = kept('airstrike', n);
    f.kart.z = -80;
    const log: ReturnType<typeof run> = [];
    const step = (k: number, input: CombatInput) => log.push(...run(w, k, f, input));
    for (let i = n; i > 0; i--) {
      step(20, FIRE);
      expect(isAiming(f)).toBe(true);
      step(2, NO_COMBAT_INPUT);
      expect(f.stack).toMatchObject({ copies: i });
      step(20, FIRE);
      step(1, { ...NO_COMBAT_INPUT, strike: strikeOrder(w, f, 0, 60)! });
      expect(f.stack?.copies ?? 0).toBe(i - 1);
      if (i === 1) break;
      expect(strikeWaits(w, f)).toBe(true);
      step(2, NO_COMBAT_INPUT);
      step(20, FIRE);
      expect(f.aim).toBeNull();
      while (w.strikes.length) step(1, NO_COMBAT_INPUT);
    }
    expect(of(log, 'strikeCall')).toHaveLength(n);
    while (w.strikes.length) step(1, NO_COMBAT_INPUT);
    expect(of(log, 'explosion')).toHaveLength(n * AIRSTRIKE.bombs);
    check(log, 'airstrike');
    // Without a stack nothing has changed.
    equip(f, 'airstrike');
    f.aim = { held: 20, yaw: 0 };
    callStrike(w, f, { token: 0, x: 0, z: 60, yaw: 0 });
    f.aim = null;
    run(w, 1);
    run(w, 14, f);
    expect(f.aim).not.toBeNull();
  });

  it('tow, Maaro and Ruko: one has to end before the next begins', () => {
    const t = kept('tow', n);
    const caught = join(t.w, 0, 30);
    const log: ReturnType<typeof run> = [];
    for (let i = 0; i < 3000 && t.f.weapon; i++) {
      Object.assign(t.f.kart, { x: 0, z: 20, vx: 0, vz: 0, yaw: 0 });
      if (!t.w.tows.length) Object.assign(caught.kart, { x: 0, y: 0, z: 30, vx: 0, vz: 0, vy: 0, air: 0 });
      const { copies } = t.f.stack!;
      const now = run(t.w, 1, t.f, every(100)(i));
      if (of(now, 'towLatch').length) expect([t.f.stack!.copies, t.f.ammo]).toEqual([copies, 0]);
      log.push(...now);
    }
    expect(of(log, 'fire')).toHaveLength(n);
    expect(of(log, 'towFling')).toHaveLength(n);
    check(log, 'tow');
    for (const [id, seconds, done] of [['maaro', MAARO.duration, 'maaroRelease'], ['ruko', RUKO.duration, 'rukoRelease']] as const) {
      const m = kept(id, n);
      // Pressed once for each, and left to run out.
      const all = spendAll(m.w, m.f, every(ticks(seconds) + 20));
      expect(of(all, 'fire'), id).toHaveLength(n);
      expect(all.filter((e) => e.type === done), id).toHaveLength(n);
      const ids = of(all, 'fire').map((e) => e.shot);
      expect(new Set(ids).size).toBe(n);
      check(all, id);
    }
  });
});

it('covers every weapon there is to win', () => {
  expect(PRIZES).toEqual(['rocket', 'machineGun', 'grenade', 'landmine', 'flamethrower', 'shield', 'bat', 'horn', 'chappal', 'parcel', 'controlUday', 'airstrike', 'tow', 'maaro', 'ruko', 'utha', 'stealth', 'decoys']);
});

it('practice rivals invest, keep two, use both, and send back what they catch', () => {
  const count = { paisaPrize: 0, paisaBank: 0, paisaResult: 0, copyNext: 0, rukoCatch: 0, rukoRelease: 0 };
  let sent = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const w = createWorld(DEPOT_07, seed);
    const me = addFighter(w, { name: 'me', at: DEPOT_07.spawns[0], collects: false });
    const dummies = addDummies(w);
    const squad = new Sparring(w, me, dummies, 'hard');
    for (let t = 0; t < 3600; t++) {
      me.hp = 100;
      dummies.forEach(({ fighter: f }, i) => { if (f.alive && !f.weapon) equip(f, i % 2 ? 'ruko' : 'paisa'); });
      // The player shoots at whoever is nearest.
      const near = dummies.map((d) => d.fighter).filter((f) => f.alive).sort((a, b) => Math.hypot(a.kart.x - me.kart.x, a.kart.z - me.kart.z) - Math.hypot(b.kart.x - me.kart.x, b.kart.z - me.kart.z))[0];
      if (near) me.kart.yaw = Math.atan2(near.kart.x - me.kart.x, near.kart.z - me.kart.z);
      if (t % 90 === 0) equip(me, 'rocket');
      stepWorld(w, new Map([[me.id, { ...NO_COMBAT_INPUT, fire: t % 90 === 45 }], ...dummies.map((d): [number, CombatInput] => [d.fighter.id, squad.steer(d)])]));
      for (const e of w.events) {
        if (e.type in count) count[e.type as keyof typeof count]++;
        if (e.type === 'rukoRelease') sent += e.shots.length;
      }
    }
  }
  console.log('Practice rivals:', count, sent);
  expect(count.paisaPrize).toBeGreaterThan(5);
  expect(count.paisaBank).toBeGreaterThan(count.paisaPrize / 2);
  expect(count.paisaResult).toBe(0);
  expect(count.copyNext).toBeGreaterThan(3);
  expect(count.rukoCatch).toBeGreaterThan(2);
  expect(sent).toBeGreaterThan(2);
});
