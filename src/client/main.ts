import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/devanagari-800.css';
import './style.css';
import { NeutralToneMapping, PCFShadowMap, Scene, WebGLRenderer } from 'three';
import { FixedLoop } from '../shared/fixedLoop';
import type { WeaponId } from '../shared/combat/config';
import { fighterById, hurt } from '../shared/combat/damage';
import { addDummies, steerDummy } from '../shared/combat/practice';
import type { CombatInput } from '../shared/combat/types';
import { ITEM_IDS } from '../shared/combat/weapons';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../shared/combat/world';
import { createKart, forwardSpeed, sideSpeed, type KartInput } from '../shared/kart';
import { DEPOT_07, PAINT } from '../shared/map';
import { lerp } from '../shared/math';
import { SIM } from '../shared/tuning';
import { CombatAudio } from './audio/combatAudio';
import { GameAudio } from './audio/gameAudio';
import { bindMenuSounds } from './audio/menuSounds';
import { ENGINES } from './audio/engines';
import { AudioManager } from './audio/manager';
import { SettingsStore } from './audio/settings';
import { buildSoundSettings } from './audio/settingsPanel';
import { AudioTestPanel } from './audio/testPanel';
import { buildArena } from './arenaView';
import { BODIES } from './bodies';
import { Graphics } from './cel';
import { ChaseCamera } from './chaseCamera';
import { CombatHud } from './combat/hud';
import { CombatView } from './combat/combatView';
import { Cues } from './combat/cues';
import { PracticeTools } from './combat/practiceTools';
import { Effects } from './effects';
import { Garage } from './garage/garage';
import { Stage } from './garage/stage';
import { Keyboard } from './input';
import { softDisc } from './textures';
import { DebugReadout, fail, Ui } from './ui';

