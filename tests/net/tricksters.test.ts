import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Keyboard } from '../../src/client/input';
import { Predictor } from '../../src/client/net/predictor';
import { Room, type Member } from '../../src/server/room';
import { DECOYS as D, STEALTH as S, ticks } from '../../src/shared/combat/config';
import { splitOf, swapOrder, swapTarget } from '../../src/shared/combat/doubles';
import { isHidden } from '../../src/shared/combat/stealth';
import type { CombatEvent, Fighter, World } from '../../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { decodeWorld, encodeWorld } from '../../src/shared/net/codec';
import { ROOM } from '../../src/shared/net/config';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { DROPPED, FIRE_BIT, GO_TICK } from '../../src/shared/net/rules';
import { Player, startServer, until } from './harness';

const FIRE = { ...NO_COMBAT_INPUT, fire: true };
const of = <T extends CombatEvent['type']>(events: readonly CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];

/** A room driven by hand, past the countdown. Everyone keeps what they were sent. */
function match(names = ['Asha', 'Ravi', 'Meera']) {
  const room = new Room('TEST', true);
  const heard = new Map<number, { first: number; events: CombatEvent[] }[]>();
  const pages = new Map<number, ArrayBuffer>();
  const link = (id: number) => ({ emit: (e: string, ...args: unknown[]) => {
    if (e !== 's') return;
    pages.set(id, args[3] as ArrayBuffer);
    const list = heard.get(id) ?? [];
    heard.set(id, list);
    list.push({ first: args[4] as number, events: structuredClone(args[5] as CombatEvent[]) });
  } });
  const members = names.map((n, i) => room.join(n, DEFAULT_LOOK, link(i + 1)));
  let now = 1000;
  const idle = (n: number) => { for (let i = 0; i < n; i++) room.advance(now += 1000 / 60 + 1e-6); };
  const run = (n: number, bits: number, who: Member = members[0]) => {
    for (let i = 0; i < n; i++) { room.input(who, room.match, room.world!.tick + 1, [bits]); idle(1); }
  };
  room.start(now);
  idle(GO_TICK + 5);
  const kart = (m: Member): Fighter => room.world!.fighters.find((f) => f.id === m.fighter)!;
  members.forEach((m, i) => { Object.assign(kart(m).kart, { x: -20 + i * 8, z: 33, yaw: 0, vx: 0, vz: 0 }); kart(m).protection = 0; });
  const told = (m: Member) => (heard.get(m.id) ?? []).flatMap((s) => s.events);
  const use = (weapon: 'stealth' | 'decoys', m = members[0]) => { equip(kart(m), weapon); run(1, 0, m); run(1, FIRE_BIT, m); run(1, 0, m); };
  const page = (m: Member) => { const w = createWorld(DEPOT_07, 1); decodeWorld(pages.get(m.id)!, w, new Map()); return w; };
  return { room, members, heard, told, run, idle, kart, use, page, link, drop: (m: Member) => room.drop(m, now), restart: () => room.start(now) };
}

