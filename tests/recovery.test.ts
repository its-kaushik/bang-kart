import { describe, expect, it } from 'vitest';
import { ChaseCamera } from '../src/client/chaseCamera';
import { createEvents, createKart, forwardSpeed, NO_INPUT, stepKart, type KartInput, type KartState } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { CAMERA, HANDLING, SIM } from '../src/shared/tuning';

const { solids } = DEPOT_07;
const ev = createEvents();
const input = (o: Partial<KartInput>): KartInput => ({ ...NO_INPUT, ...o });

/** Backs into a container face at many angles and steering inputs, then drives off. */
function backIntoContainers(visit: (k: KartState, driveOff: (after: () => void) => number, tick: () => void) => void) {
  const faces = [
    { x: -22, z: -4.53, out: 0 }, // one container high
    { x: -33.53, z: 3, out: Math.PI / 2 }, // two high
  ];
  for (const f of faces) for (let angle = -80; angle <= 80; angle += 10) for (const back of [-1, 0, 1]) for (const away of [-1, 0, 1]) {
    const yaw = f.out + (angle * Math.PI) / 180;
    const k = createKart(f.x + Math.sin(yaw) * 5, f.z + Math.cos(yaw) * 5, yaw);
    const reverse = () => stepKart(k, input({ brake: true, steer: back }), solids, SIM.dt, ev);
    visit(k, (after) => {
      let t = 0;
      while (forwardSpeed(k) < 6 && t < 300) {
        stepKart(k, input({ throttle: true, steer: away }), solids, SIM.dt, ev);
        after();
        t++;
      }
      return t * SIM.dt;
    }, reverse);
  }
}

describe('after reversing into a container', () => {
  it('drives off promptly at every angle and steering input', () => {
    let slowest = 0;
    let stalled = 0;
    backIntoContainers((k, driveOff, reverse) => {
      for (let t = 0; t < 75; t++) reverse();
      let touched = false;
      let still = 0;
      // Stopping takes longer the faster it was reversing, and that is not a stall.
      const stopping = Math.max(0, -forwardSpeed(k)) / HANDLING.brakeDecel;
      const seconds = driveOff(() => {
        touched ||= ev.impact > 0;
        if (Math.abs(forwardSpeed(k)) < 0.3) still++;
      });
      stalled = Math.max(stalled, still);
      // Steering back into the container may cost time. Nothing else should.
      if (!touched) slowest = Math.max(slowest, seconds - stopping);
    });
    // On open floor, going from standstill to 6 m/s takes about 0.4 s.
    expect(slowest).toBeLessThan(0.45);
    expect(stalled).toBeLessThanOrEqual(3);
  });

  it('never lets the camera into a solid or jump', () => {
    let jump = 0;
    let deepest = -Infinity;
    backIntoContainers((k, driveOff, reverse) => {
      const chase = new ChaseCamera(solids);
      chase.snap(k);
      let last = chase.camera.position.clone();
      const look = () => {
        chase.update(k, SIM.dt);
        const p = chase.camera.position;
        jump = Math.max(jump, p.distanceTo(last));
        last = p.clone();
        for (const s of solids) {
          const [dx, dz, c, n] = [p.x - s.x, p.z - s.z, Math.cos(s.yaw), Math.sin(s.yaw)];
          deepest = Math.max(deepest, Math.min(
            s.hx - Math.abs(dx * c - dz * n), s.hz - Math.abs(dx * n + dz * c), s.height - p.y,
          ));
        }
      };
      for (let t = 0; t < 75; t++) { reverse(); look(); }
      driveOff(look);
    });
    // Clear of the 0.1 m near plane, so no container is ever sliced open.
    expect(deepest).toBeLessThan(-0.18);
    expect(jump).toBeLessThan(1);
  });

  it('keeps the closest camera spot inside the kart footprint', () => {
    expect(CAMERA.minDistance).toBeLessThanOrEqual(HANDLING.radius - CAMERA.clearance);
  });
});
