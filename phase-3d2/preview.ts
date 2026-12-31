import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '../src/client/style.css';
import { type Mesh, NeutralToneMapping, PCFShadowMap, Scene, Vector3, WebGLRenderer } from 'three';
import { Graphics } from '../src/client/cel';
import { ChaseCamera } from '../src/client/chaseCamera';
import { Crates } from '../src/client/combat/crates';
import { CombatHud } from '../src/client/combat/hud';
import { ICONS, NO_ICON } from '../src/client/combat/icons';
import { WeaponModels } from '../src/client/combat/models';
import { FlairKit } from '../src/client/flair';
import { KartView } from '../src/client/kartView';
import { Scenery } from '../src/client/scenery';
import { AimControl } from '../src/client/tricks/aim';
import { TrickShow, type TrickScene } from '../src/client/tricks/show';
import { QUIET } from '../src/client/tricks/view';
import { BELLSHOT_BAY } from '../src/shared/arenas/bellshot/layout';
import { addFighter, createWorld } from '../src/shared/combat/world';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { slopeAt } from '../src/shared/relief';
import { aiming, daze, drive, fakeRules, legalOn, strike, type Moment } from '../tests/trickFixture';

const DT = 1 / 60, capture = location.search.includes('capture'), EAST = Math.PI / 2;
document.body.classList.toggle('capture', capture);
await Promise.all([document.fonts.load('800 24px "Baloo 2"'), document.fonts.load('700 14px "Baloo 2"')]);
const scene = new Scene(), graphics = new Graphics(), scenery = new Scenery(scene, graphics);
scenery.prepare(BELLSHOT_BAY.id);
const renderer = new WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

let map = DEPOT_07;
const world = createWorld(DEPOT_07, 1), me = addFighter(world, { name: 'You', at: DEPOT_07.spawns[0] });
const hud = new CombatHud(), kit = new FlairKit(scene, graphics, { seed: 7 }), models = new WeaponModels(graphics), chase = new ChaseCamera(DEPOT_07.solids);
const show = new TrickShow(scene, kit, hud.tricks, (id) => ['', 'You', 'Meera', 'Kabir'][id] ?? 'Someone', () => map, (x, z) => legalOn(map)(x, z), (x, y, z) => slopeAt(map, x, y, z));
const crates = new Crates(scene, map.pickups.map((p, id) => ({ id, x: p.x, y: p.y ?? 0, z: p.z, wait: 0, holds: null })), graphics);
interface Racer { view: KartView; state: KartState; alive: boolean; guns: Record<'controlUday' | 'airstrike', Mesh> }
const racers = new Map<number, Racer>([0xd9402b, 0x20a3a0, 0xf08a24, 0xe0569b].map((paint, i) => {
  const view = new KartView(paint, graphics, paint), guns = { controlUday: models.mounted('controlUday'), airstrike: models.mounted('airstrike') };
  view.mount.add(...Object.values(guns));
  scene.add(view.root);
  return [i + 1, { view, state: createKart(0, 0, 0), alive: false, guns }];
}));
const trickScene: TrickScene = {
  me: 1, slope: (x, y, z) => slopeAt(map, x, y, z),
  kart: (id) => { const r = racers.get(id); return r?.alive ? r.state : null; },
  mount: (id) => { const r = racers.get(id); return r?.alive ? r.view.mount : null; },
  everyone: () => [...racers].filter(([, r]) => r.alive).map(([id]) => id),
};
let rules = fakeRules(map, () => racers.get(1)!.state);

