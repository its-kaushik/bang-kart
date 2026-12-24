import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '../src/client/style.css';
import { NeutralToneMapping, PCFShadowMap, Scene, WebGLRenderer } from 'three';
import { buildArena } from '../src/client/arenaView';
import { BODIES } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { ChaseCamera } from '../src/client/chaseCamera';
import { Crates } from '../src/client/combat/crates';
import { CombatHud } from '../src/client/combat/hud';
import { DriftFx } from '../src/client/drift/driftFx';
import { SpeedLines } from '../src/client/drift/speedLines';
import { FlairKit, TRAILS, type Trail } from '../src/client/flair';
import { KartView } from '../src/client/kartView';
import { BoostPads } from '../src/client/pads/pads';
import type { PadView } from '../src/client/pads/view';
import { addFighter, createWorld, equip } from '../src/shared/combat/world';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { frameAt, pads as padsAt, type Frame } from '../tests/driftFixture';

const DT = 1 / 60;
const capture = location.search.includes('capture');
document.body.classList.toggle('capture', capture);
await Promise.all([document.fonts.load('800 24px "Baloo 2"'), document.fonts.load('700 14px "Baloo 2"')]);

const scene = new Scene(), graphics = new Graphics();
buildArena(scene, DEPOT_07, graphics);
const renderer = new WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

const world = createWorld(DEPOT_07, 1);
const me = addFighter(world, { name: 'You', at: DEPOT_07.spawns[0] });
equip(me, 'rocket');
const hud = new CombatHud();
const kit = new FlairKit(scene, graphics, { seed: 7 });
const drift = new DriftFx(scene, kit), lines = new SpeedLines(scene), pads = new BoostPads(scene, kit);
const crates = new Crates(scene, world.pickups, graphics);
const chase = new ChaseCamera(DEPOT_07.solids);

interface Racer { id: number; view: KartView; state: KartState; trail: Trail }
const COLOURS = [0xd9402b, 0x20a3a0, 0xf08a24, 0xe0569b, 0x3fa34d, 0xf6b820, 0x2b62c9, 0x8a4dff];
const racers: Racer[] = COLOURS.map((paint, id) => {
  const view = new KartView(paint, graphics, paint);
  scene.add(view.root);
  view.root.visible = false;
  return { id, view, state: createKart(0, 0, 0), trail: kit.stock('apex') };
});

export interface Shot {
  label?: string; trail?: string; body?: string;
  /** Seconds into the slide, and when Shift is let go. */
  at?: number; release?: number;
  /** Other karts in the same corner: seconds ahead, and metres further out. */
  rivals?: { ahead: number; side: number; body?: string; trail?: string }[];
  /** Drives along the pads instead. Position on the lane, and the state of both pads. */
  lane?: { x: number; charge: number; speed?: number; z?: number };
  /** Taken this many seconds ago, or back this many seconds ago. */
  taken?: number; woke?: number; gain?: number; fuel?: number;
  /** Looks from here instead of from behind the kart. */
  eye?: { from: [number, number, number]; at: [number, number, number] };
  hideHud?: boolean;
}
let elapsed = 0;

const fit = (r: Racer, body = 'apex', trail = 'none') => {
  r.trail.release();
  r.view.setBody(body);
  r.trail = kit.trail(trail, body) ?? kit.stock(body);
  r.view.root.visible = true;
};
const size = () => {
  renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  chase.camera.aspect = innerWidth / innerHeight;
  chase.camera.updateProjectionMatrix();
};
const put = (r: Racer, f: Pick<Frame, 'x' | 'z' | 'yaw' | 'vx' | 'vz'>) => { Object.assign(r.state, createKart(f.x, f.z, f.yaw), { vx: f.vx, vz: f.vz }); };

