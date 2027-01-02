import type { HustleScene } from '../hustle/view';

/**
 * What the pictures, HUD and sounds of Mr. India need to know. The rest of this folder knows nothing of the rules:
 * `link.ts` translates them. Times are in seconds and places in metres.
 */
export type StealthWeapon = 'stealth';
export interface Spot { x: number; y: number; z: number }

/** A dash that can no longer be taken back. (dx, dy, dz) is its locked heading. */
export interface DashView { /** Rest of the warning. 0 once it is on its way. */ tell: number; warn: number; dx: number; dy: number; dz: number }
export interface CloakView {
  /** One number for each use. */
  id: number;
  fighter: number;
  /** 0 once time is up. Only a dash that was committed in time outlives it. */
  left: number; total: number;
  /** Held up in someone's light, for everyone to see. The clock runs on. */
  exposed: boolean;
  dash: DashView | null;
}
/** Where a dash would go now. Only ever made for the player's own cloak. */
export interface AimView extends Spot { dx: number; dy: number; dz: number; /** Metres to the first thing in the way, or the whole dash. */ reach: number; /** Something solid ends it. */ blocked: boolean; /** Whoever it would meet first. */ target: number | null }
/** Somebody hidden is near the player. Carries no name, no place and no direction, so nothing drawn or heard from it can give one away. */
export interface HeartView { /** 0 at the edge of earshot, 1 right here. */ near: number }
export interface StealthView { cloaks: readonly CloakView[]; aim: AimView | null; heart: HeartView | null }
export const PLAIN_SIGHT: StealthView = { cloaks: [], aim: null, heart: null };

export type Defence = 'shield' | 'protection' | 'absorb';
/** Things that happen once. `use` is one number for each activation. */
export type StealthNews =
  | ({ kind: 'vanish'; use: number; fighter: number } & Spot)
  | ({ kind: 'lock'; use: number; fighter: number; dx: number; dy: number; dz: number } & Spot)
  /** It went through. Whether that was a knockout is for the usual news to say. */
  | ({ kind: 'strike'; use: number; fighter: number; target: number; /** Set when it was a double: whose. */ as?: number } & Spot)
  | ({ kind: 'stopped'; use: number; fighter: number; target: number; by: Defence } & Spot)
  /** It met a double, which has news of its own. */
  | ({ kind: 'fooled'; use: number; fighter: number } & Spot)
  | ({ kind: 'miss'; use: number; fighter: number; wall: boolean } & Spot)
  /** Time ran out with no dash. */
  | ({ kind: 'fade'; use: number; fighter: number } & Spot);

/** Lets each piece of news through once, in case a guess and the server's word, or a replay, both report it. */
export class OnceOnly {
  private seen: string[] = [];
  first(e: { kind: string; use: number }, more: string | number = '') {
    const key = `${e.kind} ${e.use} ${more}`;
    if (this.seen.includes(key)) return false;
    this.seen.push(key);
    if (this.seen.length > 128) this.seen.shift();
    return true;
  }
  clear() { this.seen.length = 0; }
}
/** Notices each dash as its warning runs out. One that was already on its way at first sight is not news. */
export class DashWatch {
  private was = new Map<number, boolean>();
  step(cloaks: readonly CloakView[]): CloakView[] {
    if (!cloaks.length) { this.was.clear(); return []; }
    const begun = cloaks.filter((c) => c.dash && !c.dash.tell && this.was.get(c.id));
    this.was.clear();
    for (const c of cloaks) if (!c.dash || c.dash.tell > 0) this.was.set(c.id, true);
    return begun;
  }
  clear() { this.was.clear(); }
}

/** What a kart looks like to the player. `ghost` is only ever their own. */
export type Look = 'plain' | 'ghost' | 'shade' | 'gone';
/** Seconds left at which a hidden kart shows for a moment, and for how long. Three in the last second is as many flashes as is safe. */
const FLICKS = [.92, .58, .24] as const, FLICK = .11;
export const flickers = (left: number) => left > 0 && FLICKS.some((t) => left <= t && left > t - FLICK);
export function lookOf(c: CloakView | undefined, me: number): Look {
  if (!c) return 'plain';
  if (c.fighter === me) return 'ghost';
  // A dash is known by its streak. The kart itself comes back with the hit or the miss.
  return c.exposed ? 'plain' : !c.dash && flickers(c.left) ? 'shade' : 'gone';
}
/** Whether a kart has to be left out of names, bars, markers and whatever else points at karts. A flicker is a glimpse, not an end to it. */
export const unseen = (now: Pick<StealthView, 'cloaks'>, id: number, me: number) => { const look = lookOf(now.cloaks.find((c) => c.fighter === id), me); return look === 'gone' || look === 'shade'; };

/** How far the heart can be heard, in metres, and where it is loudest. */
export const EARSHOT = { from: 10, full: 1.5 } as const;
export const nearness = (metres: number) => (metres >= EARSHOT.from ? 0 : Math.min(1, Math.max(.02, (EARSHOT.from - metres) / (EARSHOT.from - EARSHOT.full))));
/** One heart, whatever is near. It speeds up smoothly, and finishes no beat once there is nothing to warn of. */
export class HeartBeat {
  /** How near, eased, so that it never jumps from one threat to the next. */
  near = 0;
  private wait = 0;
  static readonly gap = (near: number) => 1.02 - .7 * near ** .85;
  /** True on each beat. */
  step(dt: number, heart: HeartView | null) {
    if (!heart) { this.near = Math.max(0, this.near - dt * 3); this.wait = 0; return false; }
    this.near += (heart.near - this.near) * (1 - Math.exp(-dt * 9));
    this.wait -= dt;
    if (this.wait > 0) { this.wait = Math.min(this.wait, HeartBeat.gap(this.near)); return false; }
    this.wait = HeartBeat.gap(this.near);
    return true;
  }
  clear() { this.near = this.wait = 0; }
}
/** Seconds left at which the owner's clock ticks. */
const TICKS = [1, .66, .33] as const;
export const ticksBetween = (from: number, to: number) => TICKS.some((t) => t < from && t >= to);

export type StealthScene = HustleScene;
