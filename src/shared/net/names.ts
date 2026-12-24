import { NAME, ROOM } from './config';

/** No 0/O, 1/I/L, 2/Z, 5/S or 8/B, so a code survives being read out loud. */
export const CODE_LETTERS = 'ACDEFGHJKMNPQRTUVWXY34679';

/** Drops control, formatting and spacing tricks. Names are only ever shown as text. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  const text = raw.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/gu, ' ').trim();
  const letters = [...text];
  // Marks stacked on one letter would spill over the rest of the page.
  if (/\p{M}{4,}/u.test(text)) return null;
  return letters.length >= NAME.min && letters.length <= NAME.max ? text : null;
}

/** Adds a number when the name is taken in this room. */
export function uniqueName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map((n) => n.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const tail = ` ${i}`;
    const next = [...name].slice(0, NAME.max - tail.length).join('').trimEnd() + tail;
    if (!used.has(next.toLowerCase())) return next;
  }
}

/** Accepts lower case, spaces and dashes. Null when it cannot be a code. */
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 40) return null;
  const code = raw.toUpperCase().replace(/[\s-]/g, '');
  return code.length === ROOM.codeLength && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : null;
}