describe('on the wire', () => {
  it('a copy taken at any moment of hiding, a tell, a dash and a rebound plays on the same', () => {
    const w = createWorld(DEPOT_07, 2);
    w.tick = 200;
    const [a, b] = [33, 22].map((z) => addFighter(w, { name: `${z}`, at: { x: -20, z, yaw: Math.PI }, collects: false }));
    equip(a, 'stealth');
    const inputs = (t: number) => new Map([[a.id, t === 1 || t === 20 ? FIRE : NO_COMBAT_INPUT], [b.id, NO_COMBAT_INPUT]]);
    b.shield = 400;
    const state = (x: World) => x.fighters.map((f) => [f.weapon, f.stall, !!f.cloak]);
    const place = (x: World) => x.fighters.flatMap(({ kart: k }) => [k.x, k.y, k.z, k.vx, k.vz]);
    for (let t = 0; t < 70; t++) {
      stepWorld(w, inputs(t));
      const copy = createWorld(DEPOT_07, 3);
      decodeWorld(encodeWorld(w, new Map()), copy, new Map());
      expect(copy.fighters.map((f) => f.cloak && [f.cloak.id, f.cloak.until, f.cloak.dash])).toEqual(w.fighters.map((f) => f.cloak && [f.cloak.id, f.cloak.until, f.cloak.dash]));
      const ahead = structuredClone({ ...w, arena: null }) as unknown as World;
      ahead.arena = w.arena;
      for (let s = 1; s <= 25; s++) for (const x of [ahead, copy]) stepWorld(x, inputs(t + s));
      expect(state(copy), `${t}`).toEqual(state(ahead));
      place(copy).forEach((v, i) => expect(Math.abs(v - place(ahead)[i]), `${t} ${i}`).toBeLessThan(0.05));
    }
  });

  it('doubles and fake shots arrive as they are, near enough, in about 40 bytes each', () => {
    const w = createWorld(DEPOT_07, 2);
    w.tick = 200;
    const f = addFighter(w, { name: 'f', at: { x: -20, z: 33, yaw: 1.5 }, collects: false });
    addFighter(w, { name: 'o', at: { x: 0, z: 33, yaw: -1.5 }, collects: false });
    equip(f, 'decoys');
    const empty = encodeWorld(w, new Map()).byteLength;
    let fakes = 0;
    for (let t = 0; t < 470; t++) {
      stepWorld(w, new Map([[f.id, t ? NO_COMBAT_INPUT : FIRE]]));
      const copy = createWorld(DEPOT_07, 3);
      const data = encodeWorld(w, new Map());
      decodeWorld(data, copy, new Map());
      fakes = Math.max(fakes, copy.fakes.length);
      expect(copy.fakes.map((s) => [s.id, s.kind, Math.fround(s.x)])).toEqual(w.fakes.map((s) => [s.id, s.kind, Math.fround(s.x)]));
      expect(copy.splits.map((s) => [s.id, s.owner, s.until, s.slot, s.swapped])).toEqual(w.splits.map((s) => [s.id, s.owner, s.until, s.slot, s.swapped]));
      w.splits.forEach((s, i) => s.doubles.forEach((d, j) => {
        const c = copy.splits[i].doubles[j];
        expect([c.id, c.slot, c.role, c.weapon, c.hp, c.owner, c.input.steer, c.input.throttle, c.kart.air]).toEqual([d.id, d.slot, d.role, d.weapon, d.hp, d.owner, d.input.steer + 0, d.input.throttle, d.kart.air]);
        for (const key of ['x', 'y', 'z', 'yaw', 'vx', 'vy', 'vz', 'pitch'] as const) expect(Math.abs(Math.sin((c.kart[key] - d.kart[key]) / 2)), key).toBeLessThan(0.01);
      }));
      if (t === 30) expect((data.byteLength - empty) / 3).toBeLessThan(50);
    }
    expect(fakes).toBeGreaterThan(0);
  });
});

