export const BUSES = ['master', 'voice', 'effects', 'engine'] as const;
export type Bus = (typeof BUSES)[number];
export interface AudioSettings {
  volume: Record<Bus, number>;
  muted: Record<Bus, boolean>;
  /** Streamer option: drops explicit lines and their captions. */
  skipExplicit: boolean;
  /** Personal trim per file, where 1 leaves the built-in level alone. */
  trim: Record<string, number>;
}

const KEY = 'kart-arena.audio';
const defaults = (): AudioSettings => ({
  volume: { master: 0.8, voice: 1, effects: 1, engine: 0.8 },
  muted: { master: false, voice: false, effects: false, engine: false },
  skipExplicit: false,
  trim: {},
});
const level = (v: unknown, max: number, other: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : other);

/** Reads saved settings, ignoring anything damaged or from another version. */
export function parseSettings(text: string | null): AudioSettings {
  const out = defaults();
  let saved: Partial<AudioSettings> | null = null;
  try { saved = JSON.parse(text ?? 'null'); } catch { /* damaged: use the defaults */ }
  if (!saved || typeof saved !== 'object') return out;
  for (const bus of BUSES) {
    out.volume[bus] = level(saved.volume?.[bus], 1, out.volume[bus]);
    out.muted[bus] = saved.muted?.[bus] === true;
  }
  out.skipExplicit = saved.skipExplicit === true;
  for (const [key, v] of Object.entries(saved.trim ?? {})) out.trim[key] = level(v, 2, 1);
  return out;
}

/** Audio choices, saved in this browser as soon as they change. */
export class SettingsStore {
  readonly now: AudioSettings;
  private listeners = new Set<() => void>();

  constructor() {
    let text: string | null = null;
    try { text = localStorage.getItem(KEY); } catch { /* storage blocked: settings last for this visit */ }
    this.now = parseSettings(text);
  }

  change(edit: (s: AudioSettings) => void) {
    edit(this.now);
    try { localStorage.setItem(KEY, JSON.stringify(this.now)); } catch { /* as above */ }
    for (const fn of this.listeners) fn();
  }

  listen(fn: () => void) {
    this.listeners.add(fn);
  }

  gain(bus: Bus) {
    return this.now.muted[bus] ? 0 : this.now.volume[bus];
  }
}
