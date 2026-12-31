import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { catchTiming, LEG, thrownBy } from '../../src/shared/combat/chappal';
import { BAT, CHAPPAL, ticks, type WeaponId } from '../../src/shared/combat/config';
import { carriedBy } from '../../src/shared/combat/parcels';
import type { CombatEvent } from '../../src/shared/combat/types';
import { GO_TICK } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];
/** An open lane along x on each map. */
const LANE = { 'depot-07': 31, 'bellshot-bay': -38 } as const;
type MapId = keyof typeof LANE;

let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => { server = await startServer(); });
afterAll(() => server.stop());

/** Three real clients in a running match, over a line this slow. */
async function play(map: MapId, rtt: number, jitter: number, test: (o: {
  a: Player; b: Player; c: Player; give: (p: Player, w: WeaponId) => Promise<void>; place: (p: Player, x: number, yaw?: number) => Promise<void>;
}) => Promise<void>) {
  const line = rtt ? await slowLine(server.port, rtt / 2, jitter) : null;
  const port = line?.port ?? server.port;
  const all = [new Player(port), new Player(port), new Player(port)];
  const [a, b, c] = all;
  try {
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    await c.join(a.room.code, 'Meera');
    a.socket.emit('map', map);
    await until('the map', () => a.room.map === map);
    a.socket.emit('start');
    await until('the start', () => all.every((p) => p.predictor.ready && p.world.tick > GO_TICK + 5), 12_000);
    const seen = (p: Player, test: (f: Player['me']) => boolean) => until('everyone to see it', () => all.every((o) => test(o.other(p.me.id))));
    await test({
      a, b, c,
      give: async (p, weapon) => { a.socket.emit('dev', { do: 'equip', member: p.welcome.you, weapon }); await seen(p, (f) => f.weapon === weapon); },
      place: async (p, x, yaw = Math.PI / 2) => { a.socket.emit('dev', { do: 'place', member: p.welcome.you, x, z: LANE[map], yaw }); await seen(p, (f) => Math.abs(f.kart.x - x) < 0.5); },
    });
    const score = (p: Player) => p.world.fighters.map((f) => [f.id, f.kos, f.deaths]);
    expect(score(b)).toEqual(score(a));
    expect(score(c)).toEqual(score(a));
  } finally {
    for (const p of all) p.stop();
    line?.stop();
  }
}

const LINES = [['depot-07', 0, 0], ['bellshot-bay', 0, 0], ['depot-07', 150, 20], ['bellshot-bay', 150, 20]] as const;

