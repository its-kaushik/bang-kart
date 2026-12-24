import { FLAIR_GAIN, isTrail, render, ELIMINATIONS, TRAILS } from '../flair';
import { BEATS } from '../victory/beats';
import type { GameSound } from './gameSounds';
import type { AudioManager } from './manager';

/** Trails and knockout effects, made in code like the other game sounds. */
export const FLAIR_SOUNDS: Record<string, GameSound> = Object.fromEntries([...TRAILS, ...ELIMINATIONS].map(({ id, name }) =>
  [id, { label: name, gain: FLAIR_GAIN[id], loop: isTrail(id), make: () => render(id) }]));

/** One recorded track per victory animation. They are only downloaded when needed. */
const TRACK_GAIN = 0.5;
export const trackOf = (id: string) => (Object.hasOwn(BEATS, id) ? { asset: `audio/victory/${id}.wav`, gain: TRACK_GAIN } : null);

/** A victory animation in progress. */
interface Playing { id: string; readonly time: number; readonly running: boolean }

/** Plays the track of one victory animation at a time, in step with the picture even if the file arrives late. */
export class Fanfare {
  private now: Playing | null = null;

  constructor(private audio: AudioManager, private tag: string) {}

  /** Fetches tracks early, so the first bar is not missed. */
  load(ids: Iterable<string>) {
    for (const id of ids) {
      const track = trackOf(id);
      if (track) void this.audio.load(track.asset);
    }
  }

  async play(act: Playing) {
    this.stop();
    const track = trackOf(act.id);
    if (!track) return;
    this.now = act;
    await this.audio.load(track.asset);
    if (this.now === act && act.running) this.audio.effect(act.id, null, { tag: this.tag, from: act.time });
  }

  stop() {
    this.now = null;
    this.audio.stopEffect(this.tag);
  }
}
