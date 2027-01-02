import { DiveWatch, OnceOnly, roleOf, stageOf, ticksBetween, type UthaNews, type UthaView } from '../utha/view';
import type { At, EffectShape, StreamShape } from './manager';
import { UTHA_CUES, type UthaCueId } from './uthaSounds';

/** Seconds between two notes that say the slam is ready. The mark can flicker over broken ground. */
const AGAIN = .7;

/** Utha Le Re Baba, heard. The spoken line is not here: it comes with the `activate` event, once for each item, like every other. */
export class UthaAudio {
  private once = new OnceOnly();
  private dives = new DiveWatch();
  private running = new Set<string>();
  private clocks = new Map<number, number>();
  private ready = false;
  private told = -9;

  constructor(private effect: (key: string, at: At, shape: EffectShape) => void, private stream: (id: string, key: string, shape: StreamShape) => void, private stop: (id: string) => void, private now: () => number = () => performance.now() / 1000, private hush: (tag: string) => void = () => undefined) {}

  cue(id: UthaCueId, at: At = null, tag?: string) {
    for (const { key, gain, rate, range } of UTHA_CUES[id]) this.effect(key, at, { gain, rate, range: range ?? 40, tag });
  }

  /** `where` gives null for the player, whose own sounds have no direction. */
  play(e: UthaNews, where: (id: number) => At) {
    if (!this.once.first(e)) return;
    const at = where(e.fighter), own = at === null, tag = `utha dive ${e.use}`;
    // Whatever ends a dive ends its sounds, so that the rush is over before the landing.
    if (e.kind === 'slam' || e.kind === 'cancel' || e.kind === 'abort') this.hush(tag);
    switch (e.kind) {
      case 'refuse': if (own) this.cue('refuse'); break;
      case 'lock': this.cue('lock', own ? null : { x: e.x, z: e.z }, tag); break;
      case 'abort': if (own) this.cue('refuse'); break;
      case 'slam': this.cue('slam', own ? null : { x: e.x, z: e.z }); break;
      // Everyone it held hears it as their own: it is their weight that comes back.
      case 'cancel': this.cue('cancel', own || e.riders.some((id) => where(id) === null) ? null : { x: e.x, z: e.z }); break;
      case 'lift': case 'fade': this.cue(e.kind, at); break;
    }
  }

  /** Call once per drawn frame. Loops follow the state itself, so they are right after a late join or a correction, and end with it. `high` is how far up the player is. */
  frame({ lifts }: UthaView, me: number, paused: boolean, where: (id: number) => At, high = 0) {
    if (!this.running.size && !this.clocks.size && !lifts.length) return;
    for (const v of this.dives.step(lifts)) if (!paused) { const tag = `utha dive ${v.id}`; this.hush(tag); this.cue('dive', where(v.fighter), tag); }
    const wanted = new Set<string>();
    let ready = false;
    if (!paused) for (const v of lifts) {
      const role = roleOf(v, me), stage = stageOf(v), key = `utha${v.id}`, was = this.clocks.get(v.id);
      // One hum for the whole group. Those outside it hear it from the caster.
      if (v.left > 0) {
        wanted.add(`${key}.float`);
        this.stream(`${key}.float`, 'utha_float', { gain: role ? 1 : .6, at: role ? null : where(v.fighter) });
      }
      if (role) {
        const air = stage === 'dive' && role === 'caster' ? 1.5 : v.left > 0 ? .2 + .6 * Math.min(1, high / 6) : 0;
        if (air) { wanted.add(`${key}.wind`); this.stream(`${key}.wind`, 'utha_wind', { gain: air, rate: stage === 'dive' && role === 'caster' ? 1.6 : .85 + .25 * Math.min(1, high / 6), at: null }); }
        if (stage === 'float' && was !== undefined && ticksBetween(was, v.left)) this.cue('tick');
      }
      if (role === 'caster' && stage === 'float') ready = v.mark?.aim === 'ready';
      this.clocks.set(v.id, v.left);
    }
    for (const id of this.running) if (!wanted.has(id)) this.stop(id);
    this.running = wanted;
    // Kept through a pause, so that nothing is heard twice after it.
    if (paused) return;
    if (ready && !this.ready && this.now() - this.told > AGAIN) { this.cue('target'); this.told = this.now(); }
    this.ready = ready;
    for (const id of this.clocks.keys()) if (!lifts.some((v) => v.id === id)) this.clocks.delete(id);
  }

  silence() {
    for (const id of this.running) this.stop(id);
    this.running.clear();
    this.clocks.clear();
    this.once.clear();
    this.dives.clear();
    this.ready = false;
    this.told = -9;
  }
}
