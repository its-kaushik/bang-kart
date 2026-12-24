import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/devanagari-800.css';
import './style.css';
import { NeutralToneMapping, PCFShadowMap, PMREMGenerator, Scene, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FixedLoop } from '../shared/fixedLoop';
import { createEvents, createKart, forwardSpeed, NO_INPUT, sideSpeed, stepKart, type KartInput, type KartState } from '../shared/kart';
import { DEPOT_07 } from '../shared/map';
import { lerp } from '../shared/math';
import { SIM } from '../shared/tuning';
import { buildArena } from './arenaView';
import { Graphics } from './cel';
import { ChaseCamera } from './chaseCamera';
import { Effects } from './effects';
import { Keyboard } from './input';
import { KartView } from './kartView';
import { softDisc } from './textures';
import { DebugReadout, fail, Ui } from './ui';

const MAX_PIXEL_RATIO = 1.5;

async function start() {
  // Signs are drawn to canvas, so the fonts must be ready. Never block play on them.
  await Promise.race([
    Promise.all([document.fonts.load('800 40px "Baloo 2"', 'DEPOT 07'), document.fonts.load('800 40px "Baloo 2"', 'डिपो')]),
    new Promise((r) => setTimeout(r, 1500)),
  ]).catch(() => undefined);

  const canvas = document.getElementById('view') as HTMLCanvasElement;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    fail('Kart Arena needs WebGL 2. Turn on hardware acceleration in your browser settings, or try another browser.');
    return;
  }
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  if (import.meta.env.DEV) {
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.28;
    pmrem.dispose();
  }

  const graphics = new Graphics();
  buildArena(scene, DEPOT_07, graphics);
  const disc = softDisc();
  const view = new KartView(0xd9402b, disc, graphics);
  scene.add(view.root);
  const effects = new Effects(scene, disc);
  const chase = new ChaseCamera(DEPOT_07.solids);

  const spawn = DEPOT_07.spawns[0];
  const kart = createKart(spawn.x, spawn.z, spawn.yaw);
  const previous: KartState = { ...kart };
  const shown: KartState = { ...kart };
  const events = createEvents();
  const loop = new FixedLoop();
  let ticks = 0;
  let input: KartInput = { ...NO_INPUT };
  let script: ((tick: number) => KartInput) | null = null;

  const reset = () => {
    Object.assign(kart, createKart(spawn.x, spawn.z, spawn.yaw));
    Object.assign(previous, kart);
    Object.assign(shown, kart);
    loop.reset();
    effects.clear();
    view.settle(kart);
    chase.snap(kart);
  };
  const ui = new Ui({
    reset,
    menuChanged: (open) => {
      keyboard.enabled = !open;
      keyboard.clear();
    },
  });
  const keyboard = new Keyboard({ reset, menu: () => ui.setMenu(!ui.menuOpen) });

  const resize = () => {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    chase.camera.aspect = innerWidth / innerHeight;
    chase.camera.updateProjectionMatrix();
    effects.resize(innerHeight * ratio);
  };
  addEventListener('resize', resize);
  resize();
  reset();

  // Warm the original shaders before play so the first F1 doesn't stall a turn.
  if (import.meta.env.DEV) {
    graphics.set(false);
    renderer.compile(scene, chase.camera);
  }
  graphics.set(true);

  const tick = () => {
    Object.assign(previous, kart);
    if (script) input = script(ticks);
    stepKart(kart, input, DEPOT_07.solids, SIM.dt, events);
    if (events.impact > 3) view.hit(events.impact);
    effects.tick(kart, input, events, ticks++);
  };

  const debug = import.meta.env.DEV ? new DebugReadout() : null;
  debug?.graphics(graphics.cel);
  // Development only: ?fps=30 caps rendering to compare feel at lower frame rates.
  const cap = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('fps')) || 0 : 0;
  let last = performance.now();
  let cpu = 0;
  let clock = 0;

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (cap && now - last < 1000 / cap - 3) return;
    const elapsed = Math.max(0, now - last);
    last = now;
    const dt = Math.min(elapsed / 1000, SIM.maxCatchUp);
    const begin = performance.now();

    if (!ui.menuOpen) {
      clock += dt;
      if (!script) input = keyboard.read();
      const alpha = loop.advance(dt, tick);
      for (const key of Object.keys(shown) as (keyof KartState)[]) shown[key] = lerp(previous[key], kart[key], alpha);
      view.update(shown, input, dt, clock);
      effects.frame(dt);
      chase.update(shown, dt);
    }
    renderer.render(scene, chase.camera);
    cpu = lerp(cpu, performance.now() - begin, 0.1);
    debug?.frame(elapsed, cpu, () =>
      `speed  ${forwardSpeed(kart).toFixed(1)} m/s\nslide  ${sideSpeed(kart).toFixed(1)} m/s\ndraws  ${renderer.info.render.calls}  tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k`);
  };
  requestAnimationFrame(frame);

  if (import.meta.env.DEV) {
    addEventListener('keydown', event => {
      if (event.code !== 'F1' && event.code !== 'F2') return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      if (event.repeat) return;
      graphics.set(event.code === 'F2');
      debug?.graphics(graphics.cel);
    });
    Object.assign(window, {
      kartDev: {
        state: () => ({ ...kart, ticks, speed: forwardSpeed(kart), camera: chase.camera.position.toArray(), menu: ui.menuOpen }),
        input: () => keyboard.read(),
        place: (x: number, z: number, yaw: number) => {
          Object.assign(kart, createKart(x, z, yaw));
          Object.assign(previous, kart);
          loop.reset();
          chase.snap(kart);
        },
        script: (fn: ((tick: number) => KartInput) | null) => { ticks = 0; script = fn; },
        info: () => ({ ...renderer.info.render, ...renderer.info.memory, cel: graphics.cel }),
      },
    });
  }
}

void start();
