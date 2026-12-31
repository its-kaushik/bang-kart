import './hud.css';
import { ICONS } from '../combat/icons';
import { digits } from '../meme/panic';
import { CHANCES, greed, LAST, type HeldKind, type HustleNews, type HustleView, type Outcome, type QueueView, type StakeView } from './view';

const el = (className: string, html = '') => Object.assign(document.createElement('div'), { className, innerHTML: html });
/** Length of the ring round each clock, for a radius of 21. */
const ROUND = 2 * Math.PI * 21;
const CLOCK = `<div class="clock"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="left" cx="24" cy="24" r="21" stroke-dasharray="${ROUND.toFixed(2)}"/></svg><b></b></div>`;
const PICTURES: Record<HeldKind, string> = { rocket: ICONS.rocket, grenade: ICONS.grenade, controlUday: ICONS.controlUday, bomb: ICONS.airstrike };
const PLACES = 8;
/** What each end of the gamble says, and what it means. */
export const ENDS: Record<Outcome, readonly [string, string]> = {
  jackpot: ['×4 Jackpot', 'Four full copies'], safe: ['×2 Safe', 'You keep both'], scammed: ['Scammed', 'All of it is gone'], bankrupt: ['Bankrupt', 'So are you'],
};

/** What the queue asks for. */
export type Ask = 'empty' | 'full' | 'choose' | 'last';
export const askOf = ({ shots, left, most }: Pick<QueueView, 'shots' | 'left' | 'most'>): Ask => (!shots.length ? 'empty' : left <= LAST ? 'last' : shots.length >= most ? 'full' : 'choose');
const KEYS = '<em>Tap</em> · One <i></i> <em>Hold</em> · All';
const ASKS: Record<Ask, string> = { empty: 'Get close to shots', choose: KEYS, full: KEYS, last: 'All launching!' };

/** The queue, the offer and the gamble. Touches the page only when something has changed. */
export class HustleHud {
  readonly root = el('hustle');
  /** Goes on the weapon card: how many full uses are left. */
  readonly badge = el('copies');
  private queue = el('queue card', `${CLOCK}<div class="main"><strong></strong><div class="slots">${'<span></span>'.repeat(PLACES)}</div><div class="bar"><i></i></div></div><div class="sum"><b></b><small>of ${PLACES}</small></div>`);
  private armed = el('armed card', '<div class="coin">×2</div><div><strong>Next crate ×2</strong><small>Drive into any crate</small></div>');
  private offer = el('offer card', '<div class="prize"></div><div class="sure"><b>×2</b><small>Yours</small></div><div><strong><em>Tap</em> · Keep ×2</strong><strong class="dare"><em>Hold 5s</em> · Risk it</strong></div>');
  private risk = el('risk card', `${CLOCK}<div class="main"><strong><em>Let go</em> · Keep ×2</strong><div class="odds">${CHANCES.map((c) => `<span class="${c.outcome}"><b>${c.percent}%</b>${c.label}</span>`).join('')}</div><div class="bar"><i></i></div></div>`);
  private end = el('end card', '<b></b><small></small>');
  private endLeft = 0;
  private slots: HTMLElement[];
  private seen = new Map<string, string>();

  constructor() {
    this.queue.hidden = this.armed.hidden = this.offer.hidden = this.risk.hidden = this.end.hidden = this.badge.hidden = true;
    this.end.setAttribute('role', 'status');
    this.slots = [...this.queue.querySelectorAll<HTMLElement>('.slots span')];
    this.root.append(this.end, this.queue, this.armed, this.offer, this.risk);
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }
  private show(box: HTMLElement, on: boolean) { if (box.hidden === on) box.hidden = !on; }
  private replay(box: HTMLElement, name: string) { box.classList.remove(name); void box.offsetWidth; box.classList.add(name); }
  private clock(key: string, box: HTMLElement, left: number, total: number) {
    const text = digits(left), gone = (ROUND * (1 - left / total)).toFixed(1);
    if (this.changed(key, text)) box.querySelector('.clock b')!.textContent = text;
    if (this.changed(`${key} ring`, gone)) box.querySelector<SVGCircleElement>('.left')!.style.strokeDashoffset = gone;
  }
  private bar(key: string, box: HTMLElement, share: number) {
    const s = Math.min(1, Math.max(0, share)).toFixed(3);
    if (this.changed(key, s)) box.querySelector<HTMLElement>('.bar i')!.style.transform = `scaleX(${s})`;
  }