const depot = (x: number, z: number, v = 9, yaw = EAST) => (t: number) => drive(x, z, v, t, yaw);
const deckY = BELLSHOT_BAY.relief!.deck.top;
export const SCENES: Record<string, { map?: 'bay'; hold?: 'controlUday' | 'airstrike'; make(): Moment }> = {
  uday: { hold: 'controlUday', make: () => ({ from: 0, to: 2, karts: (t) => ({ 1: depot(-24, 30)(t) }), view: () => QUIET, news: [] }) },
  radio: { hold: 'airstrike', make: () => ({ from: 0, to: 2, karts: (t) => ({ 1: depot(-24, 30)(t) }), view: () => QUIET, news: [] }) },
  hitThem: { make: () => daze({ victim: 2, me: depot(-24, 30), rival: depot(-10, 31), left: 3.4 }) },
  hitMe: { make: () => daze({ victim: 1, me: depot(-26, 30, 7), rival: depot(-38, 31, 7), spots: [{ x: -12, y: 0, z: 30 }, { x: -9, y: 0, z: 24 }], popAt: 1.75 }) },
  aim: { hold: 'airstrike', make: () => aiming(depot(-24, 30), (t) => ({ x: -10 + t * 8, z: 22 - t * 8 }), (t) => ({ 2: depot(0, 5, 5)(t), 3: depot(20, -20, 6, 0)(t), 4: depot(-34, -10, 6, Math.PI)(t) })) },
  aimBay: { map: 'bay', hold: 'airstrike', make: () => aiming(depot(-30, 30, 9, Math.PI), (t) => ({ x: -14 + t * 6, z: 12 - t * 6 }), (t) => ({ 2: drive(-10, 0, 5, t, EAST, deckY), 3: depot(30, -25, 6, 0)(t), 4: depot(40, 25, 6, Math.PI)(t) })) },
  strikeMe: { make: () => strike(DEPOT_07, { x: -8, z: 30, yaw: EAST, caller: 2, me: (t) => drive(-13 + Math.min(t, 1.2) * 3, 30 - Math.max(0, t - 1.2) * 6, 0, 0, EAST), rivals: (t) => ({ 2: depot(-34, 24, 3)(t), 3: depot(2, 31, 2)(t) }) }) },
  strikeFar: { make: () => strike(DEPOT_07, { x: 2, z: 30, yaw: EAST, me: depot(-32, 22, 3), rivals: (t) => ({ 2: depot(-2, 30, 3)(t), 3: depot(8, 31, 1)(t) }) }) },
  strikeAcross: { make: () => strike(DEPOT_07, { x: 0, z: 8, yaw: 0, me: depot(-28, 14, 2), rivals: (t) => ({ 2: depot(-2, 12, 1)(t) }) }) },
  strikeDeck: { map: 'bay', make: () => strike(BELLSHOT_BAY, { x: 0, z: 0, yaw: EAST, me: (t) => drive(-24, 0, 4, t, EAST, deckY), rivals: (t) => ({ 2: drive(4, 1, 2, t, EAST, deckY) }) }) },
  strikeUnder: { map: 'bay', make: () => strike(BELLSHOT_BAY, { x: 0, z: 0, yaw: 0, me: depot(-14, 26, 1, 2.5), rivals: (t) => ({ 2: drive(3, 14, 1, t, 0) }) }) },
  batted: { make: () => strike(DEPOT_07, { x: -8, z: 30, yaw: EAST, caller: 2, me: (t) => drive(-19, 30, .3, t, EAST), rivals: (t) => ({ 2: depot(-2, 22, 1)(t) }), turned: { n: 2, at: 2.75, to: { x: -2, y: 0, z: 22 } } }) },
};
export interface Shot { scene: string; label?: string; at?: number; eye?: [number, number, number]; look?: number; hideHud?: boolean }

