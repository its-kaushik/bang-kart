import { forwardSpeed, type KartInput } from '../src/shared/kart';
import { BELLSHOT_BAY } from '../src/shared/arenas/bellshot/layout';
import type { CombatInput, Fighter, World } from '../src/shared/combat/types';
import { addFighter, createWorld, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';

export const EAST = Math.PI / 2;
export const GO: CombatInput = { ...NO_COMBAT_INPUT, throttle: true };
export const FIRE: CombatInput = { ...NO_COMBAT_INPUT, fire: true };

/** The real game on the real map, without its crates unless asked. */
export function bay(crates = false): World {
  const w = createWorld(BELLSHOT_BAY, 5);
  if (!crates) for (const p of w.pickups) p.wait = 1e9;
  return w;
}
export const put = (w: World, x: number, z: number, yaw = 0, y = 0): Fighter => addFighter(w, { name: 'k', at: { x, y, z, yaw } });
export function step(w: World, inputs: [Fighter, CombatInput][] = [], ticks = 1, look?: () => void) {
  for (let i = 0; i < ticks; i++) {
    stepWorld(w, new Map(inputs.map(([f, input]) => [f.id, input])));
    look?.();
  }
}

/** Steers through points, the way a person would. */
export function follow(w: World, f: Fighter, points: readonly (readonly [number, number])[], limit = 3600) {
  let [i, ticks] = [0, 0];
  for (; i < points.length && ticks < limit; ticks++) {
    const [x, z] = points[i];
    const k = f.kart;
    const want = Math.atan2(x - k.x, z - k.z);
    const error = Math.atan2(Math.sin(want - k.yaw), Math.cos(want - k.yaw));
    const input: KartInput = { ...GO, throttle: Math.abs(error) < 1 || forwardSpeed(k) < 8, steer: Math.max(-1, Math.min(1, -error * 3)) };
    step(w, [[f, { ...input, fire: false }]]);
    if (Math.hypot(x - k.x, z - k.z) < 3.5) i++;
  }
  return { done: i === points.length, seconds: ticks / 60 };
}
