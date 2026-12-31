import { beatsAt, greed, OnceOnly, ticksBetween, type HustleNews, type HustleView } from '../hustle/view';
import { HUSTLE_CUES, type HustleCueId } from './hustleSounds';
import type { At, EffectShape, StreamShape } from './manager';
import { whistleOf } from './trickAudio';

/** Seconds before landing at which a bomb starts to whistle. */
const WHISTLE = .48;
/** A catch is as short as a snap, but eight in a tenth of a second would still be a wall. */
const SNAP = .045;

/** Ruko Zara and Paisa Double, heard. The spoken lines are not here: they come with the `activate` event, once for each item, like every other. */
export class HustleAudio {
  private once = new OnceOnly();
  private running = new Set<string>();
  /** Seconds left in each queue, seconds into each gamble and seconds left on each bomb, at the last frame. */
  private clocks = new Map<string, number>();
  private snapped = -9;

  constructor(private effect: (key: string, at: At, shape: EffectShape) => void, private stream: (id: string, key: string, shape: StreamShape) => void, private stop: (id: string) => void, private now: () => number = () => performance.now() / 1000, private hush: (tag: string) => void = () => undefined) {}

  cue(id: HustleCueId, at: At = null, { loud = 1, rate: pitch = 1, tag }: { loud?: number; rate?: number; tag?: string } = {}) {
    for (const { key, gain, rate, range } of HUSTLE_CUES[id]) this.effect(key, at, { gain: gain * loud, rate: rate * pitch, range: range ?? 45, tag });
  }

  /** `where` gives null for the player, whose own sounds have no direction. */
  play(e: HustleNews, where: (id: number) => At) {
    if (!this.once.first(e)) return;
    const at = where(e.fighter);
    switch (e.kind) {
      case 'freeze': this.cue('freeze', at); break;
      case 'catch': {
        const time = this.now();
        // A bomb close enough to be caught is whistling already. Rockets and Control Uday go quiet by themselves, with their flight.
        this.hush(whistleOf(e.shot));
        // Each one goes a step higher, so that the ear can count them.
        if (time - this.snapped >= SNAP) this.cue('catch', at, { rate: 2 ** ((e.count - 1) / 8), loud: .85 });
        this.snapped = time;
        if (e.count >= 8) this.cue('full', at);
        break;
      }
      case 'loose': this.cue('loose', at, { rate: .96 + Math.random() * .1 }); break;
      case 'volley': this.cue('volley', at, { loud: .6 + .05 * e.shots.length, rate: 1.16 - .025 * e.shots.length }); break;
      case 'thaw': case 'invest': case 'double': case 'bank': case 'next': this.cue(e.kind, at); break;
      case 'result': this.cue(e.outcome, at); break;
    }
  }

  /** Call once per drawn frame. Loops follow the state itself, so they are right after a late join or a correction, and end with it. */
  frame({ queues, stakes, landings }: HustleView, paused: boolean, where: (id: number) => At) {
    if (!this.running.size && !this.clocks.size && !queues.length && !stakes.length && !landings.length) return;
    const wanted = new Set<string>(), clocks = new Set<string>();
    if (!paused) {
      for (const q of queues) {
        const key = `ruko${q.id}`, was = this.clocks.get(key), at = where(q.fighter);
        wanted.add(key); clocks.add(key);
        this.stream(key, 'ruko_hum', { gain: .7 + .04 * q.shots.length, rate: 1 + .03 * q.shots.length, at });
        if (was !== undefined && ticksBetween(was, q.left)) this.cue('tick', at, { rate: 1.45 - .45 * q.left });
        this.clocks.set(key, q.left);
      }
      for (const s of stakes) {
        if (s.stage !== 'risk') continue;
        const key = `paisa${s.id}`, was = this.clocks.get(key), at = where(s.fighter), g = greed(s);
        wanted.add(key); clocks.add(key);
        this.stream(key, 'cash_greed', { gain: .3 + .9 * g, rate: .75 + 1.15 * g * g, at });
        if (was !== undefined && Math.floor(beatsAt(s.held)) > Math.floor(beatsAt(was))) this.cue('beat', at, { loud: .5 + .5 * g, rate: 1 + .35 * g });
        this.clocks.set(key, s.held);
      }
      let n = 0;
      for (const l of landings) {
        const key = `bomb${l.id}`, was = this.clocks.get(key);
        clocks.add(key);
        // Every other one, or they would run into each other.
        if (was !== undefined && was > WHISTLE && l.left <= WHISTLE && l.left > .2 && n++ % 2 === 0) this.cue('whistle', { x: l.x, z: l.z }, { tag: whistleOf(l.id) });
        this.clocks.set(key, l.left);
      }
    }
    for (const id of this.running) if (!wanted.has(id)) this.stop(id);
    this.running = wanted;
    // Kept through a pause, so that nothing is skipped or heard twice after it.
    if (!paused) for (const key of this.clocks.keys()) if (!clocks.has(key)) this.clocks.delete(key);
  }

  silence() {
    for (const id of this.running) this.stop(id);
    this.running.clear();
    this.clocks.clear();
    this.once.clear();
    this.snapped = -9;
  }
}
