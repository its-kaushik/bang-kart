import './gauge.css';
import type { HeatView } from './view';
import { HeatWatch } from './watch';

/** From this heat the gauge asks for the key to be let go. */
export const HOT = 0.6;
/** Seconds the overheat stays under the kart before only the meter shows it, and that a wasted press brings it back. */
const SHOW = 1.6, REMIND = 1, READY = 1;
const LINGER = 0.2;

export interface HeatGaugeState { mode: 'off' | 'over' | 'hot' | 'locked'; fill: number; word: string }
export function heatGaugeState(v: HeatView | null): HeatGaugeState {
  if (!v) return { mode: 'off', fill: 0, word: '' };
  if (v.lock > 0) return { mode: 'locked', fill: Math.min(1, v.lock / v.lockFor), word: `Overheated ${Math.ceil(v.lock)}` };
  if (!v.over) return { mode: 'off', fill: v.heat, word: '' };
  return v.heat < HOT ? { mode: 'over', fill: v.heat, word: 'Overboost' } : { mode: 'hot', fill: v.heat, word: 'Release!' };
}

const GAUGE = '<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M9 3a3 3 0 0 1 6 0v13.5a7 7 0 1 1-6 0z"/><circle cx="12" cy="22.5" r="4"/><path class="rise" d="M12 21V8"/></svg>';

/**
 * Heat, just under your kart, only while it matters: during emergency thrust, as it overheats, when you press a boost
 * that is locked, and when it comes back. The boost meter keeps showing the lock in between.
 */
export class HeatGauge {
  readonly root = document.createElement('div');
  private watch = new HeatWatch();
  private seen = new Map<string, string>();
  private bar: HTMLElement;
  private word: HTMLElement;
  private show = 0;
  private ready = 0;
  private held = false;

  constructor() {
    this.root.className = 'heat';
    this.root.dataset.mode = 'off';
    this.root.innerHTML = `${GAUGE}<div class="bar"><i></i></div><span role="status"></span>`;
    this.bar = this.root.querySelector('i')!;
    this.word = this.root.querySelector('span')!;
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }

  /** `trying` is whether the boost key is held. `spent` is whether it has to be let go before it works again. */
  update(v: HeatView | null, dt: number, trying = false, { fuel, spent } = { fuel: 1, spent: false }) {
    const cue = this.watch.step(dt, v), s = heatGaugeState(v), pressed = trying && !this.held;
    this.held = trying;
    this.show -= dt;
    this.ready -= dt;
    if (cue?.kind === 'overheat') this.show = SHOW;
    if (cue?.kind === 'ready') this.ready = READY;
    if (s.mode === 'locked' && pressed) {
      this.show = Math.max(this.show, REMIND);
      this.root.classList.remove('no');
      void this.root.offsetWidth;
      this.root.classList.add('no');
    }
    if (s.mode === 'over' || s.mode === 'hot') this.show = LINGER;
    if (s.mode === 'locked' || s.mode === 'over' || s.mode === 'hot') this.ready = 0;
    const back = this.ready > 0, on = back || (this.show > 0 && v !== null);
    if (this.changed('on', String(on))) this.root.classList.toggle('on', on);
    // Fades out as it was.
    if (!back && s.mode === 'off') return;
    if (this.changed('mode', back ? 'ready' : s.mode)) this.root.dataset.mode = back ? 'ready' : s.mode;
    const word = back ? (spent ? 'Let go of E' : fuel > .005 ? 'Boost ready!' : 'Cooled. No fuel') : s.word;
    if (this.changed('word', word)) this.word.textContent = word;
    const fill = (back ? 0 : s.fill).toFixed(2);
    if (this.changed('fill', fill)) this.bar.style.transform = `scaleX(${fill})`;
  }

  reset() {
    this.watch.reset();
    this.show = this.ready = 0;
    this.held = false;
    this.root.classList.remove('on', 'no');
    this.seen.delete('on');
  }
}