describe('in a room', () => {
  it('only the one who hides is told, and nobody can see a gap in the numbers', () => {
    const m = match();
    const [a, b, c] = m.members;
    m.use('stealth');
    m.run(20, 0);
    m.run(1, FIRE_BIT);
    m.run(50, 0);
    expect([of(m.told(a), 'activate').length, of(m.told(a), 'fire').length]).toEqual([1, 1]);
    for (const o of [b, c]) {
      expect(m.told(o).filter((e) => (e.type === 'activate' || e.type === 'fire' || e.type === 'copyNext') && e.weapon === 'stealth')).toEqual([]);
      expect([of(m.told(o), 'dash').length, of(m.told(o), 'dashEnd').length, of(m.told(o), 'stealthEnd').length]).toEqual([1, 1, 1]);
    }
    for (const o of m.members) {
      let next = 1;
      for (const s of m.heard.get(o.id)!) { expect(s.first).toBe(next); next += s.events.length; }
    }
  });

  it('a swap goes through once however often it is sent, and only its driver hears of it', () => {
    const m = match();
    const [a, b] = m.members;
    m.use('decoys');
    m.run(60, 0);
    const w = m.room.world!;
    const s = splitOf(w, m.kart(a))!;
    // Another match, another cast, another driver, and far too late.
    const o = { token: s.id, target: s.doubles[0].id };
    m.room.swap(b, m.room.match, w.tick + 1, o);
    m.room.swap(a, m.room.match - 1, w.tick + 1, o);
    m.run(2, 0);
    m.room.swap(a, m.room.match, w.tick - 5000, o);
    m.run(2, 0);
    m.room.swap(a, m.room.match, w.tick + 1, { ...o, token: o.token - 4 });
    m.run(2, 0);
    expect([s.swapped, of(m.told(a), 'swapDenied').length]).toEqual([false, 0]);
    let mine = swapOrder(w, m.kart(a))!;
    for (let i = 0; i < 300 && swapTarget(w, m.kart(a))!.reason; i++) { m.run(1, 0); mine = swapOrder(w, m.kart(a))!; }
    for (let i = 0; i < 6; i++) { m.room.swap(a, m.room.match, w.tick + 1, mine); m.run(1, 0); }
    m.run(2, 0);
    expect(of(m.told(a), 'swap')).toMatchObject([{ double: mine.target }]);
    expect(of(m.told(b), 'swap')).toEqual([]);
    expect(of(m.told(b), 'split')).toHaveLength(1);
  });

  it('a short drop, a long one and a late arrival all find the same thing with the same end, and hear no voice again', () => {
    for (const weapon of ['stealth', 'decoys'] as const) for (const away of [40, ROOM.parkAfter * 60 + 20]) {
      const m = match();
      const [a, b] = m.members;
      m.use(weapon);
      const f = m.kart(a);
      const until = weapon === 'stealth' ? f.cloak!.until : splitOf(m.room.world!, f)!.until;
      if (m.room.world!.tick + away > until - 30) continue;
      m.drop(a);
      m.idle(away);
      const before = m.told(b).length;
      m.room.resume(a, m.link(a.id));
      const late = m.room.join('Late', DEFAULT_LOOK, m.link(4));
      m.idle(4);
      for (const who of [a, late]) {
        const page = m.page(who);
        const at = page.fighters.find((o) => o.id === f.id)!;
        expect(weapon === 'stealth' ? at.cloak!.until : page.splits[0].until, `${weapon} ${away}`).toBe(until);
        if (weapon === 'stealth') expect(isHidden(page, at)).toBe(true);
      }
      expect(m.told(b).slice(before).filter((e) => e.type === 'activate' || e.type === 'split')).toEqual([]);
      m.idle(until - m.room.world!.tick + 4);
      expect([f.weapon, f.cloak, m.room.world!.splits.length]).toEqual([null, null, 0]);
      expect(of(m.told(a), 'activate')).toHaveLength(1);
    }
  });

  it('a menu commits nothing, someone who leaves takes theirs along, and a rematch starts clean', () => {
    const m = match();
    const [a, b] = m.members;
    m.use('stealth');
    m.run(10, 0);
    m.run(20, DROPPED);
    expect(m.kart(a).cloak!.dash).toBeNull();
    m.use('decoys', b);
    m.run(5, 0);
    expect(m.room.world!.splits).toHaveLength(1);
    m.room.remove(b);
    m.idle(3);
    expect(m.room.world!.splits).toHaveLength(0);
    expect(of(m.told(a), 'splitEnd')).toMatchObject([{ reason: 'lost' }]);
    m.restart();
    m.idle(4);
    expect([m.kart(a).cloak, m.room.world!.splits, m.room.world!.fakes]).toEqual([null, [], []]);
  });
});

