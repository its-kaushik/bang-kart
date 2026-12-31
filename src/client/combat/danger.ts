import { COMBAT } from '../../shared/combat/config';
import type { Fighter, Projectile, World } from '../../shared/combat/types';
import { wrapAngle } from '../../shared/math';

/** The most pressing shot on its way to someone, in words. Empty when there is none. Those of a double count too, or silence would give it away. */
export function dangerTo(world: Pick<World, 'projectiles' | 'fakes'>, player: Fighter, near: { rocket: number; grenade: number }): string {
  const k = player.kart;
  for (const p of [...world.projectiles, ...(world.fakes as unknown as Projectile[])]) {
    // The airstrike has a warning of its own, but not for a bomb that was caught and let go.
    if (p.bomb && p.freed === undefined) continue;
    if (p.owner === player.id) continue;
    const [dx, dz] = [k.x - p.x, k.z - p.z];
    const d = Math.hypot(dx, dz);
    if (p.kind === 'grenade' || p.bomb) {
      if (d < near.grenade) return p.bomb ? 'Bomb! Get clear' : 'Grenade! Get clear';
      continue;
    }
    // A chappal on its way back is its thrower's worry.
    if (p.chappal && p.chappal.leg === 1) continue;
    const [ux, uz] = [p.vx - k.vx, p.vz - k.vz];
    const speed = Math.hypot(ux, uz) || 1;
    const along = (dx * ux + dz * uz) / speed;
    if (along <= 0 || along > speed * near.rocket || Math.abs(dx * uz - dz * ux) / speed > COMBAT.hitRadius + 2) continue;
    // Yaw grows to the left.
    const from = wrapAngle(Math.atan2(-dx, -dz) - k.yaw);
    const what = p.kind === 'chappal' ? 'Chappal' : p.kind === 'parcel' ? 'Parcel' : p.kind === 'controlUday' ? 'Confusion shot' : p.kind === 'hook' ? 'Tow hook' : 'Rocket';
    return `${what} ${Math.abs(from) < 0.8 ? 'ahead' : Math.abs(from) > 2.3 ? 'behind you' : from > 0 ? 'from the left' : 'from the right'}!`;
  }
  return '';
}
