import './gauge.css';
import type { AirView } from './view';

/** Seconds off the ground, or metres up, before it is worth showing. A bump in the road is neither. */
const AFTER = 0.08, HIGH = 0.45;
/** Seconds a spent action stays on screen, crossed out. */
const SPENT = 0.5;

const ICON = '<svg viewBox="0 0 34 30" aria-hidden="true"><path d="M3 17 17 4l14 13-5 5-9-8-9 8z"/><path d="M8 26 17 18l9 8" class="low"/></svg>';

/** The second action of a jump, just under your kart. It is there only in the air, and leaves once the action is spent. */
export class AirGauge {
  readonly root = document.createElement('div');
  private mode = '';
  private time = 0;
  private spent = 0;

  constructor() {
    this.root.className = 'air';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `<kbd>Q</kbd>${ICON}<span>Jump or flip</span>`;
  }

  update(v: AirView | null, dt: number) {
    const up = !!v?.up && v.spare !== null;
    this.time = up ? this.time + dt : 0;
    if (up && v!.spare === false) this.spent += dt;
    else this.spent = 0;
    const ready = up && v!.spare === true && this.time >= AFTER && v!.above >= HIGH;
    // Only crosses out what was on offer or has just been used.
    const mode = ready ? 'ready' : up && this.spent > 0 && this.spent < SPENT ? 'spent' : 'off';
    if (mode === this.mode) return;
    this.mode = mode;
    // Fades out as it was.
    if (mode !== 'off') this.root.dataset.mode = mode;
    this.root.classList.toggle('on', mode !== 'off');
  }

  reset() {
    this.mode = '';
    this.time = this.spent = 0;
    this.root.classList.remove('on');
  }
}
