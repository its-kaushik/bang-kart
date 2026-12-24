import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/800.css';
import { NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type Camera } from 'three';
import { buildArena } from '../src/client/arenaView';
import { BODIES } from '../src/client/bodies';
import { Graphics } from '../src/client/cel';
import { ChaseCamera } from '../src/client/chaseCamera';
import { HEADGEAR, PAINTS, PLAIN, WHEELS } from '../src/client/cosmetics';
import { DRIVERS } from '../src/client/drivers';
import { ELIMINATIONS, FLAIR_GAIN, FlairKit, isTrail, KEEPS, SHOW, soundBuffer, TRAILS, type EliminationId, type SoundCue, type Trail, type TrailId } from '../src/client/flair';
import { Wreck } from '../src/client/combat/wreck';
import { KartView } from '../src/client/kartView';
import { createKart, NO_INPUT } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';

type Look = { driver: string; body: string; headgear: string; wheels: string; paint: string };
const STOCK: Look = { driver: 'rookie', body: 'apex', headgear: 'none', wheels: 'stock', paint: 'original' };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

await Promise.all([document.fonts.load('800 24px "Baloo 2"'), document.fonts.load('600 14px "Baloo 2"')]);
const capture = location.search.includes('capture');
document.body.classList.toggle('capture', capture);

const scene = new Scene();
const graphics = new Graphics();
buildArena(scene, DEPOT_07, graphics).centre.visible = false;
const renderer = new WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true });
renderer.toneMapping = NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

// Sound. The preview plays cues itself, since the game's audio manager is not part of this task.
let context: AudioContext | null = null;
const loops = new Map<number, { source: AudioBufferSourceNode; gain: GainNode }>();
const hush = (key: number) => {
  const l = loops.get(key);
  if (!l || !context) return;
  loops.delete(key);
  l.gain.gain.setTargetAtTime(0, context.currentTime, .03);
  l.source.stop(context.currentTime + .2);
};
function hear({ key, phase, source }: SoundCue) {
  if (phase === 'stop') return hush(source);
  if (!context || !$<HTMLInputElement>('sound').checked) return;
  const id = key as TrailId | EliminationId;
  const node = new AudioBufferSourceNode(context, { buffer: soundBuffer(id), loop: isTrail(id) });
  const gain = new GainNode(context, { gain: isTrail(id) ? 0 : FLAIR_GAIN[id] });
  if (isTrail(id)) gain.gain.setTargetAtTime(FLAIR_GAIN[id], context.currentTime, .03);
  node.connect(gain).connect(context.destination);
  node.start();
  if (phase === 'start') loops.set(source, { source: node, gain });
}

const kit = new FlairKit(scene, graphics, { sound: hear, seed: 7 });
const wreck = new Wreck(scene, 0xff3024, graphics);
const kart = new KartView(0xd9402b, graphics, 0xff3024);
scene.add(kart.root);
const state = createKart(0, 0, 0);
function dress(look: Look) {
  const { driver, body, ...style } = look;
  kart.setBody(body);
  kart.setDriver(driver);
  kart.dress({ ...PLAIN, ...style });
  if (kart.bodyId !== body || kart.driverId !== driver) throw new Error('Unexpected fallback look');
}
/** The knockout as the game would show it: the kart goes, and debris stays only where the effect wants it. */
function knockOut(id: EliminationId, x = state.x, z = state.z, yaw = state.yaw) {
  const show = kit.eliminate(id, { x, z, yaw, kart })!;
  if (KEEPS[id].wreck) wreck.burst({ ...state, x, z, yaw }, 0, 0, kart.bodyId, kart.debris());
  return show;
}

// Captures: fixed steps and a fixed seed, so that a sheet can be redone.

