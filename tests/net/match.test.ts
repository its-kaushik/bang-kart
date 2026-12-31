import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CombatEvent } from '../../src/shared/combat/types';
import type { WeaponId } from '../../src/shared/combat/config';
import { GO_TICK } from '../../src/shared/net/rules';
import { Room } from '../../src/server/room';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { Player, slowLine, startServer, until, wait } from './harness';

let server: Awaited<ReturnType<typeof startServer>>;
const players: Player[] = [];
const player = (port = server.port) => { const p = new Player(port); players.push(p); return p; };
beforeAll(async () => { server = await startServer(); });
// Tests run side by side, so everyone stays until the last one is done.
afterAll(async () => {
  for (const p of players) p.stop();
  await server.stop();
});

const of = <T extends CombatEvent['type']>(p: Player, type: T) => p.events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];

/** Two players on the north straight, facing each other, with the countdown over. */
async function duel(seconds = 60, gap = 16) {
  const [a, b] = [player(), player()];
  await a.create('Asha');
  await b.join(a.room.code, 'Ravi');
  a.socket.emit('dev', { do: 'seconds', seconds });
  a.socket.emit('start');
  await until('go', () => a.world.tick > GO_TICK && b.world.tick > GO_TICK);
  const [ma, mb] = [a.welcome.you, b.welcome.you];
  a.socket.emit('dev', { do: 'place', member: ma, x: -22, z: 31, yaw: Math.PI / 2 });
  a.socket.emit('dev', { do: 'place', member: mb, x: -22 + gap, z: 31, yaw: -Math.PI / 2 });
  await until('in place', () => Math.abs(a.me.kart.x + 22) < 0.5 && Math.abs(b.me.kart.x + 22 - gap) < 0.5);
  const arm = async (p: Player, weapon: WeaponId) => {
    a.socket.emit('dev', { do: 'equip', member: p.welcome.you, weapon });
    await until(`${weapon} in hand`, () => p.me.weapon === weapon);
  };
  return { a, b, arm, fa: a.fighterOf(ma), fb: a.fighterOf(mb) };
}
/** Presses fire once, for a few ticks. */
const tap = (p: Player) => {
  const until_ = p.world.tick + 4;
  p.drive = (t) => ({ fire: t < until_ });
};

