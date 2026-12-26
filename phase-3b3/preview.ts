import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '../src/client/style.css';
import { NeutralToneMapping, PCFShadowMap, Scene, WebGLRenderer } from 'three';
import { buildArena } from '../src/client/arenaView';
import { BODIES } from '../src/client/bodies';
import type { RewardReason } from '../src/client/boost/rewards';
import { Graphics } from '../src/client/cel';
import { ChaseCamera } from '../src/client/chaseCamera';
import { CombatFx } from '../src/client/combat/fx';
import { CombatHud } from '../src/client/combat/hud';
import { CameraShake } from '../src/client/combat/shake';
import { DriftFx } from '../src/client/drift/driftFx';
import { FlairKit, TRAILS, type Trail } from '../src/client/flair';
import { HeatFx, rattleOf } from '../src/client/heat/heatFx';
import type { HeatView } from '../src/client/heat/view';
import { KartView } from '../src/client/kartView';
import { RamFx } from '../src/client/ram/ramFx';
import { severityOf, shakeOf } from '../src/client/ram/view';
import { addFighter, createWorld, equip } from '../src/shared/combat/world';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { heatAt, ramAt, ramOf, type Pose, type RamKind } from '../tests/ramFixture';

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
const drift = new DriftFx(scene, kit), ramFx = new RamFx(kit), heatFx = new HeatFx(kit), fx = new CombatFx(scene), shake = new CameraShake();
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
  label?: string; body?: string; trail?: string; rivalBody?: string; rivalTrail?: string;
  /** Seconds after the hit, or after the tank ran dry. */
  at?: number;
  ram?: RamKind;
  /** The player is the kart being hit, or only watches from this far back along the lane. */
  asTarget?: boolean; watch?: number;
  /** Seconds into the overboost at which E is let go. */
  heat?: boolean; release?: number;
  /** Boost is pressed again at these times, while it is locked. */
  presses?: number[]; spent?: boolean;
  rewards?: { at: number; reason: RewardReason; share: number }[];
  hp?: number; quick?: boolean; fuel?: number;
  /** Looks from here, relative to the player's kart, instead of from behind it. */
  eye?: [number, number, number];
  hideHud?: boolean;
}
let elapsed = 0;
/** Whether this is the frame for `at`. Compared as whole frames, so rounding cannot skip or repeat it. */
const now = (t: number, at: number) => Math.round(t / DT) === Math.round(at / DT);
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
const IDLE = { sliding: false, tier: 0, toNext: 0, burst: 0, firing: false, left: 0 } as const;
function kart(r: Racer, p: Pose, power: number, heat: HeatView | null, mine: boolean, dt: number) {
  Object.assign(r.state, createKart(p.x, p.z, p.yaw), { vx: p.vx, vz: p.vz });
  r.view.calm = kit.calm;
  r.view.rattle = rattleOf(heat);
  r.view.update(r.state, { ...NO_INPUT, throttle: true }, dt, elapsed);
  r.trail.update(dt, r.state, power);
  drift.update(dt, r.id, r.state, r.view.bodyId, IDLE, mine);
  ramFx.update(dt, r.id, r.state, r.view.bodyId, mine);
  heatFx.update(dt, r.id, r.state, r.view.bodyId, heat, mine);
}
/** One frame at `t`. Returns false once the strip is over. */
function step(shot: Shot, t: number, first: boolean) {
  const [one, two] = racers;
  let mine = one, power = 1, heat: HeatView | null = null, fuel = shot.fuel ?? .55, trying = true;
  if (shot.ram) {
    const { attacker, target } = ramAt(shot.ram, t);
    const boosting = shot.ram === 'bump' ? 0 : 1;
    power = Number(boosting && t < .1);
    const over = shot.ram === 'over' && t < .1 ? { heat: .7, over: true, lock: 0, lockFor: 5 } : null;
    if (shot.asTarget) mine = two;
    if (shot.watch !== undefined) {
      mine = racers[2];
      kart(mine, { x: -shot.watch, y: 0, z: 29, yaw: Math.PI / 2, vx: 0.01, vz: 0, air: 0 }, 0, null, true, DT);
    }
    kart(one, attacker, power, over, mine === one, DT);
    kart(two, target, shot.ram === 'mutual' ? power : 0, null, mine === two, DT);
    if (mine !== one) power = 0;
    heat = mine === one ? over : null;
    if (now(t, 0)) {
      const ram = ramOf(shot.ram);
      if (shot.ram === 'bump') {
        // What an ordinary bump already does in CombatView.
        fx.sparks(ram.x, .5, ram.z, Math.min(8, Math.round(ram.speed / 2)), 5);
        for (const r of [one, two]) r.view.hit(ram.speed);
      } else {
        ramFx.play(ram, mine === one || mine === two, one.state);
        const s = severityOf(ram);
        two.view.jolt(ram.nx, ram.nz, s);
        one.view.jolt(-ram.nx, -ram.nz, s * (ram.mutual ? 1 : .45));
        shake.add(shakeOf(ram, mine.id, Math.hypot(mine.state.x - ram.x, mine.state.z - ram.z)));
      }
    }
  } else {
    const f = shot.heat ? heatAt(t, shot.release) : { ...heatAt(t), power: 0, heat: { heat: 0, over: false, lock: 0, lockFor: 5 }, fuel };
    // Loops round one stretch of the lane, clear of the containers.
    const pose = { ...f.pose, x: f.pose.x - 22, z: 31 };
    ({ power, heat, fuel } = f);
    if (shot.quick) fuel = .3 + .07 * (t + 1);
    trying = shot.heat ? t < Math.min(2, shot.release ?? 9) || !!shot.presses?.some((p) => t >= p && t < p + .12) : false;
    kart(one, pose, power, heat, true, DT);
  }
  if (first) { mine.view.settle(mine.state); chase.snap(mine.state); }
  for (const r of shot.rewards ?? []) if (now(t, r.at)) hud.rewarded(r.reason, r.share);
  chase.boost = power;
  chase.update(mine.state, DT);
  if (shot.eye) {
    const { x, y, z } = mine.state;
    chase.camera.position.set(x + shot.eye[0], y + shot.eye[1], z + shot.eye[2]);
    chase.camera.lookAt(x, y + .7, z);
  }
  shake.apply(chase.camera, DT);
  chase.camera.updateMatrixWorld();
  kit.update(DT, chase.camera.position);
  drift.frame(DT); ramFx.frame(DT); fx.update(DT);
  hud.boost = () => ({ fuel, power, spent: !!shot.spent });
  hud.quick = () => !!shot.quick;
  me.kart = mine.state;
  me.hp = shot.hp ?? 100;
  hud.update(me, mine.state.yaw, DT, null, heat, trying);
  elapsed += DT;
}
function begin(shot: Shot) {
  kit.clear(); drift.clear(); ramFx.clear(); heatFx.clear(); fx.clear(); shake.clear(); hud.reset();
  elapsed = 0;
  kit.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const r of racers) r.view.root.visible = false;
  fit(racers[0], shot.body, shot.trail);
  if (shot.ram) fit(racers[1], shot.rivalBody ?? 'viper', shot.rivalTrail);
  if (shot.watch !== undefined) fit(racers[2]);
  document.getElementById('hud')!.hidden = !!shot.hideHud;
  document.getElementById('fixture')!.textContent = `STANDALONE PREVIEW · fixture values, not live play${shot.label ? ' · ' + shot.label : ''}`;
  size();
}
/** Plays the strip up to the moment asked for and leaves it on screen. */
function still(shot: Shot) {
  begin(shot);
  const from = -1, n = Math.round(((shot.at ?? .1) - from) / DT);
  for (let i = 0; i <= n; i++) step(shot, from + i * DT, i === 0);
  renderer.render(scene, chase.camera);
  return { motes: kit.stats().motes, calls: renderer.info.render.calls };
}
let film: { t: number } | null = null;
/** For a clip or for watching live: `n` steps, then a picture. False once it is over. */
function roll(shot: Shot, n: number, first = false) {
  if (first || !film) { begin(shot); film = { t: -1 }; step(shot, -1, true); }
  for (let i = 0; i < n; i++) step(shot, film.t += DT, false);
  renderer.render(scene, chase.camera);
  return film.t < (shot.ram ? 1.1 : shot.release ? 3 : shot.heat ? 8.2 : 3);
}

