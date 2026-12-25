import './stunts.css';
import { amountOf } from '../boost/rewards';
import type { FlightNews, NoFuel, Trick } from './news';
import type { Flip } from './view';

const NAME: Record<Flip, string> = { front: 'Front flip', back: 'Backflip', left: 'Barrel roll', right: 'Barrel roll' };
const PAID: Record<Trick, string> = { front: 'FRONT FLIP!', back: 'BACKFLIP!', roll: 'BARREL ROLL!', double: 'DOUBLE ROTATION!' };
/** What the card says in place of fuel. The trick itself is celebrated all the same. */
const NONE: Record<NoFuel, string> = { full: 'Tank full', repeat: 'Repeated trick', limit: 'Stunt reward limit reached' };
/** Seconds a confirmed notice stays, how soon the next one may take its place, and how long an attempt lasts. */
const STAY = 1.35, NEXT = .6, TRY = .9;
/** Confirmed notices waiting behind the one on screen. Older ones give way. */
const MOST = 2;

/** `fuel` is the words about it. Empty is an attempt that nobody has judged. */
export interface Notice { look: 'try' | 'paid' | 'dodge' | 'ko'; title: string; extra: string; fuel: string }

/** Dodges and knockouts have no limit, so there only a full tank pays nothing. */
const paid = (share: number, none: NoFuel | null = share > 0 ? null : 'full') => (none ? NONE[none] : `${amountOf(share)} fuel`);

export const tryNotice = (trick: Flip, times: number): Notice => ({ look: 'try', title: NAME[trick] + (times > 1 ? ` ×${times}` : ''), extra: '', fuel: '' });

export function noticeFor(n: FlightNews): Notice {
  if (n.kind === 'dodge') return { look: 'dodge', title: 'DODGED!', extra: '', fuel: paid(n.fuel) };
  if (n.kind === 'airKo') return { look: 'ko', title: 'AIRBORNE KO!', extra: '', fuel: paid(n.fuel) };
  return { look: 'paid', title: PAID[n.trick], extra: n.clean ? 'PERFECT LANDING!' : '', fuel: paid(n.fuel, n.none) };
}

/**
 * One line high in the picture, over the sky, for what you did in the air. An attempt is plain outlined words. Only what
 * the rules paid for gets the yellow card, with the fuel on it. There is never more than one, so nothing stacks up.
 */
export class Stunts {
  readonly root = document.createElement('div');
  private title: HTMLElement;
  private extra: HTMLElement;
  private fuel: HTMLElement;
  private waiting: Notice[] = [];
  private now: Notice | null = null;
  private left = 0;
  private age = 0;

  constructor() {
    this.root.className = 'stunt';
    this.root.setAttribute('role', 'status');
    this.root.innerHTML = '<b></b><em></em><span></span>';
    this.title = this.root.querySelector('b')!;
    this.extra = this.root.querySelector('em')!;
    this.fuel = this.root.querySelector('span')!;
  }

  /** You turned right over. It never covers something confirmed. */
  tried(trick: Flip, times: number) {
    if (!this.now || this.now.look === 'try') this.show(tryNotice(trick, times));
  }

  /** The rules paid for it. */
  confirmed(news: FlightNews) {
    this.waiting.push(noticeFor(news));
    if (this.waiting.length > MOST) this.waiting.shift();
  }

  update(dt: number) {
    this.left -= dt;
    this.age += dt;
    const free = !this.now || this.now.look === 'try' || this.age >= NEXT;
    if (this.waiting.length && free) this.show(this.waiting.shift()!);
    else if (this.now && this.left <= 0) {
      this.now = null;
      this.root.classList.remove('on');
    }
  }

  private show(n: Notice) {
    this.now = n;
    this.left = n.look === 'try' ? TRY : STAY;
    this.age = 0;
    this.title.textContent = n.title;
    this.extra.textContent = n.extra;
    this.fuel.textContent = n.fuel;
    this.root.className = `stunt ${n.look}`;
    void this.root.offsetWidth;
    this.root.classList.add('on');
  }

  reset() {
    this.now = null;
    this.waiting.length = 0;
    this.left = 0;
    this.root.className = 'stunt';
  }
}