function kart(r: Racer, f: Frame, mine: boolean, dt: number) {
  put(r, f);
  r.view.update(r.state, { ...NO_INPUT, throttle: true, handbrake: f.handbrake, steer: f.steer }, dt, elapsed);
  r.trail.update(dt, r.state, f.power);
  drift.update(dt, r.id, r.state, r.view.bodyId, f.drift, mine);
}
function finishFrame(f: Frame, list: readonly PadView[], shot: Shot, dt: number) {
  const [mine] = racers;
  chase.boost = f.power;
  chase.burst = f.drift.firing ? f.drift.burst : 0;
  chase.update(mine.state, dt);
  if (shot.eye) { chase.camera.position.set(...shot.eye.from); chase.camera.lookAt(...shot.eye.at); }
  chase.camera.updateMatrixWorld();
  lines.update(dt, shot.eye ? null : f.drift, kit.calm);
  pads.update(list, dt, chase.camera.position);
  crates.update(world.pickups, dt, elapsed);
  kit.update(dt, chase.camera.position);
  drift.frame(dt);
  hud.boost = () => ({ fuel: shot.fuel ?? .6, power: f.power, spent: false });
  me.kart = mine.state;
  hud.update(me, f.yaw, dt, f.drift);
  elapsed += dt;
}
function begin(shot: Shot) {
  kit.clear(); drift.clear(); lines.clear(); pads.clear(); hud.reset();
  elapsed = 0;
  kit.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const r of racers) { r.view.root.visible = false; r.view.calm = kit.calm; }
  fit(racers[0], shot.body, shot.trail);
  shot.rivals?.forEach((o, i) => fit(racers[i + 1], o.body, o.trail));
  document.getElementById('hud')!.hidden = !!shot.hideHud;
  document.getElementById('fixture')!.textContent = `STANDALONE PREVIEW · fixture values, not live play${shot.label ? ' · ' + shot.label : ''}`;
  size();
}
const still_ = { sliding: false, tier: 0, toNext: 0, burst: 0, firing: false, left: 0 } as const;
const cruise = (x: number, z: number, speed: number): Frame => ({ x, y: 0, z, yaw: Math.PI / 2, vx: speed, vz: 0, drift: still_, power: 0, handbrake: false, steer: 0 });

/** Plays the strip up to the moment asked for and leaves it on screen. */
function still(shot: Shot) {
  begin(shot);
  const [mine] = racers;
  if (shot.lane) {
    const { x, charge, speed = 0, z = 31 } = shot.lane, run = 1.6, since = shot.taken ?? shot.woke;
    put(mine, cruise(x - speed * run, z, speed));
    mine.view.settle(mine.state);
    chase.snap(mine.state);
    for (let t = -run; t < -1e-6; t += DT) {
      const before = since !== undefined && -t > since;
      const list = padsAt(before ? (shot.woke !== undefined ? .97 : 1) : charge);
      const f = cruise(x + speed * t, z, speed);
      kart(mine, f, true, DT);
      if (shot.taken !== undefined && before && -t - DT <= shot.taken) {
        const id = Math.abs(x + 8) < Math.abs(x - 2) ? 0 : 1;
        pads.collect(id, () => mine.state);
        if (shot.gain) hud.refuelled(shot.gain, id === 1);
      }
      finishFrame(f, shot.taken !== undefined && !before ? list.map((p, i) => (i === Number(Math.abs(x + 8) >= Math.abs(x - 2)) ? p : { ...p, charge: 1 })) : list, shot, DT);
    }
  } else {
    const at = shot.at ?? 1;
    const first = frameAt(-1);
    put(mine, first);
    mine.view.settle(mine.state);
    chase.snap(mine.state);
    for (let t = -1; t < at - 1e-6; t += DT) {
      const f = frameAt(t, shot.release);
      kart(mine, f, true, DT);
      shot.rivals?.forEach((o, i) => kart(racers[i + 1], frameAt(t + o.ahead, shot.release === undefined ? undefined : shot.release + o.ahead, o.side), false, DT));
      finishFrame(f, [], shot, DT);
    }
  }
  renderer.render(scene, chase.camera);
  return { fov: +chase.camera.fov.toFixed(2), motes: kit.stats().motes, marks: drift.marks.size, calls: renderer.info.render.calls };
}

