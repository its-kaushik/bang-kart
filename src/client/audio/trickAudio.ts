import { fromLane, jetAt, OnceOnly, type AimNow, type StrikeView, type TrickNews, type TrickView } from '../tricks/view';
import type { At, EffectShape, StreamShape } from './manager';
import { TRICK_CUES, type TrickCueId } from './trickSounds';

const vary = (by: number) => 1 + (Math.random() * 2 - 1) * by;
/** Seconds into the jet's sound at which it is overhead. */
const OVERHEAD = 1.9;
/** Seconds before landing at which a bomb starts to whistle. */
const WHISTLE = 0.48;
/** The whistle of one bomb, so that it can end with the bomb's fall. */
export const whistleOf = (bomb: number) => `whistle${bomb}`;

/** Control Uday and the Airstrike, heard. The spoken lines are not here: they come with the `activate` event, like every other. */
export class TrickAudio {
  private once = new OnceOnly();
  private spirals = new Set<number>();
  private sirens = new Set<number>();
  /** Jets that can be heard, and how far into its run each one is. They fly on for a while after the last blast. */
  private flown = new Map<number, Pick<StrikeView, 'lane' | 'first' | 'last' | 'age'>>();
  /** Seconds left on each bomb at the last frame, by strike and number. */
  private falls = new Map<string, number>();
  private daze: { id: number; left: number } | null = null;
  private aiming: number | null = null;

  constructor(private effect: (key: string, at: At, shape: EffectShape) => void, private stream: (id: string, key: string, shape: StreamShape) => void, private stop: (id: string) => void, private pan: (tag: string, at: { x: number; z: number }) => void = () => undefined) {}

  cue(id: TrickCueId, at: At = null, { loud = 1, rate: pitch = 1, tag }: { loud?: number; rate?: number; tag?: string } = {}) {
    for (const { key, gain, rate, range } of TRICK_CUES[id]) this.effect(key, at, { gain: gain * loud, rate: rate * pitch, range: range ?? 45, tag });
  }

  /** `where` gives null for the player, whose own sounds have no direction. */
  play(e: TrickNews, where: (id: number) => At) {
    if (!this.once.first(e)) return;
    const here = 'x' in e ? { x: e.x, z: e.z } : null;
    switch (e.kind) {
      case 'shoot': this.cue('shoot', where(e.fighter), { rate: vary(0.04) }); break;
      case 'daze': this.cue('daze', where(e.target) && here); if (!where(e.target)) this.cue('squeal'); break;
      case 'fizzle': this.cue(e.refused ? 'blocked' : 'fizzle', here); break;
      // Only the victim is ever told of one.
      case 'pop': this.cue('pop'); break;
      case 'turn': this.cue('turn', where(e.by) && here); break;
      case 'call': if (!where(e.caller)) this.cue('call'); break;
      // Never two alike in a row.
      case 'boom': this.cue('boom', here, { rate: vary(0.12) }); break;
    }
  }

  /** Call once per drawn frame. Follows the state itself, so it is right after a late join or a correction. */
  frame({ shots, dazes, strikes, threat }: TrickView, me: number, paused: boolean, dt = 0) {
    const flying = new Set<number>();
    for (const s of paused ? [] : shots) {
      flying.add(s.id);
      this.stream(`uday${s.id}`, 'uday_spiral', { gain: 1, rate: 1, at: { x: s.x, z: s.z } });
    }
    for (const id of this.spirals) if (!flying.has(id)) this.stop(`uday${id}`);
    this.spirals = flying;

    const mine = dazes.find((d) => d.fighter === me);
    // Not when it is cut short by a knockout: there is plenty to hear then.
    if (!mine && this.daze && this.daze.left < 0.1 && !paused) this.cue('clear');
    this.daze = mine ? { id: mine.id, left: mine.left } : null;

    const wailing = new Set<number>();
    for (const s of paused ? [] : strikes) {
      const at = { x: s.lane.x, z: s.lane.z };
      // Stops as the first one lands. In the lane it comes from everywhere.
      if (s.age < s.first && wailing.size < 2) {
        wailing.add(s.id);
        this.stream(`siren${s.id}`, 'strike_siren', { gain: threat?.strike === s.id ? 1.15 : 0.7, rate: 1, at: threat?.strike === s.id ? null : at });
      }
      const middle = (s.first + s.last) / 2, begin = middle - OVERHEAD;
      if (s.age >= begin && s.age < begin + 0.5 && !this.flown.has(s.id)) this.cue('jet', at, { tag: `jet${s.id}` });
      if (s.age >= begin) this.flown.set(s.id, s);
      for (const m of s.marks) {
        const key = `${s.id} ${m.n}`, from = this.falls.get(key);
        this.falls.set(key, m.left);
        // Every other one, or they would run into each other.
        if (from !== undefined && from > WHISTLE && m.left <= WHISTLE && m.left > 0.2 && (m.n % 2 === 0 || m.turned)) this.cue('whistle', { x: m.x, z: m.z }, { rate: vary(0.05), tag: whistleOf(s.id + 1 + m.n) });
      }
    }
    for (const id of this.sirens) if (!wailing.has(id)) this.stop(`siren${id}`);
    this.sirens = wailing;
    for (const [id, s] of this.flown) {
      const now = strikes.some((o) => o.id === id) || paused ? s : { ...s, age: s.age + dt };
      if (now.age > s.last + 3) this.flown.delete(id);
      else {
        this.flown.set(id, now);
        this.pan(`jet${id}`, fromLane(s.lane, jetAt(now), 0));
      }
    }
    for (const key of this.falls.keys()) if (!strikes.some((s) => key.startsWith(`${s.id} `) && s.marks.some((m) => key === `${s.id} ${m.n}`))) this.falls.delete(key);
  }

  /** Opening, closing and running out of time. Call once per drawn frame. */
  aim(now: AimNow | null) {
    const was = this.aiming;
    this.aiming = now?.left ?? null;
    if (now && was === null) this.cue('open');
    else if (!now && was !== null) this.cue('close');
    else if (now && was !== null && now.left < 3 && Math.ceil(now.left * 2) < Math.ceil(was * 2)) this.cue('hurry', null, { rate: now.left < 1 ? 1.25 : 1 });
  }

  silence() {
    for (const id of this.spirals) this.stop(`uday${id}`);
    for (const id of this.sirens) this.stop(`siren${id}`);
    this.spirals.clear();
    this.sirens.clear();
    this.flown.clear();
    this.falls.clear();
    this.daze = this.aiming = null;
    this.once.clear();
  }
}
