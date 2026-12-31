import './hud.css';
import { clamp } from '../../shared/math';
import { ICONS } from '../combat/icons';
import { digits, stageOf, pulse, swell } from './panic';
import { catchable, GOLD, type ChappalView, type HeldChappal, type MemeNews } from './view';

export type Tone = 'good' | 'bad' | 'gold' | 'bomb';
export interface MemeHudNow {
  /** The player's own chappal, while it flies. */
  chappal: ChappalView | null;
  /** Where it is on screen, from -1 to 1 across and up, or behind the camera. */
  at: { x: number; y: number; behind: boolean } | null;
  /** Seconds left on a bomb the player carries. */
  bomb: number | null;
}

/** Where the arrow for something out of view goes, as shares of half the screen, and which way it points, clockwise from up. Null while it is in view. */
export function arrowFor(at: MemeHudNow['at']) {
  if (!at || (!at.behind && Math.abs(at.x) < .94 && Math.abs(at.y) < .94)) return null;
  // Behind the camera everything is mirrored.
  let { x, y } = at.behind ? { x: -at.x, y: -at.y } : at;
  if (at.behind) y = Math.min(y, -Math.abs(x) * .4 - .1);
  const long = Math.hypot(x, y) || 1;
  [x, y] = [x / long, y / long];
  return { x: x * .8, y: y * .62, turn: Math.atan2(x, y) };
}

const el = (className: string, html = '') => Object.assign(document.createElement('div'), { className, innerHTML: html });
const ARROW = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 4 54 34H40v22H20V34H6Z" fill="#ff5a7a" stroke="#14172e" stroke-width="5" stroke-linejoin="round"/></svg>';

/** Catch count, catch prompt, bomb warnings and short notices. Touches the page only when something has changed. */
export class MemeHud {
  readonly root = el('meme');
  /** Goes into the weapon card, in place of the ammunition. */
  readonly pips = el('pips', '<i></i><i></i><i></i><i></i><i></i><span></span>');
  private catchBox = el('catch', '<kbd>Space</kbd><b>Catch</b>');
  private arrow = el('return', `${ARROW}<div>${ICONS.chappal}</div>`);
  private bomb = el('timer card', `<div class="pic">${ICONS.parcel}</div><b></b><span>Ram someone!</span>`);
  private note = el('note');
  private noteLeft = 0;
  private seen = new Map<string, string>();
  private wasCarrying = false;
  private fumbled = -1;

  constructor() {
    this.pips.hidden = this.catchBox.hidden = this.arrow.hidden = this.bomb.hidden = true;
    this.note.setAttribute('role', 'status');
    this.root.append(this.arrow, this.catchBox, this.bomb, this.note);
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }
  private show(box: HTMLElement, on: boolean) { if (box.hidden === on) box.hidden = !on; }

  /** The chappal in the player's slot, or null. */
  held(h: HeldChappal | null) {
    if (!this.changed('held', h ? `${h.level} ${h.away}` : '')) return;
    this.pips.hidden = !h;
    if (!h) return;
    this.pips.querySelectorAll('i').forEach((i, n) => i.classList.toggle('on', n < h.level));
    this.pips.classList.toggle('gold', h.level >= GOLD);
    this.pips.querySelector('span')!.textContent = h.away ? 'In the air' : h.level >= GOLD ? 'Golden throw!' : `${h.level} of ${GOLD} catches`;
  }

  /** A short notice over the kart. A new one replaces the last. `sub` is a second, smaller line. */
  say(text: string, tone: Tone, sub = '') {
    this.note.replaceChildren(Object.assign(document.createElement('b'), { textContent: text }), ...(sub ? [Object.assign(document.createElement('span'), { textContent: sub })] : []));
    this.note.className = `note ${tone}`;
    void this.note.offsetWidth;
    this.note.classList.add('on');
    this.noteLeft = tone === 'bomb' || tone === 'gold' ? 1.7 : 1.1;
  }

  /** `name` finds what a kart is called. */
  play(e: MemeNews, me: number, name: (id: number) => string) {
    if (e.kind === 'catch' && e.fighter === me) {
      if (e.level >= GOLD) this.say('Golden Chappal', 'gold', 'One throw. Goes through everyone.');
      else this.say('Caught!', 'good');
    } else if (e.kind === 'miss' && e.fighter === me) this.say('Missed the catch!', 'bad');
    else if (e.kind === 'lost' && e.fighter === me && !e.spent) this.say('Chappal lost', 'bad');
    else if (e.kind === 'pass' && e.from === me) this.say(`Passed to ${name(e.to)}!`, 'good');
    else if (e.kind === 'stick' && e.by === me && e.target !== me) this.say(`Stuck to ${name(e.target)}!`, 'good');
  }

  update(now: MemeHudNow, dt: number) {
    const { chappal: c } = now, ready = !!c && catchable(c);
    this.show(this.catchBox, ready);
    // They share a spot, and the next catch matters more than the last.
    if (ready && /good|bad/.test(this.note.className)) this.noteLeft = 0;
    if (ready) this.catchBox.classList.toggle('open', c.open);
    if (c?.fumbled && this.fumbled !== c.id) { this.fumbled = c.id; this.say('Too early!', 'bad', 'Brace yourself!'); }

    const arrow = c && c.leg === 'back' ? arrowFor(now.at) : null;
    this.show(this.arrow, !!arrow);
    if (arrow) {
      this.arrow.style.transform = `translate(calc(${(arrow.x * 50).toFixed(1)}vw - 50%), calc(${(-arrow.y * 50).toFixed(1)}vh - 50%))`;
      (this.arrow.firstElementChild as SVGElement).style.transform = `rotate(${arrow.turn.toFixed(2)}rad)`;
    }

    // From the state and not from the news, so it is right for a late join, a reconnection or a correction.
    const { bomb } = now, carrying = bomb !== null;
    if (carrying && !this.wasCarrying) this.say('You\'ve got the bomb!', 'bomb', 'Ram someone!');
    // Whatever was said about the bomb is over with it.
    if (!carrying && this.wasCarrying && this.note.classList.contains('bomb')) this.noteLeft = 0;
    this.wasCarrying = carrying;
    this.show(this.bomb, carrying);
    if (carrying) {
      const text = digits(bomb), stage = stageOf(bomb);
      if (this.changed('digits', text)) this.bomb.querySelector('b')!.textContent = text;
      if (this.changed('stage', String(stage))) this.bomb.dataset.stage = String(stage);
      const glow = `${(1 + .1 * (swell(bomb) - 1)).toFixed(2)} ${stage < 2 ? 0 : clamp(pulse(bomb, matchMedia('(prefers-reduced-motion: reduce)').matches), 0, 1).toFixed(1)}`;
      if (this.changed('glow', glow)) {
        const [size, light] = glow.split(' ');
        this.bomb.style.setProperty('--size', size);
        this.bomb.style.setProperty('--light', light);
      }
    }
    this.noteLeft -= dt;
    if (this.noteLeft <= 0) this.note.classList.remove('on');
  }

  reset() {
    this.noteLeft = 0;
    this.note.classList.remove('on');
    this.catchBox.hidden = this.arrow.hidden = this.bomb.hidden = true;
    this.wasCarrying = false;
    this.fumbled = -1;
  }
}
