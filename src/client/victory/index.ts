import type { Graphics } from '../cel';
import type { KartView } from '../kartView';
import { clamp } from '../../shared/math';
import { accidentalLaunch } from './acts/accidentalLaunch';
import { dealWithIt } from './acts/dealWithIt';
import { gigachad } from './acts/gigachad';
import { graveDancing } from './acts/graveDancing';
import { moneyRain } from './acts/moneyRain';
import { trophyFlex } from './acts/trophyFlex';
import type { Act } from './acts/shared';
import { BEATS } from './beats';
import { Stage } from './stage';

/** Victory animations are visual only. Nothing here reads or changes the simulation, or decides when a match ends. */
const entry = <Id extends keyof typeof BEATS>(id: Id, name: string, act: Act) =>
  ({ id, name, act, seconds: BEATS[id].length, hero: BEATS[id].hero, sound: `audio/victory/${id}.wav` }) as const;

/** In menu order. `hero` is the second that sums the act up, for a still picture. `sound` is one track for the whole act. */
export const VICTORIES = [
  entry('trophy-flex', 'Trophy Flex', trophyFlex),
  entry('deal-with-it', 'Deal With It', dealWithIt),
  entry('money-rain', 'Money Rain', moneyRain),
  entry('gigachad', 'Gigachad', gigachad),
  entry('grave-dancing', 'Grave Dancing', graveDancing),
  entry('accidental-launch', 'Accidental Launch', accidentalLaunch),
] as const;
export type VictoryId = typeof VICTORIES[number]['id'];
export const NO_VICTORY = { id: 'none', name: 'None' } as const;

export interface VictoryOptions {
  /** Direction of the viewer in the kart's space, in radians from its nose toward +X. The driver plays to it. */
  view?: number;
  /** Reduced motion: shows the hero pose and holds it still. */
  still?: boolean;
}

export type Victory = NonNullable<ReturnType<typeof playVictory>>;

/**
 * Starts an act on a parked kart. Null for None and unknown IDs, which leave the kart untouched.
 * Each frame, call `kart.update` (and `glance`) first, then `update` here. Release before changing the kart's look.
 */
export function playVictory(id: string, kart: KartView, graphics: Graphics, { view = .6, still = false }: VictoryOptions = {}) {
  const found = VICTORIES.find(v => v.id === id);
  if (!found) return null;
  const stage = new Stage(kart, graphics, view);
  const draw = found.act(stage);
  const { driverId, bodyId } = kart;
  let time = 0, running = true;
  const show = () => draw(still ? found.hero : time);
  show();
  const release = () => {
    running = false;
    stage.release();
  };
  return {
    id: found.id, seconds: found.seconds, hero: found.hero,
    /** Everything the act added, apart from its light on the kart's own meshes. */
    root: stage.root,
    get time() { return time; },
    get running() { return running; },
    /** Moves on by `dt` seconds. At the end it puts the kart back by itself and returns false. */
    update(dt: number) {
      if (!running) return false;
      time += dt;
      // The parts it was animating are gone, so there is nothing left to finish.
      if (time >= found.seconds || kart.driverId !== driverId || kart.bodyId !== bodyId) {
        release();
        return false;
      }
      show();
      return true;
    },
    /** Jumps to any moment and draws it, for previews and pictures. */
    seek(t: number) {
      if (!running) return;
      time = clamp(t, 0, found.seconds);
      show();
    },
    /** Ends early and puts the kart back. Safe to call twice. */
    release,
  };
}
