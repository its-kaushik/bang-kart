import type { Fighter, World } from '../../shared/combat/types';
import { ITEM_IDS, WEAPONS } from '../../shared/combat/weapons';
import type { KartState } from '../../shared/kart';
import type { Cue, Cues } from '../combat/cues';
import { assetsFor, voiceByKey } from './catalog';
import type { AudioManager, At } from './manager';

/** Connects combat cues to the audio manager. Items that exist in the game load their files here, by power number. */
export class CombatAudio {
  private burning = new Map<number, string>();
  /** Added to each kart's number, so a new match never looks like a repeat of the last one. */
  series = 0;

  constructor(private audio: AudioManager, private world: World, private me: Fighter, cues: Cues, private shown: (f: Fighter) => KartState) {
    for (const asset of assetsFor(ITEM_IDS.map((id) => WEAPONS[id].power))) void audio.load(asset);
    cues.listen((cue) => this.hear(cue));
  }

  private hear(cue: Cue) {
    const at: At = cue.mine ? null : { x: cue.x, z: cue.z };
    if (cue.kind === 'voice') {
      const v = voiceByKey(cue.id);
      if (v) this.audio.voice(v, at, { owner: this.series + cue.fighter, id: cue.use });
    } else if (cue.phase === 'play') this.audio.effect(cue.id, at);
    else if (cue.phase === 'start') {
      this.burning.set(cue.fighter, cue.id);
    } else {
      this.burning.delete(cue.fighter);
      this.audio.stopLoop(`fighter${cue.fighter}`);
    }
  }

  /** Call once per drawn frame, after the camera has moved. */
  frame(cameraYaw: number, paused = false) {
    const { x, z } = this.shown(this.me);
    // Loops travel with whoever makes them.
    for (const [id, key] of this.burning) {
      const f = this.world.fighters.find((o) => o.id === id);
      if (paused || !f?.alive) this.audio.stopLoop(`fighter${id}`);
      else this.audio.loop(`fighter${id}`, key, f === this.me ? null : this.shown(f));
    }
    this.audio.frame({ x, z, yaw: cameraYaw });
  }
}