const DT = 1 / 60;
const fixed = (fov: number, from: [number, number, number], to: [number, number, number]) => (aspect: number) => {
  const c = new PerspectiveCamera(fov, aspect, .1, 420);
  c.position.set(...from).add(new Vector3(state.x, 0, state.z));
  c.lookAt(to[0] + state.x, to[1], to[2] + state.z);
  return c;
};
type View = 'chase' | 'close' | 'side' | 'front' | 'rear' | 'near';
const chase = new ChaseCamera([]);
const VIEWS: Record<View, (aspect: number) => Camera> = {
  chase(aspect) { chase.camera.aspect = aspect; chase.camera.updateProjectionMatrix(); return chase.camera; },
  // The same camera, cropped to the kart so that a sheet shows some detail.
  close(aspect) { const { camera } = chase; camera.aspect = aspect; camera.setViewOffset(1000, 1000, 230, 380, 540, 540); return camera; },
  side: fixed(36, [6.6, 2.4, -3.6], [0, .8, -1.7]),
  rear: fixed(40, [2.6, 2.5, -7.4], [0, .7, -1]),
  near: fixed(34, [1.9, 2.3, 5.6], [0, 1.85, 0]),
  front: fixed(38, [2.6, 2.6, 7.2], [0, 1.75, 0]),
};
interface Tile { id: TrailId | EliminationId; view: View; at?: number; look?: Partial<Look>; label: string; power?: number; calm?: boolean }
const SPEED = 20;
let trail: Trail | null = null;

/** Runs an effect from a clean start to `at` seconds and leaves it on screen. */
function stage({ id, view, at = .8, look, power = 1, calm = false }: Tile, aspect: number, after?: (step: number) => void) {
  kit.clear();
  wreck.clear();
  trail?.release();
  trail = null;
  kit.calm = kart.calm = calm;
  dress({ ...STOCK, ...look });
  kart.root.visible = true;
  const moving = isTrail(id);
  chase.camera.clearViewOffset();
  Object.assign(state, createKart(0, moving ? -SPEED * at + 8 : 0, 0), { vz: moving ? SPEED : 0 });
  chase.snap(state);
  kart.settle(state);
  if (moving) for (let i = 0; i < 60; i++) chase.update({ ...state }, DT);
  const eye = new Vector3();
  VIEWS[view](aspect).getWorldPosition(eye);
  kart.update(state, NO_INPUT, DT, 0);
  if (moving) trail = kit.trail(id, kart.bodyId);
  else {
    // The effect turns to face the camera, so it has to know where that is first.
    kit.update(0, eye);
    knockOut(id);
    kart.root.visible = false;
  }
  for (let i = 0; i < Math.round(at / DT); i++) {
    if (moving) {
      state.z += SPEED * DT;
      chase.update(state, DT);
    }
    VIEWS[view](aspect).getWorldPosition(eye);
    kart.update(state, { ...NO_INPUT, throttle: moving }, DT, i * DT);
    trail?.update(DT, state, power);
    kit.update(DT, eye);
    wreck.update(DT);
    after?.(i);
  }
  return VIEWS[view](aspect);
}

