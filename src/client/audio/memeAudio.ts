import { beatBetween } from '../meme/panic';
import { GOLD, Once, type MemeNews, type MemeView } from '../meme/view';
import type { At, EffectShape, StreamShape } from './manager';
import { MEME_CUES, type MemeCueId } from './memeSounds';

const vary = (by: number) => 1 + (Math.random() * 2 - 1) * by;
/** How a rival's parcel ticks, next to your own. */
const THEIRS = 0.6;

/** The chappal and the parcel, heard. The spoken lines are not here: they come with the `activate` event, like every other. */
export class MemeAudio {
  private once = new Once();
  private spins = new Set<number>();
  private fumbled = new Set<number>();
  /** Seconds left on each parcel at the last frame. */
  private left = new Map<number, number>();

  constructor(private effect: (key: string, at: At, shape: EffectShape) => void, private stream: (id: string, key: string, shape: StreamShape) => void, private stop: (id: string) => void) {}

  cue(id: MemeCueId, at: At = null, { loud = 1, rate: pitch = 1, tag }: { loud?: number; rate?: number; tag?: string } = {}) {
    for (const { key, gain, rate, range } of MEME_CUES[id]) this.effect(key, at, { gain: gain * loud, rate: rate * pitch, range: range ?? 45, tag });
  }

  /** `where` gives null for the player, whose own sounds have no direction. */
  play(e: MemeNews, where: (id: number) => At) {
    if (!this.once.first(e)) return;
    switch (e.kind) {
      case 'throw': this.cue(e.level >= GOLD ? 'throwGold' : 'throw', where(e.fighter), { rate: vary(0.04) * (1 + 0.04 * Math.min(e.level, GOLD - 1)) }); break;
      case 'slap': this.cue(e.level >= 4 ? 'slapBig' : 'slap', where(e.target) && { x: e.x, z: e.z }, { rate: vary(0.06), loud: 0.85 + 0.05 * e.level }); break;
      case 'catch':
        // Each catch sounds a step higher than the last.
        this.cue('catch', where(e.fighter), { rate: 1 + 0.07 * (e.level - 1) });
        if (e.level >= GOLD) this.cue('gold', where(e.fighter));
        break;
      case 'miss': this.cue('miss', where(e.fighter)); break;
      case 'lost': if (!e.spent) this.cue('lost', { x: e.x, z: e.z }); break;
      case 'batted': this.cue('batted', where(e.by)); break;
      case 'launch': this.cue('launch', where(e.fighter)); break;
      case 'stick': this.cue('stick', where(e.target)); break;
      case 'whiff': this.cue('whiff', { x: e.x, z: e.z }); break;
      case 'pass': this.cue('pass', where(e.to) && where(e.from), { rate: vary(0.03) }); break;
      case 'drop': this.cue('drop', { x: e.x, z: e.z }); break;
      case 'blast': this.cue('blast', { x: e.x, z: e.z }); break;
    }
  }

  /** Call once per drawn frame. Loops and ticks follow the state itself, so they are right after a late join or a correction. */
  frame({ chappals, parcels }: MemeView, me: number, paused: boolean, where: (id: number) => At) {
    const flying = new Set<number>();
    for (const c of paused ? [] : chappals) {
      flying.add(c.id);
      this.stream(`chappal${c.id}`, 'chappal_spin', { gain: (c.leg === 'back' ? 1.25 : 1) * (0.8 + 0.08 * c.level), rate: (c.leg === 'out' ? 1 : c.leg === 'back' ? 1.16 : 1.4) * (c.level >= GOLD ? 0.82 : 1 + 0.03 * c.level), at: { x: c.x, z: c.z } });
      if (c.fumbled && c.thrower === me && !this.fumbled.has(c.id)) { this.fumbled.add(c.id); this.cue('fumble'); }
    }
    for (const id of this.spins) if (!flying.has(id)) this.stop(`chappal${id}`);
    this.spins = flying;
    for (const id of this.fumbled) if (!chappals.some((c) => c.id === id)) this.fumbled.delete(id);

    for (const p of parcels) {
      const from = this.left.get(p.id);
      this.left.set(p.id, p.left);
      // Someone who joins in the middle hears the next tick, not the ones before it.
      if (from === undefined || paused) continue;
      const at = p.carrier === null ? { x: p.x, z: p.z } : where(p.carrier), loud = at ? THEIRS : 1;
      if (from > 1 && p.left <= 1 && p.left > 0) this.cue('final', at, { loud });
      const beat = beatBetween(from, p.left);
      if (beat !== null) this.cue(beat > 3 ? 'tick' : 'tickFast', at, { loud, rate: beat > 5 ? 0.92 : beat > 3 ? 1 : 1.05 + 0.06 * (3 - beat) });
    }
    for (const id of this.left.keys()) if (!parcels.some((p) => p.id === id)) this.left.delete(id);
  }

  silence() {
    for (const id of this.spins) this.stop(`chappal${id}`);
    this.spins.clear();
    this.fumbled.clear();
    this.left.clear();
    this.once.clear();
  }
}
