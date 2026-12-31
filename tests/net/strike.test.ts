import { describe, expect, it } from 'vitest';
import { Room, type Member } from '../../src/server/room';
import { isAiming, strikeOrder } from '../../src/shared/combat/airstrike';
import { decoysOf, reversedLeft } from '../../src/shared/combat/control';
import type { CombatEvent, CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { ROOM } from '../../src/shared/net/config';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { DROPPED, FIRE_BIT, GO_TICK } from '../../src/shared/net/rules';

const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];

describe('on the wire', () => {
  it('a copy taken at any moment of an aim, a run or a confusion plays on exactly the same', () => {
    const world = createWorld(DEPOT_07, 2);
    const [a, b, c] = [0, 12, 40].map((x) => addFighter(world, { name: `${x}`, at: { x: x - 20, z: 33, yaw: Math.PI / 2 }, collects: false }));
    equip(a, 'airstrike');
    equip(c, 'controlUday');
    c.kart.yaw = -Math.PI / 2;
    b.hp = 1e4;
    const inputs = (t: number, w: World): Map<number, CombatInput> => {
      const f = w.fighters[0];
      const strike = t === 40 ? strikeOrder(w, f, -5, 33) ?? undefined : undefined;
      return new Map([[a.id, { ...NO_COMBAT_INPUT, fire: t < 40, strike }], [b.id, { ...NO_COMBAT_INPUT, throttle: t > 60, steer: 1 }], [c.id, { ...NO_COMBAT_INPUT, fire: t === 5 }]]);
    };
    const plain = (w: World) => w.fighters.map((f) => [f.weapon, f.weapon === 'airstrike' ? f.aims : 0, f.aim?.held ?? 0, Math.round(f.hp), f.control?.until, f.control?.popped]);
    let [aimed, ran, confused] = [0, 0, 0];
    for (let t = 0; t < 330; t++) {
      stepWorld(world, inputs(t, world));
      if (t % 5) continue;
      const copy = createWorld(DEPOT_07, 3);
      decodeWorld(encodeWorld(world, new Map()), copy, new Map());
      aimed += Number(!!a.aim);
      ran += world.strikes.length;
      confused += Number(!!b.control);
      expect(copy.strikes).toEqual(world.strikes);
      expect(copy.projectiles.map((p) => [p.id, p.kind, p.bomb])).toEqual(world.projectiles.map((p) => [p.id, p.kind, p.bomb]));
      expect(copy.fighters.map((f) => f.control)).toEqual(world.fighters.map((f) => f.control));
      if (b.control) expect(decoysOf(copy.arena, copy.fighters[1].control!)).toEqual(decoysOf(world.arena, b.control));
      const ahead = structuredClone({ ...world, arena: null }) as unknown as World;
      ahead.arena = world.arena;
      for (let s = 1; s <= 20; s++) for (const w of [ahead, copy]) stepWorld(w, inputs(t + s, w));
      expect(plain(copy)).toEqual(plain(ahead));
      expect(copy.projectiles.map((p) => p.id)).toEqual(ahead.projectiles.map((p) => p.id));
    }
    expect(Math.min(aimed, ran, confused)).toBeGreaterThan(4);
  });

  it('a browser never calls a strike, takes hold of anyone, or pops a rival\'s crate by itself', () => {
    const w = createWorld(DEPOT_07, 1);
    const [me, foe] = [addFighter(w, { name: 'me', at: { x: -20, z: 33, yaw: Math.PI / 2 }, collects: false }), addFighter(w, { name: 'foe', at: { x: -8, z: 33, yaw: 0 }, collects: false })];
    const step = (i: Partial<CombatInput>) => { stepWorld(w, new Map([[me.id, { ...NO_COMBAT_INPUT, ...i }]]), false, me); return w.events.map((e) => e.type); };
    equip(me, 'airstrike');
    for (let i = 0; i < 20; i++) step({ fire: true });
    expect(isAiming(me)).toBe(true);
    expect(step({ strike: strikeOrder(w, me, 0, 0)! })).toEqual([]);
    expect([me.weapon, me.aim, w.strikes.length]).toEqual(['airstrike', null, 0]);
    equip(me, 'controlUday');
    step({});
    const seen = [step({ fire: true }), ...Array.from({ length: 40 }, () => step({}))].flat();
    expect(seen).toContain('activate');
    expect(seen).not.toContain('controlHit');
    expect([foe.control, w.projectiles.length]).toEqual([null, 0]);
    foe.control = { id: 5, attacker: me.id, until: w.tick + 100, x: foe.kart.x, y: 0, z: foe.kart.z, yaw: 0, popped: 0 };
    const [d] = decoysOf(w.arena, foe.control);
    Object.assign(foe.kart, { x: d.x, z: d.z });
    expect(step({})).not.toContain('decoyPop');
  });
});

