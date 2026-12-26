import type { Trick } from './flight';

/**
 * The movement numbers on trial in Phase 3B Build 05.5, next to the Build 05 ones they replace.
 * Units are seconds and units of fuel. Every kart in a room is under the same rules: the page and the server get them
 * from the same build, and no message or setting in the game can change them. See `parseBalance` for comparing them in development.
 */
export interface Balance {
  air: {
    /** Fuel per second of thrust in the air. */
    burn: number;
    /** Seconds of thrust in a full allowance. */
    seconds: number;
    /** Seconds on the ground that bring back a full allowance. 0 gives it all back on landing. */
    recovery: number;
  };
  repeat: {
    /** Share of a landing's fuel paid the first time, the second time in a row, and so on. The last one goes on for ever. */
    shares: readonly number[];
    /** Tricks with the same word here count as the same one. Rolling left and right are one trick already. */
    kind: Readonly<Record<Trick, string>>;
    /** Seconds of driving without leaving the ground after which the next trick is new again. */
    calm: number;
  };
  /** Most stunt fuel that can be added within any stretch of `seconds`. */
  limit: { fuel: number; seconds: number };
  dodge: {
    /** The rocket has to have been going to hit within this many seconds of the jump or flip. */
    window: number;
  };
}

const KINDS = { front: 'front', back: 'back', roll: 'roll', double: 'double' } as const;

export const BUILD_05: Readonly<Balance> = {
  air: { burn: 37.5, seconds: 2, recovery: 0 },
  repeat: { shares: [1], kind: KINDS, calm: 5 },
  limit: { fuel: Infinity, seconds: 5 },
  dodge: { window: 0.25 },
};

export const BUILD_055: Readonly<Balance> = {
  air: { burn: 45, seconds: 1.5, recovery: 1.5 },
  repeat: { shares: [1, 0.5, 0.25, 0], kind: KINDS, calm: 5 },
  limit: { fuel: 25, seconds: 5 },
  dodge: { window: 0.34 },
};

const PARTS = Object.keys(BUILD_05) as (keyof Balance)[];

/** `build05`, `build055`, or some of `air,repeat,limit,dodge` to try only those changes on top of Build 05. Empty is `build055`. */
export function parseBalance(text = ''): Balance {
  if (!text || text === 'build055') return { ...BUILD_055 };
  const on = text === 'build05' ? [] : text.split(',').map((s) => s.trim());
  const wrong = on.filter((s) => !(PARTS as string[]).includes(s));
  if (wrong.length) throw new Error(`Unknown balance "${wrong.join(', ')}". Use build05, build055, or some of ${PARTS.join(',')}.`);
  return { ...BUILD_05, ...Object.fromEntries(PARTS.filter((p) => on.includes(p)).map((p) => [p, BUILD_055[p]])) };
}

/**
 * The rules in force. `KART_BALANCE` is put in by vite.config.ts for the dev server's page and rooms alike, and is always
 * empty in a build. Browser tests load this file without Vite, where there is no `env` at all.
 */
export const BALANCE: Balance = parseBalance((import.meta as unknown as { env?: { KART_BALANCE?: string } }).env?.KART_BALANCE);

/** For tests and measurements only, before a world is stepped. The game never calls this. */
export const setBalance = (b: Balance) => void Object.assign(BALANCE, b);
