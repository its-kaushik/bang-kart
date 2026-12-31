import { io, type Socket } from 'socket.io-client';
import { PROTOCOL } from '../../shared/net/config';
import { cleanRoom, type Look } from '../../shared/net/looks';
import type { ClientToServer, JoinError, JoinReply, LeftReason, Notice, RoomView, ServerToClient, Welcome } from '../../shared/net/protocol';

export type LinkState = 'idle' | 'connecting' | 'online' | 'reconnecting';
export type Failure = JoinError | 'lost' | LeftReason;

/** Per tab, so two tabs are two players. It survives a refresh, and is gone when the tab closes. */
const SEAT = 'kart-arena.seat';
const recall = (): { code: string; token: string } | null => {
  try {
    const seat = JSON.parse(sessionStorage.getItem(SEAT) ?? 'null') as { code?: unknown; token?: unknown } | null;
    return typeof seat?.code === 'string' && typeof seat.token === 'string' ? { code: seat.code, token: seat.token } : null;
  } catch { return null; }
};
const remember = (seat: { code: string; token: string } | null) => {
  try {
    if (seat) sessionStorage.setItem(SEAT, JSON.stringify(seat));
    else sessionStorage.removeItem(SEAT);
  } catch { /* storage blocked: a refresh will not find its way back */ }
};

export interface ConnectionEvents {
  state(s: LinkState): void;
  room(view: RoomView): void;
  /** Took a seat: a new one, or our own again. */
  seated(w: Welcome, again: boolean): void;
  /** Lost the seat for good. */
  out(reason: Failure): void;
  notice(n: Notice, name?: string): void;
  snapshot: ServerToClient['s'];
}

const ANSWER = 6000;
/** Give up reconnecting after this long, a little past the server's own limit. */
const GIVE_UP = 34_000;

/** The one connection to the server. Nothing is opened until multiplayer is used. */
export class Connection {
  state: LinkState = 'idle';
  room: RoomView | null = null;
  you = 0;
  lan: string | null = null;
  /** See `setAutoLevel`. */
  private autoLevel = true;
  pings = new Map<number, number>();
  readonly traffic = { in: 0, out: 0, snapshots: 0 };
  /** When the connection dropped, by performance.now(). */
  lostAt = 0;
  private socket: Socket<ServerToClient, ClientToServer> | null = null;
  private seat = recall();
  private giveUp = 0;

  constructor(private on: ConnectionEvents) {}

  get me() {
    return this.room?.members.find((m) => m.id === this.you) ?? null;
  }
  get host() {
    return !!this.room && this.room.host === this.you;
  }
  get ping() {
    return this.pings.get(this.you) ?? 0;
  }
  /** This tab was in a room before it was refreshed. */
  hasSeat(code: string | null) {
    return this.seat !== null && (!code || code === this.seat.code);
  }

  private set(state: LinkState) {
    if (state === this.state) return;
    this.state = state;
    this.on.state(state);
  }

  private open() {
    if (this.socket) return this.socket;
    // Same address as the page, so it works on localhost, a LAN address and behind HTTPS alike.
    const s: Socket<ServerToClient, ClientToServer> = io({
      transports: ['websocket', 'polling'], tryAllTransports: true, reconnectionDelay: 400, reconnectionDelayMax: 2000, timeout: 5000,
    });
    this.socket = s;
    s.on('connect', () => {
      this.meter(s);
      if (this.room && this.seat) void this.resume();
    });
    s.on('disconnect', () => {
      if (!this.room) return;
      this.lostAt = performance.now();
      this.set('reconnecting');
      clearTimeout(this.giveUp);
      this.giveUp = window.setTimeout(() => this.lose('lost'), GIVE_UP);
      // The server closed it on purpose, which the library does not retry by itself.
      if (!s.active) s.connect();
    });
    s.on('room', (view) => {
      if (!this.room) return;
      this.room = cleanRoom(view);
      this.on.room(this.room);
    });
    s.on('notice', (n, name) => this.on.notice(n, name));
    s.on('left', (reason) => this.lose(reason));
    s.on('p', (reply) => reply());
    s.on('pings', (list) => { this.pings = new Map(list); });
    s.on('s', (...args) => {
      this.traffic.snapshots++;
      if (this.room) this.on.snapshot(...args);
    });
    return s;
  }

