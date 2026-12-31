import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isAiming, strikeMarks, strikeOrder, strikeView } from '../../src/shared/combat/airstrike';
import { AIRSTRIKE as A, type WeaponId } from '../../src/shared/combat/config';
import { decoysLeft, decoysOf } from '../../src/shared/combat/control';
import type { CombatEvent } from '../../src/shared/combat/types';
import { PROTOCOL } from '../../src/shared/net/config';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import { GO_TICK } from '../../src/shared/net/rules';
import { Player, slowLine, startServer, until, wait } from './harness';

const of = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];

let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => { server = await startServer(); });
afterAll(() => server.stop());

it('pages from before this update are told to reload', async () => {
  const p = new Player(server.port);
  const ask = (protocol: number) => p.socket.emitWithAck('create', { protocol, name: 'Old', look: DEFAULT_LOOK });
  expect(PROTOCOL).toBe(15);
  for (const old of [12, 13, 14]) expect(await ask(old)).toEqual({ ok: false, error: 'outdated' });
  p.stop();
});

describe('two browsers and a latecomer', () => {
  it.concurrent.each([[0, 0], [150, 20]])('at %d ms: a confusion and a strike, the same for all', { timeout: 60_000 }, async (rtt, jitter) => {
    const line = rtt ? await slowLine(server.port, rtt / 2, jitter) : null;
    const port = line?.port ?? server.port;
    const [a, b, c] = [new Player(port), new Player(port), new Player(port)];
    try {
      await a.create('Asha');
      await b.join(a.room.code, 'Ravi');
      a.socket.emit('start');
      await until('the start', () => a.predictor.ready && b.predictor.ready && a.world.tick > GO_TICK + 5);
      const give = (weapon: WeaponId) => a.socket.emit('dev', { do: 'equip', member: a.welcome.you, weapon });
      const place = (p: Player, x: number, z: number, yaw: number) => a.socket.emit('dev', { do: 'place', member: p.welcome.you, x, z, yaw });
      place(a, -25, 33, Math.PI / 2);
      place(b, -12, 33, Math.PI / 2);
      give('controlUday');
      await until('the item', () => a.me.weapon === 'controlUday' && Math.abs(b.other(a.me.id).kart.x + 25) < 1);
      await wait(200);
      a.drive = () => ({ fire: true });
      await until('the hit', () => b.me.control && a.other(b.me.id).control);
      a.drive = () => ({});
      const { until: end, id } = b.me.control!;
      expect(a.other(b.me.id).control).toMatchObject({ until: end, id });
      const crates = decoysLeft(b.world, b.me);
      expect(crates.length).toBeGreaterThan(0);
      expect(decoysOf(a.world.arena, a.other(b.me.id).control!)).toEqual(decoysOf(b.world.arena, b.me.control!));
      // Put onto one of them, it pops once, for the victim alone, and stays gone.
      place(b, crates[0].x, crates[0].z, 0);
      await until('the puff', () => of(b.events, 'decoyPop').length);
      let back = 0;
      b.onFrame = () => { if (decoysLeft(b.world, b.me).some((d) => d.index === crates[0].index)) back++; };
      // Right is held from here to the end, and drives left until then.
      place(b, -40, 34, Math.PI / 2);
      await wait(rtt + 200);
      const yaw = b.me.kart.yaw;
      b.drive = () => ({ throttle: true, steer: 1 });
      await wait(rtt + 450);
      expect(b.me.kart.yaw).toBeGreaterThan(yaw + 0.1);
      const { corrections } = b.predictor.stats;
      await until('the end of it', () => b.world.tick > end + 60, 8000);
      expect(b.me.kart.steer).toBeGreaterThan(0.9);
      expect(b.predictor.stats.corrections - corrections).toBeLessThan(4);
      b.drive = () => ({});
      expect(back).toBe(0);
      expect(of(b.events, 'decoyPop')).toHaveLength(1);
      expect(of(a.events, 'decoyPop')).toHaveLength(0);
      for (const p of [a, b]) {
        expect(of(p.events, 'controlHit')).toHaveLength(1);
        expect(of(p.events, 'activate')).toHaveLength(1);
      }

      give('airstrike');
      place(a, -30, 33, Math.PI / 2);
      place(b, 2.5, 33, 0);
      await until('the airstrike', () => a.me.weapon === 'airstrike' && Math.abs(b.me.kart.x - 2.5) < 0.5);
      await wait(rtt + 200);
      // Held, let go without a word, and only then in earnest.
      a.drive = () => ({ fire: true });
      await until('the aim', () => isAiming(a.me));
      a.drive = () => ({});
      await wait(rtt + 200);
      expect(a.me).toMatchObject({ weapon: 'airstrike', aim: null });
      let done = false;
      let shown: ReturnType<typeof strikeMarks> = [];
      a.drive = () => {
        if (done) return {};
        if (!isAiming(a.me) || a.me.aim!.held < 40) return { fire: true };
        done = true;
        shown = strikeMarks(a.world.arena, { x: 0, z: 33, yaw: a.me.aim!.yaw });
        return { strike: strikeOrder(a.world, a.me, 0, 33)! };
      };
      await until('the call', () => a.world.strikes.length && b.world.strikes.length);
      const [s] = a.world.strikes;
      expect(b.world.strikes).toEqual([s]);
      expect(strikeMarks(b.world.arena, b.world.strikes[0])).toEqual(strikeMarks(a.world.arena, s));
      strikeMarks(a.world.arena, s).forEach((m, i) => expect(Math.hypot(m.x - shown[i].x, m.z - shown[i].z)).toBeLessThan(0.05));
      await c.join(a.room.code, 'Meera');
      await until('the latecomer', () => c.predictor.ready && c.world.strikes.length);
      expect(c.world.strikes).toEqual([s]);
      expect(strikeView(c.world, c.world.strikes[0]).length).toBeGreaterThan(0);
      await until('the end of the run', () => [a, b, c].every((p) => p.world.tick > s.at + 60 * (A.warning + A.run + 1)), 10_000);
      await wait(rtt + 400);
      const bangs = (p: Player) => of(p.events, 'explosion').filter((e) => e.weapon === 'airstrike').map((e) => e.source);
      for (const p of [a, b, c]) {
        expect(bangs(p)).toEqual(Array.from({ length: 8 }, (_, i) => s.id + 1 + i));
        expect(of(p.events, 'ko')).toMatchObject([{ target: b.me.id, attacker: a.me.id, weapon: 'airstrike' }]);
        expect([p.world.strikes.length, p.world.projectiles.length]).toEqual([0, 0]);
        const spoken = of(p.events, 'activate').filter((e) => e.weapon === 'airstrike');
        expect(spoken).toHaveLength(p === c ? 0 : 1);
        expect(of(p.events, 'strikeCall')).toHaveLength(p === c ? 0 : 1);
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