/** A room driven by hand, past the countdown, with real controls. */
function match(names = ['Asha', 'Ravi']) {
  const room = new Room('TEST', true);
  const events: CombatEvent[] = [];
  const link = (first = false) => ({ emit: (e: string, ...args: unknown[]) => { if (first && e === 's') events.push(...structuredClone(args[5] as CombatEvent[])); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i === 0)));
  let now = 1000;
  const run = (n: number, bits: number, who: Member = members[0]) => {
    for (let i = 0; i < n; i++) {
      room.input(who, room.match, room.world!.tick + 1, [bits]);
      room.advance(now += 1000 / 60 + 1e-6);
    }
  };
  room.start(now);
  for (let i = 0; i < GO_TICK + 5; i++) room.advance(now += 1000 / 60 + 1e-6);
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  /** Aims until it is open, and gives the arguments of a good confirmation for the next tick. */
  const aim = (m = members[0]) => {
    equip(kart(m), 'airstrike');
    run(2, 0, m);
    run(20, FIRE_BIT, m);
    expect(isAiming(kart(m))).toBe(true);
    return { tick: room.world!.tick + 1, order: { token: kart(m).aims, x: 0, z: 0, yaw: kart(m).aim!.yaw } };
  };
  return { room, members, events, run, kart, aim, link, drop: (m: Member) => room.drop(m, now), idle: (n: number) => { for (let i = 0; i < n; i++) room.advance(now += 1000 / 60 + 1e-6); }, restart: () => room.start(now) };
}

describe('what the server accepts', () => {
  it('one good confirmation, once, and nothing from a repeat', () => {
    const { room, members: [a], events, run, aim } = match();
    const { tick, order } = aim();
    for (let i = 0; i < 3; i++) room.strike(a, room.match, tick, order);
    run(1, 0);
    room.strike(a, room.match, tick + 1, order);
    run(10, 0);
    expect(of(events, 'strikeCall')).toHaveLength(1);
    expect(of(events, 'activate')).toHaveLength(1);
    expect(room.world!.strikes).toHaveLength(1);
  });

  it('one that comes a few ticks late, while its aim is still open', () => {
    const { room, members: [a], events, run, aim } = match();
    const { tick, order } = aim();
    run(5, FIRE_BIT);
    room.strike(a, room.match, tick, order);
    run(4, 0);
    expect(of(events, 'strikeCall')).toHaveLength(1);
  });

  it('nothing for the wrong match, an old aim, a far-off tick, a place off the map or a slot without one', () => {
    const cases: ((m: ReturnType<typeof match>, tick: number, order: { token: number; x: number; z: number; yaw: number }) => void)[] = [
      ({ room, members: [a] }, tick, o) => room.strike(a, room.match - 1, tick, o),
      ({ room, members: [a] }, tick, o) => room.strike(a, room.match, tick + 500, o),
      ({ room, members: [a] }, tick, o) => room.strike(a, room.match, tick - 100, o),
      ({ room, members: [a] }, tick, o) => room.strike(a, room.match, tick, { ...o, token: o.token - 1 }),
      ({ room, members: [a] }, tick, o) => room.strike(a, room.match, tick, { ...o, x: 60 }),
      ({ room, members: [a] }, tick, o) => room.strike(a, room.match, tick, { ...o, yaw: o.yaw + 2 }),
      ({ room, members: [, b] }, tick, o) => room.strike(b, room.match, tick, o),
      // Released first, and only then confirmed.
      ({ room, members: [a], run }, tick, o) => { run(1, 0); room.strike(a, room.match, tick + 1, o); },
      // The keys were lost.
      ({ room, members: [a], run }, tick, o) => { run(1, DROPPED); room.strike(a, room.match, tick + 1, o); },
      ({ room, members: [a], kart }, tick, o) => { equip(kart(a), 'rocket'); room.strike(a, room.match, tick, o); },
      ({ room, members: [a], restart }, tick, o) => { const old = room.match; restart(); room.strike(a, old, tick, o); },
    ];
    for (const spoil of cases) {
      const m = match();
      const { tick, order } = m.aim();
      spoil(m, tick, order);
      m.run(4, 0);
      expect(of(m.events, 'strikeCall')).toHaveLength(0);
    }
  });

  it('a lost line ends the aim and keeps the item, and one already called goes on without them', () => {
    const m = match(['Meera', 'Asha', 'Ravi']);
    const [, a] = m.members;
    m.aim(a);
    m.drop(a);
    m.idle(3);
    expect([m.kart(a).aim, m.kart(a).weapon, m.room.world!.strikes.length]).toEqual([null, 'airstrike', 0]);
    m.room.resume(a, m.link());
    const { tick, order } = m.aim(a);
    m.room.strike(a, m.room.match, tick, order);
    m.run(1, 0, a);
    const by = a.fighter;
    m.room.remove(a);
    m.idle(260);
    expect(of(m.events, 'strikeCall')).toMatchObject([{ fighter: by }]);
    expect(of(m.events, 'explosion')).toHaveLength(8);
    expect(m.room.world!.strikes).toHaveLength(0);
  });

  it('a short drop does not lengthen swapped steering, and a new match ends everything', () => {
    const m = match(['Asha', 'Ravi', 'Meera']);
    const [, b] = m.members;
    const w = m.room.world!;
    const until = w.tick + 240;
    m.kart(b).control = { id: 9, attacker: 1, until, x: 0, y: 0, z: 0, yaw: 0, popped: 1 };
    m.drop(b);
    m.idle((ROOM.parkAfter + 0.5) * 60);
    expect(m.kart(b).away).toBe(true);
    m.room.resume(b, m.link());
    expect(m.kart(b).control).toMatchObject({ until, popped: 1 });
    expect(reversedLeft(w, m.kart(b))).toBeCloseTo((until - w.tick) / 60, 5);
    m.restart();
    expect([m.kart(b).control, m.room.world!.strikes.length]).toEqual([null, 0]);
  });
});
