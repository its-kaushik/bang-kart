import './hud.css';
import { BELIEVED } from '../decoys/view';
import { digits } from '../meme/panic';
import { HeartBeat, type Defence, type StealthNews, type StealthView } from './view';

const el = (className: string, html = '') => Object.assign(document.createElement('div'), { className, innerHTML: html });
/** Length of the ring round the clock, for a radius of 21. */
const ROUND = 2 * Math.PI * 21;
export const CLOCK = `<div class="clock"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="left" cx="24" cy="24" r="21" stroke-dasharray="${ROUND.toFixed(2)}"/></svg><b></b></div>`;
export const HEART = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 42C8 31 4 23 4 16 4 9 9 5 14.500 5 19 5 22.500 8 24 11.500 25.500 8 29 5 33.500 5 39 5 44 9 44 16c0 7-4 15-20 26Z"/></svg>';

export type Ask = 'hunt' | 'prey' | 'locked' | 'exposed';
export const askOf = (now: StealthView, me: number): Ask | null => {
  const c = now.cloaks.find((o) => o.fighter === me);
  return !c ? null : c.dash ? 'locked' : c.exposed ? 'exposed' : now.aim?.target != null ? 'prey' : 'hunt';
};
const ASKS: Record<Ask, readonly [string, string]> = {
  hunt: ['<kbd>Space</kbd> · Dash', 'One dash. Line somebody up'], prey: ['<kbd>Space</kbd> · Strike!', 'In your sights'],
  locked: ['Dash!', 'No turning now'], exposed: ['They can see you', 'The light gives you away'],
};
const STOPPED: Record<Defence, readonly [string, string]> = { shield: ['Blocked!', 'Their shield threw you back'], protection: ['Blocked!', 'They had only just respawned'], absorb: ['Swallowed!', 'Maaro took the hit'] };

/** The driver's clock and prompt, how the dash went, and the heart that anyone near a hidden kart sees. Touches the page only when something has changed. */
export class StealthHud {
  readonly root = el('stealth');
  /** Sits on its own, away from the cards. Says that somebody is near, and never who or where. */
  readonly heart = el('stealth-heart', `<div class="rim"></div><div class="beat">${HEART}</div><span>Someone unseen is near</span>`);
  private own = el('own card', `${CLOCK}<div class="main"><strong></strong><small></small></div>`);
  private end = el('end card', '<b></b><small></small>');
  private endLeft = 0;
  private beat = new HeartBeat();
  private seen = new Map<string, string>();

  constructor() {
    this.own.hidden = this.end.hidden = this.heart.hidden = true;
    this.end.setAttribute('role', 'status');
    this.root.append(this.end, this.own);
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }
  private show(box: HTMLElement, on: boolean) { if (box.hidden === on) box.hidden = !on; }
  private text(key: string, box: HTMLElement, part: string, html: string) { if (this.changed(key, html)) box.querySelector(part)!.innerHTML = html; }
  private replay(box: HTMLElement, name: string) { box.classList.remove(name); void box.offsetWidth; box.classList.add(name); }

  play(e: StealthNews, me: number, name: (id: number) => string) {
    if (e.kind === 'stopped' && e.target === me) return this.finish('good', 'You stopped a dash!', `${name(e.fighter)} came out of nowhere`);
    if (e.fighter !== me) return;
    if (e.kind === 'strike') this.finish('good', 'Khallas!', `${name(e.as ?? e.target)} never saw you`, e.as === undefined ? 1.4 : BELIEVED);
    else if (e.kind === 'stopped') this.finish('bad', ...STOPPED[e.by]);
    else if (e.kind === 'miss') this.finish('bad', 'Missed!', e.wall ? 'Straight into the wall. Engine stalled' : 'Engine stalled');
    else if (e.kind === 'fade') this.finish('bad', 'You are visible', 'Time ran out');
    else if (e.kind === 'lock') this.replay(this.own, 'pop');
  }
  private finish(look: 'good' | 'bad', title: string, small: string, seconds = 1.4) {
    this.end.className = `end card ${look}`;
    this.end.querySelector('b')!.textContent = title;
    this.end.querySelector('small')!.textContent = small;
    this.end.hidden = false;
    this.replay(this.end, 'pop');
    this.endLeft = seconds;
  }

  update(now: StealthView, me: number, dt: number) {
    const own = now.cloaks.find((c) => c.fighter === me), ask = askOf(now, me);
    this.show(this.own, !!own);
    if (own && ask) {
      this.text('clock', this.own, '.clock b', own.left > 0 ? digits(own.left) : '!');
      const gone = (ROUND * (1 - Math.min(1, own.left / own.total))).toFixed(1);
      if (this.changed('ring', gone)) this.own.querySelector<SVGCircleElement>('.left')!.style.strokeDashoffset = gone;
      if (this.changed('late', String(own.left < 1))) this.own.classList.toggle('late', own.left < 1);
      this.text('ask', this.own, 'strong', ASKS[ask][0]);
      this.text('small', this.own, 'small', ASKS[ask][1]);
      if (this.own.dataset.ask !== ask) this.own.dataset.ask = ask;
    }
    this.endLeft -= dt;
    if (this.endLeft <= 0) this.show(this.end, false);

    const beat = this.beat.step(dt, now.heart), { near } = this.beat;
    this.show(this.heart, near > 0);
    if (near <= 0) return;
    if (this.changed('near', near.toFixed(2))) this.heart.style.setProperty('--near', near.toFixed(2));
    if (beat) {
      this.heart.style.setProperty('--gap', `${HeartBeat.gap(near).toFixed(2)}s`);
      this.replay(this.heart, 'thump');
    }
  }

  reset() {
    this.endLeft = 0;
    this.beat.clear();
    for (const box of [this.own, this.end, this.heart]) this.show(box, false);
  }
}
