import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Room, type Member } from '../../src/server/room';
import { catchTiming, thrownBy } from '../../src/shared/combat/chappal';
import type { WeaponId } from '../../src/shared/combat/config';
import { carriedBy } from '../../src/shared/combat/parcels';
import type { CombatEvent, CombatInput, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../../src/shared/combat/world';
import { ITEM_IDS } from '../../src/shared/combat/weapons';
import { DEPOT_07 } from '../../src/shared/map';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { ROOM } from '../../src/shared/net/config';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { FIRE_BIT, GO_TICK } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const BAY = 'bellshot-bay';
const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];

describe('on the wire', () => {
  it('the earlier weapons keep their numbers', () => {
    expect(ITEM_IDS).toEqual(['rocket', 'machineGun', 'grenade', 'landmine', 'flamethrower', 'shield', 'bat', 'horn', 'chappal', 'parcel', 'controlUday', 'airstrike', 'tow', 'maaro', 'ruko', 'paisa', 'utha', 'stealth', 'decoys']);
  });

  it('a copy taken at any moment of a throw, a pass or a drop plays on exactly the same', () => {
    const world = createWorld(DEPOT_07, 2);
    const [a, b, c] = [0, 12, 40].map((x) => addFighter(world, { name: `${x}`, at: { x: x - 20, z: 33, yaw: Math.PI / 2 }, collects: false }));
    equip(a, 'chappal');
    a.catches = 3;
    equip(b, 'bat');
    world.parcels = [
      { id: 90, attacker: a.id, passer: c.id, carrier: b.id, x: b.kart.x, y: 0.7, z: b.kart.z, due: 150, lock: 7, barred: c.id, passes: 3 },
      { id: 91, attacker: a.id, passer: a.id, carrier: 0, x: 5, y: 0.3, z: 30, due: 130, lock: 0, barred: 0, passes: 0 },
    ];
    const inputs = (t: number): Map<number, CombatInput> => new Map([[a.id, { ...NO_COMBAT_INPUT, fire: t === 0 }], [b.id, { ...NO_COMBAT_INPUT, throttle: t > 60 }]]);
    const plain = (w: World) => ({ shots: w.projectiles, parcels: w.parcels, weapons: w.fighters.map((f) => [f.weapon, f.ammo, f.catches, Math.round(f.hp * 1000)]) });
    for (let t = 0; t < 160; t++) {
      stepWorld(world, inputs(t));
      if (t % 5) continue;
      const copy = createWorld(DEPOT_07, 3);
      copy.parcels = [{ ...world.parcels[0], id: 7 }];
      decodeWorld(encodeWorld(world, new Map()), copy, new Map());
      expect(copy.projectiles.map((p) => [p.kind, p.chappal])).toEqual(world.projectiles.map((p) => [p.kind, p.chappal]));
      expect(copy.parcels.map(({ x, y, z, ...rest }) => rest)).toEqual(world.parcels.map(({ x, y, z, ...rest }) => rest));
      const ahead = structuredClone({ ...world, arena: null }) as unknown as World;
      ahead.arena = world.arena;
      for (let s = 1; s <= 20; s++) for (const w of [ahead, copy]) stepWorld(w, inputs(t + s));
      const [x, y] = [plain(ahead), plain(copy)];
      expect(y.weapons).toEqual(x.weapons);
      expect(y.shots.length).toBe(x.shots.length);
      y.shots.forEach((p, i) => { expect(p.x).toBeCloseTo(x.shots[i].x, 2); expect(p.chappal).toEqual(x.shots[i].chappal); });
      expect(y.parcels.map((p) => [p.carrier, p.due, p.lock])).toEqual(x.parcels.map((p) => [p.carrier, p.due, p.lock]));
    }
  });

  it('costs nothing while neither is in play', () => {
    const w = createWorld(DEPOT_07, 1);
    const f = addFighter(w, { name: 'a', at: DEPOT_07.spawns[0] });
    equip(f, 'rocket');
    const before = encodeWorld(w, new Map()).byteLength;
    equip(f, 'chappal');
    expect(encodeWorld(w, new Map()).byteLength).toBe(before + 1);
    w.parcels = [{ id: 1, attacker: 1, passer: 1, carrier: f.id, x: 0, y: 0, z: 0, due: 9, lock: 0, barred: 0, passes: 0 }];
    expect(encodeWorld(w, new Map()).byteLength).toBe(before + 1 + 26);
  });

  it('a browser guesses its own catch, but never a pass, a stick or a miss that is not its own', () => {
    const w = createWorld(DEPOT_07, 1);
    const [me, foe] = [addFighter(w, { name: 'me', at: { x: -20, z: 33, yaw: 0 } }), addFighter(w, { name: 'foe', at: { x: 10, z: 33, yaw: Math.PI } })];
    for (const f of [me, foe]) { f.collects = false; equip(f, 'chappal'); }
    const step = (fire: boolean) => stepWorld(w, new Map([me, foe].map((f) => [f.id, { ...NO_COMBAT_INPUT, fire }])), false, me);
    step(true);
    for (let i = 0; i < 80; i++) step(false);
    expect(me.weapon).toBeNull();
    expect(foe).toMatchObject({ weapon: 'chappal', ammo: 0 });
    expect(me.hp).toBe(100);

    w.projectiles.length = 0;
    equip(foe, null);
    w.parcels = [{ id: 1, attacker: foe.id, passer: foe.id, carrier: me.id, x: 0, y: 0, z: 0, due: 9999, lock: 0, barred: 0, passes: 0 }];
    Object.assign(me.kart, { x: 0, z: 33, vx: 15 });
    Object.assign(foe.kart, { x: 2.4, z: 33 });
    for (let i = 0; i < 10; i++) step(false);
    expect(w.parcels[0].carrier).toBe(me.id);
  });
});

