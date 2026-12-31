import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/devanagari-800.css';
import './style.css';
import { Group, NeutralToneMapping, PCFShadowMap, Scene, WebGLRenderer } from 'three';
import { FixedLoop } from '../shared/fixedLoop';
import type { WeaponId } from '../shared/combat/config';
import { fighterById, hurt } from '../shared/combat/damage';
import { BAY } from '../shared/arenas/bellshot/layout';
import { addDummies } from '../shared/combat/practice';
import type { CombatInput, Fighter } from '../shared/combat/types';
import { ITEM_IDS } from '../shared/combat/weapons';
import { heardBy } from '../shared/combat/privacy';
import { addFighter, changeMap, createWorld, equip, NO_COMBAT_INPUT, spawnFighter, stepWorld } from '../shared/combat/world';
import { createKart, forwardSpeed, sideSpeed, type KartInput } from '../shared/kart';
import { PAINT } from '../shared/map';
import { bellCrateOf, courseOf, DEFAULT_MAP, findMap, isMap } from '../shared/maps';
import { lerp } from '../shared/math';
import { cleanCode } from '../shared/net/names';
import { cleanLook, sameLook, type FlairSlot, type Look } from '../shared/net/looks';
import type { Notice, RoomView } from '../shared/net/protocol';
import { SIM } from '../shared/tuning';
import { CombatAudio } from './audio/combatAudio';
import { GameAudio } from './audio/gameAudio';
import { buildLevelSetting } from './air/levelSetting';
import { bindMenuSounds } from './audio/menuSounds';
import { ENGINES } from './audio/engines';
import { Fanfare } from './audio/flairSounds';
import { AudioManager } from './audio/manager';
import { SettingsStore } from './audio/settings';
import { buildSoundSettings } from './audio/settingsPanel';
import { AudioTestPanel } from './audio/testPanel';
import { BODIES } from './bodies';
import { Graphics } from './cel';
import { ChaseCamera } from './chaseCamera';
import { CombatHud } from './combat/hud';
import { CombatView } from './combat/combatView';
import { Cues } from './combat/cues';
import { PracticeTools } from './combat/practiceTools';
import { Effects } from './effects';
import { Garage, type Visit } from './garage/garage';
import { STOCK } from './garage/markup';
import { Stage } from './garage/stage';
import { Keyboard } from './input';
import { Scenery } from './scenery';
import { Connection } from './net/connection';
import { NetStats } from './net/netStats';
import { loadLoadout, saveLoadout } from './loadout';
import { Online } from './net/online';
import { seatColour } from './screens/colours';
import { crown, h } from './screens/dom';
import { Lineup } from './screens/lineup';
import { TITLE_SPOTS } from './screens/title';
import { explain, Screens } from './screens/screens';
import { softDisc } from './textures';
import { DebugReadout, fail, Ui } from './ui';