const T = TRAILS, E = ELIMINATIONS;
const looks: Partial<Look>[] = [
  { driver: 'raccoon', body: 'viper', headgear: 'crooked-crown', wheels: 'jelly-pop', paint: 'galaxy' },
  { driver: 'cyber-ninja', body: 'phantom', headgear: 'glitch-halo', wheels: 'neon-circuit', paint: 'neon-tokyo' },
  { driver: 'goldfish', body: 'checkout', headgear: 'periscope', wheels: 'donut-drift', paint: 'liquid-chrome' },
  { driver: 'monitor-head', body: 'bunker', headgear: 'wind-up', wheels: 'lava-flow', paint: 'carbon-phantom' },
  { driver: 'rookie', body: 'apex', headgear: 'turbo-prop', wheels: 'pole-position', paint: 'comic-chaos' },
  { driver: 'frog', body: 'ruckus', headgear: 'duck-pilot', wheels: 'road-spikes', paint: 'molten-core' },
];
const beats = [.12, .4, .8, 1.2, 1.5, 1.75];
interface Sheet { cols: number; w: number; h: number; tiles: Tile[] }
const SHEETS: Record<string, Sheet> = {
  'trails-chase': { cols: 3, w: 620, h: 350, tiles: T.map((t, i) => ({ id: t.id, view: 'chase', look: looks[i], label: t.name + ' · chase view' })) },
  trails: { cols: 3, w: 620, h: 420, tiles: T.map((t) => ({ id: t.id, view: 'close', label: t.name })) },
  'trails-side': { cols: 3, w: 620, h: 400, tiles: T.map((t, i) => ({ id: t.id, view: 'side', look: looks[i], label: t.name })) },
  'trails-karts': { cols: 6, w: 330, h: 270, tiles: BODIES.flatMap((b) => T.map((t): Tile => ({ id: t.id, view: 'rear', look: { body: b.id }, label: `${b.name} · ${t.name}` }))) },
  'trails-power': { cols: 6, w: 330, h: 270, tiles: [.25, .6, 1].flatMap((power) => T.map((t): Tile => ({ id: t.id, view: 'close', power, label: `${t.name} ${power * 100}%` }))) },
  eliminations: { cols: 3, w: 620, h: 480, tiles: E.map((e, i) => ({ id: e.id, view: 'front', at: [.6, 1.1, .85, .55, .72, .95][i], look: looks[i], label: e.name })) },
  'eliminations-chase': { cols: 3, w: 620, h: 420, tiles: E.map((e, i) => ({ id: e.id, view: 'chase', at: [.6, 1.1, .85, .55, .72, .95][i], look: looks[i], label: e.name + ' · chase view' })) },
  'eliminations-time': { cols: 6, w: 330, h: 290, tiles: E.flatMap((e, i) => beats.map((at): Tile => ({ id: e.id, view: 'front', at, look: looks[i], label: `${e.name} ${at.toFixed(2)} s` }))) },
  souls: { cols: 6, w: 330, h: 330, tiles: DRIVERS.map((d) => ({ id: 'soul-departure', view: 'near', at: .95, look: { driver: d.id }, label: d.name })) },
  'soul-hats': { cols: 6, w: 330, h: 330, tiles: DRIVERS.map((d, i) => ({ id: 'soul-departure', view: 'near', at: .95, look: { driver: d.id, headgear: HEADGEAR[i % 6].id }, label: d.name })) },
  'rip-hats': { cols: 6, w: 330, h: 330, tiles: HEADGEAR.map((h) => ({ id: 'rip', view: 'near', at: 1.2, look: { headgear: h.id }, label: h.name })) },
  carried: { cols: 6, w: 330, h: 330, tiles: (['alien-abduction', 'black-hole'] as const).flatMap((id) => BODIES.map((b, i): Tile => ({ id, view: 'front', at: id === 'black-hole' ? .55 : .75, look: { ...looks[i], body: b.id }, label: b.name }))) },
  calm: { cols: 6, w: 330, h: 290, tiles: [...T, ...E].map((e, i) => ({ id: e.id, view: i < 6 ? 'close' : 'front', at: i < 6 ? .8 : .7, calm: true, label: e.name + ' · reduced' })) },
};

const sheet = $<HTMLCanvasElement>('sheet');
function drawSheet(id: string) {
  const { cols, w, h, tiles } = SHEETS[id];
  const ctx = sheet.getContext('2d')!;
  sheet.width = cols * w;
  sheet.height = Math.ceil(tiles.length / cols) * h;
  renderer.setPixelRatio(2);
  renderer.setSize(w, h, false);
  graphics.setInk(1.4);
  tiles.forEach((tile, i) => {
    renderer.render(scene, stage(tile, w / h));
    const x = i % cols * w, y = Math.floor(i / cols) * h;
    ctx.fillStyle = '#11162b';
    ctx.fillRect(x, y, w, h);
    ctx.drawImage(renderer.domElement, x + 2, y + 2, w - 4, h - 4);
    ctx.font = '800 17px "Baloo 2"';
    ctx.beginPath();
    ctx.roundRect(x + 7, y + 6, ctx.measureText(tile.label).width + 20, 27, 9);
    ctx.fill();
    ctx.fillStyle = '#fff4d9';
    ctx.fillText(tile.label, x + 17, y + 25);
  });
  return { x: 0, y: 0, width: sheet.width, height: sheet.height };
}

