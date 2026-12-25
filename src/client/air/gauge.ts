import './gauge.css';
import type { BoostView } from '../boost/view';
import type { AirView } from './view';

/** Seconds off the ground, or metres up, before it is worth showing. A bump in the road is neither. */
const AFTER = 0.08, HIGH = 0.45;
/** Seconds a spent action stays on screen, crossed out. */
const SPENT = 0.5;

/** Fuel below this share counts as none. */
const DRY = .005;
export type ThrustState = 'ready' | 'burning' | 'used' | 'nofuel' | 'refill';
/** Words as well as shapes, because the two ways to run out need different answers: land, or find fuel. */
const WHY: Record<ThrustState, string> = { ready: '', burning: '', used: 'Land to recharge', nofuel: 'No fuel', refill: 'Recharging' };

/** Why the rocket would or would not push in the air. The allowance comes first: with it gone, fuel changes nothing. */
export const thrustState = (left: number, fuel: number, burning: boolean): ThrustState =>
  (left <= .001 ? 'used' : fuel <= DRY ? 'nofuel' : burning ? 'burning' : 'ready');

/**
 * What the thrust gauge shows, or null for nothing. In the air it is there once the kart is properly off the ground. On the
 * ground it is there only while the allowance comes back, and a bump in the road meanwhile does not make it blink.
 */
export function liftState(v: AirView | null, seconds: number, fuel: number): ThrustState | null {
  const f = v?.flight;
  if (!v || !f) return null;
  if (v.up && seconds >= AFTER && v.above >= HIGH) return thrustState(f.left, fuel, f.thrust > 0);
  return f.left < 1 ? 'refill' : null;
}

const ICON = '<svg viewBox="0 0 34 30" aria-hidden="true"><path d="M3 17 17 4l14 13-5 5-9-8-9 8z"/><path d="M8 26 17 18l9 8" class="low"/></svg>';

/**
 * The second action of a jump, just under your kart, which is there only in the air and leaves once the action is spent.
 * Beside it the thrust that is left, which stays after a landing until all of it is back.
 */
export class AirGauge {
  readonly root = document.createElement('div');
  private mode = '';
  private time = 0;
  private spent = 0;
  private act: HTMLElement;
  private thrust: HTMLElement;
  private seen = new Map<string, string>();

  constructor() {
    this.root.className = 'air';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `<div class="act"><kbd>Q</kbd>${ICON}<span>Jump or flip</span></div>
      <div class="lift"><kbd>E</kbd><div class="bars"><i class="allow"><b></b><u>AIR</u></i><i class="tankful"><b></b><u>FUEL</u></i></div><span></span><em>Auto-level off</em></div>`;
    this.act = this.root.querySelector('.act')!;
    this.thrust = this.root.querySelector('.lift')!;
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }

  /** What is left of the thrust allowance and, in the air, of the fuel. Only with rules that let the kart fly. */
  private lift(v: AirView | null, boost: BoostView | null) {
    const fuel = Math.min(1, Math.max(0, boost?.fuel ?? 1)), state = liftState(v, this.time, fuel), f = v?.flight;
    if (this.changed('lift', String(!!state))) this.thrust.classList.toggle('on', !!state);
    // Fades out as it was.
    if (!state || !f) return;
    if (this.changed('state', state)) {
      this.thrust.dataset.state = state;
      this.thrust.querySelector('span')!.textContent = WHY[state];
    }
    for (const [name, share] of [['allow', f.left], ['tankful', fuel]] as const) {
      if (this.changed(name, share.toFixed(2))) this.thrust.querySelector<HTMLElement>(`.${name} b`)!.style.transform = `scaleX(${share.toFixed(2)})`;
    }
    if (this.changed('auto', String(f.auto))) this.thrust.classList.toggle('manual', f.auto === false);
  }

  update(v: AirView | null, dt: number, boost: BoostView | null = null) {
    const up = !!v?.up && v.spare !== null;
    this.time = up ? this.time + dt : 0;
    if (up && v!.spare === false) this.spent += dt;
    else this.spent = 0;
    this.lift(v, boost);
    const ready = up && v!.spare === true && this.time >= AFTER && v!.above >= HIGH;
    // Only crosses out what was on offer or has just been used.
    const mode = ready ? 'ready' : up && this.spent > 0 && this.spent < SPENT ? 'spent' : 'off';
    if (mode === this.mode) return;
    this.mode = mode;
    // Fades out as it was.
    if (mode !== 'off') this.act.dataset.mode = mode;
    this.act.classList.toggle('on', mode !== 'off');
  }

  reset() {
    this.mode = '';
    this.time = this.spent = 0;
    this.seen.clear();
    this.act.classList.remove('on');
    this.thrust.classList.remove('on');
  }
}
