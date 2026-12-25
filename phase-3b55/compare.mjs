// Compares the Build 05 and Build 05.5 movement numbers with scripted pilots on open ground.
//   node phase-3b55/compare.mjs            every preset
//   node phase-3b55/compare.mjs <checkout> the same pilots on another checkout, with whatever numbers it has
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url)));
const vite = await createServer({ root, configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true }, define: { 'import.meta.env.KART_BALANCE': '""' } });
const load = (p) => vite.ssrLoadModule(p);
const { createWorld, addFighter, stepWorld, equip, NO_COMBAT_INPUT: N } = await load('/src/shared/combat/world.ts');
const own = process.argv[2] ? null : await load('/src/shared/balance.ts');
const presets = own ? { 'Build 05': 'build05', 'air only': 'air', 'repeat only': 'repeat', 'limit only': 'limit', 'dodge only': 'dodge', 'Build 05.5': 'build055' } : { 'as checked out': '' };
const use = (text) => own?.setBalance(own.parseBalance(text));

const open = () => createWorld({ id: 'open', revision: 1, name: 'Open', halfX: 1e5, halfZ: 1e5, solids: [], pickups: [], pads: [], spawns: [{ x: 0, z: 0, yaw: 0 }] }, 1);
const FLIP = { front: { throttle: true }, back: { brake: true }, roll: { steer: 1 }, left: { steer: -1 } };
const SECONDS = 120, FROM = 10;

/** Each pilot is given its kart, ticks since takeoff or landing, and how many landings there have been. */
const hop = (tricks) => (k, t, n) => {
  if (!k.air) return { throttle: true, jump: k.jumpWait <= 1 && !k.jumpHeld };
  // W has to go down afresh for a front flip, and may otherwise stay up.
  return t >= 16 && t < 22 ? { ...FLIP[tricks[n % tricks.length]], jump: t === 20 } : {};
};
/** Spends fuel on the ground from `start` down to nothing, then lets it build up. */
const tank = (start) => { let on = true; return (k) => { if (k.fuel < 1) on = false; else if (k.fuel >= start) on = true; return on; }; };
const cruise = () => () => ({ throttle: true });
const groundBoost = () => { const e = tank(25); return (k) => ({ throttle: true, boost: e(k) }); };
/** Up with the nose, along with E, a flip near the top, and straight off again after landing. Without the fuel for that, a hop with a flip. */
const fly = (tricks) => {
  const low = tricks && hop(tricks);
  let rich = true;
  return (k, t, n) => {
    if (!k.air) { rich = k.fuel > 25 && k.airThrust > 0.3; return { throttle: true, jump: k.jumpWait <= 1 && !k.jumpHeld }; }
    if (!rich && low) return low(k, t, n);
    if (t < 14) return { brake: true, boost: true };
    if (t < 40) return { boost: true };
    if (tricks && t < 46) return { ...FLIP[tricks[n % tricks.length]], jump: t === 44, boost: true };
    return { boost: k.vy < 0 || k.pitch > 0 };
  };
};
/** Flies when all the thrust is there, and drives with the boost in between. */
const mixed = (tricks) => { const air = fly(tricks), e = tank(25); return (k, t, n) => (k.air || k.airThrust > 0.99 && k.fuel > 45 ? air(k, t, n) : { throttle: true, boost: e(k) && k.fuel > 60 }); };

const PILOTS = {
  'Drive': [cruise], 'Drive, boost': [groundBoost],
  'Hop, same roll': [() => hop(['roll']), true], 'Hop, left and right roll': [() => hop(['roll', 'left']), true], 'Hop, front/back/roll': [() => hop(['front', 'back', 'roll']), true],
  'Fly and roll nonstop': [() => fly(['roll'])], 'Fly, varied, nonstop': [() => fly(['back', 'roll', 'front'])], 'Fly, no tricks': [() => fly(null)], 'Fly varied, drive between': [() => mixed(['back', 'roll', 'front'])],
};

