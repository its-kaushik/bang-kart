import { describe, expect, it } from 'vitest';
import { Room, type Member } from '../../src/server/room';
import { MAARO, TOW, ticks } from '../../src/shared/combat/config';
import type { CombatEvent, CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { ROOM } from '../../src/shared/net/config';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { DROPPED, FIRE_BIT, GO_TICK } from '../../src/shared/net/rules';

const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];
const HOLD = ticks(MAARO.hold);

describe('on the wire', () => {
  it('a copy taken at any moment of a tow, a throw or a charge plays on exactly the same', () => {
    const world = createWorld(DEPOT_07, 2);
    const [a, b, c] = [-20, -8, 14].map((x) => addFighter(world, { name: `${x}`, at: { x, z: 33, yaw: Math.PI / 2 }, collects: false }));
    equip(a, 'tow');
    equip(c, 'maaro');
    const inputs = (t: number): Map<number, CombatInput> => new Map([
      [a.id, { ...NO_COMBAT_INPUT, throttle: true, steer: t > 70 ? 1 : 0, fire: t === 1 || t === 120 }],
      [b.id, { ...NO_COMBAT_INPUT, throttle: t > 50, steer: -1 }],
      [c.id, { ...NO_COMBAT_INPUT, fire: t === 3 || (t > 100 && t < 140) }],
    ]);
    const plain = (w: World) => w.fighters.map((f) => [f.weapon === 'tow' || f.weapon === 'maaro', Math.round(f.hp), f.absorb?.held, f.flung?.until, f.towRest, Math.round(f.kart.x * 5), Math.round(f.kart.z * 5)]);
    let [towed, flung, on] = [0, 0, 0];
    for (let t = 0; t < 200; t++) {
      stepWorld(world, inputs(t));
      if (t === 60 && c.absorb) c.absorb.charge = 62.5;
      if (t % 4) continue;
      const copy = createWorld(DEPOT_07, 3);
      decodeWorld(encodeWorld(world, new Map()), copy, new Map());
      // Not sent, and a crate on the way would hold something else in each.
      for (const f of copy.fighters) f.collects = false;
      towed += world.tows.length;
      flung += Number(!!b.flung);
      on += Number(!!c.absorb);
      expect(copy.tows).toEqual(world.tows);
      expect(copy.fighters.map((f) => [f.absorb, f.flung, f.towRest, f.fireLost])).toEqual(world.fighters.map((f) => [f.absorb, f.flung, f.towRest, f.fireLost]));
      expect(copy.projectiles.map((p) => [p.id, p.kind])).toEqual(world.projectiles.map((p) => [p.id, p.kind]));
      const ahead = structuredClone({ ...world, arena: null }) as unknown as World;
      ahead.arena = world.arena;
      for (let s = 1; s <= 15; s++) for (const w of [ahead, copy]) stepWorld(w, inputs(t + s));
      expect(plain(copy)).toEqual(plain(ahead));
    }
    expect([towed > 10, flung > 0, on > 10]).toEqual([true, true, true]);
  });

  it('a browser never latches, breaks a cable or adds charge by itself', () => {
    const w = createWorld(DEPOT_07, 1);
    const me = addFighter(w, { name: 'me', at: { x: -20, z: 33, yaw: Math.PI / 2 }, collects: false });
    const foe = addFighter(w, { name: 'foe', at: { x: -8, z: 33, yaw: 0 }, collects: false });
    const seen: string[] = [];
    const step = (fire = false) => { stepWorld(w, new Map([[me.id, { ...NO_COMBAT_INPUT, fire }]]), false, me); seen.push(...w.events.map((e) => e.type)); };
    equip(me, 'tow');
    step(true);
    for (let i = 0; i < 40; i++) step();
    expect(seen).toContain('activate');
    expect([w.tows.length, me.weapon, w.projectiles.length]).toEqual([0, 'tow', 1]);
    w.projectiles.length = 0;
    w.tows.push({ id: 9, owner: me.id, target: foe.id, at: w.tick, until: w.tick + 240, from: 12 });
    foe.kart.x = 20;
    step();
    expect(w.tows).toHaveLength(1);
    expect(seen.some((e) => e.startsWith('tow'))).toBe(false);
    step(true);
    expect(seen).toContain('towFling');
  });
});