const MAX_PIXEL_RATIO = 1.5;
const RED = { paint: 0xd9402b, accent: 0xff3024 };
/** `menu` covers everything outside play, including the lobby and results. */
type Mode = 'menu' | 'practice' | 'online';
const BELL = { x: -BAY.mastX, z: 0 };
const MAP_KEY = 'kart-arena.map';
const EQUIP: Visit = { action: 'Use this look' };
const NOTICE: Record<Notice, (name: string) => string> = {
  alone: () => 'Everyone else left, so the match ended',
  'host-changed': (name) => `${name} is the host now`,
  'match-restarted': () => 'The host restarted the match',
  'to-lobby': () => 'Back to the lobby',
};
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
  const scenery = new Scenery(scene, graphics);
  const effects = new Effects(scene, softDisc());
  const chase = new ChaseCamera(findMap(DEFAULT_MAP).solids);

  const query = new URLSearchParams(location.search);
  /** The map practice is on. Follows the menu's choice when practice is entered. */
  let practiceMap = findMap(DEFAULT_MAP);
  const world = createWorld(practiceMap, Date.now());
  const player = addFighter(world, { name: 'You', at: practiceMap.spawns[0], manualRespawn: true });
  const { kart } = player;
  // ?dummies=0 empties the arena for driving tests.
  const dummies = query.get('dummies') === '0' ? [] : addDummies(world);
  // Practice keeps its own corner of the scene, so it can be put away whole during online play.
  const practiceRoot = new Group();
  scene.add(practiceRoot);
  const combatHud = new CombatHud();
  let mode: Mode = 'menu';
  const combat = new CombatView(practiceRoot, graphics, world, player, chase, combatHud, (f, i) => {
    const colour = DUMMY_COLOURS[(i - 1) % DUMMY_COLOURS.length];
    return f === player ? RED : { paint: colour, accent: colour };
  });
  const cues = new Cues(world, player.id);
  const audio = new AudioManager(new SettingsStore());
  const sound = new CombatAudio(audio, world, player, cues, (f) => combat.shownKart(f));
  const inputs = new Map<number, CombatInput>();
  const driving = new GameAudio(audio, world, player, {
    body: (f) => combat.bodyOf(f), shown: (f) => combat.shownKart(f), input: (f) => combat.inputOf(f), flair: (f) => combat.flairOf(f), doubles: () => combat.doubles,
  });
  combat.onTrade = (a, b) => driving.trade(a, b);
  void audio.loadGame();
  buildSoundSettings(audio, () => driving.rev(combat.bodyOf(player)));
  bindMenuSounds(audio);
  // The game may stop ticking while the page is away, so it cannot be left to end its own loops.
  addEventListener('blur', () => cues.silence());
  document.addEventListener('visibilitychange', () => cues.silence());
  const loop = new FixedLoop();
  let ticks = 0;
  let input: CombatInput = { ...NO_COMBAT_INPUT };
  /** Everything is built, practice tools included. */
  let ready = false;
  let script: ((tick: number) => KartInput & { fire?: boolean }) | null = null;

  const reset = () => {
    if (ready && practice.fighting) return;
    // A practice drill has its own starting spot.
    spawnFighter(world, player, player.home ?? practiceMap.spawns[0]);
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
    home: () => {
      ui.setMenu(false);
      goHome();
    },
  });
  const keyboard = new Keyboard({
    reset: () => { if (mode === 'practice') reset(); },
    menu: () => {
      if (mode === 'practice') ui.setMenu(!ui.menuOpen);
      else if (mode === 'online') pauseOnline(screens.current === 'none');
      else screens.escape();
    },
  });

  combat.steer(keyboard);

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
  const garage = new Garage(new Stage(renderer, scene, scenery.depot, graphics, RED, audio), {
    audible: () => audio.settings.gain('master') > 0 && audio.settings.gain('effects') > 0,
    enter: () => {
      scenery.show(DEFAULT_MAP);
      keyboard.clear();
      cues.silence();
      audioTest.stop();
    },
    exit: () => {
      keyboard.clear();
      stageMap();
      if (mode === 'practice') {
        combat.prepare(renderer, scene, [garage.equipped]);
        ui.focusGarage();
      } else refresh();
      audio.effect('ui_back');
    },
    picked: (slot, id) => {
      if (slot === 'body') driving.rev(id);
      // An animated cosmetic is heard in its preview instead.
      else if (!(slot in STOCK) || id === STOCK[slot as FlairSlot].id) audio.effect('ui_select');
    },
    equip: (look) => {
      combat.setLook(player, look);
      audio.effect('ui_confirm');
      if (connection.room) {
        unsent = look;
        offerLook();
      }
      return saveLoadout(look);
    },
    go: (changed, saved) => {
      if (changed) screens.say(saved ? 'Look saved' : 'This browser cannot save your look, so it lasts until you close the page');
      if (mode === 'practice') ui.setMenu(false);
    },
  });
  garage.equipped = loadLoadout();

  // Online

  const fanfare = new Fanfare(audio, 'victory');
  const lineup = new Lineup(scene, scenery.depot, graphics, fanfare);
  let online: Online | null = null;
  const play = () => (online ??= new Online({
    scene, graphics, chase, hud: combatHud, effects, audio, keyboard, connection,
    taken: (pickup) => { if (pickup === bellCrateOf(findMap(connection.room?.map))) ringBell(); },
  }));
  const connection: Connection = new Connection({
    state: (s) => {
      if (s === 'reconnecting') online?.hold();
      else screens.warn('');
    },
    seated: (w, again) => {
      history.replaceState(null, '', `/?room=${w.room.code}`);
      const mine = connection.me;
      // Coming back after a refresh: the room remembers what we were wearing. Another tab may have saved a different look since.
      if (again && mine && !unsent) garage.equipped = mine.look;
      // A room you open starts on the map you last picked.
      if (!again && w.room.host === w.you && w.room.map !== screens.map) connection.send('map', screens.map);
      follow(w.room);
      offerLook();
    },
    room: (view) => follow(view),
    out: (reason) => {
      leaveRoom();
      screens.home(explain(reason));
    },
    notice: (n, name) => screens.say(NOTICE[n](name ?? '')),
    snapshot: (...args) => online?.receive(...args),
  });
  buildLevelSetting(document.getElementById('menu-sound')!, (on) => {
    player.kart.autoLevel = Number(on);
    connection.setAutoLevel(on);
  });
  let phase: RoomView['phase'] | null = null;
  let playedMatch = 0;
  /** Equipped here, but not yet confirmed by the room: the line was down, or a match had just begun. */
  let unsent: Look | null = null;
  const offerLook = () => {
    if (unsent && connection.me && sameLook(connection.me.look, unsent)) unsent = null;
    if (unsent && phase !== 'playing') connection.send('look', unsent);
  };

  /** Shows whatever the room is doing. The server decides, and every browser follows. */
  const follow = (room: RoomView) => {
    const changed = room.phase !== phase || room.match !== playedMatch;
    phase = room.phase;
    playedMatch = room.match;
    if (changed) offerLook();
    const outdated = !isMap(room.map) || findMap(room.map).revision !== room.mapRevision;
    if (outdated) screens.say('This room uses a newer map. Refresh the page to get it');
    // Built while everyone is still in the lobby, not during the countdown.
    if (room.phase !== 'playing') readyMap(room.map);
    if (changed && garage.open) garage.exit();
    if (room.phase === 'playing') {
      play().follow(room);
      if (changed || mode !== 'online') {
        setMode('online');
        screens.hide();
        // Shaders for whatever this match shows first, before the countdown rather than during it.
        renderer.compile(scene, chase.camera);
        play().prepare(renderer, room);
      } else if (screens.current === 'pause') pauseOnline(true);
      // Someone who joins late may bring a new one. Each is fetched once.
      fanfare.load(room.members.map((m) => m.look.victory));
      return;
    }
    online?.stop();
    if (mode !== 'menu') setMode('menu');
    if (!garage.open) refresh();
  };

  /** Redraws the current menu and the karts beside it. */
  const refresh = () => {
    const { room, you } = connection;
    screens.labels.replaceChildren();
    stageMap();
    if (!room || !phase) {
      lineup.show([{ slot: 0, look: garage.equipped }]);
      return;
    }
    if (phase === 'playing') return;
    if (phase === 'lobby') screens.lobby(room, you, connection.lan);
    else screens.results(room, you);
    const label = (name: string, slot: number, host: boolean) => {
      const el = h('span', { style: `--seat:${seatColour(slot)}` }, host && h('em', { class: 's-crown' }, crown()), h('b', {}, name));
      screens.labels.append(el);
      return el;
    };
    lineup.show(phase === 'lobby'
      ? room.members.map((m) => ({ slot: m.slot, look: m.look, faded: !m.connected, label: label(m.name, m.slot, m.id === room.host) }))
      : (room.results ?? []).filter((r) => r.rank === 1).map((r) => ({ slot: r.slot, look: r.look, label: label(r.name, r.slot, true) })),
    // The winners celebrate once per match, however often this is redrawn.
    phase === 'results' ? `${room.code} ${room.match}` : '');
  };

  /** Shows the ground that belongs to what is on screen: the chosen map behind the title, the depot behind a room's menus. */
  const stageMap = () => {
    const title = mode === 'menu' && !phase;
    scenery.show(mode === 'practice' ? practiceMap.id : mode === 'online' ? findMap(connection.room?.map).id : title ? findMap(screens.map).id : DEFAULT_MAP);
    lineup.stage(title ? TITLE_SPOTS[scenery.current] : null);
    lineup.camera.far = scenery.far;
    chase.camera.far = scenery.far;
    chase.camera.updateProjectionMatrix();
  };
  /** Builds a map's scenery and shaders ahead of time, once the current page has been drawn. */
  let readying = 0;
  const readyMap = (id: string) => {
    clearTimeout(readying);
    readying = window.setTimeout(() => { if (scenery.prepare(id)) renderer.compile(scene, chase.camera); }, 150);
  };
  /** Once per confirmed pickup of the crate under the ship's bell. */
  const ringBell = () => {
    scenery.ring();
    audio.effect('ship_bell', { x: BELL.x, z: BELL.z });
  };
  /** Puts practice on the chosen map, with that map's dummies. */
  const usePracticeMap = () => {
    const map = findMap(screens.map);
    if (map !== practiceMap) {
      practiceMap = map;
      changeMap(world, map);
      combat.remap();
      spawnFighter(world, player, map.spawns[0]);
      practice.usual();
      combat.settle(player);
      equip(player, null);
    }
    // Online play may have taken the camera and the ground effects to another map.
    chase.use(map);
    effects.use(map);
  };

  const setMode = (next: Mode) => {
    combat.putAway();
    mode = next;
    document.body.dataset.mode = next;
    practiceRoot.visible = next === 'practice';
    lineup.visible = next === 'menu';
    keyboard.enabled = next !== 'menu';
    keyboard.clear();
    cues.silence();
    driving.silence();
    loop.reset();
    effects.clear();
    combatHud.reset();
    if (next === 'practice') chase.snap(kart);
    stageMap();
  };
  const goHome = (message = '') => {
    setMode('menu');
    screens.home(message);
    refresh();
  };
  const goPractice = (menu = true) => {
    screens.hide();
    pauseMenu.append(volumes);
    combat.setLook(player, garage.equipped);
    usePracticeMap();
    setMode('practice');
    combat.prepare(renderer, scene, [garage.equipped]);
    practice.enter(menu);
  };
  const leaveRoom = () => {
    if (garage.open) garage.exit();
    online?.stop();
    phase = null;
    unsent = null;
    history.replaceState(null, '', '/');
    screens.code = '';
    screens.warn('');
    setMode('menu');
    refresh();
  };
  const pauseOnline = (open: boolean) => {
    // Your hands are off the wheel, but the match does not wait.
    keyboard.enabled = !open;
    keyboard.clear();
    if (open) screens.pause(connection.host);
    else if (!screens.escape()) screens.hide();
    if (screens.current !== 'none') keyboard.enabled = false;
  };
  // One set of volume controls, moved to whichever menu is open.
  const volumes = document.getElementById('menu-sound')!;
  const pauseMenu = volumes.parentElement!;
  const screens = new Screens({
    create: (name) => connection.create(name, garage.equipped),
    join: (code, name) => connection.join(code, name, garage.equipped),
    practice: () => goPractice(),
    addBots: (count, level) => connection.send('addBots', count, level),
    botLevel: (id, level) => connection.send('botLevel', id, level),
    garage: () => garage.enter(EQUIP),
    leave: () => {
      connection.leave();
      leaveRoom();
      screens.home();
    },
    start: () => {
      const { room } = connection;
      // Only a development server offers, or accepts, a match alone.
      if (room?.dev && room.members.filter((m) => m.connected).length < 2) connection.send('dev', { do: 'solo' });
      connection.send('start');
    },
    map: (id) => {
      screens.map = id;
      try { localStorage.setItem(MAP_KEY, id); } catch { /* storage blocked: the choice lasts until the page closes */ }
      readyMap(id);
      if (connection.room) connection.send('map', id);
    },
    stage: () => {
      stageMap();
      renderer.compile(scene, lineup.camera);
    },
    lobby: () => connection.send('lobby'),
    kick: (id) => connection.send('kick', id),
    resume: () => pauseOnline(false),
  }, volumes);
  try { screens.map = findMap(query.get('map') ?? localStorage.getItem(MAP_KEY)).id; } catch { /* keep the default */ }
  addEventListener('keydown', (e) => {
    if (mode !== 'online' || e.code !== 'Tab' || screens.current !== 'none') return;
    e.preventDefault();
    online?.hud.scoreboard(true);
  });
  addEventListener('keyup', (e) => { if (e.code === 'Tab') online?.hud.scoreboard(false); });
  addEventListener('blur', () => online?.hud.scoreboard(false));
  addEventListener('resize', resize);
  resize();
  reset();

  // Build every shader now, so the first explosion does not stall.
  renderer.compile(scene, chase.camera);

  const tick = () => {
    combat.beforeTick();
    if (script) input = { fire: false, ...script(ticks) };
    inputs.set(player.id, practice.held ? NO_COMBAT_INPUT : input);
    for (const d of dummies) inputs.set(d.fighter.id, practice.steer(d));
    stepWorld(world, inputs);
    // Online the server keeps secrets back. Here nothing else does, so this comes before anything is shown or heard.
    world.events = world.events.filter((e) => heardBy(e, player.id));
    combat.afterTick(inputs);
    practice.ticked();
    if (world.events.some((e) => e.type === 'pickup' && e.pickup === bellCrateOf(practiceMap))) ringBell();
    cues.tick();
    driving.tick();
    if (player.alive) effects.tick(kart, input, player.contact, ticks);
    ticks++;
    // A tap counts once, even when several ticks share a frame.
    keyboard.ticked();
    if (!script) input = keyboard.read(world, player);
  };

  // Item picker, drills and dummy shots. Every build has them, so shared links play the same as a local one.
  const practice = new PracticeTools({
    scene: practiceRoot, world, player, dummies, cues,
    course: () => courseOf(practiceMap),
    busy: () => ui.menuOpen || mode !== 'practice',
    moved: () => {
      for (const f of world.fighters) combat.settle(f);
      loop.reset();
      effects.clear();
      combat.clear();
      cues.silence();
      chase.snap(kart);
    },
    shown: (f) => combat.shownKart(f),
    camera: chase.camera,
    unseen: (id) => combat.hides(id),
    doubles: () => combat.tagged,
    shout: (text) => combatHud.shout(text, 'six'),
    sound: (id) => audio.effect(id),
  });
  ready = true;

  audio.onLine((v) => practice.caption(v.line));
  const cameraYaw = () => {
    const e = chase.camera.matrixWorld.elements;
    return Math.atan2(-e[8], -e[10]);
  };
  const audioTest = new AudioTestPanel(audio, () => ({ x: kart.x, z: kart.z, yaw: cameraYaw() }),
    BODIES.map(({ id }) => ({ label: ENGINES[id].label, rev: () => driving.rev(id) })));

  // F9 shows network numbers in development. `?netstats` allows it anywhere.
  let netStats: NetStats | null = null;
  addEventListener('keydown', (e) => {
    if (e.code !== 'F9' || !(import.meta.env.DEV || connection.room?.dev || query.has('netstats'))) return;
    e.preventDefault();
    netStats ??= new NetStats(connection, play().predictor);
    netStats.toggle();
  });

  const debug = new DebugReadout();
  /** Test hook: looks from somewhere else than behind the kart. */
  let eye: { from: [number, number, number]; at: [number, number, number] } | null = null;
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

    if (mode === 'practice' && !ui.menuOpen) {
      if (!script) input = keyboard.read(world, player);
      const alpha = loop.advance(dt, tick);
      combat.update(alpha, dt);
      effects.frame(dt);
      chase.update(combat.shownKart(player), dt);
      combat.afterCamera(dt);
      practice.frame(dt);
    }
    if (mode === 'online') online?.frame(dt, now, cameraYaw);
    else {
      sound.frame(cameraYaw());
      driving.frame(dt, ui.menuOpen || mode !== 'practice');
    }
    if (connection.state === 'reconnecting') screens.warn(`Connection lost. Reconnecting for another ${Math.max(0, Math.ceil(30 - (now - connection.lostAt) / 1000))} s`);
    if (!garage.open) scenery.frame(dt);
    if (netStats?.open) netStats.frame(elapsed);
    audioTest.frame(dt);
    if (garage.open) garage.frame(dt);
    else if (mode === 'menu') {
      lineup.area = screens.area();
      lineup.frame(dt, innerWidth, innerHeight);
    }
    if (eye) {
      chase.camera.position.set(...eye.from);
      chase.camera.lookAt(...eye.at);
    }
    renderer.render(scene, garage.open ? garage.camera : mode === 'menu' ? lineup.camera : chase.camera);
    cpu = lerp(cpu, performance.now() - begin, 0.1);
    debug.frame(elapsed, cpu, () =>
      `speed  ${forwardSpeed(kart).toFixed(1)} m/s\nslide  ${sideSpeed(kart).toFixed(1)} m/s\ndraws  ${renderer.info.render.calls}  tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k`);
  };

  // Straight into practice, back into a room after a refresh, into an invitation, or the menu.
  const invited = cleanCode(query.get('room'));
  if (query.has('practice') || query.has('dummies')) goPractice(false);
  else {
    goHome();
    const again = connection.hasSeat(invited) && await connection.resume();
    if (!again && invited) {
      screens.code = invited;
      screens.friends('join');
    }
  }
  requestAnimationFrame(frame);

  // 1 to 9 and the minus key equip an item, 0 empties the slot.
  addEventListener('keydown', (event) => {
    const n = event.code === 'Minus' ? '10' : /^Digit(\d)$/.exec(event.code)?.[1];
    if (!n || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target instanceof HTMLInputElement || ui.menuOpen || mode !== 'practice' || !player.alive) return;
    practice.take(n === '0' ? null : ITEM_IDS[Number(n) - 1]);
  });
  /** Every distinct geometry in the scene, seen yet or not. Constant unless something leaks. */
  const builtGeometries = () => {
    const all = new Set<unknown>();
    scene.traverse((o) => { if ('geometry' in o) all.add(o.geometry); });
    return all.size;
  };
  const realBoost: (f: Fighter) => number = combat.boost;
  Object.assign(window, {
    kartDev: {
      state: () => ({ ...kart, ticks, speed: forwardSpeed(kart), camera: chase.camera.position.toArray(), menu: ui.menuOpen }),
      input: () => keyboard.read(),
      place: (x: number, z: number, yaw: number, y = 0) => {
        Object.assign(kart, createKart(x, z, yaw, y), { autoLevel: kart.autoLevel });
        combat.snap(player);
        loop.reset();
        chase.snap(kart);
      },
      script: (fn: ((tick: number) => KartInput) | null) => { ticks = 0; script = fn; },
      /** A copy of the combat state, without the map. */
      combat: () => { const { arena: _, ...state } = world; return structuredClone({ ...state, me: player }); },
      illusions: () => ({ stealth: combat.stealthStats, decoys: combat.decoyStats, bodies: combat.bodiesOn() }),
      practice,
      garage: () => garage.state(),
      /** Runs the open Garage ahead in fixed steps, so tests need not wait out each animation. */
      skip: (seconds: number) => { for (let t = 0; t < seconds - 1e-6; t += SIM.dt) garage.frame(SIM.dt); },
      /** Who sits in each kart, the player first. */
      drivers: () => world.fighters.map((f) => combat.driverOf(f)),
      /** Headgear, wheels, paint and colours on each kart. */
      styles: () => world.fighters.map((f) => ({ ...combat.styleOf(f) })),
      bodies: () => world.fighters.map((f) => combat.bodyOf(f)),
      /** Everything the player's kart wears in practice, as IDs. */
      worn: () => combat.lookOf(player),
      /** Trails and knockout effects on screen in practice. */
      flair: () => combat.flair.stats(),
      /** Dresses any kart in practice, dummies included. */
      dress: (index: number, look: Partial<Look>) => {
        const f = world.fighters[index];
        combat.setLook(f, cleanLook({ ...combat.lookOf(f), ...look }));
      },
      /** Shows every kart in practice boosting this hard, without the thrust or the fuel. Null goes back to the real boost. */
      boost: (power: number | null) => { combat.boost = power === null ? realBoost : () => power; },
      audio,
      mode: () => mode,
      look: (from: [number, number, number] | null, at: [number, number, number] = [0, 0, 0]) => { eye = from && { from, at }; },
      map: () => ({ shown: scenery.current, practice: practiceMap.id, chosen: screens.map, rings: scenery.rings }),
      /** Online play: read-only, apart from scripted controls and commands that only a development server obeys. */
      online: {
        room: () => structuredClone(connection.room),
        you: () => connection.you,
        state: () => online?.state() ?? null,
        heard: () => online?.heard ?? [],
        looks: () => lineup.looks(),
        party: () => lineup.celebrating(),
        script: (fn: ((tick: number) => Partial<CombatInput>) | null) => { play().script = fn; },
        dev: (command: Parameters<typeof connection.send<'dev'>>[1]) => connection.send('dev', command),
        cut: () => connection.cut(),
        ping: () => connection.ping,
        traffic: () => ({ ...connection.traffic }),
      },
      equip: (weapon: WeaponId | null) => equip(player, weapon),
      hurt: (id: number, amount: number, x: number, z: number) => {
        const f = fighterById(world, id);
        if (f) hurt(world, f, player.id, 'machineGun', amount, x, z);
      },
      /** Holds a dummy still at a spot. */
      pose: (index: number, x: number, z: number, yaw = 0, y = 0) => {
        const d = dummies[index];
        d.route = [];
        spawnFighter(world, d.fighter, { x, y, z, yaw });
        d.fighter.home = { x, y, z, yaw };
        combat.snap(d.fighter);
      },
      info: () => ({ ...renderer.info.render, ...renderer.info.memory, programs: renderer.info.programs?.length, built: builtGeometries() }),
    },
  });
}

void start();