describe('Gully Cricket against a Golden Chappal', () => {
  it.concurrent.each(LINES)('on %s at %d ms: five catches, then the bat knocks out whoever threw it', { timeout: 60_000 }, (map, rtt, jitter) => play(map, rtt, jitter, async ({ a, b, c, give, place }) => {
    await place(c, 34);
    await place(b, 26, -Math.PI / 2);
    await place(a, -14);
    await give(a, 'chappal');
    a.drive = () => {
      const p = thrownBy(a.world, a.me);
      return { fire: p ? catchTiming(a.world, p)?.ticks === 8 : a.me.weapon === 'chappal' && a.me.ammo === 1 && !a.me.cooldown && a.me.catches < 5 };
    };
    await until('gold', () => a.me.catches === 5 && b.other(a.me.id).catches === 5, 15_000);
    a.drive = () => ({});
    await place(b, -3, -Math.PI / 2);
    await give(b, 'bat');
    const before = b.me.kart.fuel;
    // On a slow line a throw from this close is only seen as it lands, so the swing is timed ahead, like a player who saw it coming.
    // 6.7 m to the reach of the bat at 39 m/s is 10 ticks, and the middle of the swing should be there.
    const at = Math.max(a.world.tick, b.world.tick) + 40;
    const reach = Math.round((11 - CHAPPAL.muzzle - BAT.reach) / (CHAPPAL.speed * CHAPPAL.maxGrow) * 60);
    a.drive = (t) => ({ fire: t === at });
    b.drive = (t) => ({ fire: t === at + reach - Math.floor(ticks(BAT.active) / 2) });
    await until('the knockout', () => [a, b, c].every((p) => of(p.events, 'ko').length), 6000);
    // Still gold, it flies on through anyone else until a wall or the end of its time.
    await until('the end of its flight', () => [a, b, c].every((p) => of(p.events, 'chappalEnd').length), 4000);
    await wait(200);
    for (const p of [a, b, c]) {
      expect(of(p.events, 'chappalCatch')).toHaveLength(5);
      expect(of(p.events, 'activate').filter((e) => e.weapon === 'chappal')).toHaveLength(1);
      expect(of(p.events, 'batHit')).toMatchObject([{ fighter: b.me.id, target: 'chappal' }]);
      expect(of(p.events, 'ko')).toMatchObject([{ target: a.me.id, attacker: b.me.id, weapon: 'chappal' }]);
      expect(of(p.events, 'chappalEnd')).toMatchObject([{ reason: 'spent' }]);
      expect(p.world.projectiles).toHaveLength(0);
      expect(p.other(a.me.id)).toMatchObject({ weapon: null, kos: 0, deaths: 1 });
      expect(p.other(b.me.id)).toMatchObject({ weapon: 'bat', kos: 1, deaths: 0, hp: 100 });
    }
    // A perfect return pays fuel once, on top of the knockout's. A full tank has no room for it.
    const paid = of(b.events, 'boostReward').filter((e) => e.fighter === b.me.id);
    expect(paid.filter((e) => e.reason === 'deflect').length).toBe(Number(of(b.events, 'batHit')[0].perfect));
    expect(b.me.kart.fuel).toBeGreaterThanOrEqual(before);
  }));

  it('a batted normal one is on its last flight, and nobody can throw it again', () => play('depot-07', 0, 0, async ({ a, b, c, give, place }) => {
    await place(c, 34);
    await place(b, -3, -Math.PI / 2);
    await place(a, -14);
    await give(a, 'chappal');
    await give(b, 'bat');
    let [thrown, swung] = [false, false];
    b.drive = () => ({ fire: !swung && (swung = b.world.projectiles.some((p) => p.chappal && Math.hypot(p.x - b.me.kart.x, p.z - b.me.kart.z) < 5.5)) });
    // The thrower keeps pressing: it is not theirs to catch any more.
    a.drive = (t) => (thrown ? { fire: b.world.projectiles.some((p) => p.chappal?.leg === LEG.batted) && t % 2 === 0 } : { fire: thrown = true });
    await until('the hit', () => [a, b, c].every((p) => of(p.events, 'chappalEnd').length));
    await wait(1200);
    for (const p of [a, b, c]) {
      expect(of(p.events, 'fire').filter((e) => e.weapon === 'chappal')).toHaveLength(1);
      expect(of(p.events, 'chappalCatch')).toHaveLength(0);
      expect(of(p.events, 'damage').filter((e) => e.weapon === 'chappal')).toMatchObject([{ target: a.me.id, attacker: b.me.id, amount: 30 }]);
      expect(p.other(a.me.id).weapon).toBeNull();
      expect(p.world.projectiles).toHaveLength(0);
    }
  }));
});

describe('the last half second', () => {
  it.concurrent.each(LINES)('on %s at %d ms: passed back to whoever fired it, it goes off once, for whoever passed it', { timeout: 60_000 }, (map, rtt, jitter) => play(map, rtt, jitter, async ({ a, b, c, give, place }) => {
    await place(c, 34);
    await place(b, 2, -Math.PI / 2);
    await place(a, -10);
    await give(a, 'parcel');
    let fired = false;
    a.drive = () => ({ fire: !fired && (fired = true) });
    await until('it to stick', () => [a, b, c].every((p) => carriedBy(p.world, b.me.id)));
    const { due } = carriedBy(b.world, b.me.id)!;
    await place(b, -2, -Math.PI / 2);
    // From a standing start, 5.6 m between bumpers takes about 0.85 s.
    b.drive = (t) => ({ throttle: t >= due - 72, boost: t >= due - 72 });
    let left = -1;
    a.onFrame = () => { if (left < 0 && carriedBy(a.world, a.me.id)) left = due - a.world.tick; };
    await until('the bang', () => [a, b, c].every((p) => of(p.events, 'explosion').length), 14_000);
    await wait(500);
    console.log(`${map} ${rtt} ms: the thrower saw it arrive with ${left} ticks left`);
    for (const p of [a, b, c]) {
      expect(of(p.events, 'parcelStick')).toMatchObject([{ due }]);
      expect(of(p.events, 'parcelPass')).toMatchObject([{ from: b.me.id, to: a.me.id }]);
      expect(of(p.events, 'explosion')).toHaveLength(1);
      expect(of(p.events, 'activate')).toHaveLength(1);
      expect(of(p.events, 'ko').filter((e) => e.target === a.me.id)).toMatchObject([{ attacker: b.me.id, weapon: 'parcel' }]);
      expect(p.world.parcels).toHaveLength(0);
    }
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(30);
  }));
});
