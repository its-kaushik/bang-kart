import { aims, LAST, OnceOnly, type BrawlNews, type BrawlView } from '../brawl/view';
import type { At, EffectShape, StreamShape } from './manager';
import { BRAWL_CUES, type BrawlCueId } from './brawlSounds';

const vary = (by: number) => 1 + (Math.random() * 2 - 1) * by;
/** Seconds a hit has to wait after the last one, so that a machine gun is a gargle and not a wall. */
const GULP = 0.07;

/** Delhi Traffic Police and Maaro Mujhe Maaro, heard. The spoken lines are not here: they come with the `activate` event, like every other. */
export class BrawlAudio {
  private once = new OnceOnly();
  private running = new Set<string>();
  /** For each bank: aiming, and in its last half second, at the last frame. */
  private banks = new Map<number, { aim: boolean; last: boolean }>();
  private full = new Set<number>();
  private gulped = new Map<number, number>();

  constructor(private effect: (key: string, at: At, shape: EffectShape) => void, private stream: (id: string, key: string, shape: StreamShape) => void, private stop: (id: string) => void, private now: () => number = () => performance.now() / 1000) {}

  cue(id: BrawlCueId, at: At = null, { loud = 1, rate: pitch = 1 }: { loud?: number; rate?: number } = {}) {
    for (const { key, gain, rate, range } of BRAWL_CUES[id]) this.effect(key, at, { gain: gain * loud, rate: rate * pitch, range: range ?? 45 });
  }

  /** `where` gives null for the player, whose own sounds have no direction. */
  play(e: BrawlNews, where: (id: number) => At) {
    if (!this.once.first(e)) return;
    switch (e.kind) {
      case 'shoot': this.cue('shoot', where(e.fighter), { rate: vary(0.04) }); break;
      // At either end of the cable it is right here.
      case 'latch': this.cue('latch', where(e.owner) && where(e.target)); break;
      case 'miss': this.cue(e.refused ? 'refused' : 'miss', { x: e.x, z: e.z }); break;
      case 'letgo': this.cue('letgo', where(e.owner) && where(e.target)); break;
      case 'snap': this.cue('snap', where(e.owner) && where(e.target)); break;
      case 'fling': this.cue(where(e.target) ? 'fling' : 'flung', where(e.owner) && where(e.target)); break;
      case 'crash': this.cue('crash', where(e.thrown) && where(e.target) && { x: e.x, z: e.z }, { rate: vary(0.05) }); break;
      case 'brace': this.cue('brace', where(e.fighter)); break;
      case 'soak': {
        const at = where(e.fighter), time = this.now();
        if (e.charge >= 1 && !this.full.has(e.id)) { this.full.add(e.id); this.cue('full', at); }
        if (time - (this.gulped.get(e.id) ?? -9) < GULP) break;
        this.gulped.set(e.id, time);
        // Each one goes down a little higher than the last, as a jug does when it fills.
        this.cue('soak', at, { rate: 0.8 + 0.75 * e.charge, loud: 0.6 + 0.4 * Math.min(1, e.amount / 30) });
        break;
      }
      case 'burst': this.cue('burst', where(e.fighter), { rate: 1.18 - 0.28 * e.charge, loud: 0.65 + 0.35 * e.charge }); break;
      case 'blast': this.cue('blast', where(e.fighter), { rate: 1.2 - 0.3 * e.charge, loud: 0.65 + 0.35 * e.charge }); break;
      case 'fizzle': this.cue('fizzle', where(e.fighter)); break;
    }
  }

  /** Call once per drawn frame. Loops follow the state itself, so they are right after a late join or a correction, and end with it. */
  frame({ hooks, tows, sponges }: BrawlView, me: number, paused: boolean, where: (id: number) => At) {
    const wanted = new Set<string>(), run = (id: string, key: string, shape: StreamShape) => { wanted.add(id); this.stream(id, key, shape); };
    if (!paused) {
      for (const h of hooks) run(`hook${h.id}`, 'tow_fly', { gain: 1, rate: 1, at: { x: h.x, z: h.z } });
      for (const t of tows) run(`chain${t.id}`, 'tow_chain', { gain: 0.18 + 0.95 * t.tension, rate: 0.72 + 0.75 * t.tension, at: t.owner === me || t.target === me ? null : where(t.target) });
      for (const s of sponges) {
        run(`bank${s.id}`, 'bank_hum', { gain: (0.25 + 0.75 * s.charge) * (aims(s) ? 1.3 : 1), rate: 0.8 + 0.9 * s.charge + (aims(s) ? 0.35 : 0), at: where(s.fighter) });
        const was = this.banks.get(s.id), aim = aims(s), last = s.left <= LAST;
        // Someone who joins in the middle hears what comes next, not what has been.
        if (was && aim && !was.aim && !last) this.cue('lock', where(s.fighter));
        if (was && last && !was.last) this.cue('last', where(s.fighter), { loud: 0.5 + 0.5 * s.charge });
        this.banks.set(s.id, { aim, last });
      }
    }
    for (const id of this.running) if (!wanted.has(id)) this.stop(id);
    this.running = wanted;
    for (const id of this.banks.keys()) if (!sponges.some((s) => s.id === id)) { this.banks.delete(id); this.full.delete(id); this.gulped.delete(id); }
  }

  silence() {
    for (const id of this.running) this.stop(id);
    this.running.clear();
    this.banks.clear();
    this.full.clear();
    this.gulped.clear();
    this.once.clear();
  }
}