  play(e: HustleNews, me: number) {
    if (e.fighter !== me) return;
    if (e.kind === 'catch') this.replay(this.queue, 'got');
    else if (e.kind === 'next') this.replay(this.badge, 'bump');
    else if (e.kind === 'bank') this.finish('safe', '×2 kept', 'Safe and sound');
    else if (e.kind === 'result') this.finish(e.outcome, ...ENDS[e.outcome]);
  }
  private finish(look: Outcome, title: string, small: string) {
    this.end.className = `end card ${look}`;
    this.end.querySelector('b')!.textContent = title;
    this.end.querySelector('small')!.textContent = small;
    this.end.hidden = false;
    this.replay(this.end, 'on');
    this.endLeft = look === 'safe' ? 1.4 : 2;
  }

  update(now: HustleView, me: number, dt: number) {
    let queue: QueueView | null = null, stake: StakeView | null = null, copies = 0, waits = false;
    for (const v of now.queues) if (v.fighter === me) queue = v;
    for (const v of now.stakes) if (v.fighter === me) stake = v;
    for (const v of now.copies) if (v.fighter === me) { copies = v.left; waits = !!v.waits; }
    this.show(this.queue, !!queue);
    if (queue) this.held(queue);
    this.show(this.armed, stake?.stage === 'armed');
    this.show(this.offer, stake?.stage === 'offer');
    this.show(this.risk, stake?.stage === 'risk');
    if (stake?.stage === 'offer' && this.changed('prize', stake.weapon ?? '')) this.offer.querySelector('.prize')!.innerHTML = stake.weapon ? ICONS[stake.weapon] : '';
    if (stake?.stage === 'risk') this.gamble(stake);
    // On offer both are there already, so the card says so.
    if (stake?.stage === 'offer' || stake?.stage === 'risk') copies = 2;
    this.show(this.badge, copies > 0);
    if (this.changed('copies', `${copies} ${waits}`)) {
      this.badge.innerHTML = copies === 1 ? `<b>Last</b><small>${waits ? 'wait' : 'copy'}</small>` : `<b>×${copies}</b><small>${waits ? 'wait' : 'left'}</small>`;
      this.badge.classList.toggle('one', copies === 1);
    }
    this.endLeft -= dt;
    if (this.endLeft <= 0) this.show(this.end, false);
  }

  private held(v: QueueView) {
    const { queue } = this, n = v.shots.length, ask = askOf(v);
    this.clock('queue', queue, v.left, v.total);
    if (this.changed('ask', ask)) { queue.querySelector('strong')!.innerHTML = ASKS[ask]; queue.dataset.ask = ask; }
    if (this.changed('count', String(n))) queue.querySelector('.sum b')!.textContent = String(n);
    for (let i = 0; i < PLACES; i++) {
      const kind = i < n ? v.shots[i].kind : '';
      if (this.changed(`slot ${i}`, kind)) this.slots[i].innerHTML = kind ? PICTURES[kind] : '';
    }
    this.bar('volley', queue, v.held === null || !n ? 0 : v.held / v.needs);
  }

  private gamble(v: StakeView) {
    const { risk } = this, g = greed(v);
    // The answer comes from the server a moment after the clock has run out.
    this.clock('risk', risk, Math.max(0, v.needs - v.held), v.needs);
    this.bar('greed', risk, g);
    const heat = String(Math.min(4, Math.floor(g * 5)));
    if (this.changed('heat', heat)) risk.dataset.heat = heat;
    if (this.changed('drawn', String(g >= 1))) risk.querySelector('strong')!.innerHTML = g >= 1 ? 'And it is…' : '<em>Let go</em> · Keep ×2';
  }

  reset() {
    this.endLeft = 0;
    for (const box of [this.queue, this.armed, this.offer, this.risk, this.end, this.badge]) this.show(box, false);
  }
}
