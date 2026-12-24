import { cleanLook, type Look } from '../shared/net/looks';

const KEY = 'kart-arena.loadout';
/** Raise this when the stored shape or the meaning of an ID changes, and add the step that brings the old one along. */
const VERSION = 1;
type Stored = Record<string, unknown>;
/** Step n turns version n into version n + 1. New choices need no step: they start at their default. */
export type Steps = Readonly<Record<number, (look: Stored) => Stored>>;
const STEPS: Steps = {};

/** Reads a saved look. Anything damaged, missing or no longer in the game falls back to that slot's default. */
export function parseLoadout(text: string | null, steps = STEPS, latest = VERSION): Look {
  try {
    const saved = JSON.parse(text ?? 'null') as { v?: unknown; look?: unknown } | null;
    if (typeof saved?.look !== 'object' || saved.look === null) return cleanLook(null);
    let look = saved.look as Stored;
    // A save from a newer build keeps whatever this one knows.
    if (Number.isInteger(saved.v) && (saved.v as number) >= 1) for (let v = saved.v as number; v < latest; v++) look = steps[v]?.(look) ?? look;
    return cleanLook(look);
  } catch {
    return cleanLook(null);
  }
}

export const loadLoadout = (): Look => {
  try { return parseLoadout(localStorage.getItem(KEY)); } catch { return cleanLook(null); }
};

/** Keeps the equipped look in this browser, as plain IDs. False when the browser refuses. */
export const saveLoadout = (look: Look): boolean => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: VERSION, look }));
    return true;
  } catch { return false; }
};
