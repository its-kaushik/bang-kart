import { DoubleSide, Group, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildLandmarks } from '../src/client/arenas/bellshot/landmarks';
import { ChaseCamera } from '../src/client/chaseCamera';
import { BAY, BELLSHOT_BAY, COVERS } from '../src/shared/arenas/bellshot/layout';
import { circleVsBox, segmentHitsBox, type Box } from '../src/shared/collision';
import { PADS, PICKUPS } from '../src/shared/combat/config';
import { explode, settleDamage } from '../src/shared/combat/damage';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { flightCeiling } from '../src/shared/flight';
import { createEvents, createKart, NO_INPUT, type KartInput, type KartState } from '../src/shared/kart';
import { DEPOT_07, isGround, roofOf, type ArenaMap, type Solid } from '../src/shared/map';
import { MAPS } from '../src/shared/maps';
import { driveKart, groundBelow, RELIEF, sameLevel } from '../src/shared/relief';
import { HANDLING, SIM } from '../src/shared/tuning';

// The signs are painted on a canvas, which only a browser has.
vi.mock('../src/client/arenas/bellshot/art', () => ({ chevrons: () => null, fishSign: () => null, emblem: () => null }));

const ev = createEvents();
const tick = (k: KartState, map: ArenaMap, i: KartInput = NO_INPUT) => driveKart(k, i, map, SIM.dt, ev);
const drop = (x: number, z: number, y: number, over: Partial<KartState> = {}) => Object.assign(createKart(x, z, 0, y), { air: 1, airActions: 0 }, over);
const over = (b: Box, x: number, z: number) => {
  const [dx, dz, c, s] = [x - b.x, z - b.z, Math.cos(b.yaw), Math.sin(b.yaw)];
  return Math.abs(dx * c - dz * s) <= b.hx && Math.abs(dx * s + dz * c) <= b.hz;
};
const inArena = (m: ArenaMap, x: number, z: number, gap = 0) =>
  (m.relief ? Math.hypot(x / (m.halfX - gap), z / (m.halfZ - gap)) < 1 + 1e-6 : Math.abs(x) < m.halfX - gap && Math.abs(z) < m.halfZ - gap && Math.abs(x) + Math.abs(z) < m.halfX + m.halfZ - 7 - gap * 1.5);