const MAX_PIXEL_RATIO = 1.5;
const RED = { paint: 0xd9402b, accent: 0xff3024 };
const DUMMY_COLOURS = [PAINT.teal, PAINT.orange, PAINT.pink, PAINT.green, PAINT.yellow];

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
  const graphics = new Graphics();
  const arena = buildArena(scene, DEPOT_07, graphics);
  const effects = new Effects(scene, softDisc());
  const chase = new ChaseCamera(DEPOT_07.solids);

  const spawn = DEPOT_07.spawns[0];
  const query = new URLSearchParams(location.search);
  const world = createWorld(DEPOT_07, Date.now());
  const player = addFighter(world, { name: 'You', at: spawn });
  const { kart } = player;
  // ?dummies=0 empties the arena for driving tests.
  const dummies = query.get('dummies') === '0' ? [] : addDummies(world);
  const combat = new CombatView(scene, graphics, world, player, chase, new CombatHud(), (f, i) => {
    const colour = DUMMY_COLOURS[(i - 1) % DUMMY_COLOURS.length];
    return f === player ? RED : { paint: colour, accent: colour };
  });
  const cues = new Cues(world, player.id);
  const audio = new AudioManager(new SettingsStore());
  const sound = new CombatAudio(audio, world, player, cues, (f) => combat.shownKart(f));
  const inputs = new Map<number, CombatInput>();
  const driving = new GameAudio(audio, world, player, {
    body: (f) => combat.bodyOf(f), shown: (f) => combat.shownKart(f), input: (f) => inputs.get(f.id),
  });
  void audio.makeSounds();
  buildSoundSettings(audio, () => driving.rev(combat.bodyOf(player)));
  bindMenuSounds(audio);
  // The game may stop ticking while the page is away, so it cannot be left to end its own loops.
  addEventListener('blur', () => cues.silence());
  document.addEventListener('visibilitychange', () => cues.silence());
  const loop = new FixedLoop();
  let ticks = 0;
  let input: CombatInput = { ...NO_COMBAT_INPUT };
  let script: ((tick: number) => KartInput & { fire?: boolean }) | null = null;

  const reset = () => {
    // A practice drill has its own starting spot.
    spawnFighter(world, player, player.home ?? spawn);
    combat.settle(player);
    cues.silence();
    loop.reset();
    effects.clear();
    combat.clear();
    chase.snap(kart);
  };
  const ui = new Ui({
    reset,
    menuChanged: (open) => {
      keyboard.enabled = !open;
      keyboard.clear();
      cues.silence();
      audio.effect(open ? 'ui_open' : 'ui_back');
    },
    garage: () => garage.enter(),
  });
  const keyboard = new Keyboard({ reset, menu: () => ui.setMenu(!ui.menuOpen) });

  const resize = () => {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    chase.camera.aspect = innerWidth / innerHeight;
    chase.camera.updateProjectionMatrix();
    effects.resize(innerHeight * ratio);
    garage.resize();
  };
  // Opens over the pause menu, which stays open underneath and keeps practice paused.
  const garage = new Garage(new Stage(renderer, scene, arena, graphics, RED), {
    enter: () => {
      keyboard.clear();
      cues.silence();
      audioTest.stop();
    },
    exit: () => {
      keyboard.clear();
      ui.focusGarage();
      audio.effect('ui_back');
    },
    picked: (slot, id) => (slot === 'body' ? driving.rev(id) : audio.effect('ui_select')),
    tryLook: (look) => {
      combat.setLook(player, look);
      ui.setMenu(false);
      audio.effect('ui_confirm');
    },
  });
  addEventListener('resize', resize);
  resize();
  reset();

  // Build every shader now, so the first explosion does not stall.
  renderer.compile(scene, chase.camera);

  const tick = () => {
    combat.beforeTick();
    if (script) input = { fire: false, ...script(ticks) };
    inputs.set(player.id, input);
    for (const d of dummies) inputs.set(d.fighter.id, steerDummy(d));
    stepWorld(world, inputs);
    combat.afterTick(inputs);
    cues.tick();
    driving.tick();
    if (player.alive) effects.tick(kart, input, player.contact, ticks);
    ticks++;
    // A tap counts once, even when several ticks share a frame.
    keyboard.ticked();
    if (!script) input = keyboard.read();
  };

  // Item picker, drills and dummy shots. Every build has them, so shared links play the same as a local one.
  const practice = new PracticeTools({
    scene, world, player, dummies, cues,
    busy: () => ui.menuOpen,
    moved: () => {
      for (const f of world.fighters) combat.settle(f);
      loop.reset();
      effects.clear();
      combat.clear();
      cues.silence();
      chase.snap(kart);
    },
  });

  audio.onLine((v) => practice.caption(v.line));
  const cameraYaw = () => {
    const e = chase.camera.matrixWorld.elements;
    return Math.atan2(-e[8], -e[10]);
  };
  const audioTest = new AudioTestPanel(audio, () => ({ x: kart.x, z: kart.z, yaw: cameraYaw() }),
    BODIES.map(({ id }) => ({ label: ENGINES[id].label, rev: () => driving.rev(id) })));

  const debug = new DebugReadout();
  // ?fps=30 caps rendering to compare feel at lower frame rates.
  const cap = Number(query.get('fps')) || 0;
  let last = performance.now();
  let cpu = 0;

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (cap && now - last < 1000 / cap - 3) return;
    const elapsed = Math.max(0, now - last);
    last = now;
    const dt = Math.min(elapsed / 1000, SIM.maxCatchUp);
    const begin = performance.now();

    if (!ui.menuOpen) {
      if (!script) input = keyboard.read();
      const alpha = loop.advance(dt, tick);
      combat.update(alpha, dt);
      effects.frame(dt);
      chase.update(combat.shownKart(player), dt);
      combat.afterCamera(dt);
      practice.frame(dt);
    }
    sound.frame(cameraYaw());
    driving.frame(dt, ui.menuOpen);
    audioTest.frame(dt);
    if (garage.open) garage.frame(dt);
    renderer.render(scene, garage.open ? garage.camera : chase.camera);
    cpu = lerp(cpu, performance.now() - begin, 0.1);
    debug.frame(elapsed, cpu, () =>
      `speed  ${forwardSpeed(kart).toFixed(1)} m/s\nslide  ${sideSpeed(kart).toFixed(1)} m/s\ndraws  ${renderer.info.render.calls}  tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k`);
  };
  requestAnimationFrame(frame);

  // 1 to 8 equip an item, 0 empties the slot.
  addEventListener('keydown', (event) => {
    const n = /^Digit([0-8])$/.exec(event.code)?.[1];
    if (!n || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target instanceof HTMLInputElement || ui.menuOpen || !player.alive) return;
    equip(player, n === '0' ? null : ITEM_IDS[Number(n) - 1]);
  });
  /** Every distinct geometry in the scene, seen yet or not. Constant unless something leaks. */
  const builtGeometries = () => {
    const all = new Set<unknown>();
    scene.traverse((o) => { if ('geometry' in o) all.add(o.geometry); });
    return all.size;
  };
  Object.assign(window, {
    kartDev: {
      state: () => ({ ...kart, ticks, speed: forwardSpeed(kart), camera: chase.camera.position.toArray(), menu: ui.menuOpen }),
      input: () => keyboard.read(),
      place: (x: number, z: number, yaw: number) => {
        Object.assign(kart, createKart(x, z, yaw));
        combat.snap(player);
        loop.reset();
        chase.snap(kart);
      },
      script: (fn: ((tick: number) => KartInput) | null) => { ticks = 0; script = fn; },
      /** A copy of the combat state, without the map. */
      combat: () => { const { arena: _, ...state } = world; return structuredClone({ ...state, me: player }); },
      practice,
      garage: () => garage.state(),
      /** Who sits in each kart, the player first. */
      drivers: () => world.fighters.map((f) => combat.driverOf(f)),
      /** Headgear, wheels, paint and colours on each kart. */
      styles: () => world.fighters.map((f) => ({ ...combat.styleOf(f) })),
      bodies: () => world.fighters.map((f) => combat.bodyOf(f)),
      audio,
      equip: (weapon: WeaponId | null) => equip(player, weapon),
      hurt: (id: number, amount: number, x: number, z: number) => {
        const f = fighterById(world, id);
        if (f) hurt(world, f, player.id, 'machineGun', amount, x, z);
      },
      /** Holds a dummy still at a spot. */
      pose: (index: number, x: number, z: number, yaw = 0) => {
        const d = dummies[index];
        d.route = [];
        spawnFighter(world, d.fighter, { x, z, yaw });
        d.fighter.home = { x, z, yaw };
        combat.snap(d.fighter);
      },
      info: () => ({ ...renderer.info.render, ...renderer.info.memory, programs: renderer.info.programs?.length, built: builtGeometries() }),
    },
  });
}

void start();
