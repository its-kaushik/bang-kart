import { describe, expect, it } from 'vitest';
import { FixedLoop } from '../../src/shared/fixedLoop';
import { DEFAULT_LOOK } from '../../src/shared/net/looks';
import type { ServerToClient } from '../../src/shared/net/protocol';
import { Room } from '../../src/server/room';
import { Predictor } from '../../src/client/net/predictor';

const FRAME = 1000 / 120;

/** A real room and a real predictor on simulated time. `frozen` says when the page does nothing at all. */
function run(oneWay: number, frozen: (t: number) => boolean, ms: number) {
  const room = new Room('TEST');
  const predictor = new Predictor();
  const loop = new FixedLoop();
  const down: { at: number; args: Parameters<ServerToClient['s']> }[] = [];
  const up: { at: number; first: number; bits: number[] }[] = [];
  let now = 0;
  const m = room.join('Asha', DEFAULT_LOOK, {
    emit: (event, ...args) => { if (event === 's') down.push({ at: now + oneWay, args: args as never }); },
  });
  room.join('Ravi', DEFAULT_LOOK, { emit: () => undefined });
  room.start(0);
  predictor.begin(m.fighter);
  /** How far ahead of the server's own clock the player is, tick by tick. */
  const leads: { t: number; lead: number }[] = [];
  let last = 0;
  for (; now < ms; now += FRAME) {
    while (up.length && up[0].at <= now) { const u = up.shift()!; room.input(m, 1, u.first, u.bits); }
    room.advance(now);
    if (frozen(now)) continue;
    while (down.length && down[0].at <= now) {
      const [, waiting, missed, data, first, events] = down.shift()!.args;
      predictor.receive(data, waiting, missed, first, events, oneWay * 2, now);
    }
    if (predictor.ready) {
      loop.advance(predictor.elapsed((now - last) / 1000), () => predictor.tick(0, now));
      const out = predictor.collect();
      if (out) up.push({ at: now + oneWay, ...out });
      leads.push({ t: now, lead: predictor.world.tick - room.world!.tick });
    }
    last = now;
  }
  return { leads, stats: predictor.stats };
}

describe('the clock after the page freezes', () => {
  for (const oneWay of [2, 50, 100]) {
    it(`does not run too far ahead over a ${oneWay * 2} ms line`, () => {
      // Three freezes, as when a match loads.
      const { leads } = run(oneWay, (t) => (t > 300 && t < 700) || (t > 800 && t < 950) || (t > 1100 && t < 1300), 6000);
      const calm = run(oneWay, () => false, 6000).leads;
      const usual = Math.max(...calm.filter((l) => l.t > 2000).map((l) => l.lead));
      const after = leads.filter((l) => l.t > 1700).map((l) => l.lead);
      expect(Math.max(...after)).toBeLessThanOrEqual(usual + 5);
      // And it is really ahead, so controls arrive in time.
      expect(Math.min(...leads.filter((l) => l.t > 3000).map((l) => l.lead)) * (1000 / 60)).toBeGreaterThan(oneWay);
    });
  }
});