const touch = { nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
/** Solids a kart is inside of, by more than an edge it is being eased off. */
const inside = (m: ArenaMap, k: KartState) => [...m.solids, ...(m.overhead ?? []), ...(m.airspace ?? [])].filter((s) => s.kind !== 'slab'
  && k.y < s.height - 0.11 && k.y + RELIEF.clearance > Math.max(s.base ?? 0, RELIEF.clearance) + 0.02 - (s.base === undefined ? 9 : 0)
  && circleVsBox(k.x, k.z, HANDLING.radius - 0.05, s, touch));
const stacks = DEPOT_07.solids.filter((s) => s.kind === 'container' && s.height > 3);
const place = (name: string) => COVERS.find((c) => c.name === name)!;

describe('what everything counts as', () => {
  it('stops a kart at any height only at the edge of an arena, and at posts too tall to fly over', () => {
    for (const map of MAPS) for (const s of map.solids.filter((o) => roofOf(o) === 'sky')) {
      expect(['wall', 'gantryLeg', 'shedPillar']).toContain(s.kind);
      if (s.kind !== 'wall') expect(s.height + 0.4).toBeGreaterThan(flightCeiling(map));
    }
  });
  it('gives nothing without a top a height that can be flown over, unless something covers it', () => {
    for (const map of MAPS) for (const s of map.solids) {
      if (roofOf(s) !== 'none' || s.kind === 'slab' || s.height > flightCeiling(map)) continue;
      const covered = (map.domes ?? []).some((d) => d.height >= s.height - 1e-9 && ((s.x - d.x) / d.rx) ** 2 + ((s.z - d.z) / d.rz) ** 2 <= 1)
        || map.solids.some((o) => o !== s && o.height >= s.height && (roofOf(o) !== 'none' || o.height > flightCeiling(map)) && over(o, s.x, s.z)) || Math.abs(s.x) < BAY.deck.toe && Math.abs(s.z) < BAY.deck.halfZ;
      expect(covered, `${s.x},${s.z},${s.height}`).toBe(true);
    }
  });
  it('leaves the ceilings of both maps where they were', () => {
    expect(MAPS.map((m) => +flightCeiling(m).toFixed(6))).toEqual([7.1, 10.38]);
  });
  it('keeps the Depot the same when turned half way round', () => {
    for (const s of stacks) expect(stacks.some((o) => o.x === -s.x && o.z === -s.z && roofOf(o) === roofOf(s))).toBe(true);
  });
});

it('is as tall as the landmarks look', () => {
  const root = new Group(), paint = new MeshStandardMaterial({ side: DoubleSide });
  buildLandmarks(root, { outline() {}, shade() {} } as never, paint);
  root.updateMatrixWorld(true);
  const ray = new Raycaster();
  const seen = (c: { x: number; z: number }, x: number, z: number) => {
    ray.set(new Vector3(c.x + x, 60, c.z + z), new Vector3(0, -1, 0));
    return ray.intersectObjects(root.children, true)[0]?.point.y ?? 0;
  };
  // Floors to stand on are exact. Sloping tops are within the slope.
  const spots: [string, number, number, number, number][] = [
    ['Dry dock', 0, 2.5, 1.65, 0.02], ['Dry dock', -11, 0, 1.65, 0.02], ['Dry dock', -9.5, -3, 1.65, 0.02], ['Dry dock', 9.4, 1.4, 6.4, 0.5], ['Dry dock', -5, 1, 6.7, 0.4],
    ['Palm fort', -7, 3, 3, 0.02], ['Palm fort', 0.5, 5, 3, 0.02], ['Palm fort', 8.6, 3.6, 3, 0.02], ['Palm fort', -2.6, 0.2, 8.3, 0.4],
    ['Fish market', 0.3, 6.1, 1.3, 0.02], ['Fish market', -8, 5, 1.3, 0.02], ['Fish market', 7.4, 2.7, 4.4, 0.4], ['Fish market', 5, 0.3, 7, 0.4], ['Fish market', 1, 2, 8.7, 0.5],
    ['Lighthouse', 2, 2, 4.8, 0.8],
  ];
  for (const [name, x, z, height, slack] of spots) {
    const c = place(name), at = `${name} ${x},${z}`;
    expect(Math.abs(seen(c, x, z) - height), `${at} drawn at ${seen(c, x, z)}`).toBeLessThanOrEqual(slack);
    expect(groundBelow(BELLSHOT_BAY, c.x + x, 10, c.z + z), at).toBeCloseTo(height, 6);
  }
});

describe.each(MAPS)('$name', (map) => {
  const cap = flightCeiling(map);
  it('a kart let go anywhere, at any height, ends on real ground and outside everything', () => {
    let roofs = 0;
    for (let x = -Math.floor(map.halfX); x <= map.halfX; x += 1) for (let z = -Math.floor(map.halfZ); z <= map.halfZ; z += 1) {
      if (!inArena(map, x, z, 1.2)) continue;
      const k = drop(x + 0.13, z + 0.07, cap - 0.01);
      if (inside(map, k).length) continue;
      // A few ticks on the ground settle whatever it still touches. It may also roll off a second edge.
      for (let t = 0, down = 0; t < 400 && down < 5; t++) { tick(k, map); down = k.air ? 0 : down + 1; }
      expect(k.air, `never landed from ${x},${z}: now ${k.x},${k.y},${k.z}`).toBe(0);
      expect(inside(map, k), `inside from ${x},${z}: now ${k.x},${k.y},${k.z}`).toEqual([]);
      const deck = map.relief?.over(k.x, k.z) && Math.abs(k.y - map.relief.height(k.x)) < 1e-6;
      expect(k.y === 0 || deck || map.solids.some((s) => isGround(s) && Math.abs(s.height - k.y) < 1e-6 && over(s, k.x, k.z)), `${k.x},${k.y},${k.z}`).toBe(true);
      expect(k.airActions).toBe(1);
      if (k.y > 0 && !deck) roofs++;
    }
    expect(roofs).toBeGreaterThan(100);
  });

  it('nobody who starts on a roof gets out of the arena, into anything or stuck', () => {
    let seed = 91;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tops = map.solids.filter((s) => roofOf(s) !== 'sky' && s.kind !== 'slab' && s.height < cap && s.height > 1);
    for (let n = 0; n < 120; n++) {
      const s = tops[Math.floor(rand() * tops.length)];
      const k = drop(s.x, s.z, Math.min(cap, groundBelow(map, s.x, cap, s.z) + 1), { yaw: rand() * 7, autoLevel: n % 2 });
      let input: KartInput = NO_INPUT, bad = 0;
      for (let t = 0; t < 720; t++) {
        if (t % 12 === 0) input = { throttle: rand() < 0.8, brake: rand() < 0.3, steer: Math.floor(rand() * 3) - 1, handbrake: rand() < 0.2, boost: rand() < 0.7 };
        Object.assign(k, { fuel: 100 });
        const from = k.y;
        tick(k, map, { ...input, jump: rand() < 0.15 });
        expect(inArena(map, k.x, k.z), `${k.x},${k.y},${k.z}`).toBe(true);
        expect(k.y).toBeLessThanOrEqual(cap + 1e-6);
        expect(k.y - from, `snapped up at ${k.x},${k.y},${k.z}`).toBeLessThan(0.25);
        bad = inside(map, k).length ? bad + 1 : 0;
        expect(bad, `in something at ${k.x},${k.y},${k.z}`).toBeLessThan(15);
      }
      // Wherever that left it, a person can still get away.
      const { x, z } = k;
      let far = 0;
      for (let t = 0; t < 420; t++) {
        k.fuel = 100;
        const back = t % 210 < 70;
        tick(k, map, { ...NO_INPUT, throttle: !back, brake: back, steer: back ? 1 : t < 210 ? -1 : 0, jump: t % 40 === 0 || t % 40 === 18 });
        far = Math.max(far, Math.hypot(k.x - x, k.z - z));
      }
      expect(far, `stuck at ${x},${k.y},${z}`).toBeGreaterThan(3);
    }
  });

  it('keeps the edge closed at every height, at full speed', () => {
    for (let i = 0; i < 72; i++) for (let y = 0; y <= cap; y += 1.2) {
      const a = (i / 72) * 2 * Math.PI, k = createKart(0, 0, 0, y);
      let r = 0;
      while (inArena(map, Math.cos(a) * (r + 1), Math.sin(a) * (r + 1), 1.5)) r++;
      Object.assign(k, { x: Math.cos(a) * (r - 3), z: Math.sin(a) * (r - 3), air: 1 });
      if (inside(map, k).length) continue;
      for (let t = 0; t < 40; t++) {
        Object.assign(k, { vx: Math.cos(a) * 33, vz: Math.sin(a) * 33, y, vy: 0, air: Number(y > 0) });
        tick(k, map);
        expect(inArena(map, k.x, k.z), `${k.x},${k.y},${k.z}`).toBe(true);
      }
    }
  });

  it('has no crate or pad that can be taken from a roof or through one', () => {
    for (const p of [...map.pickups.map((o) => ({ ...o, r: PICKUPS.radius })), ...map.pads.map((o) => ({ ...o, r: PADS[o.kind].radius }))]) {
      for (const s of map.solids.filter(isGround)) if (circleVsBox(p.x, p.z, p.r, s, touch)) expect(sameLevel(s.height, p.y ?? 0), `${p.x},${p.z}`).toBe(false);
    }
  });
});

describe('containers', () => {
  it('can be landed on, one or two high, and left again by driving off', () => {
    for (const s of DEPOT_07.solids.filter((o) => o.kind === 'container')) {
      const k = drop(s.x, s.z, s.height + 1.5, { yaw: s.yaw + Math.PI / 2 });
      while (k.air) tick(k, DEPOT_07);
      expect(ev.landed).toBeGreaterThan(5);
      expect(k).toMatchObject({ y: s.height, air: 0, airActions: 1 });
      let t = 0;
      while (!k.air && t++ < 200) tick(k, DEPOT_07, { ...NO_INPUT, throttle: true });
      expect(k.airActions).toBe(1);
      while (k.air) tick(k, DEPOT_07);
      expect(k.y).toBeLessThan(s.height);
    }
  });

  it('can be climbed without fuel, from the low row to the high one beside it', () => {
    const k = Object.assign(createKart(-31, -21.6, Math.PI, 2.6), { vx: 0, vz: -3, fuel: 0 });
    for (let t = 0; t < 120; t++) tick(k, DEPOT_07, { ...NO_INPUT, jump: t === 0 || t === 16 });
    expect(k).toMatchObject({ y: 5.2, air: 0 });
  });

  it('are solid from the side up to the roof, at any speed, and clear above it', () => {
    for (const s of stacks) for (const side of [1, -1]) for (const speed of [8, 22, 33]) for (let y = 0; y < 7; y += 0.45) {
      const n = [Math.sin(s.yaw) * side, Math.cos(s.yaw) * side];
      const k = drop(s.x + n[0] * 3, s.z + n[1] * 3, y);
      // The neighbouring row is in the way.
      if (inside(DEPOT_07, k).length || DEPOT_07.solids.some((o) => o !== s && over(o, k.x, k.z))) continue;
      let deepest = Infinity;
      for (let t = 0; t < 40; t++) {
        Object.assign(k, { vx: -n[0] * speed, vz: -n[1] * speed, y, vy: 0, air: Number(y > 0) });
        tick(k, DEPOT_07);
        deepest = Math.min(deepest, ((k.x - s.x) * n[0] + (k.z - s.z) * n[1]));
      }
      if (y < s.height - RELIEF.edge - 0.02) expect(deepest, `${s.x},${s.z} at ${y}`).toBeGreaterThan(s.hz);
      else if (y > s.height + 0.02) expect(deepest, `${s.x},${s.z} at ${y}`).toBeLessThan(-s.hz);
    }
  });

  it('let go of a kart that comes down half over an edge, without throwing it', () => {
    for (const s of stacks) for (let off = -1.45; off < 1.45; off += 0.1) for (const end of [0, 1]) {
      const [ax, az] = end ? [Math.cos(s.yaw), -Math.sin(s.yaw)] : [Math.sin(s.yaw), Math.cos(s.yaw)];
      const d = (end ? s.hx : s.hz) + off;
      const k = drop(s.x + ax * d, s.z + az * d, 6.5);
      let last = [k.x, k.z];
      for (let t = 0; t < 200 && k.air; t++) {
        tick(k, DEPOT_07);
        expect(Math.hypot(k.x - last[0], k.z - last[1])).toBeLessThan(0.2);
        last = [k.x, k.z];
      }
      expect(k.air).toBe(0);
      expect(inside(DEPOT_07, k)).toEqual([]);
      expect(k.y === 5.2).toBe(off <= 0);
    }
  });

  it('stop a kart that rises under the hanging one and under the canopy', () => {
    for (const [x, z, base] of [[-47, -12, 6.3], [46, 12, 6.9]]) {
      const k = drop(x, z, 1);
      let top = 0;
      for (let t = 0; t < 60; t++) { k.vy = 8; k.air = 1; tick(k, DEPOT_07); top = Math.max(top, k.y); }
      expect(top + RELIEF.clearance).toBeCloseTo(base, 1);
    }
  });
});

describe('Bellshot landmarks', () => {
  it('can be flown over wherever nothing is drawn that high', () => {
    for (const [name, z, y] of [['Palm fort', 5, 7], ['Dry dock', 4, 5], ['Fish market', 0, 9], ['Lighthouse', 5.5, 5.5], ['Dry dock', -5.6, 3.2]] as const) {
      const c = place(name), k = drop(c.x - 18, c.z + z, y);
      for (let t = 0; t < 70; t++) {
        Object.assign(k, { vx: 33, vz: 0, y, vy: 0, air: 1 });
        tick(k, BELLSHOT_BAY);
        expect(k.vx, `${name} at ${k.x - c.x}`).toBeGreaterThan(32);
      }
      expect(k.x).toBeGreaterThan(c.x + 15);
    }
  });

  it('still stop a kart on the sand, and one that jumps at the fort or the crag', () => {
    for (const name of ['Lighthouse', 'Palm fort', 'Fish market', 'Dry dock']) for (const s of [1, -1]) {
      const c = place(name), k = createKart(c.x, c.z + s * 14, s > 0 ? Math.PI : 0);
      for (let t = 0; t < 120; t++) tick(k, BELLSHOT_BAY, { ...NO_INPUT, throttle: true });
      expect(Math.abs(k.z - c.z), name).toBeGreaterThan(c.rz - 0.1);
      expect(k.y).toBe(0);
    }
    const c = place('Palm fort'), k = createKart(c.x, c.z + 14, Math.PI);
    k.vz = -20;
    for (let t = 0; t < 120; t++) tick(k, BELLSHOT_BAY, { ...NO_INPUT, throttle: true, jump: t === 8 || t === 28 });
    expect(k.z).toBeGreaterThan(c.z + c.rz);
  });

  it('can be left again: a double jump clears the palisade from inside', () => {
    const c = place('Palm fort'), k = createKart(c.x - 7.5, c.z - 4, 0, 3);
    for (let t = 0; t < 200; t++) { k.fuel = 0; tick(k, BELLSHOT_BAY, { ...NO_INPUT, throttle: true, jump: t === 38 || t === 56 }); }
    expect(k.y).toBe(0);
    expect(k.z).toBeGreaterThan(c.z + c.rz);
  });

  it('leave the bell in the way of a kart that flies at it over the deck', () => {
    const k = drop(-BAY.mastX - 8, 0, 9.5);
    for (let t = 0; t < 40; t++) { Object.assign(k, { vx: 20, vz: 0, y: 9.5, vy: 0, air: 1 }); tick(k, BELLSHOT_BAY); }
    expect(k.x).toBeLessThan(-BAY.mastX);
  });
});

describe('combat round them', () => {
  const N = NO_COMBAT_INPUT;
  const arena = (map: ArenaMap, at: { x: number; y: number; z: number; yaw?: number }[]) => {
    const w = createWorld(map, 3);
    for (const p of w.pickups) p.wait = 1e9;
    return { w, all: at.map((p, i) => addFighter(w, { name: `${i}`, at: { yaw: 0, ...p } })) };
  };
  const blast = { damage: 80, inner: 2, radius: 8, knockback: 0 };

  it('no rocket, bullet, flame or bat gets through a stack, high or low', () => {
    const s = stacks.find((o) => o.x === -22)!;
    for (const id of ['rocket', 'machineGun', 'flamethrower', 'bat', 'horn'] as const) for (const y of [0, 3]) {
      const { w, all: [me, foe] } = arena(DEPOT_07, [{ x: s.x, y, z: s.z - 2.4 }, { x: s.x, y, z: s.z + 5.2 }]);
      equip(me, id);
      for (let t = 0; t < 40; t++) {
        for (const f of [me, foe]) Object.assign(f.kart, { y, vy: 0, vx: 0, vz: 0, air: Number(y > 0) });
        stepWorld(w, new Map([[me.id, { ...N, fire: true }]]));
        if (id !== 'rocket') expect(foe.kart.vz).toBe(0);
      }
      expect(foe.hp, `${id} at ${y}`).toBe(100);
    }
  });

  it('a blast on a roof does not reach whoever stands against the side, and a bat on the ground does not reach the roof', () => {
    const s = stacks.find((o) => o.x === -22)!;
    const { w, all: [low, high] } = arena(DEPOT_07, [{ x: s.x, y: 0, z: s.z - s.hz - 1.1, yaw: 0 }, { x: s.x, y: 5.2, z: s.z }]);
    explode(w, s.x, 5.8, s.z, { owner: 99, weapon: 'grenade', blast });
    settleDamage(w);
    expect([low.hp, high.hp < 100]).toEqual([100, true]);
    equip(low, 'bat');
    for (let t = 0; t < 30; t++) stepWorld(w, new Map([[low.id, { ...N, fire: t === 0 }]]));
    expect(high.kart).toMatchObject({ x: s.x, y: 5.2, air: 0 });
  });

  it('hanging containers and the canopy stop shots, and a floor in the bay stops a blast from below', () => {
    const { w, all: [up] } = arena(DEPOT_07, [{ x: 46, y: 4.3, z: 12 }]);
    Object.assign(up.kart, { air: 1 });
    explode(w, 46, 7.7, 12, { owner: 99, weapon: 'grenade', blast });
    settleDamage(w);
    expect(up.hp).toBe(100);
    const c = place('Dry dock');
    const { w: v, all: [on, beside] } = arena(BELLSHOT_BAY, [{ x: c.x, y: 1.65, z: c.z + 2 }, { x: c.x, y: 0, z: c.z + 8.5 }]);
    explode(v, c.x, 0.3, c.z + 2, { owner: 99, weapon: 'landmine', blast });
    settleDamage(v);
    expect([on.hp, beside.hp]).toEqual([100, 100]);
  });

  it('can reach a camper: a grenade lands on a roof and stays solid under it', () => {
    const s = stacks.find((o) => o.x === -22)!;
    const { w, all: [camper] } = arena(DEPOT_07, [{ x: s.x + 2, y: 5.2, z: s.z }]);
    w.projectiles.push({ id: 900, kind: 'grenade', owner: 99, x: s.x, y: 7, z: s.z, vx: 0, vy: 0, vz: 0, age: 0, launch: 10 } as never);
    let low = Infinity;
    for (let t = 0; t < 200 && w.projectiles.length; t++) { stepWorld(w, new Map()); for (const p of w.projectiles) low = Math.min(low, p.y); }
    expect(low).toBeGreaterThan(5.2);
    expect(camper.hp).toBeLessThan(100);
  });
});

describe('the camera', () => {
  const HANG = (m: ArenaMap): Solid[] => [...m.solids, ...(m.overhead ?? [])];
  it.each(MAPS)('$name: stays out of roofs and walls round everything high, and never jumps', (map) => {
    const bad = new Set<string>();
    let fastest = 0, frames = 0;
    const tops = map.solids.filter((s) => (isGround(s) || roofOf(s) === 'slide') && s.kind !== 'rail' && s.height > 1.2 && s.height < flightCeiling(map));
    for (const [n, s] of tops.entries()) for (const yaw of [0.3, 1.9, 3.5, 5.1]) {
      if (map.relief && n % 5) continue;
      const k = drop(s.x, s.z, s.height + 1.2, { yaw });
      if (inside(map, k).length) continue;
      const cam = new ChaseCamera([]);
      cam.use(map);
      cam.snap(k);
      let last = cam.camera.position.y;
      for (let t = 0; t < 240; t++) {
        tick(k, map, { ...NO_INPUT, throttle: true, steer: t > 60 && t < 90 ? 1 : 0, jump: t === 70 || t === 90 });
        cam.flipping = k.flip > 0;
        cam.update(k, 1 / 60);
        const { x, y, z } = cam.camera.position;
        frames++;
        for (const o of HANG(map)) if (segmentHitsBox(x, y, z, x, y + 1e-3, z, o, 0.03)) bad.add(`${o.kind} ${o.height} from ${s.x.toFixed(1)},${s.height},${s.z.toFixed(1)} yaw ${yaw}`);
        fastest = Math.max(fastest, Math.abs(y - last));
        last = y;
      }
    }
    expect([...bad].slice(0, 8)).toEqual([]);
    expect(frames).toBeGreaterThan(5000);
    expect(fastest).toBeLessThan(0.45);
  });
});
