import type { Server as HttpServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import type { AddressInfo } from 'node:net';
import { Server, type Socket } from 'socket.io';
import { navOf } from '../shared/bots/nav';
import { isBotLevel } from '../shared/bots/skills';
import { MAPS } from '../shared/maps';
import { NET, PROTOCOL, ROOM } from '../shared/net/config';
import { cleanLook } from '../shared/net/looks';
import { cleanCode, cleanName, CODE_LETTERS } from '../shared/net/names';
import type { ClientToServer, JoinError, JoinReply, ServerToClient } from '../shared/net/protocol';
import { INPUT_LIMIT } from '../shared/net/rules';
import { Room, type Link, type Member } from './room';

/** Refills steadily and allows short bursts. */
class Allowance {
  private left: number;
  private at = performance.now();
  constructor(private perSecond: number, private burst: number) {
    this.left = burst;
  }
  take() {
    const now = performance.now();
    this.left = Math.min(this.burst, this.left + ((now - this.at) / 1000) * this.perSecond);
    this.at = now;
    if (this.left < 1) return false;
    this.left--;
    return true;
  }
}

type GameSocket = Socket<ClientToServer, ServerToClient>;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isInt = (v: unknown): v is number => Number.isSafeInteger(v);

/** This machine's address on the local network, skipping virtual adapters. */
export function lanAddress(): string | null {
  const real = Object.entries(networkInterfaces())
    .filter(([name]) => !/vethernet|wsl|virtual|vmware|docker|loopback|tailscale|zerotier/i.test(name))
    .flatMap(([, list]) => list ?? []).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
  return (real.find((a) => a.address.startsWith('192.168.')) ?? real[0])?.address ?? null;
}

export interface GameOptions {
  /** Allows solo starts and test commands. Leave off in production. */
  dev?: boolean;
}

/** Adds multiplayer to an HTTP server: private rooms, their matches, and nothing kept on disk. */
export function attachGame(http: HttpServer, { dev = false }: GameOptions = {}) {
  const rooms = new Map<string, Room>();
  const closed = new Map<string, number>();
  const costs: number[] = [];
  const io = new Server<ClientToServer, ServerToClient>(http, {
    // Vite's live reload shares this server in development, so leave other upgrades alone.
    destroyUpgrade: false,
    maxHttpBufferSize: 8192,
    serveClient: false,
    pingInterval: 5000,
    pingTimeout: 8000,
  });

  // Worked out now, so the first match with bots does not hold up every other room.
  for (const map of MAPS) navOf(map);

  const newCode = () => {
    for (;;) {
      const code = Array.from({ length: ROOM.codeLength }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
      if (!rooms.has(code) && !closed.has(code)) return code;
    }
  };
  const sweep = (room: Room) => {
    if (!room.empty) return;
    rooms.delete(room.code);
    closed.set(room.code, performance.now());
  };

  io.on('connection', (socket: GameSocket) => {
    let room: Room | null = null;
    let member: Member | null = null;
    const link: Link = {
      emit: (event, ...args) => {
        socket.emit(event, ...args);
        if (event === 'left') room = member = null;
      },
    };
    const talk = new Allowance(6, 24);
    const driving = new Allowance(75, 150);
    const tries = new Allowance(0.5, 12);
    let strikes = 0;

    const depart = () => {
      if (!room || !member) return;
      const from = room;
      const who = member;
      room = member = null;
      from.remove(who);
      sweep(from);
    };
    const welcome = (r: Room, m: Member): JoinReply => {
      room = r;
      member = m;
      const local = /^(localhost|127\.|\[::1\])/.test(socket.handshake.headers.host ?? '');
      const ip = local ? lanAddress() : null;
      const port = (http.address() as AddressInfo | null)?.port;
      return { ok: true, welcome: { you: m.id, token: m.token, room: r.view(), lan: ip && port ? `http://${ip}:${port}` : null } };
    };
    /** Runs a join attempt, and turns bad requests into answers rather than crashes. */
    const answer = (raw: unknown, reply: unknown, attempt: (o: Record<string, unknown>) => JoinReply | JoinError) => {
      if (typeof reply !== 'function') return;
      const o = isObject(raw) ? raw : {};
      const result = !tries.take() ? 'slow-down'
        : o.protocol === PROTOCOL ? attempt(o)
        // Pages from before the first number would show nothing at all for a word they do not know.
        : o.protocol === undefined ? 'unreachable' : 'outdated';
      reply(typeof result === 'string' ? { ok: false, error: result } : result);
    };
    /** For everything that needs a seat in a room. */
    const seated = (fn: (r: Room, m: Member) => void) => {
      if (room && member && talk.take()) fn(room, member);
    };

    socket.on('create', (raw, reply) => answer(raw, reply, (o) => {
      const name = cleanName(o.name);
      if (!name) return 'bad-name';
      if (rooms.size >= ROOM.maxRooms) return 'busy';
      depart();
      const r = new Room(newCode(), dev);
      r.onTick = (ms) => {
        costs.push(ms);
        if (costs.length > 3000) costs.shift();
      };
      rooms.set(r.code, r);
      return welcome(r, r.join(name, cleanLook(o.look), link));
    }));

    socket.on('join', (raw, reply) => answer(raw, reply, (o) => {
      const code = cleanCode(o.code);
      if (!code) return 'bad-code';
      const name = cleanName(o.name);
      if (!name) return 'bad-name';
      const r = rooms.get(code);
      if (!r) return closed.has(code) ? 'closed' : 'not-found';
      if (r !== room && r.full) return 'full';
      depart();
      // Leaving may have closed it, when it was this player's own empty room.
      if (!rooms.has(code)) return 'closed';
      const m = r.join(name, cleanLook(o.look), link);
      const done = welcome(r, m);
      r.share();
      return done;
    }));

    socket.on('resume', (raw, reply) => answer(raw, reply, (o) => {
      const code = cleanCode(o.code);
      const r = code && rooms.get(code);
      const m = r && typeof o.token === 'string' ? r.members.find((x) => x.token === o.token) : undefined;
      if (!r || !m) return 'expired';
      if (member !== m) depart();
      r.resume(m, link);
      const done = welcome(r, m);
      r.share();
      return done;
    }));

    socket.on('leave', depart);
    socket.on('look', (look) => seated((r, m) => r.setLook(m, cleanLook(look))));
    socket.on('autoLevel', (on) => seated((r, m) => { if (typeof on === 'boolean') r.setAutoLevel(m, on); }));
    socket.on('map', (id) => seated((r, m) => r.setMap(m, id)));
    socket.on('start', () => seated((r, m) => { if (r.canStart(m)) r.start(performance.now()); }));
    socket.on('lobby', () => seated((r, m) => {
      if (m.id === r.host && r.phase !== 'lobby') r.toLobby();
    }));
    socket.on('kick', (id) => seated((r, m) => {
      const target = r.members.find((x) => x.id === id);
      if (m.id === r.host && target && target !== m) r.remove(target, 'kicked');
    }));
    socket.on('addBots', (count, level) => seated((r, m) => {
      if (isInt(count) && count > 0 && isBotLevel(level)) r.addBots(m, count, level);
    }));
    socket.on('botLevel', (id, level) => seated((r, m) => {
      if (isInt(id) && isBotLevel(level)) r.setBotLevel(m, id, level);
    }));
    socket.on('i', (match, first, bits) => {
      if (!driving.take()) {
        // A page this far over the limit is not our client.
        if (++strikes > 600) socket.disconnect(true);
        return;
      }
      if (!room || !member || !isInt(match) || !isInt(first) || first < 1 || !Array.isArray(bits) || bits.length > 60) return;
      if (bits.every((b) => isInt(b) && b >= 0 && b < INPUT_LIMIT)) room.input(member, match, first, bits);
    });
    socket.on('strike', (match, tick, token, x, z, yaw) => seated((r, m) => {
      if (isInt(match) && isInt(tick) && isInt(token) && [x, z, yaw].every(Number.isFinite)) r.strike(m, match, tick, { token, x, z, yaw });
    }));
    socket.on('swap', (match, tick, token, target) => seated((r, m) => {
      if (isInt(match) && isInt(tick) && isInt(token) && isInt(target)) r.swap(m, match, tick, { token, target });
    }));
    socket.on('dev', (c) => {
      if (dev && room && isObject(c)) room.command(c);
    });
    socket.on('disconnect', () => {
      if (room && member?.link === link) room.drop(member, performance.now());
      room = member = null;
    });

    const probe = setInterval(() => {
      const m = member;
      if (!m) return;
      const sent = performance.now();
      socket.emit('p', () => {
        const ms = performance.now() - sent;
        m.ping = m.ping ? m.ping + (ms - m.ping) * 0.4 : ms;
      });
    }, NET.pingEvery * 1000);
    socket.on('disconnect', () => clearInterval(probe));
  });

  let lastPings = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    for (const room of rooms.values()) {
      try {
        room.advance(now);
      } catch (error) {
        // One broken room must not take the others down.
        console.error(`Room failed and was closed: ${error instanceof Error ? error.stack : error}`);
        for (const m of [...room.members]) room.remove(m, 'closed');
      }
      sweep(room);
    }
    if (now - lastPings > NET.pingEvery * 1000) {
      lastPings = now;
      for (const room of rooms.values()) room.sharePings();
      for (const [code, at] of closed) if (now - at > ROOM.rememberClosed * 1000) closed.delete(code);
    }
  }, 8);

  return {
    io,
    /** For the health page. Holds no names or codes. */
    stats: () => {
      const sorted = [...costs].sort((a, b) => a - b);
      const at = (p: number) => Number((sorted[Math.floor((sorted.length - 1) * p)] ?? 0).toFixed(3));
      return {
        ok: true, rooms: rooms.size, players: [...rooms.values()].reduce((n, r) => n + r.connected, 0),
        tickMs: { median: at(0.5), p99: at(0.99), max: at(1) }, memoryMb: Math.round(process.memoryUsage().rss / 1048576),
      };
    },
    async close() {
      clearInterval(loop);
      for (const r of rooms.values()) for (const m of [...r.members]) m.link?.emit('left', 'closed');
      await io.close();
    },
  };
}
export type Game = ReturnType<typeof attachGame>;
