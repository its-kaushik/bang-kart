import { expect, it } from 'vitest';
import { bay, GO, put, step } from './bellshotHelp';
import { ChaseCamera } from '../src/client/chaseCamera';
import { BAY, BELLSHOT_BAY } from '../src/shared/arenas/bellshot/layout';
import { segmentHitsBox } from '../src/shared/collision';

const SOLIDS = [...BELLSHOT_BAY.solids, ...BELLSHOT_BAY.overhead!];
/** Jumps again and again with the real rules, all over the bay, with a flip or a second jump each time. */
it('stays out of everything solid while a kart jumps its way across, over and under the ship', () => {
  const bad = new Set<string>();
  let under = 0, over = 0, fastest = 0;
  for (let run = 0; run < 48; run++) {
    const w = bay(), onDeck = run % 3 === 0;
    const me = put(w, onDeck ? -14 + run % 5 * 7 : -16 + run % 9 * 4, onDeck ? 0 : run % 2 ? -30 : 30, (run * 2.399) % 6.283, onDeck ? BAY.deck.top : 0);
    // Most of the low runs head straight through.
    if (!onDeck && run % 4) me.kart.yaw = me.kart.z > 0 ? Math.PI : 0;
    const cam = new ChaseCamera([]);
    cam.use(BELLSHOT_BAY);
    cam.snap(me.kart);
    let last = cam.camera.position.y;
    for (let t = 0; t < 360; t++) {
      const beat = t % 70, turn = beat > 18 && beat < 26 ? [0, -1, 1][run % 3] : 0;
      step(w, [[me, { ...GO, steer: turn, jump: beat < 3 || (beat > 20 && beat < 24) }]]);
      cam.flipping = me.kart.flip > 0;
      cam.update(me.kart, 1 / 60);
      const { x, y, z } = cam.camera.position, at = `run ${run}, tick ${t}: ${[x, y, z].map((v) => v.toFixed(1))}`;
      for (const s of SOLIDS) if (segmentHitsBox(x, y, z, x, y + 1e-3, z, s, .03)) bad.add(`${at} in a ${s.kind}`);
      if (y < .4) bad.add(`${at} under the sand`);
      if (me.kart.air && Math.abs(me.kart.x) < BAY.deck.flat && Math.abs(me.kart.z) < BAY.deck.halfZ) me.kart.y < 3 ? under++ : over++;
      fastest = Math.max(fastest, Math.abs(y - last));
      last = y;
    }
  }
  expect([...bad].slice(0, 6)).toEqual([]);
  expect(under).toBeGreaterThan(100);
  expect(over).toBeGreaterThan(100);
  expect(fastest).toBeLessThan(.45);
});

/** The ribs at both ends of the underpass hang at 2.1 and 3.3 m, lower than the camera rides. */
it('ducks under the low ribs, with the kart always in view and no jolt', () => {
  for (const jump of [false, true]) for (const inset of [0.5, 1, 1.5, 2, 3, 4, 5, 6]) for (const yaw of [0, 0.3, -0.3, 1.57, -1.57]) {
    const w = bay(), me = put(w, BAY.deck.flat - inset - 1.2, Math.abs(yaw) > 1 ? 4 : -22, yaw);
    const cam = new ChaseCamera([]);
    cam.use(BELLSHOT_BAY);
    cam.snap(me.kart);
    const last = cam.camera.position.clone();
    for (let t = 0; t < 200; t++) {
      step(w, [[me, { ...GO, jump: jump && t % 50 < 3 }]]);
      cam.update(me.kart, 1 / 60);
      const { position: c } = cam.camera, k = me.kart, at = `inset ${inset}, yaw ${yaw}, jump ${jump}, tick ${t}`;
      expect(SOLIDS.some((s) => segmentHitsBox(c.x, c.y, c.z, c.x, c.y + 1e-3, c.z, s, 0.03)), `${at} inside`).toBe(false);
      expect(SOLIDS.some((s) => segmentHitsBox(k.x, k.y + 0.95, k.z, c.x, c.y, c.z, s, 0)), `${at} hidden`).toBe(false);
      expect(Math.abs(c.y - last.y), at).toBeLessThan(0.3);
      expect(c.distanceTo(last), at).toBeLessThan(1);
      last.copy(c);
    }
  }
});
