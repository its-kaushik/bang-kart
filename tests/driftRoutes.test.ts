import { expect, it } from 'vitest';
import { circleVsBox } from '../src/shared/collision';
import { pastShore } from '../src/shared/arenas/bellshot/layout';
import { driftTier } from '../src/shared/drift';
import { createEvents, createKart, NO_INPUT, type KartInput } from '../src/shared/kart';
import type { ArenaMap } from '../src/shared/map';
import { MAPS } from '../src/shared/maps';
import { driveKart } from '../src/shared/relief';
import { SIM } from '../src/shared/tuning';

const GO: KartInput = { ...NO_INPUT, throttle: true };
const ev = createEvents();

/** Slides one way, with the direction key held for `on` of every 12 ticks, then drives off. Null after touching anything. */
function drift(map: ArenaMap, x: number, z: number, yaw: number, side: number, on: number, tier: number) {
  const k = { ...createKart(x, z, yaw), vx: Math.sin(yaw) * 20, vz: Math.cos(yaw) * 20 };
  for (let t = 0; t < 200 && driftTier(k) < tier; t++) {
    driveKart(k, { ...GO, handbrake: true, steer: t % 12 < on ? side : 0 }, map, SIM.dt, ev);
    if (ev.impact || !k.drift && t > 30) return null;
  }
  if (driftTier(k) < tier) return null;
  const turned = Math.abs(k.yaw - yaw);
  for (let t = 0; t < 20; t++) {
    driveKart(k, GO, map, SIM.dt, ev);
    if (ev.impact) return null;
  }
  return { turned, boosting: k.boosting };
}

/**
 * Drops a kart at 20 m/s on a grid of clear spots facing eight ways, as if someone had just decided to drift there.
 * How often does each tier fit without touching anything, using only the keys a person has?
 */
it.each(MAPS.map((m) => [m.name, m] as const))('every tier fits in many places on %s', (name, map) => {
  const out = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
  const fits = [0, 0, 0, 0];
  let places = 0;
  for (let x = -map.halfX + 6; x < map.halfX - 5; x += 6) for (let z = -map.halfZ + 6; z < map.halfZ - 5; z += 6) {
    if (map.relief?.over(x, z) || map.solids.some((s) => circleVsBox(x, z, 2, s, out)) || (map.relief && pastShore(x, z) > -3)) continue;
    for (let n = 0; n < 8; n++) {
      places++;
      for (const tier of [1, 2, 3]) if ([1, -1].some((side) => [12, 9, 6].some((on) => drift(map, x, z, (n * Math.PI) / 4, side, on, tier)?.boosting === 2))) fits[tier]++;
    }
  }
  const share = fits.slice(1).map((n) => n / places);
  if (process.env.SHOW) process.stderr.write(`${name}: ${places} places, ${share.map((s) => `${Math.round(s * 100)}%`).join(' / ')}\n`);
  expect(share[0]).toBeGreaterThan(0.5);
  expect(share[1]).toBeGreaterThan(0.3);
  expect(share[2]).toBeGreaterThan(0.15);
});