/** A room driven by hand, past the countdown. */
function match(names = ['Asha', 'Ravi', 'Meera']) {
  const room = new Room('TEST', true);
  const events: CombatEvent[] = [];
  const link = (first = false) => ({ emit: (e: string, ...args: unknown[]) => { if (first && e === 's') events.push(...structuredClone(args[5] as CombatEvent[])); } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i === 0)));
  let now = 1000;
  const run = (seconds: number, stop?: () => boolean) => {
    for (const end = now + seconds * 1000; now < end - 1e-6 && !stop?.();) room.advance(now += 1000 / 60);
  };
  room.start(now);
  run(GO_TICK / 60 + 0.05);
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  const place = (m: Member, x: number, z = 33) => room.command({ do: 'place', member: m.id, x, z, yaw: 0 });
  const load = (by: Member, to: Member, seconds: number) => {
    const w = room.world!;
    w.parcels.push({ id: w.nextId++, attacker: by.fighter, passer: by.fighter, carrier: to.fighter, x: 0, y: 0, z: 0, due: w.tick + seconds * 60, lock: 0, barred: 0, passes: 0 });
    return w.parcels.at(-1)!;
  };
  members.forEach((m, i) => place(m, -25 + i * 20));
  return { room, members, events, run, kart, place, load, link, drop: (m: Member) => room.drop(m, now), restart: () => room.start(now) };
}

