import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '../src/client/style.css';
import { NeutralToneMapping, PCFShadowMap, Scene, WebGLRenderer } from 'three';
import { buildArena } from '../src/client/arenaView';
import { BODIES } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { ChaseCamera } from '../src/client/chaseCamera';
import { CombatHud } from '../src/client/combat/hud';
import { FlairKit, TRAILS, type Trail } from '../src/client/flair';
import { KartView } from '../src/client/kartView';
import { addFighter, createWorld, equip } from '../src/shared/combat/world';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { frameAt, LENGTH } from '../tests/boostFixture';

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
const chase = new ChaseCamera(DEPOT_07.solids);
interface Racer { view: KartView; state: KartState; trail: Trail }
const racer = (paint: number, accent: number): Racer => {
  const view = new KartView(paint, graphics, accent);
  scene.add(view.root);
  return { view, state: createKart(0, 0, 0), trail: kit.stock('apex') };
};
const mine = racer(0xd9402b, 0xff3024), rival = racer(0x20a3a0, 0x20a3a0);

export interface Shot {
  trail?: string; body?: string; /** Seconds into the strip. */ at?: number;
  /** Shows a rival with this trail, this far ahead and to the side. The rival boosts and you do not. */
  rival?: { trail: string; ahead: number; side: number; body?: string };
  label?: string;
}
const LANE = { z: 31, yaw: Math.PI / 2, end: 6 };
let elapsed = 0;

function fit(r: Racer, trail: string, body: string) {
  r.trail.release();
  r.view.setBody(body);
  r.trail = kit.trail(trail, body) ?? kit.stock(body);
}
function put(r: Racer, x: number, z: number, speed: number) {
  Object.assign(r.state, createKart(x, z, LANE.yaw), { vx: speed });
}
/** One frame of the strip. */
function step(t: number, x: number, shot: Shot, dt = DT) {
  const f = frameAt(t);
  const watching = !!shot.rival;
  put(mine, x, LANE.z, f.speed);
  hud.boost = () => (watching ? { fuel: 1, power: 0, spent: false } : f);
  chase.boost = watching ? 0 : f.power;
  chase.update(mine.state, dt);
  elapsed += dt;
  mine.view.update(mine.state, { ...NO_INPUT, throttle: true }, dt, elapsed);
  mine.trail.update(dt, mine.state, watching ? 0 : f.power);
  if (shot.rival) {
    put(rival, x + shot.rival.ahead, LANE.z + shot.rival.side, f.speed);
    rival.view.update(rival.state, { ...NO_INPUT, throttle: true }, dt, elapsed);
    rival.trail.update(dt, rival.state, f.power);
  }
  kit.update(dt, chase.camera.position);
  me.kart = mine.state;
  hud.update(me, LANE.yaw, dt);
}
function size() {
  renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  chase.camera.aspect = innerWidth / innerHeight;
  chase.camera.updateProjectionMatrix();
}
function begin(shot: Shot, x: number) {
  kit.clear();
  kit.calm = mine.view.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  fit(mine, shot.trail ?? 'none', shot.body ?? 'apex');
  rival.view.root.visible = !!shot.rival;
  if (shot.rival) fit(rival, shot.rival.trail, shot.rival.body ?? 'apex');
  hud.reset();
  size();
  put(mine, x, LANE.z, 22);
  mine.view.settle(mine.state);
  chase.snap(mine.state);
  document.getElementById('fixture')!.textContent = `Fixture values, not live play${shot.label ? ' · ' + shot.label : ''}`;
}
/** Metres covered between two moments of the strip. */
const covered = (from: number, to: number) => { let d = 0; for (let t = from; t < to - 1e-6; t += DT) d += frameAt(t).speed * DT; return d; };

/** Plays the strip up to `at` and leaves that frame on screen. */
function still(shot: Shot) {
  const at = shot.at ?? 1.9, from = Math.max(0, at - 1.7);
  let x = LANE.end - covered(from, at);
  begin(shot, x);
  // Lets the camera settle at cruising speed first.
  for (let i = 0; i < 90; i++) chase.update(mine.state, DT);
  for (let t = from; t < at - 1e-6; t += DT) { x += frameAt(t).speed * DT; step(t, x, shot); }
  renderer.render(scene, chase.camera);
  return { fov: chase.camera.fov, motes: kit.stats().motes, meter: document.querySelector<HTMLElement>('#hud .boost')!.dataset.state };
}
let film: { shot: Shot; t: number; x: number } | null = null;
/** For a clip: one call per picture, `n` steps each. Loops back along the lane before the wall. */
function roll(shot: Shot, n: number, first = false) {
  if (first || !film) {
    film = { shot, t: 0, x: -40 };
    begin(shot, film.x);
    for (let i = 0; i < 90; i++) chase.update(mine.state, DT);
  }
  for (let i = 0; i < n; i++) {
    film.t += DT;
    film.x += frameAt(film.t).speed * DT;
    step(film.t, film.x, shot);
    if (film.x > 34) { film.x = -40; put(mine, film.x, LANE.z, 22); chase.camera.updateMatrixWorld(); }
  }
  renderer.render(scene, chase.camera);
  return film.t < LENGTH;
}
/** Cost of drawing eight boosting karts, against the same karts without boost. */
function measure() {
  size();
  const eight = Array.from({ length: 8 }, (_, i) => { const r = racer(0xd9402b, 0xff3024); fit(r, ['none', ...TRAILS.map((t) => t.id), 'afterburner'][i], BODIES[i % 6].id); return r; });
  const gl = renderer.getContext();
  const run = (power: number) => {
    const times: number[] = [];
    let calls = 0;
    for (let i = 0; i < 180; i++) {
      eight.forEach((r, k) => { put(r, -10 + (k % 4) * 5, 27 + (k >> 2) * 5, 30); r.view.update(r.state, NO_INPUT, DT, i * DT); });
      put(mine, -18, 31, 30);
      chase.update(mine.state, DT);
      const from = performance.now();
      for (const r of eight) r.trail.update(DT, r.state, power);
      kit.update(DT, chase.camera.position);
      renderer.render(scene, chase.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (i >= 60) times.push(performance.now() - from);
      calls = renderer.info.render.calls;
    }
    times.sort((a, b) => a - b);
    return { mean: +(times.reduce((a, b) => a + b) / times.length).toFixed(2), p95: +times[Math.floor(times.length * .95)].toFixed(2), calls };
  };
  run(1);
  const out = { off: run(0), on: run(1), offAgain: run(0), onAgain: run(1), size: `${innerWidth}x${innerHeight}` };
  for (const r of eight) { r.trail.release(); r.view.release(); }
  return out;
}
declare global { interface Window { boost: unknown } }
window.boost = { still, roll, measure, trails: ['none', ...TRAILS.map((t) => t.id)], bodies: BODIES.map((b) => b.id) };

if (!capture) {
  const pick = document.getElementById('pick') as HTMLSelectElement;
  pick.append(...[{ id: 'none', name: 'Stock' }, ...TRAILS].map((t) => new Option(t.name, t.id)));
  let again = true;
  pick.onchange = () => { again = true; };
  addEventListener('resize', size);
  let last = performance.now(), due = 0;
  renderer.setAnimationLoop((now) => {
    due += Math.min(.1, (now - last) / 1000);
    last = now;
    const n = Math.floor(due / DT);
    due -= n * DT;
    if (n) again = !roll({ trail: pick.value }, n, again);
  });
}
