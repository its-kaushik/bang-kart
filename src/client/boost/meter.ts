import './meter.css';
import { clamp } from '../../shared/math';
import { THRUST_OFF, type BoostView } from './view';

/** One second of a full burn, which is also one block of the bar. */
const LOW = 0.25;
export type MeterState = 'ready' | 'burning' | 'low' | 'empty' | 'spent';
const NOTE: Record<MeterState, string> = { ready: '', burning: '', low: 'Low', empty: 'Empty', spent: 'Let go of E' };
const FLAME = '<svg viewBox="0 0 24 30" aria-hidden="true"><path class="out" d="M12 1c1 6 9 9 9 18a9 9 0 0 1-18 0c0-4 2-6 3-9 1 2 2 3 3 3 1-4 0-8 3-12z"/><path class="in" d="M12 14c1 3 4 4 4 8a4 4 0 0 1-8 0c0-3 3-4 4-8z"/></svg>';

export function meterState({ fuel, power, spent }: BoostView): MeterState {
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

  constructor() {
    this.root.className = 'boost card';
    this.root.hidden = true;
    this.root.innerHTML = `<kbd>E</kbd><div class="tank"><i></i><em></em></div>${FLAME}<span></span>`;
    this.root.setAttribute('role', 'meter');
    this.root.setAttribute('aria-label', 'Boost fuel');
    this.root.setAttribute('aria-valuemin', '0');
    this.root.setAttribute('aria-valuemax', '100');
    this.bar = this.root.querySelector('i')!;
    this.note = this.root.querySelector('span')!;
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }

  /** Null hides it. */
  update(view: BoostView | null) {
    if (this.changed('shown', String(view !== null))) this.root.hidden = view === null;
    if (!view) return;
    const fuel = clamp(view.fuel || 0, 0, 1);
    const state = meterState({ ...view, fuel });
    if (this.changed('fuel', fuel.toFixed(3))) this.bar.style.transform = `scaleX(${fuel.toFixed(3)})`;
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
