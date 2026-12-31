import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { attachGame } from '../../src/server/game';
import type { CombatEvent } from '../../src/shared/combat/types';
import { PROTOCOL } from '../../src/shared/net/config';
import { DEFAULT_LOOK, type Look } from '../../src/shared/net/looks';
import type { ClientToServer, JoinReply, RoomView, ServerToClient, Welcome } from '../../src/shared/net/protocol';
import { findMap } from '../../src/shared/maps';
import { FixedLoop } from '../../src/shared/fixedLoop';
import { packInput } from '../../src/shared/net/rules';
import { Predictor } from '../../src/client/net/predictor';
import type { CombatInput } from '../../src/shared/combat/types';
import { NO_COMBAT_INPUT } from '../../src/shared/combat/world';

export { slowLine } from './slowLine';
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function until(what: string, test: () => unknown, ms = 8000) {
  const end = performance.now() + ms;
  while (!test()) {
    if (performance.now() > end) throw new Error(`Timed out waiting for: ${what}`);
    await wait(5);
  }
}

export async function startServer(dev = true) {
  const http = createServer();
  const game = attachGame(http, { dev });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  const { port } = http.address() as AddressInfo;
  return { game, port, stop: () => game.close() };
}

/** A full client without a screen: real socket, real prediction, scripted controls. */
export class Player {
  socket: Socket<ServerToClient, ClientToServer>;
  room!: RoomView;
  welcome!: Welcome;
  predictor = new Predictor();
  events: CombatEvent[] = [];
  notices: string[] = [];
  left: string | null = null;
  snapshots = 0;
  bytes = 0;
  sent = 0;
  drive: (tick: number) => Partial<CombatInput> = () => ({});
  onFrame: () => void = () => undefined;
  private loop = new FixedLoop();
  private timer: NodeJS.Timeout;
  private match = 0;
  private last = performance.now();
  rtt = 20;

  constructor(port: number) {
    this.socket = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], forceNew: true, reconnection: false });
    this.socket.on('connect', () => {
      const size = (p: { data?: unknown }) => (typeof p.data === 'string' ? p.data.length : (p.data as ArrayBuffer | undefined)?.byteLength ?? 0);
      this.socket.io.engine.on('packet', (p) => { this.bytes += size(p); });
      this.socket.io.engine.on('packetCreate', (p) => { this.sent += size(p); });
    });
    this.socket.on('room', (r) => this.see(r));
    this.socket.on('notice', (n) => this.notices.push(n));
    this.socket.on('left', (r) => { this.left = r; });
    this.socket.on('p', (reply) => reply());
    this.socket.on('pings', (list) => { this.rtt = Math.max(5, list.find(([id]) => id === this.welcome?.you)?.[1] ?? this.rtt); });
    this.socket.on('s', (match, waiting, missed, data, first, events) => {
      if (match !== this.match) return;
      this.snapshots++;
      const raw = data as unknown;
      const buffer = raw instanceof ArrayBuffer ? raw : new Uint8Array(raw as Uint8Array).buffer;
      this.predictor.receive(buffer as ArrayBuffer, waiting, missed, first, events, this.rtt, performance.now());
    });
    this.timer = setInterval(() => this.frame(), 8);
  }

  private see(r: RoomView) {
    // Our own arrival can be announced just before the answer that seats us.
    if (!this.welcome) return;
    this.room = r;
    if (r.phase !== 'playing' || r.match === this.match) return;
    this.match = r.match;
    this.predictor.begin(r.members.find((m) => m.id === this.welcome.you)!.fighter, findMap(r.map));
  }

  private frame() {
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (this.room?.phase !== 'playing' || !this.predictor.ready || this.predictor.stalled) return;
    this.loop.advance(this.predictor.elapsed(dt), () => {
      const input: CombatInput = { ...NO_COMBAT_INPUT, ...this.drive(this.predictor.world.tick) };
      this.predictor.tick(packInput(input), now, input.strike, input.swap);
      this.events.push(...this.predictor.world.events);
    });
    const strike = this.predictor.collectStrike();
    if (strike) this.socket.emit('strike', this.match, ...strike);
    const swap = this.predictor.collectSwap();
    if (swap) this.socket.emit('swap', this.match, ...swap);
    const out = this.predictor.collect();
    if (out) this.socket.emit('i', this.match, out.first, out.bits);
    this.predictor.smooth(dt);
    this.onFrame();
  }

  private take(r: JoinReply) {
    if (r.ok) {
      this.welcome = r.welcome;
      this.match = 0;
      this.see(r.welcome.room);
    }
    return r;
  }
  create = async (name = 'Host', look: Look = DEFAULT_LOOK) => this.take(await this.socket.emitWithAck('create', { protocol: PROTOCOL, name, look }));
  join = async (code: string, name = 'Guest', look: Look = DEFAULT_LOOK) => this.take(await this.socket.emitWithAck('join', { protocol: PROTOCOL, code, name, look }));
  resume = async (code: string, token: string) => this.take(await this.socket.emitWithAck('resume', { protocol: PROTOCOL, code, token }));

  get me() { return this.predictor.me; }
  get world() { return this.predictor.world; }
  other(id: number) { return this.world.fighters.find((f) => f.id === id)!; }
  fighterOf(member: number) { return this.room.members.find((m) => m.id === member)!.fighter; }
  stop() {
    clearInterval(this.timer);
    this.socket.disconnect();
  }
}