const size = () => {
  renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  chase.camera.aspect = innerWidth / innerHeight;
  chase.camera.updateProjectionMatrix();
};
const target = new Vector3();
let moment: Moment, elapsed = 0;
function step(shot: Shot, t: number, first: boolean) {
  const poses = moment.karts(t), now = moment.view(t), { hold } = SCENES[shot.scene];
  for (const [id, r] of racers) {
    const p = poses[id];
    r.alive = r.view.root.visible = !!p;
    if (!p) continue;
    Object.assign(r.state, createKart(p.x, p.z, p.yaw), { y: p.y ?? 0, vx: p.vx, vz: p.vz });
    if (first) r.view.settle(r.state);
    r.view.calm = kit.calm;
    r.view.update(r.state, { ...NO_INPUT, throttle: true }, DT, elapsed);
    for (const [k, g] of Object.entries(r.guns)) g.visible = id === 1 && hold === k;
  }
  rules.state = moment.aim?.(t) ?? null;
  for (const n of moment.news) if (Math.round(n.at / DT) === Math.round(t / DT)) show.play(n.e, trickScene);
  const mine = racers.get(1)!, hand = moment.hand?.(t);
  if (first) chase.snap(mine.state);
  show.release(chase.camera);
  show.update(DT, now, 0, trickScene);
  if (hand && show.aim!.open) { show.aim!.at = rules.pull(hand.x, hand.z); show.aim!.legal = true; }
  chase.update(mine.state, DT);
  show.frame(DT, chase.camera, trickScene);
  if (shot.eye) {
    const { x, y, z } = racers.get(shot.look ?? 1)!.state;
    chase.camera.position.set(x + shot.eye[0], y + shot.eye[1], z + shot.eye[2]);
    chase.camera.lookAt(target.set(x, y + .8, z));
  }
  chase.camera.updateMatrixWorld();
  kit.update(DT, chase.camera.position);
  crates.update(map.pickups.map((p, id) => ({ id, x: p.x, y: p.y ?? 0, z: p.z, wait: 0, holds: null })), DT, elapsed);
  scenery.frame(DT);
  me.kart = mine.state;
  hud.update(me, mine.state.yaw, DT);
  document.querySelector('#hud .weapon')!.classList.toggle('empty', !hold);
  if (!hold) for (const [k, v] of [['icon', NO_ICON], ['name', 'Find a crate'], ['count', '']]) document.querySelector(`#hud .${k}`)!.innerHTML = v;
  else {
    // Without the rules nothing can be in the slot, so the preview draws the card itself.
    document.querySelector('#hud .icon')!.innerHTML = ICONS[hold];
    document.querySelector('#hud .name')!.textContent = hold === 'airstrike' ? 'Airstrike' : 'Control Uday, Control';
    document.querySelector('#hud .count')!.innerHTML = hold === 'airstrike' ? '<small>Hold Space to aim</small>' : '1<small> / 1</small>';
  }
  elapsed += DT;
}
function begin(shot: Shot) {
  const s = SCENES[shot.scene];
  show.clear(chase.camera);
  show.aim?.dispose();
  kit.clear(); hud.reset();
  elapsed = 0;
  map = s.map ? BELLSHOT_BAY : DEPOT_07;
  scenery.show(map.id);
  chase.use(map);
  chase.camera.far = scenery.far;
  crates.place(map.pickups.map((p, id) => ({ id, x: p.x, y: p.y ?? 0, z: p.z, wait: 0, holds: null })));
  rules = fakeRules(map, () => racers.get(1)!.state);
  show.aim = new AimControl(rules, { arrows: true, dropFire: () => undefined, order: () => undefined }, show.under, () => show.sky.axes);
  kit.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  moment = s.make();
  document.getElementById('hud')!.hidden = !!shot.hideHud;
  document.getElementById('fixture')!.textContent = `STANDALONE PREVIEW · fixture values, not live play${shot.label ? ' · ' + shot.label : ''}`;
  size();
}
function still(shot: Shot) {
  begin(shot);
  const n = Math.round(((shot.at ?? moment.to) - moment.from) / DT);
  for (let i = 0; i <= n; i++) step(shot, moment.from + i * DT, i === 0);
  renderer.render(scene, chase.camera);
  return { ...show.strike.stats, ...show.uday.stats, motes: kit.stats().motes, calls: renderer.info.render.calls };
}
let film: { t: number } | null = null;
function roll(shot: Shot, n: number, first = false) {
  if (first || !film) { begin(shot); film = { t: moment.from }; step(shot, film.t, true); }
  for (let i = 0; i < n; i++) step(shot, film.t += DT, false);
  renderer.render(scene, chase.camera);
  return film.t < moment.to;
}
/** Milliseconds a frame through a whole strike, and through the same drive without one. */
function measure() {
  const gl = renderer.getContext(), run = (quiet: boolean) => {
    const shot = { scene: 'strikeFar' }, times: number[] = [];
    begin(shot);
    if (quiet) moment = { ...moment, view: () => QUIET, news: [] };
    for (let i = 0; i < 300; i++) {
      const start = performance.now();
      step(shot, i * DT, !i);
      renderer.render(scene, chase.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (i > 20) times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    return { mean: +(times.reduce((a, b) => a + b) / times.length).toFixed(2), p95: +times[Math.floor(times.length * .95)].toFixed(2) };
  };
  run(false);
  return { without: run(true), strike: run(false), size: `${innerWidth}x${innerHeight}` };
}
declare global { interface Window { tricks: unknown } }
window.tricks = { still, roll, measure };
if (!capture) {
  const pick = document.getElementById('pick') as HTMLSelectElement;
  pick.append(...Object.keys(SCENES).map((k) => new Option(k)));
  let again = true;
  pick.onchange = () => { again = true; };
  addEventListener('resize', size);
  let last = performance.now(), due = 0;
  renderer.setAnimationLoop((ms) => {
    due += Math.min(.1, (ms - last) / 1000);
    last = ms;
    const n = Math.floor(due / DT);
    due -= n * DT;
    if (n) again = !roll({ scene: pick.value, label: pick.value }, n, again);
  });
}