  /** Counts real traffic for the developer overlay. */
  private meter(s: Socket<ServerToClient, ClientToServer>) {
    const size = (p: { data?: unknown }) => (typeof p.data === 'string' ? p.data.length + 1 : (p.data as ArrayBuffer | undefined)?.byteLength ?? 1);
    s.io.engine.on('packet', (p) => { this.traffic.in += size(p); });
    s.io.engine.on('packetCreate', (p) => { this.traffic.out += size(p); });
  }

  /** Sends a request once connected, and answers for the server when it cannot be reached. */
  private async ask(send: (s: Socket<ServerToClient, ClientToServer>, done: (r: JoinReply) => void) => void): Promise<JoinReply | 'unreachable'> {
    const s = this.open();
    return new Promise((resolve) => {
      let over = false;
      const finish = (r: JoinReply | 'unreachable') => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        s.off('connect', go);
        resolve(r);
      };
      const timer = setTimeout(() => finish('unreachable'), ANSWER);
      const go = () => send(s, finish);
      if (s.connected) go();
      else {
        s.once('connect', go);
        s.connect();
      }
    });
  }

  private async sit(send: Parameters<Connection['ask']>[0], again: boolean): Promise<Failure | null> {
    if (!again) this.set('connecting');
    const r = await this.ask(send);
    if (r === 'unreachable' || !r.ok) {
      if (!this.room) {
        this.set('idle');
        this.shut();
      }
      return r === 'unreachable' ? r : r.error;
    }
    clearTimeout(this.giveUp);
    const welcome = { ...r.welcome, room: cleanRoom(r.welcome.room) };
    this.you = welcome.you;
    this.room = welcome.room;
    this.lan = welcome.lan;
    this.seat = { code: welcome.room.code, token: welcome.token };
    remember(this.seat);
    this.set('online');
    // The server starts everyone off with it on, and may have missed a change made while the line was down.
    this.send('autoLevel', this.autoLevel);
    this.on.seated(welcome, again);
    return null;
  }

  create(name: string, look: Look) {
    return this.sit((s, done) => s.emit('create', { protocol: PROTOCOL, name, look }, done), false);
  }
  join(code: string, name: string, look: Look) {
    return this.sit((s, done) => s.emit('join', { protocol: PROTOCOL, code, name, look }, done), false);
  }

  /** Back into our own seat, after a drop or a refresh. */
  async resume(): Promise<boolean> {
    const { seat } = this;
    if (!seat) return false;
    const failed = await this.sit((s, done) => s.emit('resume', { protocol: PROTOCOL, ...seat }, done), true);
    if (!failed) return true;
    // Still trying: the next connection asks again, until time runs out.
    if (failed === 'unreachable' && this.room) return false;
    if (this.room) this.lose(failed === 'outdated' ? failed : 'lost');
    else {
      this.seat = null;
      remember(null);
    }
    return false;
  }

  private lose(reason: Failure) {
    if (!this.room && !this.seat) return;
    this.forget();
    this.on.out(reason);
  }

  private forget() {
    clearTimeout(this.giveUp);
    this.room = null;
    this.seat = null;
    this.pings.clear();
    remember(null);
    this.shut();
    this.set('idle');
  }

  private shut() {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
  }

  leave() {
    const s = this.socket;
    // Give the goodbye a moment to go out before the line closes.
    s?.emit('leave');
    s?.removeAllListeners();
    this.socket = null;
    setTimeout(() => s?.disconnect(), 200);
    this.forget();
  }

  /** Whether your kart levels itself in the air. Can be set before joining, and holds for every room from then on. */
  setAutoLevel(on: boolean) {
    if (on === this.autoLevel) return;
    this.autoLevel = on;
    if (this.room) this.send('autoLevel', on);
  }

  send<K extends 'look' | 'autoLevel' | 'map' | 'start' | 'lobby' | 'kick' | 'addBots' | 'botLevel' | 'dev' | 'i' | 'strike' | 'swap'>(event: K, ...args: Parameters<ClientToServer[K]>) {
    // Controls are worthless late, so nothing is queued while the line is down.
    if (this.socket?.connected) (this.socket.emit as (e: string, ...a: unknown[]) => void)(event, ...args);
  }

  /** For tests: cuts the line the way a network failure would. */
  cut() {
    this.socket?.io.engine.close();
  }
}
