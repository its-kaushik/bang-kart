import { describe, expect, it } from 'vitest';
import { ChaseCamera } from '../src/client/chaseCamera';
import { BAY, BELLSHOT_BAY, deckHeight, overDeck, SOLIDS, SPAWNS } from '../src/shared/arenas/bellshot/layout';
import { segmentHitsBox } from '../src/shared/collision';
import type { CombatInput, Fighter } from '../src/shared/combat/types';
import { clearLine } from '../src/shared/combat/sweep';
import { bay, EAST, GO, put, step } from './bellshotHelp';

const D = BAY.deck;
const w0 = bay();

/** Says what is wrong with the picture, or nothing. */
function fault(cam: ChaseCamera, { kart: k }: Fighter): string {
  const { x, y, z } = cam.camera.position;
  if (y < 0.4) return 'under the sand';
  for (const s of SOLIDS) if (segmentHitsBox(x, y, z, x, y + 1e-3, z, s, 0.03)) return `inside a ${s.kind}`;
  if (overDeck(x, z)) {
    if (k.y > 3 && y < deckHeight(x) + 0.4) return 'through the planks';
    // The bell and its clapper hang 10.5 m up.
    if (Math.abs(x + BAY.mastX) < 3 && y > 10.3) return 'in the bell';
  }
  if (!clearLine(w0.arena, k.x, k.y + 1.4, k.z, x, y, z)) return 'kart hidden';
  return '';
}

function film(at: { x: number; z: number; yaw: number; y?: number }, ticks: number, input: (f: Fighter, t: number) => CombatInput, fps = 60) {
  const w = bay();
  const me = put(w, at.x, at.z, at.yaw, at.y);
  const cam = new ChaseCamera([]);
  cam.use(BELLSHOT_BAY);
  cam.snap(me.kart);
  const bad = new Set<string>();
  let shake = 0;
  let last = cam.camera.position.y;
  for (let t = 0; t < ticks; t++) {
    const { air, vy } = me.kart;
    step(w, [[me, input(me, t)]]);
    if (air && !me.kart.air) cam.land(-vy);
    if (t % (60 / fps)) continue;
    cam.update(me.kart, 1 / fps);
    const f = fault(cam, me);
    if (f) bad.add(`${f} at ${t}: ${cam.camera.position.toArray().map((v) => v.toFixed(1))}`);
    shake = Math.max(shake, Math.abs(cam.camera.position.y - last));
    last = cam.camera.position.y;
  }
  return { bad: [...bad].slice(0, 4), shake };
}

describe('the chase camera in Bellshot Bay', () => {
  it('stays clear over the deck both ways, and down again', () => {
    for (const way of [1, -1]) for (const z of [0, 7, -7]) for (const fps of [30, 60]) {
      expect(film({ x: -way * 64, z, yaw: way * EAST }, 480, () => GO, fps).bad).toEqual([]);
    }
  });

  it('stays clear under the deck', () => {
    for (const way of [1, -1]) for (const x of [0, -9, 17]) expect(film({ x, z: -way * 34, yaw: way > 0 ? 0 : Math.PI }, 280, () => GO).bad).toEqual([]);
  });

  it('follows every drop without cutting through the lip', () => {
    for (const side of [1, -1]) for (const angle of [-0.9, 0, 0.9]) for (const fast of [true, false]) {
      const shot = film({ x: -angle * 4, z: side * (fast ? -5 : 7), yaw: (side > 0 ? 0 : Math.PI) + side * angle, y: D.top }, 160, ({ kart: k }) => ({ ...GO, throttle: fast || Math.hypot(k.vx, k.vz) < 3 }));
      expect(shot.bad).toEqual([]);
      expect(shot.shake).toBeLessThan(0.45);
    }
  });

  it('is clear at every spawn and with the kart pinned against anything solid', () => {
    for (const s of SPAWNS) expect(film(s, 90, () => GO).bad).toEqual([]);
    for (let i = 0; i < 40; i++) {
      const yaw = (i / 40) * 2 * Math.PI;
      for (const [x, z] of [[0, 17], [-58, 0], [0, 0], [38, 15]]) expect(film({ x, z, yaw }, 160, (_, t) => ({ ...GO, steer: t > 110 ? 1 : 0 })).bad, `${x},${z},${i}`).toEqual([]);
    }
  });
});