function trial([make, drain]) {
  const w = open(), pilot = make();
  const f = addFighter(w, { name: 'pilot', at: { x: 0, z: 0, yaw: 0 } }), k = f.kart;
  const s = { speed: 0, air: 0, boost: 0, stunt: 0, passive: 0, shown: 0 };
  let since = 0, landings = 0, was = 0;
  for (let t = 0; t < SECONDS * 60; t++) {
    // An emptied tank, so that a full one never hides what was earned.
    if (drain) k.fuel = 0;
    const before = k.fuel;
    stepWorld(w, new Map([[f.id, { ...N, ...pilot(k, since, landings) }]]));
    since++;
    if (k.air !== was) { since = 0; if (was) landings++; was = k.air; }
    if (t < FROM * 60) continue;
    const paid = w.events.reduce((sum, e) => sum + (e.type === 'stunt' ? e.fuel : 0), 0);
    s.speed += Math.hypot(k.vx, k.vz); s.air += k.air; s.boost += Number(k.boosting > 0); s.stunt += paid;
    s.passive += Math.max(0, k.fuel - before - paid); s.shown += w.events.filter((e) => e.type === 'stunt').length;
  }
  const ticks = (SECONDS - FROM) * 60;
  return { 'speed m/s': +(s.speed / ticks).toFixed(1), 'air %': Math.round(100 * s.air / ticks), 'boost %': Math.round(100 * s.boost / ticks), 'stunt fuel/s': +(s.stunt / ticks * 60).toFixed(1), 'passive fuel/s': +(s.passive / ticks * 60).toFixed(1), 'stunts/min': Math.round(s.shown / ticks * 3600) };
}

/** Ways to be driving when a rocket comes from behind, `range` metres off. */
const TARGETS = { standing: {}, 'driving away': { vz: 15, keys: { throttle: true } }, 'driving at it': { vz: -15, yaw: Math.PI, keys: { throttle: true } }, 'driving across': { vx: 12, yaw: Math.PI / 2, keys: { throttle: true } } };
function shot(range, { vx = 0, vz = 0, yaw = 0, keys = {} }, at) {
  const w = open();
  const me = addFighter(w, { name: 'me', at: { x: 0, z: 0, yaw } }), foe = addFighter(w, { name: 'foe', at: { x: 0, z: -range, yaw: 0 } });
  Object.assign(me.kart, { vx, vz, fuel: 20 });
  // Aimed at where a kart driving across will be.
  if (vx) me.kart.x = -vx * (range / 42) * 1.12;
  equip(foe, 'rocket');
  let paid = 0, hurt = -1;
  for (let t = 0; t < 240; t++) {
    stepWorld(w, new Map([[me.id, { ...N, ...keys, jump: t === at }], [foe.id, { ...N, fire: t === 0 }]]));
    paid += w.events.filter((e) => e.type === 'dodge').length;
    if (hurt < 0 && w.events.some((e) => e.type === 'damage' && e.target === me.id)) hurt = t;
  }
  return { paid, hurt };
}
/** How many ticks a press of Q pays on, how many escape without damage at all, and anything paid that should not have been. */
function dodges(range, target) {
  const hit = shot(range, target, -1).hurt;
  if (hit < 0) return null;
  let pays = 0, safe = 0, wrong = 0, first = 0, last = 0;
  for (let at = 0; at <= hit; at++) {
    const r = shot(range, target, at);
    safe += Number(r.hurt < 0);
    if (!r.paid) continue;
    pays++; last = hit - at; first ||= hit - at;
    if (r.hurt >= 0 || r.paid > 1) wrong++;
  }
  return { pays, 'pays ms': Math.round(pays * 1000 / 60), 'ticks before impact': pays ? `${first} to ${last}` : '', 'avoids at all': safe, wrong };
}

for (const [name, text] of Object.entries(presets)) {
  use(text);
  console.log(`\n## ${name}`);
  console.table(Object.fromEntries(Object.entries(PILOTS).map(([n, p]) => [n, trial(p)])));
}
const ranges = [10, 12, 15, 20, 30, 45, 60];
const sweep = own ? [0.25, 0.3, 0.32, 0.34, 0.36] : [0];
for (const window of sweep) {
  if (own) own.setBalance({ ...own.BUILD_055, dodge: { window } });
  console.log(`\n## Perfect dodge${own ? `, window ${window} s` : ''}: ms in which Q pays`);
  const rows = {};
  let wrong = 0;
  for (const [n, target] of Object.entries(TARGETS)) rows[n] = Object.fromEntries(ranges.map((r) => { const d = dodges(r, target); wrong += d?.wrong ?? 0; return [`${r} m`, d ? `${d['pays ms']} (${d['ticks before impact']})` : 'misses']; }));
  console.table(rows);
  console.log(`Paid although hurt, or twice: ${wrong}`);
}
await vite.close();