describe.concurrent('a match between two connected players', { timeout: 20_000 }, () => {
  it('rocket: both see the same damage and one knockout, then a respawn', async () => {
    const { a, b, arm, fa, fb } = await duel();
    await arm(a, 'rocket');
    tap(a);
    await until('knockout seen by both', () => of(a, 'ko').length && of(b, 'ko').length);
    await until('the wait to end', () => !b.me.alive && b.me.respawn === 0, 4000);
    tap(b);
    await until('respawn', () => of(a, 'respawn').some((e) => e.fighter === fb) && b.me.alive, 4000);
    await wait(100);
    for (const p of [a, b]) {
      expect(of(p, 'ko')).toHaveLength(1);
      expect(of(p, 'ko')[0]).toMatchObject({ target: fb, attacker: fa, weapon: 'rocket' });
      expect(of(p, 'damage')).toEqual(of(a, 'damage'));
      expect(p.other(fa)).toMatchObject({ kos: 1, deaths: 0 });
      expect(p.other(fb)).toMatchObject({ kos: 0, deaths: 1, hp: 100 });
      expect(of(p, 'fire')).toHaveLength(1);
      expect(of(p, 'explosion')).toHaveLength(1);
    }
  });

  it('gully cricket returns a rocket, and the credit goes to the batter', async () => {
    const { a, b, arm, fa, fb } = await duel(60, 26);
    await arm(b, 'bat');
    await arm(a, 'rocket');
    b.drive = () => {
      const shot = b.world.projectiles.find((p) => p.owner === fa);
      return { fire: !!shot && Math.hypot(shot.x - b.me.kart.x, shot.z - b.me.kart.z) < 8 };
    };
    tap(a);
    await until('returned', () => of(a, 'batHit').length && of(b, 'batHit').length);
    await until('knockout', () => of(a, 'ko').length && of(b, 'ko').length);
    for (const p of [a, b]) {
      expect(of(p, 'batHit')).toHaveLength(1);
      expect(of(p, 'ko')[0]).toMatchObject({ target: fa, attacker: fb });
      expect(p.other(fb).kos).toBe(1);
      expect(of(p, 'activate').filter((e) => e.weapon === 'bat')).toHaveLength(1);
    }
  });

  it('the horn shoves a remote kart without hurting it, and turns a rocket round', async () => {
    const { a, b, arm, fa, fb } = await duel(60, 8);
    await arm(a, 'horn');
    tap(a);
    await until('push', () => of(b, 'hornPush').length && of(a, 'hornPush').length);
    await until('moved away on both screens', () => b.me.kart.x > -12.5 && a.other(fb).kart.x > -12.5);
    expect(b.me.hp).toBe(100);
    a.socket.emit('dev', { do: 'place', member: b.welcome.you, x: 0, z: 31, yaw: -Math.PI / 2 });
    await until('back', () => Math.abs(b.me.kart.x) < 0.5);
    await arm(a, 'horn');
    await arm(b, 'rocket');
    a.drive = () => {
      const shot = a.world.projectiles.find((p) => p.owner === fb);
      return { fire: !!shot && Math.abs(shot.x - a.me.kart.x) < 9 };
    };
    tap(b);
    await until('own rocket comes back', () => of(b, 'ko').length);
    expect(of(b, 'ko')[0]).toMatchObject({ target: fb, attacker: fa });
  });

  it('flames hurt by the clock, light a burn, and stop at a shield', async () => {
    const { a, b, arm, fb } = await duel(60, 6);
    await arm(a, 'flamethrower');
    const from = a.world.tick;
    a.drive = (t) => ({ fire: t < from + 60 });
    await until('burst over', () => of(a, 'flameStop').length && of(b, 'flameStop').length);
    await until('burning', () => of(b, 'ignite').length);
    await until('burn over', () => b.me.burn === 0 && b.me.hp < 100, 4000);
    await wait(80);
    // 40 a second for one second, then 5 a second for two.
    expect(b.me.hp).toBeGreaterThan(46);
    expect(b.me.hp).toBeLessThan(54);
    expect(a.other(fb).hp).toBeCloseTo(b.me.hp, 3);
    for (const p of [a, b]) expect([of(p, 'flameStart').length, of(p, 'flameStop').length]).toEqual([1, 1]);

    await arm(b, 'shield');
    tap(b);
    await until('shielded', () => a.other(fb).shield > 0);
    const { hp } = b.me;
    const again = a.world.tick;
    a.drive = (t) => ({ fire: t < again + 40 });
    await until('blocked', () => of(b, 'blocked').length);
    await wait(500);
    expect(b.me.hp).toBe(hp);
    expect(b.me.burn).toBe(0);
  });

  it('machine gun, grenade and landmine all land on a real opponent', async () => {
    const { a, b, arm, fb } = await duel(60, 16.5);
    await arm(a, 'machineGun');
    const from = a.world.tick;
    a.drive = (t) => ({ fire: t < from + 25 });
    await until('rounds land', () => b.me.hp <= 70);
    await wait(350);
    expect((100 - b.me.hp) / 10).toBeCloseTo(20 - a.me.ammo, 5);
    a.socket.emit('dev', { do: 'hp', member: b.welcome.you, hp: 100 });
    await arm(a, 'grenade');
    tap(a);
    await until('grenade', () => of(b, 'explosion').some((e) => e.weapon === 'grenade'));
    await until('hurt by it', () => of(b, 'damage').some((e) => e.weapon === 'grenade'));
    b.drive = (t) => ({ fire: !b.me.alive && t % 8 < 4 });
    await until('b is back', () => b.me.alive && b.me.hp === 100, 5000);
    await arm(a, 'landmine');
    tap(a);
    await until('mine on both screens', () => a.world.mines.length === 1 && b.world.mines.length === 1);
    await wait(1100);
    const { x } = b.world.mines[0];
    a.socket.emit('dev', { do: 'place', member: a.welcome.you, x: 20, z: -34, yaw: 0 });
    a.socket.emit('dev', { do: 'place', member: b.welcome.you, x, z: 31, yaw: 0 });
    await until('mine', () => of(b, 'ko').some((e) => e.weapon === 'landmine' && e.target === fb));
  });

  it('knocking yourself out scores nothing', async () => {
    const { a, arm, fa } = await duel();
    a.socket.emit('dev', { do: 'place', member: a.welcome.you, x: -22, z: 36, yaw: 0 });
    a.socket.emit('dev', { do: 'hp', member: a.welcome.you, hp: 5 });
    await arm(a, 'grenade');
    await until('weak', () => a.me.hp === 5);
    tap(a);
    await until('self', () => of(a, 'ko').length);
    expect(of(a, 'ko')[0]).toMatchObject({ target: fa, attacker: fa });
    await wait(80);
    expect(a.me).toMatchObject({ kos: 0, deaths: 1 });
  });

  it('plays to the end, ranks on the server, and rematches from scratch', async () => {
    const { a, b, arm } = await duel(4);
    await arm(a, 'rocket');
    tap(a);
    await until('results', () => a.room.phase === 'results' && b.room.phase === 'results', 9000);
    expect(b.room.results).toEqual(a.room.results);
    expect(a.room.results!.map((r) => [r.name, r.kos, r.deaths, r.rank])).toEqual([['Asha', 1, 0, 1], ['Ravi', 0, 1, 2]]);
    a.drive = b.drive = () => ({});
    a.socket.emit('start');
    await until('rematch', () => a.room.match === 2 && a.predictor.ready && b.predictor.ready);
    expect(a.room.members.map((m) => m.name)).toEqual(['Asha', 'Ravi']);
    expect(a.world.tick).toBeLessThan(120);
    for (const f of a.world.fighters) expect(f).toMatchObject({ kos: 0, deaths: 0, hp: 100, weapon: null, alive: true });
    expect([a.world.projectiles.length, a.world.mines.length, a.world.pickups.filter((p) => p.wait).length]).toEqual([0, 0, 0]);
  });
});

