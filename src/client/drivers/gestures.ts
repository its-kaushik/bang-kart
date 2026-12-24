import type { Object3D } from 'three';
import type { DriverId } from './index';

/** `w` runs from 0 to 1. Every move starts and ends at rest. */
type Move = (w: number, face: Object3D, part: Object3D) => void;

const swell = (w: number) => Math.sin(w * Math.PI) ** 2;
/** Swings that die away, like something on a spring. */
const settle = (w: number, swings: number) => Math.sin(w * Math.PI * 2 * swings) * (1 - w) ** 1.5;
/** Quick shut and open around the moment `at`. */
const blink = (w: number, at: number, width: number) => Math.max(0, 1 - ((w - at) / width) ** 4);
const nod = (w: number) => 0.09 * settle(w, 2);

const MOVES: Record<Exclude<DriverId, 'rookie'>, { seconds: number; move: Move }> = {
  'cyber-ninja': { seconds: 0.9, move: (w, _, visor) => { visor.visible = !(w > 0.15 && w < 0.28) && !(w > 0.42 && w < 0.72); } },
  astronaut: { seconds: 1.5, move: (w, face, antenna) => { face.rotation.z = 0.04 * swell(w); antenna.rotation.z = 0.2 * settle(w, 3); } },
  'skull-rider': { seconds: 1.6, move: (w, face) => { face.rotation.z = -0.15 * swell(w); } },
  raccoon: { seconds: 0.8, move: (w, _, ear) => { ear.rotation.z = -0.2 * Math.abs(settle(w, 1.5)); } },
  frog: { seconds: 1.3, move: (w, _, lids) => { const shut = swell(w); lids.position.y -= 0.07 * shut; lids.position.z += 0.02 * shut; } },
  shark: { seconds: 1.4, move: (w, face) => { face.rotation.x = -0.08 * swell(w); face.rotation.y = 0.05 * settle(w, 2); } },
  capybara: { seconds: 1.6, move: (w, face, fruit) => { face.rotation.x = 0.06 * swell(w); fruit.rotation.z = 0.17 * settle(w, 3); } },
  'monitor-head': { seconds: 0.9, move: (w, _, eyes) => { eyes.scale.y = 1 - 0.85 * Math.max(blink(w, 0.2, 0.12), blink(w, 0.62, 0.12)); } },
  goldfish: { seconds: 1.4, move: (w, _, tail) => { tail.rotation.y = 0.3 * settle(w, 3); } },
  banana: { seconds: 1.5, move: (w, face, shades) => { face.rotation.z = 0.05 * swell(w); shades.rotation.z = 0.11 * swell(w); } },
  alien: { seconds: 1.5, move: (w, _, feelers) => { feelers.rotation.x = 0.14 * settle(w, 3); } },
};

/** Seconds into each idle loop at which the gesture plays. The first follows soon after picking a driver. */
const STARTS = [0.35, 5];

const progress = (t: number, seconds: number) => {
  for (const from of STARTS) if (t > from && t < from + seconds) return (t - from) / seconds;
  return 0;
};

/** Moves a resting driver `t` seconds into the idle loop. */
export function gesture(id: Exclude<DriverId, 'rookie'>, t: number, face: Object3D, part: Object3D) {
  const { seconds, move } = MOVES[id];
  const w = progress(t, seconds);
  if (w) move(w, face, part);
}

/** Extra head pitch for the built-in Rookie. */
export const rookieNod = (t: number) => nod(progress(t, 1.1));