describe('what a page shows', () => {
  /** A page that gets a snapshot every other tick, as many ticks late as given. */
  function page(w: World, me: Fighter) {
    const p = new Predictor();
    p.begin(me.id, DEPOT_07);
    let first = 1;
    let now = 0;
    const shown: CombatEvent[] = [];
    const show = () => p.receive(encodeWorld(w, new Map()), 3, 0, first, [], 60, now += 33);
    show();
    return { p, shown, show, tick: (bits: number, swap?: ReturnType<typeof swapOrder>) => { p.tick(bits, now += 16, undefined, swap ?? undefined); shown.push(...structuredClone(p.world.events)); first += 0; } };
  }
  const drawn = (p: Predictor) => new Map(p.world.splits.flatMap((s) => [
    { slot: s.slot, id: s.owner, kart: p.world.fighters.find((f) => f.id === s.owner)!.kart },
    ...s.doubles.map((d) => ({ slot: d.slot, id: d.id, kart: d.kart })),
  ].map(({ slot, id, kart }) => { const o = p.offsets.get(id); return [slot, [kart.x + (o?.x ?? 0), kart.z + (o?.z ?? 0)]] as const; })));

  it('no body jumps when two of them change drivers', () => {
    const w = createWorld(DEPOT_07, 2);
    w.tick = 300;
    const f = addFighter(w, { name: 'f', at: { x: -20, z: 33, yaw: 1.5 }, collects: false });
    const o = addFighter(w, { name: 'o', at: { x: 20, z: 33, yaw: 1.5 }, collects: false });
    equip(f, 'decoys');
    for (let t = 0; t < 60; t++) stepWorld(w, new Map([[f.id, t ? NO_COMBAT_INPUT : FIRE]]));
    const { p, show } = page(w, o);
    for (let i = 0; i < 300 && swapTarget(w, f)!.reason; i++) stepWorld(w, new Map());
    show();
    const before = drawn(p);
    stepWorld(w, new Map([[f.id, { ...NO_COMBAT_INPUT, swap: swapOrder(w, f)! }]]));
    expect(splitOf(w, f)!.swapped).toBe(true);
    show();
    const after = drawn(p);
    expect(after.size).toBe(4);
    for (const [slot, [x, z]] of after) expect(Math.hypot(x - before.get(slot)![0], z - before.get(slot)![1]), `${slot}`).toBeLessThan(0.05);
  });

  it('its own dash and miss show at once, and a hit only when the server has said so', () => {
    const w = createWorld(DEPOT_07, 2);
    w.tick = 300;
    const f = addFighter(w, { name: 'f', at: { x: -20, z: 33, yaw: 1.5 }, collects: false });
    equip(f, 'stealth');
    for (const target of [false, true]) {
      if (target) addFighter(w, { name: 'o', at: { x: -12, z: 33, yaw: 1.5 }, collects: false });
      const { shown, tick } = page(w, f);
      for (let t = 0; t < 50; t++) tick(t === 1 || t === 5 ? FIRE_BIT : 0);
      expect([of(shown, 'activate').length, of(shown, 'fire').length, of(shown, 'dash').length]).toEqual([1, 1, 1]);
      expect(of(shown, 'dashEnd').map((e) => e.outcome)).toEqual(target ? [] : ['miss']);
      expect(shown.filter((e) => e.type === 'damage' || e.type === 'ko')).toEqual([]);
    }
  });
});

