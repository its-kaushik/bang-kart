import './hud.css';
import { digits } from '../meme/panic';
import { LAST, type BrawlNews } from './view';

export interface BrawlHudNow {
  /** The player holds the cable. `power` is that of a fling now, from 0 to 1. */
  fling: { left: number; total: number; power: number; /** Radians clockwise from the nose. */ bearing: number; /** A wall is in the way. */ blocked: boolean; who: string } | null;
  /** The player hangs on it. */
  towed: { left: number; total: number; by: string } | null;
  /** The player banks damage. */
  bank: { left: number; total: number; /** 0 to 1. */ charge: number; held: number | null; needs: number } | null;
}
const el = (className: string, html = '') => Object.assign(document.createElement('div'), { className, innerHTML: html });
/** Length of the ring round each clock, for a radius of 21. */
const ROUND = 2 * Math.PI * 21;
const CLOCK = `<div class="clock"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="left" cx="24" cy="24" r="21" stroke-dasharray="${ROUND.toFixed(2)}"/></svg><b></b></div>`;
/** What the bank asks for. */
export type Ask = 'choose' | 'wait' | 'aim' | 'last';
export const askOf = ({ left, held, needs }: NonNullable<BrawlHudNow['bank']>): Ask => (left <= LAST ? 'last' : held === null ? 'choose' : held < needs ? 'wait' : 'aim');
const ASKS: Record<Ask, string> = {
  choose: '<em>Tap</em> · Burst <i></i> <em>Hold</em> · Aim', wait: 'Keep holding to aim', aim: '<em>Release</em> · Fire', last: 'Bursting!',
};

/** The cable from both ends, and the bank of damage. Touches the page only when something has changed. */
export class BrawlHud {
  readonly root = el('brawl');
  private cards = el('cards');
  private fling = el('fling card', `${CLOCK}<div><strong><kbd>Space</kbd> · Fling</strong><span class="who"></span><div class="bar"><i></i></div></div><svg class="way" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4 41 24H31v19H17V24H7Z"/></svg>`);
  private towed = el('towed card', `${CLOCK}<div><strong>Towed · You can still fire</strong><span class="who"></span></div>`);
  private bank = el('bank card', `${CLOCK}<div><strong></strong><div class="bar"><i></i><u></u></div></div><div class="sum"><b></b><small>banked</small></div>`);
  private note = el('said');
  private noteLeft = 0;
  private seen = new Map<string, string>();

  constructor() {
    this.fling.hidden = this.towed.hidden = this.bank.hidden = true;
    this.note.setAttribute('role', 'status');
    this.towed.setAttribute('role', 'alert');
    this.cards.append(this.towed, this.fling, this.bank, this.note);
    this.root.append(this.cards);
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }
  private show(box: HTMLElement, on: boolean) { if (box.hidden === on) box.hidden = !on; }
  private clock(key: string, box: HTMLElement, left: number, total: number) {
    const text = digits(left), gone = (ROUND * (1 - left / total)).toFixed(1);
    if (this.changed(key, text)) box.querySelector('.clock b')!.textContent = text;
    if (this.changed(`${key} ring`, gone)) box.querySelector<SVGCircleElement>('.left')!.style.strokeDashoffset = gone;
  }
  private bar(key: string, box: HTMLElement, share: number) {
    const s = Math.min(1, Math.max(0, share)).toFixed(3);
    if (this.changed(key, s)) box.querySelector<HTMLElement>('.bar i')!.style.transform = `scaleX(${s})`;
  }
  private who(key: string, box: HTMLElement, text: string) { if (this.changed(key, text)) box.querySelector('.who')!.textContent = text; }

  say(text: string, good = true) {
    this.note.textContent = text;
    this.note.className = `said ${good ? 'good' : 'bad'}`;
    void this.note.offsetWidth;
    this.note.classList.add('on');
    this.noteLeft = 1.3;
  }

  /** `name` finds what a kart is called. */
  play(e: BrawlNews, me: number, name: (id: number) => string, mine: (id: number) => boolean) {
    switch (e.kind) {
      case 'latch': if (e.owner === me) this.say('Hooked!'); break;
      case 'miss': if (mine(e.id)) this.say(e.refused ? 'Blocked!' : 'Missed!', false); break;
      case 'snap': if (e.owner === me) this.say('Cable cut!', false); else if (e.target === me) this.say('You are free!'); break;
      case 'letgo': if (e.owner === me) this.say('Let go', false); else if (e.target === me) this.say('You are free!'); break;
      case 'fling': if (e.target === me) this.say(`${name(e.owner)} flung you!`, false); break;
      case 'crash':
        if (e.by === me) this.say(`${name(e.thrown)} into ${name(e.target)}!`);
        else if (e.target === me) this.say(`Hit by a flying ${name(e.thrown)}!`, false);
        break;
      case 'soak': if (e.fighter === me && e.charge >= 1) this.say('Full!'); break;
      case 'fizzle': if (e.fighter === me) this.say('Nothing banked', false); break;
    }
  }

  update({ fling, towed, bank }: BrawlHudNow, dt: number) {
    this.show(this.fling, !!fling);
    if (fling) {
      this.clock('fling', this.fling, fling.left, fling.total);
      this.bar('fling bar', this.fling, fling.power);
      this.who('fling who', this.fling, `You have ${fling.who}`);
      // It is off the screen for much of a swing, so the way it would go is here as well.
      const turn = `${Math.round(fling.bearing * 180 / Math.PI)}deg`;
      if (this.changed('way', turn)) this.fling.querySelector<SVGElement>('.way')!.style.rotate = turn;
      if (this.changed('walled', String(fling.blocked))) this.fling.classList.toggle('walled', fling.blocked);
      if (this.changed('fling hot', String(fling.power > .75))) this.fling.classList.toggle('hot', fling.power > .75);
    }
    this.show(this.towed, !!towed);
    if (towed) {
      this.clock('towed', this.towed, towed.left, towed.total);
      this.who('towed who', this.towed, `${towed.by} has you`);
    }
    this.show(this.bank, !!bank);
    if (bank) {
      this.clock('bank', this.bank, bank.left, bank.total);
      this.bar('bank bar', this.bank, bank.charge);
      const sum = String(Math.round(bank.charge * 100)), ask = askOf(bank);
      if (this.changed('bank sum', sum)) this.bank.querySelector('.sum b')!.textContent = sum;
      if (this.changed('bank full', String(bank.charge >= 1))) this.bank.classList.toggle('full', bank.charge >= 1);
      if (this.changed('ask', ask)) { this.bank.querySelector('strong')!.innerHTML = ASKS[ask]; this.bank.dataset.ask = ask; }
      // How far the press is on its way to the aim.
      const near = bank.held === null ? '0' : Math.min(1, bank.held / bank.needs).toFixed(2);
      if (this.changed('near', near)) this.bank.querySelector<HTMLElement>('.bar u')!.style.transform = `scaleX(${near})`;
    }
    this.noteLeft -= dt;
    if (this.noteLeft <= 0) this.note.classList.remove('on');
  }

  reset() {
    this.noteLeft = 0;
    this.update({ fling: null, towed: null, bank: null }, 0);
  }
}
