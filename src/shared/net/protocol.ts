import type { BotLevel } from '../bots/skills';
import type { WeaponId } from '../combat/config';
import type { CombatEvent } from '../combat/types';
import type { Look } from './looks';

export type Phase = 'lobby' | 'playing' | 'results';

export interface MemberView {
  /** Public, and only meaningful inside the room. */
  id: number;
  /** 0 to 7. Picks the player's colour and lobby spot. */
  slot: number;
  name: string;
  look: Look;
  /** Always true for a bot. */
  connected: boolean;
  /** How good this bot is, or null for a person. */
  bot: BotLevel | null;
  /** Their kart in the current match. Zero when they have none. */
  fighter: number;
}

/** One per player who took part, including those who left. There can be more than `max`, and two can share a slot. */
export interface ResultRow {
  /** Unique in the room, unlike `slot`, which is handed on when someone leaves. */
  id: number;
  slot: number;
  name: string;
  look: Look;
  kos: number;
  deaths: number;
  rank: number;
  bot: BotLevel | null;
  /** Gone before the end, and not back since. */
  away: boolean;
}

export interface RoomView {
  code: string;
  host: number;
  phase: Phase;
  /** Counts matches in this room, so nothing from an old one is mistaken for the new one. */
  match: number;
  /** Which map the room plays, and its layout number. Fixed while a match runs. */
  map: string;
  mapRevision: number;
  /** Length of a match in seconds, without the countdown. */
  seconds: number;
  max: number;
  members: MemberView[];
  results: ResultRow[] | null;
  /** The server accepts solo starts and test commands. Never on in production. */
  dev: boolean;
}

/** Sent once to whoever joins. The token is theirs alone and lets them come back. */
export interface Welcome { you: number; token: string; room: RoomView; /** Address for others on the same Wi-Fi, when the host opened localhost. */ lan: string | null }

export type JoinError = 'bad-name' | 'bad-code' | 'not-found' | 'full' | 'closed' | 'expired' | 'busy' | 'slow-down'
  /** The page is from before an update. `unreachable` is for pages too old to know that word. */
  | 'outdated' | 'unreachable';
export type JoinReply = { ok: true; welcome: Welcome } | { ok: false; error: JoinError };
export type LeftReason = 'kicked' | 'replaced' | 'closed';
export type Notice = 'alone' | 'host-changed' | 'match-restarted' | 'to-lobby';

/** Test commands. The server ignores them unless started for development. */
export type DevCommand =
  | { do: 'seconds'; seconds: number }
  | { do: 'equip'; member: number; weapon: WeaponId | null }
  | { do: 'place'; member: number; x: number; z: number; yaw: number; y?: number }
  | { do: 'hp'; member: number; hp: number }
  | { do: 'solo' };

export interface ClientToServer {
  create(o: { protocol: number; name: string; look: Look }, reply: (r: JoinReply) => void): void;
  join(o: { protocol: number; code: string; name: string; look: Look }, reply: (r: JoinReply) => void): void;
  resume(o: { protocol: number; code: string; token: string }, reply: (r: JoinReply) => void): void;
  leave(): void;
  look(look: Look): void;
  /** Host only, and only between matches. */
  map(id: string): void;
  /** Whether this player's kart turns back to level by itself in the air. On until they say otherwise. Any time, also during a match. */
  autoLevel(on: boolean): void;
  start(): void;
  /** Host only: back to the lobby, during or after a match. */
  lobby(): void;
  kick(member: number): void;
  /** Host only, and only between matches: this many more bots, or as many as fit. */
  addBots(count: number, level: BotLevel): void;
  /** Host only, and only between matches. Member 0 means every bot. */
  botLevel(member: number, level: BotLevel): void;
  /** Match number, first tick, then one byte per tick. */
  i(match: number, first: number, bits: number[]): void;
  /**
   * Calls the airstrike being aimed: match number, the tick fire was let go on, `Fighter.aims`, the middle of the lane and its
   * heading. Sent once, before the controls of that tick. The server ignores it unless that aim is still open.
   */
  strike(match: number, tick: number, token: number, x: number, z: number, yaw: number): void;
  /**
   * Changes places with a double: match number, the tick of the press, `Split.id` and the id of the double that was marked then.
   * Sent once, before the controls of that tick. The server checks everything again on the tick it uses it.
   */
  swap(match: number, tick: number, token: number, target: number): void;
  dev(command: DevCommand): void;
}

export interface ServerToClient {
  room(view: RoomView): void;
  notice(n: Notice, name?: string): void;
  left(reason: LeftReason): void;
  /** Round trip check. */
  p(reply: () => void): void;
  /** Member ID and round trip in ms, for everyone. */
  pings(list: [number, number][]): void;
  /**
   * Match number, input ticks waiting for this client, ticks it was late since the last one,
   * the world, the number of the first event, then the events. Everyone gets only the events they may know of, numbered on
   * their own, so nobody can tell that something was left out.
   */
  s(match: number, waiting: number, missed: number, world: ArrayBuffer, firstEvent: number, events: CombatEvent[]): void;
}