/** A room driven by hand, past the countdown, with real controls. */
function match(names = ['Asha', 'Ravi']) {
  const room = new Room('TEST', true);
  const events: CombatEvent[] = [];
  const link = (first = false) => ({ emit: (e: string, ...args: unknown[]) => { if (first && e === 's') events.push(...structuredClone(args[5] as CombatEvent[])); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i === names.length - 1)));
  let now = 1000;
  const step = () => room.advance(now += 1000 / 60 + 1e-6);
  const run = (n: number, bits: number, who: Member = members[0]) => {
    for (let i = 0; i < n; i++) {
      room.input(who, room.match, room.world!.tick + 1, [bits]);
      step();
    }
  };
  room.start(now);
  for (let i = 0; i < GO_TICK + 5; i++) step();
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  const put = (m: Member, x: number, z = 33, yaw = Math.PI / 2) => Object.assign(kart(m).kart, { x, z, yaw, vx: 0, vz: 0 });
  const idle = (n: number) => { for (let i = 0; i < n; i++) step(); };
  /** a has hooked b. */
  const latch = (a = members[0], b = members[1]) => {
    members.forEach((m, i) => { put(m, 40, -30 + i * 6); kart(m).protection = 0; });
    put(a, -20);
    put(b, -9);
    equip(kart(a), 'tow');
    run(1, 0, a);
    run(1, FIRE_BIT, a);
    run(25, 0, a);
    expect(room.world!.tows).toHaveLength(1);
  };
  /** Maaro is on, with this in it. */
  const absorb = (charge: number, m = members[0]) => {
    kart(m).protection = 0;
    equip(kart(m), 'maaro');
    run(1, 0, m);
    run(1, FIRE_BIT, m);
    run(3, 0, m);
    kart(m).absorb!.charge = charge;
  };
  return { room, members, events, run, kart, put, latch, absorb, link, idle, drop: (m: Member) => room.drop(m, now), restart: () => room.start(now) };
}

