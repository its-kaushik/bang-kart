import { BELIEVED, OnceOnly, type DecoyNews } from '../decoys/view';
import type { At, EffectShape } from './manager';
import { DECOY_CUES, type DecoyCueId } from './decoySounds';

/** What a mock knockout and a mock shot have to sound like, from whoever has the real ones. */
export interface RealSounds {
  /** All that the player hears when they knock that driver out. */
  knockout(fighter: number, key: number, at: { x: number; z: number }): void;
  /** Cuts the knockout short, before the confetti. */
  hush(key: number): void;
  shoot(weapon: 'rocket' | 'grenade', at: { x: number; z: number }): void;
  burst(weapon: 'rocket' | 'grenade', at: { x: number; z: number }): void;
  pickup(at: { x: number; z: number }): void;
  hurt(amount: number): void;
}

/** Teen Guna Lagaan, heard. The spoken line is not here: it comes with the `activate` event, once for each item. */
export class DecoyAudio {
  private once = new OnceOnly();
  private fooled: { key: number; left: number; x: number; z: number }[] = [];
  private popped: { key: number; x: number; z: number }[] = [];
  constructor(private effect: (key: string, at: At, shape: EffectShape) => void, private real: RealSounds) {}

  cue(id: DecoyCueId, at: At = null) { for (const { key, gain, rate, range } of DECOY_CUES[id]) this.effect(key, at, { gain, rate, range: range ?? 40 }); }

  play(e: DecoyNews, me: number) {
    if (!this.once.first(e)) return;
    const own = e.fighter === me;
    switch (e.kind) {
      // From the middle of all four, for the driver too: they see it from outside.
      case 'split': this.cue('split', own ? null : e); break;
      case 'late': this.cue('vanish', e); break;
      case 'swap': if (own) this.cue('swap'); break;
      case 'refused': if (own) this.cue('no'); break;
      case 'hurt': if (e.by === me) this.real.hurt(e.amount); break;
      case 'mock': if (e.by === me) { this.fooled.push({ key: e.key, left: BELIEVED, x: e.x, z: e.z }); this.real.knockout(e.fighter, e.key, e); } break;
      case 'pop': if (e.by === me) this.popped.push(e); else this.cue('pop', e); break;
      case 'end': this.cue('vanish', own ? null : e); break;
      case 'found': this.real.pickup(e); break;
      case 'shoot': this.real.shoot(e.weapon, e); break;
      case 'dud': if (e.seen) this.cue('dud', e); else this.real.burst(e.weapon, e); break;
      case 'reeled': break;
    }
  }
  /** A real knockout by the player ends all doubt about the mock ones. */
  realKo() { for (const f of this.fooled) f.left = 0; }

  /** Once per drawn frame. */
  frame(dt: number, paused: boolean) {
    if (paused) return;
    for (const p of this.popped.splice(0)) if (!this.fooled.some((f) => f.key === p.key)) this.cue('pop', p);
    let laugh = false;
    for (const f of this.fooled) if ((f.left -= dt) <= 0) { this.real.hush(f.key); this.cue('pop', f); laugh = true; }
    if (!laugh) return;
    this.cue('scam');
    this.fooled = this.fooled.filter((f) => f.left > 0);
  }
  silence() { this.once.clear(); this.fooled.length = this.popped.length = 0; }
}
