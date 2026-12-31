import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { WeaponId } from '../../src/shared/combat/config';
import type { CombatEvent } from '../../src/shared/combat/types';
import { GO_TICK } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];

let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => { server = await startServer(); });
afterAll(() => server.stop());

describe('two browsers and a latecomer', () => {
  it.concurrent.each([[0, 0], [150, 20]])('at %d ms: a tow, a throw and a release, once each and the same for all', { timeout: 60_000 }, async (rtt, jitter) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, jitter) : null;
    const port = line?.port ?? server.port;
    const [a, b, c] = [new Player(port), new Player(port), new Player(port)];
    try {
      await a.create('Asha');
      await b.join(a.room.code, 'Ravi');
      a.socket.emit('start');
      await until('the start', () => a.predictor.ready && b.predictor.ready && a.world.tick > GO_TICK + 5);
      const give = (p: Player, weapon: WeaponId) => a.socket.emit('dev', { do: 'equip', member: p.welcome.you, weapon });
      const place = (p: Player, x: number, z: number, yaw: number) => a.socket.emit('dev', { do: 'place', member: p.welcome.you, x, z, yaw });
      place(a, -25, 33, Math.PI / 2);
      place(b, -12, 33, Math.PI / 2);
      give(a, 'tow');
      // Spawn protection would stop the hook.
      await until('the item', () => a.me.weapon === 'tow' && !b.me.protection && !a.other(b.me.id).protection);
      await wait(rtt + 200);
      a.drive = () => ({ fire: true });
      await until('the hook', () => of(a.events, 'fire').length);
      a.drive = () => ({});
      await until('the catch', () => a.world.tows.length && b.world.tows.length);
      const [t] = a.world.tows;
      expect(t).toMatchObject({ owner: a.me.id, target: b.me.id });
      expect(b.world.tows).toEqual([t]);
      await c.join(a.room.code, 'Meera');
      await until('the latecomer', () => c.predictor.ready && c.world.tows.length);
      expect(c.world.tows).toEqual([t]);
      // The one on the cable can drive.
      b.drive = () => ({ throttle: true, steer: 1 });
      await wait(700);
      expect(Math.abs(b.me.kart.yaw - Math.PI / 2)).toBeGreaterThan(0.2);
      b.drive = () => ({});
      a.drive = () => ({ fire: true });
      await until('the throw', () => [a, b, c].every((p) => of(p.events, 'towFling').length));
      a.drive = () => ({});
      await wait(rtt + 300);
      for (const p of [a, b, c]) {
        expect(of(p.events, 'towFling')).toHaveLength(1);
        expect(of(p.events, 'towEnd')).toHaveLength(0);
        expect(of(p.events, 'towLatch')).toHaveLength(p === c ? 0 : 1);
        expect(of(p.events, 'activate')).toHaveLength(p === c ? 0 : 1);
        expect(p.world.tows).toHaveLength(0);
      }

      // Maaro, filled by a rocket and let out as a blast.
      place(a, -25, 33, Math.PI / 2);
      place(b, -12, 33, -Math.PI / 2);
      give(a, 'maaro');
      give(b, 'rocket');
      await until('both items', () => a.me.weapon === 'maaro' && b.me.weapon === 'rocket' && Math.abs(a.me.kart.x + 25) < 0.5);
      await wait(rtt + 200);
      a.drive = () => ({ fire: true });
      await until('the window', () => a.me.absorb && b.other(a.me.id).absorb);
      a.drive = () => ({});
      b.drive = () => ({ fire: true });
      await until('the charge', () => a.me.absorb?.charge && b.other(a.me.id).absorb?.charge);
      b.drive = () => ({});
      expect(b.other(a.me.id).absorb!.until).toBe(a.me.absorb!.until);
      place(a, -25, 33, Math.PI / 2);
      await until('the place', () => Math.abs(a.me.kart.x + 25) < 0.5 && Math.hypot(a.me.kart.vx, a.me.kart.vz) < 0.5);
      const from = a.world.tick;
      a.drive = () => ({ fire: a.world.tick < from + 25 });
      await until('the blast', () => [a, b, c].every((p) => of(p.events, 'maaroRelease').length), 5000);
      await wait(rtt + 300);
      for (const p of [a, b, c]) {
        expect(of(p.events, 'maaroRelease')).toMatchObject([{ fighter: a.me.id, mode: 'blast', target: b.me.id, auto: false }]);
        expect(of(p.events, 'activate').filter((e) => e.weapon === 'maaro')).toHaveLength(1);
        expect(of(p.events, 'damage').filter((e) => e.weapon === 'maaro')).toMatchObject([{ target: b.me.id, attacker: a.me.id }]);
      }
      expect(a.me).toMatchObject({ absorb: null, weapon: null });
    } finally {
      for (const p of [a, b, c]) p.stop();
      line?.stop();
    }
  });
});
