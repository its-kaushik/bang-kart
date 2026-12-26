import './meter.css';
import { clamp, damp } from '../../shared/math';
import type { DriftView } from '../drift/view';
import type { HeatView } from '../heat/view';
import { HeatWatch } from '../heat/watch';
import { THRUST_OFF, type BoostView } from './view';

/** One second of a full burn, which is also one block of the bar. */
const LOW = 0.25;
/** A rise bigger than this in one frame came from a pad, so the bar fills up to it instead of jumping. */
const JUMP = 0.01;
/** Seconds the pulse of a reward lasts, and the notice that boost is back. */
const SURGE = 0.42, BACK = 1.2;
export type MeterState = 'ready' | 'burning' | 'free' | 'low' | 'empty' | 'spent' | 'over' | 'overheated' | 'back';
const NOTE: Record<MeterState, string> = { ready: '', burning: '', free: 'Free', low: 'Low', empty: 'Empty', spent: 'Let go of E', over: 'Overboost', overheated: 'OVERHEATED', back: 'Boost ready' };
const FLAME = '<svg viewBox="0 0 24 30" aria-hidden="true"><path class="out" d="M12 1c1 6 9 9 9 18a9 9 0 0 1-18 0c0-4 2-6 3-9 1 2 2 3 3 3 1-4 0-8 3-12z"/><path class="in" d="M12 14c1 3 4 4 4 8a4 4 0 0 1-8 0c0-3 3-4 4-8z"/></svg>';

/** `free` is a drift boost pushing the kart, which burns no fuel. */
export function meterState({ fuel, power, spent }: BoostView, free = false, heat: HeatView | null = null): MeterState {
  // Nothing pushes while it is locked, so this comes before everything else.
  if (heat && heat.lock > 0) return 'overheated';
  if (heat?.over) return 'over';
  if (free) return 'free';
  if (power > THRUST_OFF) return 'burning';
  if (spent) return 'spent';
  return fuel <= 0.005 ? 'empty' : fuel <= LOW ? 'low' : 'ready';
}

/** Boost fuel, under the health bar. Four slanted blocks, so it never reads as health. Words and shapes back up the colours. */
export class BoostMeter {
  readonly root = document.createElement('div');
  private seen = new Map<string, string>();
  private bar: HTMLElement;
  private note: HTMLElement;
  private hot: HTMLElement;
  private wait: HTMLElement;
  private watch = new HeatWatch();
  private surging = 0;
  private back = 0;
  private last = 1;
  /** Seconds since the fuel last rose. */
  private still = 1;

  constructor() {
    this.root.className = 'boost card';
    this.root.hidden = true;
    this.root.innerHTML = `<kbd>E</kbd><div class="tank"><i></i><u class="quick"></u><em></em></div>${FLAME}<b class="wait" aria-hidden="true"></b><span></span><div class="hot"><i></i></div>`;
    this.root.setAttribute('role', 'meter');
    this.root.setAttribute('aria-label', 'Boost fuel');
    this.root.setAttribute('aria-valuemin', '0');
    this.root.setAttribute('aria-valuemax', '100');
    this.bar = this.root.querySelector('i')!;
    this.note = this.root.querySelector('span')!;
    this.hot = this.root.querySelector('.hot i')!;
    this.wait = this.root.querySelector('.wait')!;
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }

  /** What the bar shows, from 0 to 1. Only behind the real fuel while a refill runs up. */
  private shown = -1;

  private fill(fuel: number, dt: number) {
    // Straight to it when burning, refilling slowly, or seen for the first time.
    if (this.shown < 0 || fuel - this.shown < JUMP) return fuel;
    return Math.min(fuel, this.shown + Math.max(0.6 * dt, (fuel - this.shown) * damp(9, dt)));
  }

  /** One pulse, for fuel that was earned. */
  surge() {
    this.root.classList.remove('surge');
    void this.root.offsetWidth;
    this.root.classList.add('surge');
    this.surging = SURGE;
  }

  reset() {
    this.surging = this.back = 0;
    this.root.classList.remove('surge');
    this.watch.reset();
  }

  /** Null hides it. `quick` is whether low health makes fuel come back faster. It only shows while fuel is rising. */
  update(view: BoostView | null, drift: DriftView | null = null, dt = 1, heat: HeatView | null = null, quick = false) {
    if (this.surging > 0 && (this.surging -= dt) <= 0) this.root.classList.remove('surge');
    this.back -= dt;
    if (this.watch.step(dt, heat)?.kind === 'ready') this.back = BACK;
    if (this.changed('shown', String(view !== null))) this.root.hidden = view === null;
    if (!view) { this.shown = -1; return; }
    const fuel = clamp(view.fuel || 0, 0, 1);
    let state = meterState({ ...view, fuel }, !!drift?.burst && drift.firing, heat);
    if (this.back > 0 && (state === 'ready' || state === 'low')) state = 'back';
    const lock = heat?.lock ?? 0, warmth = heat ? (lock > 0 ? lock / heat.lockFor : heat.heat) : 0;
    if (this.changed('warm', String(warmth > 0.01))) this.root.classList.toggle('warm', warmth > 0.01);
    if (this.changed('hot', warmth.toFixed(2))) this.hot.style.transform = `scaleX(${warmth.toFixed(2)})`;
    if (this.changed('wait', String(Math.ceil(lock)))) this.wait.textContent = lock > 0 ? String(Math.ceil(lock)) : '';
    this.still = fuel > this.last ? 0 : this.still + dt;
    this.last = fuel;
    const rising = String(quick && fuel < 1 && this.still < 0.2);
    if (this.changed('quick', rising)) this.root.classList.toggle('quick-on', rising === 'true');
    this.shown = this.fill(fuel, dt);
    if (this.changed('fuel', this.shown.toFixed(3))) this.bar.style.transform = `scaleX(${this.shown.toFixed(3)})`;
    if (this.changed('filling', String(fuel - this.shown > 0.02))) this.root.classList.toggle('filling', fuel - this.shown > 0.02);
    const tier = String(drift?.burst || (drift?.sliding ? drift.tier : 0));
    if (this.changed('tier', tier)) this.root.dataset.tier = tier;
    if (this.changed('low', String(fuel <= LOW))) this.root.classList.toggle('low', fuel <= LOW);
    if (this.changed('state', state)) {
      this.root.dataset.state = state;
      this.note.textContent = NOTE[state];
    }
    // Whole blocks only, so a screen reader is not flooded.
    const blocks = String(Math.ceil(fuel * 4) * 25);
    if (this.changed('blocks', blocks)) this.root.setAttribute('aria-valuenow', blocks);
  }
}