describe('leaving with a parcel on board', () => {
  it('a line that is down for less than the usual time changes neither the fuse nor the carrier', () => {
    const { room, members: [a, b], run, kart, load, drop, link, events } = match();
    const p = load(a, b, 7);
    const { due } = p;
    run(0.5);
    drop(b);
    run(ROOM.parkAfter - 0.2);
    expect(kart(b).away).toBe(false);
    expect(p).toMatchObject({ carrier: b.fighter, due });
    room.resume(b, link());
    run(8);
    expect(of(events, 'explosion')).toHaveLength(1);
    expect(of(events, 'ko')).toMatchObject([{ target: b.fighter, attacker: a.fighter }]);
    expect(of(events, 'parcelDrop')).toHaveLength(0);
  });

  it('taken off the track after the usual time, it leaves the parcel there, which goes off on time and for the same credit', () => {
    const { room, members: [a, b, c], run, kart, load, drop, link, events, place } = match();
    const p = load(a, b, 7);
    const { due } = p;
    run(0.2);
    const { x, z } = kart(b).kart;
    drop(b);
    run(ROOM.parkAfter + 0.1);
    expect(kart(b).away).toBe(true);
    expect(p).toMatchObject({ carrier: 0, due, x: expect.closeTo(x, 1), z: expect.closeTo(z, 1) });
    // Back before the bang: no second parcel, and not this one either.
    room.resume(b, link());
    run(0.1);
    expect(kart(b).alive).toBe(true);
    expect(room.world!.parcels).toEqual([p]);
    expect(p.carrier).toBe(0);
    // Nor does driving over it pick it up.
    place(b, 40);
    place(c, x + 1, z);
    kart(c).hp = 5;
    run(4.5);
    expect(of(events, 'parcelDrop')).toHaveLength(1);
    expect(of(events, 'parcelPass')).toHaveLength(0);
    expect(of(events, 'explosion')).toHaveLength(1);
    expect(of(events, 'ko')).toMatchObject([{ target: c.fighter, attacker: a.fighter }]);
    expect(kart(b).deaths).toBe(0);
  });

  it('gone until after the bang, it comes back unharmed and without it', () => {
    const { room, members: [a, b], run, kart, load, drop, link, events } = match();
    load(a, b, 5);
    drop(b);
    run(7);
    room.resume(b, link());
    run(1);
    expect(of(events, 'explosion')).toHaveLength(1);
    expect(room.world!.parcels).toHaveLength(0);
    expect(kart(b)).toMatchObject({ alive: true, deaths: 0 });
    expect(kart(a).kos).toBe(0);
  });

  it('without a parcel, a kart is still taken off after the usual time', () => {
    const { members: [, b], run, kart, drop } = match();
    drop(b);
    run(ROOM.parkAfter + 0.1);
    expect(kart(b).away).toBe(true);
  });

  it('leaving for good drops it where they were, for the same moment and credit', () => {
    const { room, members: [a, b, c], run, load, events, place, kart } = match();
    const p = load(a, b, 3);
    run(0.2);
    place(c, -5 + 3);
    room.remove(b);
    kart(c).hp = 5;
    run(0.2);
    expect(p).toMatchObject({ carrier: 0, x: expect.closeTo(-5, 0) });
    run(3);
    expect(of(events, 'parcelDrop')).toHaveLength(1);
    expect(of(events, 'ko')).toMatchObject([{ target: c.fighter, attacker: a.fighter }]);
  });

  it('a new match starts clean', () => {
    const { room, members: [a, b], run, load, restart, kart } = match();
    load(a, b, 2);
    equip(kart(a), 'chappal');
    restart();
    run(8);
    expect(room.world!.parcels).toHaveLength(0);
    expect(room.world!.projectiles).toHaveLength(0);
    expect(kart(b).deaths).toBe(0);
  });
});

it('Space throws nothing on the press that respawns, and nothing is left over from the last life', () => {
  const { room, members: [a], run, kart, events } = match();
  const f = kart(a);
  const press = (b: number) => { room.input(a, room.match, room.world!.tick + 1, [b]); run(1 / 60); };
  equip(f, 'chappal');
  press(FIRE_BIT);
  press(0);
  expect(thrownBy(room.world!, f)).toBeDefined();
  room.world!.pending.push({ target: f.id, attacker: 0, weapon: 'rocket', amount: 500, x: 0, z: 0, burn: false });
  press(FIRE_BIT);
  press(FIRE_BIT);
  expect(f.alive).toBe(false);
  expect(room.world!.projectiles).toHaveLength(0);
  for (let i = 0; i < 200; i++) press(0);
  press(FIRE_BIT);
  expect(f.alive).toBe(true);
  equip(f, 'chappal');
  press(FIRE_BIT);
  expect(f.ammo).toBe(1);
  expect(of(events, 'fire')).toHaveLength(1);
  spawnFighter(room.world!, f, DEPOT_07.spawns[0]);
});

let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => { server = await startServer(); });
afterAll(() => server.stop());