/** Waits for the GPU, so that a timing covers the drawing as well as the script. */
const settle = () => { const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };

/** Draw calls, timings and resource counts, all from this page. */
function measure() {
  renderer.setPixelRatio(1);
  renderer.setSize(1920, 1080, false);
  graphics.setInk(1);
  const eye = new Vector3(0, 3.5, -6.9);
  const shot = (camera: Camera) => { renderer.render(scene, camera); return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; };
  const clock = (fn: () => void) => { const t = performance.now(); fn(); return performance.now() - t; };
  // First use after `prepare`, each in the state a player would meet it.
  dress({ ...STOCK, ...looks[0] });
  renderer.render(scene, chase.camera);
  const prepareMs = +clock(() => { kit.prepare(renderer, scene, chase.camera, [...T, ...E].map((e) => e.id), kart); settle(); }).toFixed(1);
  const firstMs = Object.fromEntries(E.map(({ id }) => [id, +clock(() => { kit.eliminate(id, { x: 0, z: 0, yaw: 0, kart }); kit.update(DT, eye); renderer.render(scene, chase.camera); settle(); }).toFixed(1)]));
  kit.clear();

  const cost = Object.fromEntries([...T, ...E].map(({ id }) => {
    let calls = 0, triangles = 0, motes = 0;
    stage({ id, view: 'chase', at: 1.8, look: looks[0], label: '' }, 16 / 9, (i) => {
      motes = Math.max(motes, kit.stats().motes);
      if (i % 6) return;
      const on = shot(chase.camera);
      kit.root.visible = false;
      const off = shot(chase.camera);
      kit.root.visible = true;
      calls = Math.max(calls, on.calls - off.calls);
      triangles = Math.max(triangles, on.triangles - off.triangles);
    });
    // Script alone, over 20 plays, since one frame is too short for the clock.
    trail?.release();
    trail = null;
    const runs = 20, steps = Math.floor(SHOW / DT);
    const startMs = isTrail(id) ? 0 : clock(() => { for (let r = 0; r < runs; r++) kit.eliminate(id, { x: 0, z: 0, yaw: 0, kart })!.stop(); }) / runs;
    kit.clear();
    const frameMs = clock(() => {
      for (let r = 0; r < runs; r++) {
        const line = isTrail(id) ? kit.trail(id, 'viper') : null;
        if (!isTrail(id)) kit.eliminate(id, { x: 0, z: 0, yaw: 0, kart });
        for (let i = 0; i < steps; i++) { line?.update(DT, { x: 0, z: i * DT * SPEED, yaw: 0, vx: 0, vz: SPEED }, 1); kit.update(DT, eye); }
        line?.release();
      }
    }) / runs / steps;
    kit.clear();
    return [id, { calls, triangles, pieces: motes, startMs: +startMs.toFixed(2), frameMs: +frameMs.toFixed(3) }];
  }));

  // Six trails and eight knockouts together, against the same view without them.
  const busy = (on: boolean) => {
    kit.clear();
    const lines = on ? T.map((t, i) => kit.trail(t.id, BODIES[i].id)!) : [];
    if (on) for (let i = 0; i < 8; i++) kit.eliminate(E[i % 6].id, { x: (i - 3.5) * 2.4, z: 7, yaw: i, kart });
    const times: number[] = [];
    for (let i = 0; i < 100; i++) times.push(clock(() => {
      lines.forEach((l, k) => l.update(DT, { x: (k - 2.5) * 3, z: 2 + i * .02, yaw: 0, vx: 0, vz: 14 }, 1));
      kit.update(DT, chase.camera.position);
      renderer.render(scene, chase.camera);
      settle();
    }));
    for (const l of lines) l.release();
    kit.clear();
    times.sort((x, y) => x - y);
    return { mean: +(times.reduce((x, y) => x + y) / 100).toFixed(2), p95: +times[95].toFixed(2) };
  };
  Object.assign(state, createKart(0, 0, 0));
  chase.camera.clearViewOffset();
  chase.snap(state);
  busy(true);
  const frame1080p = { without: busy(false), with: busy(true), withoutAgain: busy(false), withAgain: busy(true) };
  return { prepareMs, firstMs, cost, frame1080p };
}