/** Eight karts round the camera: only boosting, then all in overboost, then ramming in pairs without a pause. */
function measure() {
  begin({});
  const ids = TRAILS.map((t) => t.id);
  racers.forEach((r, i) => fit(r, BODIES[i % 6].id, ids[i % 6]));
  const gl = renderer.getContext();
  const run = (mode: 'boost' | 'over' | 'ram') => {
    kit.clear(); ramFx.clear(); heatFx.clear(); drift.clear();
    const times: number[] = [];
    let calls = 0, motes = 0;
    for (let i = 0; i < 300; i++) {
      const from = performance.now(), t = i / 60;
      racers.forEach((r, k) => {
        const x = -24 + 26 * (t % 1) + (k % 4) * 4, z = 29 + (k >> 2) * 3;
        kart(r, { x, y: 0, z, yaw: Math.PI / 2, vx: 26, vz: 0, air: 0 }, 1, mode === 'over' ? { heat: .9, over: true, lock: 0, lockFor: 5 } : null, k === 0, DT);
      });
      if (mode === 'ram' && i % 24 === 0) for (let k = 0; k < 8; k += 2) {
        const { x, z } = racers[k].state;
        ramFx.play({ attacker: k, target: k + 1, x: x + 1, y: 0, z, nx: 1, nz: 0, speed: 36, mutual: true, over: true }, k === 0);
      }
      if (i === 0) chase.snap(racers[0].state);
      chase.update(racers[0].state, DT);
      kit.update(DT, chase.camera.position);
      drift.frame(DT); ramFx.frame(DT);
      elapsed += DT;
      renderer.render(scene, chase.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (i >= 60) times.push(performance.now() - from);
      calls = Math.max(calls, renderer.info.render.calls);
      motes = Math.max(motes, kit.stats().motes);
    }
    times.sort((a, b) => a - b);
    return { mean: +(times.reduce((a, b) => a + b) / times.length).toFixed(2), p95: +times[Math.floor(times.length * .95)].toFixed(2), calls, motes };
  };
  run('ram');
  return { boost: run('boost'), over: run('over'), ram: run('ram'), boostAgain: run('boost'), size: `${innerWidth}x${innerHeight}` };
}
declare global { interface Window { ram: unknown } }
window.ram = { still, roll, measure };

if (!capture) {
  const LIVE: Record<string, Shot> = {
    'Ram a rival': { ram: 'side', trail: 'afterburner', rewards: [{ at: .1, reason: 'ram', share: .15 }] }, 'Both boosting': { ram: 'mutual', trail: 'live-wire' }, 'Overboost ram': { ram: 'over' },
    'Get rammed': { ram: 'side', asTarget: true }, 'Ordinary bump': { ram: 'bump' },
    'Overheat': { heat: true, trail: 'starfall', presses: [4.5] }, 'Let go in time': { heat: true, release: 1.4 }, 'Overheat, Bunker': { heat: true, body: 'bunker' },
  };
  const pick = document.getElementById('pick') as HTMLSelectElement;
  pick.append(...Object.keys(LIVE).map((k) => new Option(k)));
  let again = true;
  pick.onchange = () => { again = true; };
  addEventListener('resize', size);
  let last = performance.now(), due = 0;
  renderer.setAnimationLoop((ms) => {
    due += Math.min(.1, (ms - last) / 1000);
    last = ms;
    const n = Math.floor(due / DT);
    due -= n * DT;
    if (n) again = !roll({ ...LIVE[pick.value], label: pick.value }, n, again);
  });
}