describe('two browsers and a latecomer', () => {
  it.concurrent.each([[0, 0], [150, 20]])('at %d ms: a catch, a late pass and one bang, the same for all', { timeout: 40_000 }, async (rtt, jitter) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, jitter) : null;
    const port = line?.port ?? server.port;
    const [a, b, c] = [new Player(port), new Player(port), new Player(port)];
    try {
      await a.create('Asha');
      await b.join(a.room.code, 'Ravi');
      a.socket.emit('map', BAY);
      await until('the map', () => a.room.map === BAY);
      a.socket.emit('start');
      await until('the start', () => a.predictor.ready && b.predictor.ready && a.world.tick > GO_TICK + 5);
      const give = (weapon: WeaponId) => a.socket.emit('dev', { do: 'equip', member: a.welcome.you, weapon });
      const place = (p: Player, x: number, yaw: number) => a.socket.emit('dev', { do: 'place', member: p.welcome.you, x, z: -38, yaw });
      place(a, 0, Math.PI / 2);
      place(b, 11, -Math.PI / 2);
      give('chappal');
      await until('the chappal', () => a.me.weapon === 'chappal' && Math.abs(b.other(a.me.id).kart.x) < 1);
      await wait(200);
      // Thrown once, then caught in the middle of the window.
      let thrown = false;
      a.drive = () => {
        const p = thrownBy(a.world, a.me);
        const fire = p ? catchTiming(a.world, p)?.ticks === 8 : !thrown;
        thrown ||= fire;
        return { fire };
      };
      await until('the catch to be seen by both', () => of(a.events, 'chappalCatch').length && of(b.events, 'chappalCatch').length);
      a.drive = () => ({});
      await wait(600);
      expect(a.me).toMatchObject({ weapon: 'chappal', ammo: 1, catches: 1, hp: 100 });
      expect(b.other(a.me.id)).toMatchObject({ weapon: 'chappal', ammo: 1, catches: 1 });
      expect(b.me.hp).toBe(70);
      for (const p of [a, b]) {
        expect(of(p.events, 'fire')).toHaveLength(1);
        expect(of(p.events, 'activate')).toHaveLength(1);
        expect(of(p.events, 'chappalCatch')).toHaveLength(1);
        expect(of(p.events, 'chappalHit')).toHaveLength(1);
        expect(of(p.events, 'chappalEnd')).toHaveLength(0);
      }

      give('parcel');
      await until('the parcel', () => a.me.weapon === 'parcel');
      a.drive = () => ({ fire: true });
      await until('it to stick', () => carriedBy(a.world, b.me.id) && carriedBy(b.world, b.me.id));
      a.drive = () => ({});
      const { due } = carriedBy(b.world, b.me.id)!;
      await c.join(a.room.code, 'Meera');
      await until('the latecomer', () => c.predictor.ready && carriedBy(c.world, b.me.id));
      expect(c.world.parcels[0].due).toBe(due);
      expect([...of(c.events, 'activate'), ...of(c.events, 'fire'), ...of(c.events, 'parcelStick')]).toHaveLength(0);

      // About a second before the end, the victim runs into whoever fired it.
      await until('the last moments', () => b.world.tick > due - 90, 12_000);
      b.drive = () => ({ throttle: true });
      await until('the bang', () => [a, b, c].every((p) => of(p.events, 'explosion').length), 12_000);
      await wait(600);
      for (const p of [a, b, c]) {
        expect(of(p.events, 'parcelPass')).toMatchObject([{ from: b.me.id, to: a.me.id }]);
        expect(of(p.events, 'explosion')).toHaveLength(1);
        expect(of(p.events, 'ko').find((e) => e.target === a.me.id)).toMatchObject({ attacker: b.me.id, weapon: 'parcel' });
        expect(p.world.parcels).toHaveLength(0);
      }
      const score = (p: Player) => p.world.fighters.map((f) => [f.id, f.kos, f.deaths]);
      expect(score(b)).toEqual(score(a));
      expect(score(c)).toEqual(score(a));
    } finally {
      for (const p of [a, b, c]) p.stop();
      line?.stop();
    }
  });
});
