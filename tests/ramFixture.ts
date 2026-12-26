/**
 * TEST FIXTURE. A canned ram and a canned overboost, played back like a film strip, for previews and tests only. It
 * simulates nothing: no contact, no fuel rule and no heat rule. The game never imports it.
 */
import type { HeatView } from '../src/client/heat/view';
import type { RamView } from '../src/client/ram/view';

export interface Pose { x: number; y: number; z: number; yaw: number; vx: number; vz: number; air: number }
export type RamKind = 'bump' | 'side' | 'rear' | 'mutual' | 'over';
const LANE = 31, EAST = Math.PI / 2, HIT = 2.1;
const RAMS: Record<RamKind, { speed: number; shove: number }> = {
  bump: { speed: 7, shove: 4 }, side: { speed: 20, shove: 12 }, rear: { speed: 13, shove: 9 }, mutual: { speed: 36, shove: 12 }, over: { speed: 31, shove: 17 },
};
const pose = (x: number, z: number, yaw: number, vx: number, vz: number): Pose => ({ x, y: 0, z, yaw, vx, vz, air: 0 });
/** Distance slid after `t` seconds from this speed, slowing down. */
const slid = (v: number, t: number) => (v / 2.2) * (1 - Math.exp(-2.2 * t));

export const ramOf = (kind: RamKind): RamView => ({
  attacker: 0, target: 1, x: HIT / 2, y: 0, z: LANE, nx: 1, nz: 0, speed: RAMS[kind].speed, mutual: kind === 'mutual', over: kind === 'over',
});
/** Both karts at `t` seconds after the hit, which happens at 0. The attacker drives east along the north lane. */
export function ramAt(kind: RamKind, t: number): { attacker: Pose; target: Pose } {
  const { speed, shove } = RAMS[kind], after = Math.max(0, t), before = Math.min(0, t), fall = Math.exp(-2.2 * after);
  const drive = kind === 'mutual' ? speed / 2 : kind === 'rear' ? speed + 14 : speed;
  const on = kind === 'mutual' ? -shove * .7 : drive * .5;
  const attacker = pose(before * drive + (t > 0 ? (kind === 'mutual' ? slid(on, after) : on * after) : 0), LANE, EAST, t < 0 ? drive : kind === 'mutual' ? on * fall : on, 0);
  const own = kind === 'mutual' ? -drive : kind === 'rear' ? 14 : 0, yaw = kind === 'mutual' ? -EAST : kind === 'rear' ? EAST : 0;
  const sent = kind === 'rear' ? 14 : 0;
  const target = pose(HIT + before * own + (t > 0 ? slid(shove, after) + sent * after : 0), LANE, yaw + (kind === 'side' || kind === 'over' ? .9 * (1 - fall) : 0), t < 0 ? own : shove * fall + sent, 0);
  return { attacker, target };
}

export const LOCK = 5;
export interface HeatFrame { pose: Pose; heat: HeatView; fuel: number; power: number }
/** The tank runs dry at 0. Heat then climbs for two seconds, and 5 s of lock follow, unless E is let go at `release`. */
export function heatAt(t: number, release = Infinity): HeatFrame {
  const stop = Math.min(2, release), over = t >= 0 && t < stop, locked = release >= 2 && t >= 2 && t < 2 + LOCK;
  const heat = t < 0 ? 0 : over ? t / 2 : Math.max(0, stop / 2 - (t - stop) / 5);
  const speed = t < stop ? 24 : 4, x = t < stop ? 24 * t : 24 * stop + 4 * (t - stop);
  return { pose: pose(x, LANE, EAST, speed, 0), heat: { heat, over, lock: locked ? 2 + LOCK - t : 0, lockFor: LOCK }, fuel: t < 0 ? Math.min(1, -t * .25) : Math.max(0, t - stop - 2) * .05, power: Number(t < stop) };
}
