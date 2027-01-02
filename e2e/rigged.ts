import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import { attachGame } from '../src/server/game';
import { Room } from '../src/server/room';
import { roll } from '../src/shared/combat/dice';
import { outcomeOf } from '../src/shared/combat/paisa';
import type { CombatEvent, Outcome, World } from '../src/shared/combat/types';

/**
 * TEST ONLY. The built game and the real server, in the process of the test, so that a rare draw can be arranged.
 * The game itself has no such control, on any server.
 */
export async function rigged() {
  const files = sirv(fileURLToPath(new URL('../dist', import.meta.url)));
  const http = createServer((req, res) => files(req, res, () => { res.writeHead(404); res.end(); }));
  const game = attachGame(http, { dev: true });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  const { port } = http.address() as AddressInfo;
  const events: (CombatEvent & { tick: number })[] = [];
  const proto = Room.prototype as unknown as { record(this: Room, e: CombatEvent): void };
  const { record } = proto;
  let room: Room | null = null, next: Outcome | null = null;
  proto.record = function (e) {
    events.push({ ...structuredClone(e), tick: this.world!.tick });
    record.call(this, e);
  };
  const { advance } = Room.prototype;
  /** Every kart after each turn of the server, for as long as somebody wants to know. */
  const track: { tick: number; at: number; karts: { id: number; alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; air: number }[] }[] = [];
  Room.prototype.advance = function (now) {
    room = this;
    // Seeded before each tick, so that whatever else is drawn in between changes nothing.
    if (next && this.world) this.world.rng = seedOf(next);
    advance.call(this, now);
    if (this.world && track.at(-1)?.tick !== this.world.tick) track.push({ tick: this.world.tick, at: Date.now(), karts: this.world.fighters.map(({ id, alive, kart: { x, y, z, vx, vy, vz, air } }) => ({ id, alive, x, y, z, vx, vy, vz, air })) });
    if (track.length > 2000) track.splice(0, 1000);
  };
  return {
    url: `http://localhost:${port}`, port, events, track,
    of: <T extends CombatEvent['type']>(type: T) => events.filter((e) => e.type === type) as (Extract<CombatEvent, { type: T }> & { tick: number })[],
    world: () => room!.world!,
    /** What `/healthz` says, with the time taken by each tick. */
    stats: () => game.stats(),
    /** What the next gambles come to. Null leaves it to chance again. */
    draw: (outcome: Outcome | null) => { next = outcome; },
    /** Empties all crates but one, and says what that one holds. */
    crate: (index: number | null, holds: World['pickups'][number]['holds'] = null) => { for (const [i, p] of room!.world!.pickups.entries()) Object.assign(p, i === index ? { wait: 0, holds } : { wait: 100000, holds: null }); },
    stop: async () => { proto.record = record; Room.prototype.advance = advance; await game.close(); http.close(); },
  };
}
const seedOf = (outcome: Outcome) => { for (let rng = 0; ; rng++) if (outcomeOf(roll({ rng } as World)) === outcome) return rng; };
