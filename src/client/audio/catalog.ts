import pack from '../../../Kart_Meme_VO/audio/cues.json';

/** One special item's line and effects, as supplied in the cue pack. `id` is the owner's power number. */
export interface VoiceCue {
  id: number;
  key: string;
  name: string;
  line: string;
  /** `owner` lines are never heard, or captioned, by anyone else. */
  scope: 'owner' | 'owner_and_nearby';
  explicit: boolean;
  voice: string | null;
  durationMs: number;
  effects: { key: string; asset: string | null; loop: boolean }[];
}

export const VOICES = pack.items as VoiceCue[];
const byPower = new Map(VOICES.map((v) => [v.id, v]));
const byKey = new Map(VOICES.map((v) => [v.key, v]));
export const voiceForPower = (power: number | undefined) => (power === undefined ? undefined : byPower.get(power));
export const voiceByKey = (key: string) => byKey.get(key);

/** Starting level of each file, before the player's own sliders. Files are played exactly as recorded. */
export const VOICE_GAIN = 0.85;
const EFFECT_GAIN: Record<string, number> = { swing: 0.5, hit: 0.9, horn: 0.32, flame: 0.35, ignite: 0.5 };
const DEFAULT_EFFECT_GAIN = 0.5;

/** Effects that have a recording. A cue without one stays silent until its file is added to the pack. */
export const EFFECTS = VOICES.flatMap((v) => v.effects)
  .filter((e): e is { key: string; asset: string; loop: boolean } => e.asset !== null);
const effects = new Map(EFFECTS.map((e) => [e.key, e]));
export const effectByKey = (key: string) => effects.get(key);
export const effectGain = (key: string) => EFFECT_GAIN[key] ?? DEFAULT_EFFECT_GAIN;

/** Every file the given powers need, so nothing is downloaded for items that do not exist yet. */
export const assetsFor = (powers: readonly (number | undefined)[]): string[] => powers.flatMap((p) => {
  const v = voiceForPower(p);
  return v ? [v.voice, ...v.effects.map((e) => e.asset)].filter((a) => a !== null) : [];
});