describe('Space with doubles out', () => {
  let page: EventTarget;
  beforeEach(() => {
    page = new EventTarget();
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    vi.stubGlobal('document', new EventTarget());
    vi.stubGlobal('HTMLElement', class {});
  });
  afterEach(() => vi.unstubAllGlobals());
  const key = (type: string, repeat = false) => page.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code: 'Space', repeat }));

  it('asks once for the one that is marked, on a fresh press only', () => {
    const w = createWorld(DEPOT_07, 2);
    const f = addFighter(w, { name: 'f', at: { x: -20, z: 33, yaw: 1.5 } });
    equip(f, 'decoys');
    const k = new Keyboard({ reset: vi.fn(), menu: vi.fn() });
    const tick = () => { const input = k.read(w, f); stepWorld(w, new Map([[f.id, input]])); k.ticked(); return input; };
    key('keydown');
    expect(tick().swap).toBeUndefined();
    // Held on, it is still the press that sent them out.
    for (let i = 0; i < 40; i++) expect(tick().swap).toBeUndefined();
    key('keyup');
    tick();
    key('keydown');
    page.dispatchEvent(new Event('blur'));
    expect(tick().swap).toBeUndefined();
    key('keydown');
    key('keyup');
    const marked = swapTarget(w, f)!.double.id;
    expect(tick().swap).toEqual({ token: splitOf(w, f)!.id, target: marked });
    expect(tick().swap).toBeUndefined();
  });
});

describe('over a real connection', () => {
  let server: Awaited<ReturnType<typeof startServer>>;
  beforeAll(async () => { server = await startServer(); });
  afterAll(() => server.stop());

  it('two players: a split and a swap, a secret, and bad messages', { timeout: 40_000 }, async () => {
    const [a, b] = [new Player(server.port), new Player(server.port)];
    await a.create();
    await b.join(a.room.code);
    a.socket.emit('start');
    await until('both to drive', () => a.world.tick > GO_TICK + 20 && b.world.tick > GO_TICK + 20, 12_000);
    const member = a.welcome.you;
    a.socket.emit('dev', { do: 'equip', member, weapon: 'decoys' });
    await until('the item', () => a.me.weapon === 'decoys');
    let press = true;
    a.drive = () => { const fire = press; press = false; return { fire }; };
    await until('doubles on both pages', () => a.world.splits[0]?.doubles.length === 3 && b.world.splits[0]?.doubles.length === 3);
    for (const bad of [[NaN, 1, 1, 1], ['x', {}, null, 1], [1e9, 1, 1, 1], []]) (a.socket as unknown as { emit(...args: unknown[]): void }).emit('swap', ...bad);
    let sent = 0;
    a.drive = () => {
      const at = !a.world.splits[0]?.swapped && sent < 20 ? swapTarget(a.world, a.me) : null;
      if (!at || at.reason || a.world.tick % 30) return {};
      sent++;
      return { swap: swapOrder(a.world, a.me)! };
    };
    await until('the swap', () => of(a.events, 'swap').length > 0, 9000);
    await until('the end', () => !a.world.splits.length && !b.world.splits.length && !a.me.weapon, 12_000);
    expect(of(a.events, 'swap')).toHaveLength(1);
    expect(of(b.events, 'swap')).toHaveLength(0);
    expect(of(b.events, 'split')).toHaveLength(1);

    a.drive = () => ({});
    a.socket.emit('dev', { do: 'equip', member, weapon: 'stealth' });
    await until('the next item', () => a.me.weapon === 'stealth');
    press = true;
    a.drive = () => { const fire = press; press = false; return { fire }; };
    await until('hidden on both pages', () => isHidden(b.world, b.other(a.me.id)) && isHidden(a.world, a.me));
    await until('the end of it', () => !b.other(a.me.id).cloak && of(b.events, 'stealthEnd').length > 0, 12_000);
    expect(of(a.events, 'activate').filter((e) => e.weapon === 'stealth')).toHaveLength(1);
    expect(b.events.filter((e) => 'weapon' in e && e.weapon === 'stealth' && e.type !== 'weaponEmpty')).toEqual([]);
    a.stop();
    b.stop();
  });
});

it('eight seconds are eight seconds', () => expect([ticks(S.duration), ticks(D.duration)]).toEqual([480, 480]));
