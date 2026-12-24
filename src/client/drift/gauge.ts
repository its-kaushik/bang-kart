import './gauge.css';
import type { DriftView, Tier } from './view';

/** A quick flick of the back end is not worth a gauge: it shows from this share of the first tier. */
const SHOW_FROM = 0.2;
/** Seconds the gauge outlives its reason, and a pad's notice stays. */
const LINGER = 0.18, NOTICE = 1.1;

export interface GaugeState {
  mode: 'off' | 'charge' | 'max' | 'free';
  tier: Tier;
  /** How full each of the three blocks is, from 0 to 1. While a free boost burns, only the first counts: what is left. */
  fill: readonly [number, number, number];
}
const OFF: GaugeState = { mode: 'off', tier: 0, fill: [0, 0, 0] };

export function gaugeState(v: DriftView | null): GaugeState {
  if (!v) return OFF;
  if (v.burst) return { mode: 'free', tier: v.burst, fill: [v.left, 0, 0] };
  if (!v.sliding || (!v.tier && v.toNext < SHOW_FROM)) return OFF;
  const at = (i: number) => (v.tier > i ? 1 : v.tier === i ? v.toNext : 0);
  return { mode: v.tier === 3 ? 'max' : 'charge', tier: v.tier, fill: [at(0), at(1), at(2)] };
}

const WORD = { off: '', charge: '', max: 'Let go!', free: 'Free boost' };
export const noticeOf = (share: number, full: boolean) => (full ? 'FULL BOOST' : `+${Math.max(1, Math.round(share * 100))}`);

/**
 * The drift charge, just under your kart so you can watch the road. Three blocks that get taller, numbered, with the
 * Shift key beside them. It is only there while a drift or its free boost is.
 */
export class DriftGauge {
  readonly root = document.createElement('div');
  private seen = new Map<string, string>();
  private box: HTMLElement;
  private fills: HTMLElement[];
  private word: HTMLElement;
  private notice: HTMLElement;
  private linger = 0;
  private noticeLeft = 0;

  constructor() {
    this.root.className = 'deed';
    this.root.innerHTML = `
      <div class="gain" role="status"></div>
      <div class="drift" data-mode="off" aria-hidden="true"><kbd>Shift</kbd><div class="steps"><i><b></b><u>I</u></i><i><b></b><u>II</u></i><i><b></b><u>III</u></i></div><span></span></div>`;
    this.box = this.root.querySelector('.drift')!;
    this.fills = [...this.root.querySelectorAll<HTMLElement>('.steps b')];
    this.word = this.root.querySelector('span')!;
    this.notice = this.root.querySelector('.gain')!;
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }

  gained(share: number, full: boolean) {
    // Nothing was added, so there is nothing to say.
    if (!(share > 0)) return;
    this.notice.textContent = noticeOf(share, full);
    this.notice.className = `gain${full ? ' full' : ''}`;
    void this.notice.offsetWidth;
    this.notice.classList.add('on');
    this.noticeLeft = full ? NOTICE + 0.3 : NOTICE;
  }

  update(v: DriftView | null, dt: number) {
    this.noticeLeft -= dt;
    if (this.noticeLeft <= 0) this.notice.classList.remove('on');
    const s = gaugeState(v);
    this.linger = s.mode === 'off' ? this.linger - dt : LINGER;
    if (this.changed('on', String(this.linger > 0))) this.box.classList.toggle('on', this.linger > 0);
    // Fades out as it was, rather than emptying first.
    if (s.mode === 'off') return;
    if (this.changed('mode', s.mode)) {
      this.box.dataset.mode = s.mode;
      this.word.textContent = WORD[s.mode];
    }
    if (this.changed('tier', String(s.tier))) {
      this.box.dataset.tier = String(s.tier);
      this.box.classList.remove('step');
      if (s.tier && s.mode !== 'free') {
        void this.box.offsetWidth;
        this.box.classList.add('step');
      }
    }
    s.fill.forEach((f, i) => { if (this.changed(`fill${i}`, f.toFixed(2))) this.fills[i].style.transform = `scaleX(${f.toFixed(2)})`; });
  }

  reset() {
    this.linger = this.noticeLeft = 0;
    this.box.classList.remove('on');
    this.seen.delete('on');
    this.notice.classList.remove('on');
  }
}