let film: { shot: Shot; t: number } | null = null;
/** For a clip or for watching live: `n` steps, then a picture. False once it is over. */
function roll(shot: Shot, n: number, first = false) {
  if (first || !film) {
    film = { shot, t: -.8 };
    begin(shot);
    put(racers[0], frameAt(film.t));
    racers[0].view.settle(racers[0].state);
    chase.snap(racers[0].state);
  }
  for (let i = 0; i < n; i++) {
    film.t += DT;
    const f = frameAt(film.t, shot.release);
    kart(racers[0], f, true, DT);
    finishFrame(f, [], shot, DT);
  }
  renderer.render(scene, chase.camera);
  return film.t < (shot.release ?? 2.2) + 2;
}

/** Eight karts in one corner, all charging, against the same eight only driving. */
function measure() {
  begin({});
  const ids = TRAILS.map((t) => t.id);
  racers.forEach((r, i) => fit(r, BODIES[i % 6].id, ids[i % 6]));
  const gl = renderer.getContext();
  const run = (mode: 'plain' | 'drift' | 'burst') => {
    drift.clear(); kit.clear();
    const times: number[] = [];
    let calls = 0, motes = 0;
    chase.snap(racers[0].state);
    for (let i = 0; i < 240; i++) {
      const t = 1 + (i % 72) / 60;
      const from = performance.now();
      racers.forEach((r, k) => {
        const f = frameAt(t + (k % 4) * .12, undefined, (k >> 2) * 3.2);
        const view = mode === 'plain' ? still_ : mode === 'drift' ? { ...f.drift, sliding: true, tier: (1 + (k % 3)) as 1 | 2 | 3, toNext: .5 } : { ...still_, burst: 3 as const, firing: true, left: .6 };
        // Without the slide there is no smoke either.
        const plain = mode === 'plain' ? { ...f, yaw: Math.atan2(f.vx, f.vz) } : f;
        kart(r, { ...plain, drift: view, power: Number(mode === 'burst') }, k === 0, DT);
      });
      finishFrame({ ...frameAt(t), drift: still_ }, padsAt(1), {}, DT);
      renderer.render(scene, chase.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (i >= 60) times.push(performance.now() - from);
      calls = Math.max(calls, renderer.info.render.calls);
      motes = Math.max(motes, kit.stats().motes);
    }
    times.sort((a, b) => a - b);
    return { mean: +(times.reduce((a, b) => a + b) / times.length).toFixed(2), p95: +times[Math.floor(times.length * .95)].toFixed(2), calls, motes };
  };
  run('drift');
  return { plain: run('plain'), drift: run('drift'), burst: run('burst'), plainAgain: run('plain'), driftAgain: run('drift'), size: `${innerWidth}x${innerHeight}`, memory: { ...renderer.info.memory } };
}
declare global { interface Window { drift: unknown } }
window.drift = { still, roll, measure, bodies: BODIES.map((b) => b.id), trails: ['none', ...TRAILS.map((t) => t.id)] };

if (!capture) {
  const LIVE: Record<string, Shot> = {
    'Purple, then let go': { release: 2.2, trail: 'afterburner' }, 'Orange, then let go': { release: 1.5, trail: 'starfall' }, 'Blue, then let go': { release: .9 },
    'Phantom': { release: 2.2, body: 'phantom', trail: 'live-wire' }, 'Bunker': { release: 2.2, body: 'bunker' },
  };
  const pick = document.getElementById('pick') as HTMLSelectElement;
  pick.append(...Object.keys(LIVE).map((k) => new Option(k)));
  let again = true;
  pick.onchange = () => { again = true; };
  addEventListener('resize', size);
  let last = performance.now(), due = 0;
  renderer.setAnimationLoop((now) => {
    due += Math.min(.1, (now - last) / 1000);
    last = now;
    const n = Math.floor(due / DT);
    due -= n * DT;
    if (n) again = !roll({ ...LIVE[pick.value], label: pick.value }, n, again);
  });
}
