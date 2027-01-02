import { DashWatch, HeartBeat, OnceOnly, ticksBetween, type StealthNews, type StealthView } from '../stealth/view';
import type { At, EffectShape, StreamShape } from './manager';
import { STEALTH_CUES, type StealthCueId } from './stealthSounds';

const HUSH = 'stealth.hush', BEAT = 'stealth heart';
/** Loudness of the heart at the edge of earshot and right beside it. */
const HEART = { far: .1, near: 1 } as const;

/** How a kart sounds to someone who cannot see it, as a share of the usual. The engine is gone. What it does to the road, and its exhaust, are faint clues. */
export const HUSHED = { engine: 0, drift: .3, exhaust: .25, landing: .5 } as const;

/** Mr. India, heard. The spoken line is not here: it comes with the `activate` event, once for each item, to the driver alone. */
export class StealthAudio {
  private once = new OnceOnly();
  private dashes = new DashWatch();
  private beat = new HeartBeat();
  private clock: { id: number; left: number } | null = null;
  private hushed = false;

  constructor(private effect: (key: string, at: At, shape: EffectShape) => void, private stream: (id: string, key: string, shape: StreamShape) => void, private stop: (id: string) => void) {}

  cue(id: StealthCueId, at: At = null, { loud = 1, rate: pitch = 1, tag }: { loud?: number; rate?: number; tag?: string } = {}) {
    for (const { key, gain, rate, range } of STEALTH_CUES[id]) this.effect(key, at, { gain: gain * loud, rate: rate * pitch, range: range ?? 40, tag });
  }

  /** `where` gives null for the player, whose own sounds have no direction. */
  play(e: StealthNews, where: (id: number) => At) {
    if (!this.once.first(e)) return;
    const own = where(e.fighter) === null, at = own ? null : { x: e.x, z: e.z };
    switch (e.kind) {
      // Nobody else is told that somebody has just vanished.
      case 'vanish': if (own) this.cue('vanish'); break;
      case 'lock': this.cue('lock', at); break;
      case 'strike': this.cue('strike', own || where(e.target) === null ? null : at); break;
      case 'stopped': this.cue(e.by === 'absorb' ? 'gulp' : 'clang', own || where(e.target) === null ? null : at); break;
      case 'miss': this.cue(e.wall ? 'wall' : 'whiff', at); break;
      case 'fade': this.cue('appear', at); break;
      // The double has the last word.
      case 'fooled': break;
    }
  }

  /** Call once per drawn frame. One heart for whatever is near, with no direction, and one hush for the driver. */
  frame(dt: number, now: StealthView, me: number, paused: boolean, where: (id: number) => At) {
    for (const c of this.dashes.step(now.cloaks)) if (!paused) this.cue('dash', where(c.fighter));
    const own = paused ? undefined : now.cloaks.find((c) => c.fighter === me && c.left > 0);
    if (own) this.stream(HUSH, 'stealth_hush', { gain: 1, at: null });
    else if (this.hushed) this.stop(HUSH);
    this.hushed = !!own;
    if (own && this.clock?.id === own.id && !own.dash && ticksBetween(this.clock.left, own.left)) this.cue('tick');
    if (!paused) this.clock = own ? { id: own.id, left: own.left } : null;
    // The tag keeps it to one beat at a time, however fast they come.
    if (this.beat.step(dt, paused ? null : now.heart)) this.cue('heart', null, { loud: HEART.far + (HEART.near - HEART.far) * this.beat.near ** 1.4, rate: .94 + .16 * this.beat.near, tag: BEAT });
  }

  silence() {
    if (this.hushed) this.stop(HUSH);
    this.hushed = false;
    this.clock = null;
    this.once.clear();
    this.dashes.clear();
    this.beat.clear();
  }
}
