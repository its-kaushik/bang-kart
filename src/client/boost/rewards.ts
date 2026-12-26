import './rewards.css';

export type RewardReason = 'ko' | 'deflect' | 'ram';
const WORD: Record<RewardReason, string> = { ko: 'KO', deflect: 'PERFECT DEFLECT', ram: 'RAM' };
/** Seconds a notice stays, and how many fit. A third pushes out the oldest. */
const STAY = 1.5, MOST = 2;
const SPARKS = 5;

/** `share` is what was really added to the tank, from 0 to 1. A full tank gains nothing, and says so. */
export const amountOf = (share: number) => (share > 0 ? `+${Math.max(1, Math.round(share * 100))}` : 'FULL');

interface Note { el: HTMLElement; reason: RewardReason | null; share: number; times: number; left: number }

/**
 * Fuel you earned, beside the boost meter. The same reason again adds to the notice already there, so trading rams
 * makes one line that counts up.
 */
export class Rewards {
  readonly root = document.createElement('div');
  private notes: Note[];

  constructor() {
    this.root.className = 'rewards';
    this.root.setAttribute('role', 'status');
    this.notes = Array.from({ length: MOST }, () => {
      const el = document.createElement('p');
      el.innerHTML = `<b></b><span></span>${'<i></i>'.repeat(SPARKS)}`;
      this.root.append(el);
      return { el, reason: null, share: 0, times: 0, left: 0 };
    });
  }

  add(reason: RewardReason, share: number) {
    share = Math.max(0, share || 0);
    const n = this.notes.find((o) => o.reason === reason)
      ?? this.notes.reduce((a, b) => (b.left < a.left ? b : a));
    const again = n.reason === reason;
    Object.assign(n, { reason, share: share + (again ? n.share : 0), times: again ? n.times + 1 : 1, left: STAY });
    n.el.querySelector('b')!.textContent = amountOf(n.share);
    n.el.querySelector('span')!.textContent = WORD[reason] + (n.times > 1 ? ` ×${n.times}` : '');
    n.el.className = n.share > 0 ? reason : `${reason} full`;
    // The newest stays nearest to the meter.
    if (!again) this.root.append(n.el);
    void n.el.offsetWidth;
    n.el.classList.add('on');
  }

  update(dt: number) {
    for (const n of this.notes) {
      if (!n.reason || (n.left -= dt) > 0) continue;
      n.reason = null;
      n.el.className = '';
    }
  }

  reset() {
    for (const n of this.notes) { n.reason = null; n.left = 0; n.el.className = ''; }
  }
}
