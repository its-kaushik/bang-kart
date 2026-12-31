import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '../src/client/style.css';
import { Mesh, NeutralToneMapping, PCFShadowMap, Scene, Vector3, WebGLRenderer } from 'three';
import { buildArena } from '../src/client/arenaView';
import { Graphics } from '../src/client/cel';
import { ChaseCamera } from '../src/client/chaseCamera';
import { CombatHud } from '../src/client/combat/hud';
import { ICONS } from '../src/client/combat/icons';
import { WeaponModels } from '../src/client/combat/models';
import { FlairKit } from '../src/client/flair';
import { KartView } from '../src/client/kartView';
import type { ParcelScene } from '../src/client/meme/parcelFx';

import { MemeShow } from '../src/client/meme/show';
import { addFighter, createWorld } from '../src/shared/combat/world';
import { createKart, NO_INPUT, type KartState } from '../src/shared/kart';
import { DEPOT_07 } from '../src/shared/map';
import { carry, pass, stick, throwAt, type CarryOptions, type Moment, type ThrowOptions } from '../tests/memeFixture';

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
const world = createWorld(DEPOT_07, 1), me = addFighter(world, { name: 'You', at: DEPOT_07.spawns[0] });
const hud = new CombatHud(), kit = new FlairKit(scene, graphics, { seed: 7 }), models = new WeaponModels(graphics);
const show = new MemeShow(scene, kit, hud.meme, (id) => ['', 'You', 'Meera', 'Kabir'][id] ?? 'Someone');
const chase = new ChaseCamera(DEPOT_07.solids);
interface Racer { view: KartView; state: KartState; alive: boolean; guns: Record<'chappal' | 'parcel' | 'gold', Mesh> }
const racers = new Map<number, Racer>([0xd9402b, 0x20a3a0, 0xf08a24, 0xe0569b, 0x3fa34d, 0xf6b820, 0x2b62c9, 0x8a4dff].map((paint, i) => {
  const view = new KartView(paint, graphics, paint), guns = { chappal: models.mounted('chappal'), parcel: models.mounted('parcel'), gold: models.goldenMount() };
  view.mount.add(...Object.values(guns));
  scene.add(view.root);
  return [i + 1, { view, state: createKart(0, 0, 0), alive: false, guns }];
}));
export interface Shot {
  label?: string; hold?: 'chappal' | 'parcel'; body?: string; rivalBody?: string;
  throw?: ThrowOptions; carry?: CarryOptions; pass?: { to?: 1 | 2; left?: number }; stick?: boolean;
  at?: number; eye?: [number, number, number]; look?: number; hideHud?: boolean;
}
const momentOf = (s: Shot): Moment => (s.throw ? throwAt(s.throw) : s.pass ? pass(s.pass) : s.stick ? stick() : s.carry ? carry(s.carry) : { ...carry(), view: () => ({ chappals: [], shots: [], parcels: [] }) });
let moment: Moment, elapsed = 0;
const memeScene: ParcelScene = {
  me: 1, slope: () => 0,
  kart: (id) => { const r = racers.get(id); return r?.alive ? r.state : null; },
  mount: (id) => { const r = racers.get(id); return r?.alive ? r.view.mount : null; },
};
const size = () => {
  renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  chase.camera.aspect = innerWidth / innerHeight;
  chase.camera.updateProjectionMatrix();
};
const target = new Vector3();
function step(shot: Shot, t: number, first: boolean) {
  const now = moment.view(t), held = moment.held?.(t) ?? null, poses = moment.karts(t);
  for (const [id, r] of racers) {
    const p = poses[id];
    r.alive = !!p && !(moment.out && t >= moment.out.at && moment.out.ids.includes(id));
    r.view.root.visible = r.alive;
    if (!p) continue;
    Object.assign(r.state, createKart(p.x, p.z, p.yaw), { vx: p.vx, vz: p.vz });
    if (first) r.view.settle(r.state);
    r.view.calm = kit.calm;
    r.view.update(r.state, { ...NO_INPUT, throttle: true }, DT, elapsed);
    const mine = id === 1, wait = show.chappals.gilding(id);
    r.guns.parcel.visible = mine && (shot.hold === 'parcel' || (!!shot.stick && t < 0));
    r.guns.chappal.visible = mine && (shot.hold === 'chappal' || (!!held && !held.away && held.level < 5));
    r.guns.gold.visible = mine && !!held && !held.away && held.level >= 5 && !wait;
  }
  for (const n of moment.news) if (Math.round(n.at / DT) === Math.round(t / DT)) show.play(n.e, memeScene);
  const mine = racers.get(1)!;
  if (first) chase.snap(mine.state);
  chase.update(mine.state, DT);
  if (shot.eye) {
    const { x, y, z } = racers.get(shot.look ?? 1)!.state;
    chase.camera.position.set(x + shot.eye[0], y + shot.eye[1], z + shot.eye[2]);
    chase.camera.lookAt(target.set(x, y + .8, z));
  }
  chase.camera.updateMatrixWorld();
  show.update(DT, now, 0, memeScene);
  kit.update(DT, chase.camera.position);
  hud.meme.held(held);
  me.kart = mine.state;
  me.weapon = null;
  me.hp = mine.alive ? 100 : 0;
  hud.update(me, mine.state.yaw, DT);
  // Without the rules nothing in the slot says "chappal", so the preview says it itself.
  document.querySelector('#hud .count')!.removeAttribute('hidden');
  if (held || shot.hold === 'chappal') { hud.meme.held(held ?? { level: 0, away: false }); document.querySelector('#hud .count')!.setAttribute('hidden', ''); }
  const icon = held || shot.hold === 'chappal' ? 'chappal' : shot.hold === 'parcel' || (shot.stick && t < 0) ? 'parcel' : null;
  if (icon) { document.querySelector('#hud .icon')!.innerHTML = ICONS[icon]; document.querySelector('#hud .name')!.textContent = icon === 'parcel' ? 'Pass the Parcel' : 'Legendary Chappal'; document.querySelector('#hud .weapon')!.classList.remove('empty'); }
  show.frame(DT, now, chase.camera, 1, mine.alive);
  elapsed += DT;
}
function begin(shot: Shot) {
  show.clear(); kit.clear(); hud.reset();
  elapsed = 0;
  kit.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  moment = momentOf(shot);
  for (const [id, r] of racers) r.view.setBody(id === 1 ? shot.body ?? 'apex' : shot.rivalBody ?? 'ruckus');
  document.getElementById('hud')!.hidden = !!shot.hideHud;
  document.getElementById('fixture')!.textContent = `STANDALONE PREVIEW · fixture values, not live play${shot.label ? ' · ' + shot.label : ''}`;
  size();
}
function still(shot: Shot) {
  begin(shot);
  const n = Math.round(((shot.at ?? moment.to) - moment.from) / DT);
  for (let i = 0; i <= n; i++) step(shot, moment.from + i * DT, i === 0);
  renderer.render(scene, chase.camera);
  return { motes: kit.stats().motes, calls: renderer.info.render.calls };
}
let film: { t: number } | null = null;
function roll(shot: Shot, n: number, first = false) {
  if (first || !film) { begin(shot); film = { t: moment.from }; step(shot, film.t, true); }
  for (let i = 0; i < n; i++) step(shot, film.t += DT, false);
  renderer.render(scene, chase.camera);
  return film.t < moment.to;
}
/** Eight karts: nothing, then eight golden chappals, then eight ticking parcels that go off over and over. */
function measure() {
  const gl = renderer.getContext();
  const run = (mode: 'none' | 'chappals' | 'parcels') => {
    begin({});
    const times: number[] = [];
    let calls = 0, motes = 0;
    for (let i = 0; i < 300; i++) {
      const start = performance.now(), t = i / 60, ids = [...racers.keys()];
      for (const [id, r] of racers) {
        Object.assign(r.state, createKart(-24 + 9 * t + (id % 4) * 4, 29 + (id >> 2) * 2.4, Math.PI / 2), { vx: 9 });
        r.alive = r.view.root.visible = true;
        r.guns.chappal.visible = true; r.guns.parcel.visible = r.guns.gold.visible = false;
        r.view.update(r.state, { ...NO_INPUT, throttle: true }, DT, t);
      }
      if (!i) chase.snap(racers.get(1)!.state);
      chase.update(racers.get(1)!.state, DT);
      if (i % 40 === 0) for (const id of ids) {
        const { x, z } = racers.get(id)!.state;
        if (mode === 'chappals') show.play({ kind: 'slap', id: i * 10 + id, by: 1, target: id, level: 5, x, y: 1, z }, memeScene);
        if (mode === 'parcels') show.play({ kind: 'blast', id: i * 10 + id, carrier: id, x, y: 1, z, radius: 6 }, memeScene);
      }
      show.update(DT, {
        chappals: mode === 'chappals' ? ids.map((id) => { const { x, z } = racers.get(id)!.state, w = t * 5 + id; return { id, thrower: id, level: 5, leg: 'back' as const, x: x + Math.cos(w) * 4, y: 1, z: z + Math.sin(w) * 4, vx: -Math.sin(w) * 20, vy: 0, vz: Math.cos(w) * 20, size: 1.4, arrives: .3, open: false, fumbled: false }; }) : [],
        parcels: mode === 'parcels' ? ids.map((id) => ({ id, carrier: id, x: 0, y: 0, z: 0, left: 1 - (t % 1), radius: 6 })) : [], shots: [],
      }, 0, memeScene);
      kit.update(DT, chase.camera.position);
      renderer.render(scene, chase.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (i >= 60) times.push(performance.now() - start);
      calls = Math.max(calls, renderer.info.render.calls);
      motes = Math.max(motes, kit.stats().motes);
    }
    times.sort((a, b) => a - b);
    return { mean: +(times.reduce((a, b) => a + b) / times.length).toFixed(2), p95: +times[Math.floor(times.length * .95)].toFixed(2), calls, motes };
  };
  run('parcels');
  return { none: run('none'), chappals: run('chappals'), parcels: run('parcels'), size: `${innerWidth}x${innerHeight}` };
}
declare global { interface Window { meme: unknown } }
window.meme = { still, roll, measure };
if (!capture) {
  const LIVE: Record<string, Shot> = {
    'Throw and catch': { throw: {} }, 'Four catches': { throw: { level: 3 } }, 'The fifth catch turns it to gold': { throw: { level: 4 } }, 'Golden throw': { throw: { level: 5, end: 'gold' } }, 'Missed, and hit yourself': { throw: { end: 'miss' } },
    'Pressed too early': { throw: { end: 'miss', fumbled: true } }, 'Sent off by a bat': { throw: { level: 2, end: 'batted' } }, 'Coming from behind': { throw: { away: true, speed: 14 } },
    'Parcel sticks': { stick: true }, 'You pass it on': { pass: { to: 2 } }, 'You are given it': { pass: { to: 1, left: 7 } }, 'Eight seconds, yours': { carry: { left: 8, time: 8 } }, 'Eight seconds, a rival\'s': { carry: { left: 8, time: 8, carrier: 2, speed: 3 } },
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