describe('on the server', () => {
  it('late news of the key still decides between a burst and a blast by how long it was really held', () => {
    // [ticks really held, what comes of it]. The messages from when it went down, and from when it went up, arrive four ticks late.
    for (const [n, mode] of [[HOLD - 3, 'burst'], [HOLD - 1, 'burst'], [HOLD, 'blast'], [HOLD + 6, 'blast']] as const) {
      const m = match();
      m.absorb(50);
      const { room, members: [a] } = m;
      const start = room.world!.tick + 1;
      for (let i = 0; i < n + 12; i++) {
        const say = (j: number) => room.input(a, room.match, start + j, [j < n ? FIRE_BIT : 0]);
        const late = i < 4 || (i >= n && i < n + 4);
        if (!late) say(i);
        if (i >= 4 && (i - 4 < 4 || (i - 4 >= n && i - 4 < n + 4))) say(i - 4);
        m.idle(1);
      }
      m.idle(3);
      expect(of(m.events, 'maaroRelease'), `${n}`).toMatchObject([{ mode, charge: 50 }]);
    }
  });

  it('a whole tap that arrives late is still a burst, once', () => {
    const m = match();
    m.absorb(50);
    const { room, members: [a] } = m;
    m.idle(6);
    room.input(a, room.match, room.world!.tick - 4, [FIRE_BIT, FIRE_BIT, 0, 0]);
    m.run(8, 0);
    expect(of(m.events, 'maaroRelease')).toMatchObject([{ mode: 'burst' }]);
  });

  it('a late press throws once, and one for after the end does nothing', () => {
    const m = match();
    m.latch();
    const { room, members: [a] } = m;
    m.idle(5);
    room.input(a, room.match, room.world!.tick - 3, [FIRE_BIT, 0]);
    m.run(5, 0);
    expect(of(m.events, 'towFling')).toHaveLength(1);

    const n = match();
    n.latch();
    const { until } = n.room.world!.tows[0];
    n.run(until - n.room.world!.tick, 0);
    n.run(3, FIRE_BIT);
    expect(of(n.events, 'towFling')).toHaveLength(0);
    expect(of(n.events, 'towEnd')).toMatchObject([{ reason: 'timeout' }]);
  });

  it('losing the keys while aiming fires nothing, and the time goes on', () => {
    const m = match();
    m.absorb(50);
    const { until } = m.kart(m.members[0]).absorb!;
    m.run(HOLD + 5, FIRE_BIT);
    m.run(5, DROPPED);
    m.run(5, 0);
    expect(of(m.events, 'maaroRelease')).toHaveLength(0);
    expect(m.kart(m.members[0]).absorb).toMatchObject({ until, held: 0 });
    m.run(until - m.room.world!.tick + 2, 0);
    expect(of(m.events, 'maaroRelease')).toMatchObject([{ auto: true, mode: 'burst' }]);
  });

  it('a towing driver whose line drops lets go, with no throw', () => {
    const m = match();
    m.latch();
    m.drop(m.members[0]);
    m.idle(3);
    expect(m.room.world!.tows).toHaveLength(0);
    expect(of(m.events, 'towEnd')).toMatchObject([{ reason: 'lost' }]);
    expect(m.kart(m.members[1]).flung).toBeNull();
    expect(m.kart(m.members[0]).weapon).toBeNull();
  });

  it('a hook in the air goes with its driver, and is not a catch later', () => {
    const m = match();
    const [a, b] = m.members;
    m.put(a, -20);
    m.put(b, -4);
    m.kart(b).protection = 0;
    equip(m.kart(a), 'tow');
    m.run(1, 0);
    m.run(4, FIRE_BIT);
    m.drop(a);
    m.idle(40);
    expect(of(m.events, 'towMiss')).toHaveLength(1);
    expect(of(m.events, 'towLatch')).toHaveLength(0);
    expect(m.kart(a).weapon).toBeNull();
  });

  it('a throw already under way keeps its thrower, who has left', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [a, b, c] = m.members;
    m.latch();
    const by = a.fighter;
    m.put(a, -25);
    m.put(b, -18);
    m.put(c, -14);
    m.run(1, FIRE_BIT);
    m.room.remove(a);
    m.idle(40);
    expect(of(m.events, 'towHit')).toMatchObject([{ fighter: by, thrown: b.fighter, target: c.fighter }]);
    expect(of(m.events, 'damage')).toMatchObject([{ target: c.fighter, attacker: by, amount: 40 }, { target: b.fighter, attacker: by, amount: 15 }]);
  });

  it('a short drop keeps Maaro and its deadline, a long one ends it with nothing going off', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [a] = m.members;
    m.absorb(50);
    const { until } = m.kart(a).absorb!;
    m.run(HOLD + 2, FIRE_BIT);
    m.drop(a);
    m.idle(30);
    m.room.resume(a, m.link());
    m.run(3, FIRE_BIT);
    expect(m.kart(a).absorb).toMatchObject({ until, held: 0, charge: 50 });
    m.run(3, 0);
    expect(of(m.events, 'maaroRelease')).toHaveLength(0);

    const n = match(['Asha', 'Ravi', 'Meera']);
    const [d] = n.members;
    n.absorb(50);
    n.kart(d).absorb!.until += 600;
    n.drop(d);
    n.idle((ROOM.parkAfter + 0.5) * 60);
    expect(n.kart(d)).toMatchObject({ away: true, absorb: null, weapon: null });
    n.room.resume(d, n.link());
    n.idle(700);
    expect(of(n.events, 'maaroRelease')).toHaveLength(0);
  });

  it('a towed driver who is gone frees the other, and a new match ends everything', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    m.latch();
    m.room.remove(m.members[1]);
    m.idle(2);
    expect(of(m.events, 'towEnd')).toMatchObject([{ reason: 'lost' }]);
    expect(m.kart(m.members[0]).weapon).toBeNull();

    const n = match();
    n.latch();
    n.absorb(50, n.members[1]);
    n.restart();
    expect([n.room.world!.tows.length, n.kart(n.members[1]).absorb]).toEqual([0, null]);
    expect(TOW.duration).toBe(4);
  });
});
