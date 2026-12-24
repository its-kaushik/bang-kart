import type { WeaponId } from '../../shared/combat/config';
import { fighterById } from '../../shared/combat/damage';
import type { CombatEvent, World } from '../../shared/combat/types';
import { WEAPONS } from '../../shared/combat/weapons';
import { voiceForPower } from '../audio/catalog';

/** A moment that should be heard. Ids are the keys in the cue pack. */
export interface Cue {
  kind: 'voice' | 'effect' | 'loop';
  id: string;
  /** Loops start and stop. Everything else plays once. */
  phase: 'play' | 'start' | 'stop';
  /** Who made the sound, which of their pickups it came from, and whether they are the local player. */
  fighter: number;
  use: number;
  mine: boolean;
  x: number;
  z: number;
}

/** Effect for each use of an item. Voices need no entry: they are found by the item's power number. */
const USE_EFFECT: Partial<Record<WeaponId, string>> = { bat: 'swing', horn: 'horn' };
/** Ticks before the same kart can sound its ignition again. */
const IGNITE_GAP = 36;

/** Turns combat events into cues, each exactly once. Plays nothing itself. */
export class Cues {
  private listeners = new Set<(cue: Cue) => void>();
  /** Fighters whose flame loop is running, so every start gets exactly one stop. */
  private flames = new Set<number>();
  private ignited = new Map<number, number>();

  constructor(private world: World, public me: number) {}

  listen(fn: (cue: Cue) => void) {
    this.listeners.add(fn);
  }

  /** Call once after each tick. */
  tick() {
    for (const e of this.world.events) this.hear(e);
  }

  /** Ends every loop at once, for pausing, resetting and leaving the page. */
  silence() {
    for (const id of [...this.flames]) this.flame(id, false);
  }

  /** A new match counts its ticks and pickups from the start again. */
  reset() {
    this.silence();
    this.ignited.clear();
  }

  private send(kind: Cue['kind'], id: string, fighter: number, phase: Cue['phase'] = 'play', mine = fighter === this.me) {
    const f = fighterById(this.world, fighter);
    // A departure can remove the fighter before its final flameStop arrives.
    // Stopping only needs the owner ID, never the old position.
    if (!f && phase !== 'stop') return;
    for (const fn of this.listeners) fn({ kind, id, phase, fighter, use: f?.uses ?? 0, mine, x: f?.kart.x ?? 0, z: f?.kart.z ?? 0 });
  }

  private flame(fighter: number, on: boolean) {
    if (on === this.flames.has(fighter)) return;
    if (on) this.flames.add(fighter);
    else this.flames.delete(fighter);
    this.send('loop', 'flame', fighter, on ? 'start' : 'stop');
  }

  private hear(e: CombatEvent) {
    switch (e.type) {
      case 'activate': {
        const v = voiceForPower(WEAPONS[e.weapon].power);
        if (v) this.send('voice', v.key, e.fighter);
        break;
      }
      case 'fire': {
        const effect = USE_EFFECT[e.weapon];
        if (effect) this.send('effect', effect, e.fighter);
        break;
      }
      case 'batHit': this.send('effect', 'hit', e.fighter); break;
      case 'ignite': {
        const last = this.ignited.get(e.target) ?? -Infinity;
        if (this.world.tick - last < IGNITE_GAP) break;
        this.ignited.set(e.target, this.world.tick);
        this.send('effect', 'ignite', e.target);
        break;
      }
      case 'flameStart': this.flame(e.fighter, true); break;
      case 'flameStop': this.flame(e.fighter, false); break;
    }
  }
}