/** Resource counts over repeated play with changing looks. The first passes fill the shared caches. */
function memory() {
  const passes = [];
  for (let pass = 0; pass < 24; pass++) {
    for (const [i, { id }] of [...T, ...E, ...E, ...T].entries()) {
      renderer.render(scene, stage({ id, view: 'chase', at: [.1, 1.9, .3][(i + pass) % 3], look: { ...looks[(i + pass) % 6], driver: DRIVERS[(i * 5 + pass) % 12].id }, label: '' }, 16 / 9));
    }
    kit.clear();
    renderer.render(scene, chase.camera);
    const { trails: _, ...left } = kit.stats();
    passes.push({ ...renderer.info.memory, programs: renderer.info.programs!.length, ...left });
  }
  return passes;
}

declare global { interface Window { flair: unknown } }
window.flair = { SHEETS: Object.keys(SHEETS), drawSheet, measure, memory, kit, soundBuffer, ids: [...T, ...E].map((e) => e.id) };

if (!capture) {
  // Interactive page.
  const options = (id: string, list: readonly { id: string; name: string }[]) => {
    $<HTMLSelectElement>(id).append(...list.map((o) => new Option(o.name, o.id)));
    $(id).addEventListener('change', () => { look[id as keyof Look] = $<HTMLSelectElement>(id).value; dress(look); trail?.setBody(look.body); });
  };
  const look: Look = { ...STOCK };
  options('driver', DRIVERS);
  options('body', BODIES);
  options('headgear', [{ id: 'none', name: 'None' }, ...HEADGEAR]);
  options('wheels', [{ id: 'stock', name: 'Stock' }, ...WHEELS]);
  options('paint', [{ id: 'original', name: 'Original' }, ...PAINTS]);
  let picked: TrailId | EliminationId = 'afterburner', wait = 0, down = 0, angle = 0;
  const show = (id: TrailId | EliminationId) => {
    picked = id;
    kit.clear();
    wreck.clear();
    trail?.release();
    trail = isTrail(id) ? kit.trail(id, look.body) : null;
    wait = isTrail(id) ? 0 : .35;
    down = 0;
    kart.root.visible = true;
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-id]')) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  };
  for (const [box, list] of [['trails', T], ['eliminations', E]] as const) $(box).append(...list.map(({ id, name }) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.dataset.id = id;
    b.onclick = () => show(id);
    return b;
  }));
  $('clear').onclick = () => { trail?.release(); trail = null; kit.clear(); wreck.clear(); wait = Infinity; down = 0; kart.root.visible = true; };
  $('stress').onclick = () => {
    for (let i = 0; i < 8; i++) knockOut(E[i % 6].id, state.x + Math.sin(i / 8 * 6.28) * 6, state.z + Math.cos(i / 8 * 6.28) * 6, i);
  };
  $('sound').onchange = () => {
    context ??= new AudioContext();
    if ($<HTMLInputElement>('sound').checked) { void context.resume(); if (trail) show(picked); } else for (const key of [...loops.keys()]) hush(key);
  };
  const calmly = $<HTMLInputElement>('calm');
  calmly.checked = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const view = renderer.domElement, orbit = { yaw: 2.6, pitch: .3, far: 7.5 };
  const camera = new PerspectiveCamera(45, 1, .1, 420);
  view.onpointermove = (ev) => {
    if (!ev.buttons) return;
    $<HTMLSelectElement>('camera').value = 'orbit';
    orbit.yaw -= ev.movementX * .008;
    orbit.pitch = Math.min(1.3, Math.max(.05, orbit.pitch + ev.movementY * .006));
  };
  view.onpointerdown = (ev) => view.setPointerCapture(ev.pointerId);
  view.addEventListener('wheel', (ev) => { ev.preventDefault(); orbit.far = Math.min(18, Math.max(3.5, orbit.far * (1 + ev.deltaY * .001))); }, { passive: false });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { trail?.cut(); void context?.suspend(); } else void context?.resume(); });
  const RADIUS = 9;
  let last = performance.now(), time = 0, spent = 0;
  chase.snap(state);
  show(picked);
  renderer.setAnimationLoop((now) => {
    const real = Math.min(.1, (now - last) / 1000);
    last = now;
    const dt = real * Number($<HTMLSelectElement>('speed').value);
    time += dt;
    kit.calm = kart.calm = calmly.checked;
    const w = view.clientWidth, h = view.clientHeight, ratio = Math.min(devicePixelRatio, 1.5);
    if (view.width !== Math.floor(w * ratio) || view.height !== Math.floor(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }
    if (isTrail(picked) && dt > 0) {
      // Laps a circle, so the trail is also seen in a turn.
      angle += 15 / RADIUS * dt;
      Object.assign(state, { x: Math.sin(angle) * RADIUS, z: Math.cos(angle) * RADIUS, yaw: angle + Math.PI / 2, vx: Math.cos(angle) * 15, vz: -Math.sin(angle) * 15 });
    } else if (dt > 0) {
      Object.assign(state, { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 });
      // The game's own rhythm: gone for two seconds, then back.
      if (down > 0) { if ((down -= dt) <= 0) { kart.root.visible = true; wait = 1; } } else if ((wait -= dt) <= 0) {
        knockOut(picked as EliminationId);
        kart.root.visible = false;
        down = 2;
      }
    }
    if (dt > 0) kart.update(state, { ...NO_INPUT, throttle: isTrail(picked), steer: 0 }, dt, time);
    if (dt > 0) chase.update(state, dt);
    let lens: PerspectiveCamera = chase.camera;
    if ($<HTMLSelectElement>('camera').value === 'orbit') {
      lens = camera;
      const flat = Math.cos(orbit.pitch) * orbit.far;
      camera.position.set(state.x + Math.sin(orbit.yaw + state.yaw) * flat, .8 + Math.sin(orbit.pitch) * orbit.far, state.z + Math.cos(orbit.yaw + state.yaw) * flat);
      camera.lookAt(state.x, 1.2, state.z);
    }
    lens.aspect = w / h;
    lens.updateProjectionMatrix();
    const start = performance.now();
    if (dt > 0) {
      trail?.update(dt, state, Number($<HTMLInputElement>('power').value));
      kit.update(dt, lens.position);
      wreck.update(dt);
    }
    spent += (performance.now() - start - spent) * .05;
    renderer.render(scene, lens);
    const s = kit.stats(), { calls } = renderer.info.render, { geometries, textures } = renderer.info.memory;
    $('stats').textContent = `effect script ${spent.toFixed(2)} ms\ndraw calls ${calls}\npieces ${s.motes}, knockouts ${s.shows}\npools ${s.pools}, materials lent ${s.lent}\ngeometries ${geometries}, textures ${textures}\nknockout length ${SHOW} s of 2 s`;
  });
}
