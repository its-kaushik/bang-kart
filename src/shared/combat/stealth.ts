import { cancelDrift } from '../drift';
import { noseOf } from '../flight';
import { endFlip } from '../jump';
import { createEvents, forwardSpeed, NO_INPUT, type KartEvents, type KartInput, type KartState } from '../kart';
import { dashKart, driveKart, sameLevel, type Ground } from '../relief';
import { HANDLING, RAM, SIM } from '../tuning';
import { bodies, doubleById, isDouble } from './bodies';
import { endCloak, isHidden } from './cloak';
import { COMBAT, STEALTH, ticks } from './config';
import { allied, fighterById, hurt } from './damage';
import { gravityAt } from './lift';
import type { Start } from './parcels';
import { barRam } from './ram';
import { clearLine, exposed, sweepCircle } from './sweep';
import type { Body, CombatInput, Dash, DashOutcome, Fighter, World } from './types';

export { cloakLeft, isHidden } from './cloak';

const D = STEALTH.dash;
export const DURATION = ticks(STEALTH.duration);
const TELL = ticks(D.tell);
const GO = Math.round((D.length / D.speed) * SIM.tickRate);
const STALL = ticks(D.stall);
const CARRY = ticks(RAM.carry);
const REACH = HANDLING.radius * 2;

// Asking

/** What a dash is up to. Call between ticks. */
export const dashStage = (world: World, f: Fighter): 'tell' | 'go' | null => (!f.cloak?.dash ? null : world.tick - f.cloak.dash.at < TELL ? 'tell' : 'go');

export interface DashPath { x: number; y: number; z: number; tx: number; ty: number; tz: number; blocked: boolean }
const ev = createEvents();

/** Where a dash pressed now would set out from and end, as far as solid things go. Says nothing about karts, and changes nothing. */
export function dashPath(world: World, f: Fighter): DashPath {
  const k = { ...f.kart };
  const way = aimOf(k);
  brace(k);
  for (let n = 1; n <= TELL; n++) coast(k, NO_INPUT, world.arena, ev, gravityAt(world, f, world.tick + n));
  const { x, y, z } = k;
  let blocked = false;
  for (let n = 0; n < GO && !blocked; n++) blocked = dashKart(k, NO_INPUT, world.arena, SIM.dt, ev, ...way, D.speed, D.graze);
  return { x, y, z, tx: k.x, ty: k.y, tz: k.z, blocked };
}

/** How near the nearest hidden rival is, from 0 for nobody to 1 at contact. It never says who, or which way. */
export function heartbeat(world: World, me: Fighter): number {
  if (!me.alive) return 0;
  let most = 0;
  const { x, y, z } = me.kart;
  for (const f of world.fighters) {
    if (f === me || !isHidden(world, f) || allied(world, f, me.id)) continue;
    const far = Math.hypot(f.kart.x - x, f.kart.y - y, f.kart.z - z);
    const near = Math.min(1, 1 - (far - REACH) / (STEALTH.hear - REACH));
    if (near > most && exposed(world.arena, x, y + COMBAT.bodyHeight, z, f)) most = near;
  }
  return most;
}

// The dash

/** On the ground the nose is level. */
const aimOf = (k: KartState) => noseOf(k.air ? k : { ...k, pitch: 0 });

/** What a kart gives up as it commits. */
function brace(k: KartState) {
  endFlip(k);
  cancelDrift(k);
  k.burst = 0;
  // No tricks out of a dash.
  k.spoilt = 1;
}

/** The fresh second press. */
export function commitDash(world: World, f: Fighter) {
  const [nx, ny, nz] = aimOf(f.kart);
  brace(f.kart);
  // Being thrown and dashing would make two hits of one contact.
  f.flung = null;
  // Rounded as in a snapshot.
  f.cloak!.dash = { at: world.tick, nx: Math.fround(nx), ny: Math.fround(ny), nz: Math.fround(nz), struck: 0 };
  const { x, y, z } = f.kart;
  world.events.push({ type: 'dash', use: f.cloak!.id, fighter: f.id, x, y, z, nx, ny, nz });
}

/** The tell: it rolls or falls on, and nothing turns it. */
function coast(k: KartState, raw: KartInput, g: Ground, e: KartEvents, gravity: number) {
  const { yaw, pitch, roll } = k;
  driveKart(k, { ...NO_INPUT, jump: !!raw.jump && k.jumpHeld > 0, dropped: raw.dropped }, g, SIM.dt, e, undefined, false, false, gravity);
  k.jumpHeld = Number(!!raw.jump || !!raw.dropped);
  Object.assign(k, { yaw, yawRate: 0 }, k.air ? { pitch, roll, pitchRate: 0, rollRate: 0 } : {});
}

/** Moves a kart that has committed, in place of its own driving. Returns false for everyone else. */
export function driveDash(world: World, f: Fighter, input: CombatInput): boolean {
  const dash = f.cloak?.dash;
  if (!dash) return false;
  if (world.tick - dash.at <= TELL) coast(f.kart, input, world.arena, f.contact, gravityAt(world, f));
  else if (dashKart(f.kart, input, world.arena, SIM.dt, f.contact, dash.nx, dash.ny, dash.nz, D.speed, D.graze)) f.contact.impact ||= D.speed;
  return true;
}