describe.concurrent('crates, isolation and late arrivals', { timeout: 20_000 }, () => {
  it('only one of two karts on the same crate gets it', async () => {
    const { a, b, fa, fb } = await duel();
    const { x, z } = a.world.pickups[4];
    a.socket.emit('dev', { do: 'place', member: a.welcome.you, x: x - 1.3, z, yaw: Math.PI / 2 });
    a.socket.emit('dev', { do: 'place', member: b.welcome.you, x: x + 1.3, z, yaw: -Math.PI / 2 });
    await until('taken', () => of(a, 'pickup').length && of(b, 'pickup').length);
    await wait(200);
    expect(of(a, 'pickup')).toHaveLength(1);
    expect(of(b, 'pickup')).toEqual(of(a, 'pickup'));
    const armed = [a.other(fa), a.other(fb)].filter((f) => f.weapon);
    expect(armed).toHaveLength(1);
    expect(armed[0].id).toBe(of(a, 'pickup')[0].fighter);
  });

  it('over a 200 ms line, a crate and a hit still show at once, and only once', async () => {
    const line = await slowLine(server.port, 100);
    const [a, b] = [player(line.port), player(line.port)];
    await a.create('Asha');
    await b.join(a.room.code, 'Ravi');
    a.socket.emit('start');
    await until('go', () => a.world.tick > GO_TICK && b.world.tick > GO_TICK, 12_000);
    const { x, z, id } = a.world.pickups[0];
    a.socket.emit('dev', { do: 'place', member: b.welcome.you, x: x + 22, z, yaw: -Math.PI / 2 });
    a.socket.emit('dev', { do: 'place', member: a.welcome.you, x: x - 10, z, yaw: Math.PI / 2 });
    await until('in place', () => Math.abs(a.me.kart.x - x + 10) < 0.5);
    let touched = 0;
    let armed = 0;
    a.onFrame = () => {
      if (!touched && Math.hypot(a.me.kart.x - x, a.me.kart.z - z) < 1.9) touched = performance.now();
      if (!armed && a.me.weapon) armed = performance.now();
    };
    a.drive = () => ({ throttle: !touched });
    await until('armed', () => armed && touched);
    expect(armed - touched).toBeLessThan(40);
    const { weapon } = a.me;
    await until('everyone told', () => of(b, 'pickup').length);
    await wait(400);
    // The server agreed, and nothing was played twice.
    expect(a.me.weapon).toBe(weapon);
    expect(of(b, 'pickup')).toEqual([{ type: 'pickup', pickup: id, fighter: a.me.id, weapon }]);
    expect(of(a, 'pickup')).toEqual(of(b, 'pickup'));

    a.socket.emit('dev', { do: 'equip', member: a.welcome.you, weapon: 'rocket' });
    await until('rocket', () => a.me.weapon === 'rocket');
    let bang = 0;
    let hurt = 0;
    a.onFrame = () => {
      if (!bang && of(a, 'explosion').length) bang = performance.now();
      if (!hurt && of(a, 'damage').length) hurt = performance.now();
    };
    tap(a);
    await until('hit confirmed', () => hurt);
    expect(hurt - bang).toBeGreaterThan(120);
    await wait(400);
    for (const p of [a, b]) expect(of(p, 'explosion')).toHaveLength(1);
    line.stop();
  });

  it('two rooms never touch each other', async () => {
    const [one, two] = await Promise.all([duel(), duel()]);
    expect(one.a.room.code).not.toBe(two.a.room.code);
    two.a.events.length = two.b.events.length = 0;
    const before = two.a.room;
    await one.arm(one.a, 'rocket');
    tap(one.a);
    await until('knockout in room one', () => of(one.b, 'ko').length);
    await wait(150);
    expect(two.a.events).toEqual([]);
    expect(two.b.events).toEqual([]);
    expect(two.a.room).toBe(before);
    expect(two.a.world.fighters.every((f) => f.hp === 100 && f.kos === 0 && !f.weapon)).toBe(true);
    // A player cannot steer anyone from another room, even by naming their match.
    one.a.socket.emit('dev', { do: 'hp', member: 99, hp: 1 });
  });

  it('a late arrival joins the running match on the same clock', async () => {
    const { a } = await duel();
    const c = player();
    await c.join(a.room.code, 'Meera');
    await until('in play', () => c.predictor.ready && c.me.alive && a.world.fighters.length === 3);
    expect(Math.abs(c.world.tick - a.world.tick)).toBeLessThan(15);
    expect(c.me.protection).toBeGreaterThan(0);
  });

  it('freezes everyone until the countdown ends, for exactly the same ticks', () => {
    const room = new Room('TEST');
    const link = { emit: () => undefined };
    const m = room.join('Asha', DEFAULT_LOOK, link);
    room.join('Ravi', DEFAULT_LOOK, link);
    room.start(0);
    const { x } = room.world!.fighters[0].kart;
    let t = 0;
    const step = () => {
      room.input(m, 1, room.world!.tick + 1, [1]);
      room.advance(t += 1000 / 60);
    };
    while (room.world!.tick < GO_TICK) step();
    expect(room.world!.fighters[0].kart).toMatchObject({ x, vx: 0, vz: 0 });
    step();
    step();
    expect(Math.hypot(room.world!.fighters[0].kart.vx, room.world!.fighters[0].kart.vz)).toBeGreaterThan(0.1);
  });
});