/** Without engine or rocket after a miss. Steering, brakes, gravity and jumps are as ever. */
export function stalled(f: Fighter, input: CombatInput): CombatInput {
  if (!f.stall) return input;
  f.stall--;
  return { ...input, throttle: false, boost: false, brake: input.brake && forwardSpeed(f.kart) > HANDLING.reverseThreshold };
}

const moving = (world: World, dash: Dash) => world.tick - dash.at > TELL;
/** Two impacts closer than this share of a tick are the same moment. Rounding must not decide who is hit. */
const moment = (t: number) => Math.round(t * 1e6);

/**
 * Stops each dash at the first body in its way, real or not. Everything is judged from where all of them were and went, before
 * anyone is pushed apart, so the order they are listed in does not matter. Whatever stood behind a wall is out of reach,
 * because the dash itself has ended there. `from` is where they started the tick.
 */
export function stepDashes(world: World, from: ReadonlyMap<number, Start>) {
  const due: { f: Fighter; dash: Dash; o: Body; t: number }[] = [];
  for (const f of world.fighters) {
    const dash = f.cloak?.dash;
    const p = from.get(f.id);
    if (!dash || !f.alive || !p || !moving(world, dash)) continue;
    let first: { o: Body; t: number } | null = null;
    for (const o of bodies(world, f.id)) {
      const q = from.get(o.id);
      if (o === f || !o.alive || !q || (!isDouble(o) && allied(world, o, f.id))) continue;
      const [x, y, z] = [q.x - p.x, q.y - p.y, q.z - p.z];
      const [ex, ey, ez] = [o.kart.x - f.kart.x - x, o.kart.y - f.kart.y - y, o.kart.z - f.kart.z - z];
      const t = sweepCircle(x, z, ex, ez, REACH);
      if (t < 0 || !sameLevel(y + ey * t, 0)) continue;
      // Beside it at the start, and going the other way.
      if (t === 0 && x * dash.nx + z * dash.nz < 0) continue;
      const share = (a: number, b: number) => a + (b - a) * t;
      if (!clearLine(world.arena, share(p.x, f.kart.x), share(p.y, f.kart.y) + COMBAT.bodyHeight, share(p.z, f.kart.z), share(q.x, o.kart.x), share(q.y, o.kart.y) + COMBAT.bodyHeight, share(q.z, o.kart.z))) continue;
      if (!first || moment(t) < moment(first.t) || (moment(t) === moment(first.t) && o.id < first.o.id)) first = { o, t };
    }
    if (first) due.push({ f, dash, ...first });
  }
  for (const { f, dash, o, t } of due) {
    const p = from.get(f.id)!;
    const k = f.kart;
    dash.struck = o.id;
    k.x = p.x + (k.x - p.x) * t;
    k.y = p.y + (k.y - p.y) * t;
    k.z = p.z + (k.z - p.z) * t;
    // The same crash does not also pay for a ram.
    if (!isDouble(o)) barRam(world, f, o as Fighter);
  }
}

/** Decides what each dash that is over has come to. Runs once everyone has fired, so that a shield raised on this very tick still counts. */
export function settleDashes(world: World) {
  for (const f of world.fighters) {
    const { cloak } = f;
    const dash = cloak?.dash;
    if (!dash || !f.alive || !moving(world, dash)) continue;
    const real = dash.struck ? fighterById(world, dash.struck) : undefined;
    const double = dash.struck && !real ? doubleById(world, dash.struck) : undefined;
    const { x, y, z } = f.kart;
    let outcome: DashOutcome;
    if (real) {
      outcome = real.shield > 0 ? 'shield' : real.protection > 0 ? 'protected' : 'hit';
      hurt(world, real, f.id, 'stealth', D.damage, x, z);
    } else if (double) {
      outcome = 'clone';
      world.wasted.push({ double: double.id, attacker: f.id, weapon: 'stealth', amount: D.damage, x, z, dash: true });
    } else if (f.contact.impact) outcome = 'solid';
    else if (world.tick - dash.at >= TELL + GO) outcome = 'miss';
    else continue;
    const speed = outcome === 'shield' ? -D.bounce : outcome === 'solid' ? 0 : outcome === 'miss' ? D.miss : D.hit;
    const k = f.kart;
    k.vx = dash.nx * speed;
    k.vz = dash.nz * speed;
    k.vy = k.air ? Math.max(0, dash.ny * speed) : 0;
    if (outcome === 'shield') {
      k.shoved = CARRY;
      k.grip = Math.min(k.grip, COMBAT.knockGrip);
    }
    if (outcome === 'solid' || outcome === 'miss') f.stall = STALL;
    world.events.push({ type: 'dashEnd', use: cloak.id, fighter: f.id, outcome, target: real?.id ?? 0, double: double?.id ?? 0, x, y, z });
    endCloak(world, f, 'dash');
  }
}
