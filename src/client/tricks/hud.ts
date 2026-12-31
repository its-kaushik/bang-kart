import './hud.css';
import { ICONS } from '../combat/icons';
import { digits, pulse } from '../meme/panic';
import type { TrickNews } from './view';

export interface TrickHudNow {
  /** Steering is reversed. In seconds. */
  flip: { left: number; total: number } | null;
  aim: { left: number; total: number; legal: boolean } | null;
  /** The player's own kart on the screen, in pixels, while seen from above. */
  you: { x: number; y: number } | null;
  /** Bombs are coming down here. `turn` points the way out, clockwise from up on the screen, and `far` is how many metres that is. */
  threat: { left: number; turn: number; far: number } | null;
}

const el = (className: string, html = '') => Object.assign(document.createElement('div'), { className, innerHTML: html });
const ARROW = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 4 54 34H40v22H20V34H6Z" fill="#ffd21c" stroke="#14172e" stroke-width="5" stroke-linejoin="round"/></svg>';
/** Two arrows that cross over. */
const SWAP = '<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M8 15h8c9 0 7 18 16 18h7M8 33h8c9 0 7-18 16-18h7" stroke="#14172e" stroke-width="11"/><path d="m35 7 8 8-8 8M35 25l8 8-8 8" stroke="#14172e" stroke-width="11"/><path d="M8 33h8c9 0 7-18 16-18h7M35 7l8 8-8 8" stroke="#ff6fbb" stroke-width="5"/><path d="M8 15h8c9 0 7 18 16 18h7M35 25l8 8-8 8" stroke="#45e0ff" stroke-width="5"/></g></svg>';
/** Length of the ring round the clock, for a radius of 21. */
const ROUND = 2 * Math.PI * 21;

/** Reversed steering, aiming from above, and bombs overhead. Touches the page only when something has changed. */
export class TrickHud {
  readonly root = el('tricks');
  private flip = el('flip card', `<div class="pic">${SWAP}</div><div><strong>Steering reversed</strong><span><kbd>A</kbd> goes right <kbd>D</kbd> goes left</span></div><b></b><i></i>`);
  private aim = el('aiming card', `<div class="clock"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><circle class="left" cx="24" cy="24" r="21" stroke-dasharray="${ROUND.toFixed(2)}"/></svg><b></b></div>
    <div class="how"><strong></strong><span><em>Mouse</em> or <kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> aim</span><span><kbd>Esc</kbd> cancel and keep it</span></div>`);
  private you = el('you', '<b>You</b>');
  private danger = el('danger', `<div class="card"><div class="pic">${ICONS.airstrike}</div><strong>Airstrike!</strong><b></b></div><div class="way">${ARROW}<span></span></div>`);
  private note = el('said');
  private noteLeft = 0;
  private seen = new Map<string, string>();
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor() {
    this.flip.hidden = this.aim.hidden = this.you.hidden = this.danger.hidden = true;
    this.note.setAttribute('role', 'status');
    this.danger.setAttribute('role', 'alert');
    this.root.append(this.you, this.danger, this.flip, this.aim, this.note);
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }
  private show(box: HTMLElement, on: boolean) { if (box.hidden === on) box.hidden = !on; }
  private text(key: string, box: HTMLElement, value: string) { if (this.changed(key, value)) box.textContent = value; }

  say(text: string, good = true) {
    this.note.textContent = text;
    this.note.className = `said ${good ? 'good' : 'bad'}`;
    void this.note.offsetWidth;
    this.note.classList.add('on');
    this.noteLeft = 1.3;
  }

  /** `name` finds what a kart is called. */
  play(e: TrickNews, me: number, name: (id: number) => string, mine: (id: number) => boolean) {
    if (e.kind === 'daze' && e.by === me && e.target !== me) this.say(`${name(e.target)} is confused!`);
    else if (e.kind === 'fizzle' && e.refused && mine(e.id)) this.say('Blocked!', false);
    else if (e.kind === 'pop' && e.fighter === me) this.say('Fake crate!', false);
    else if (e.kind === 'call' && e.caller === me) this.say('Strike called!');
  }

  update({ flip, aim, you, threat }: TrickHudNow, dt: number) {
    this.show(this.flip, !!flip);
    if (flip) {
      this.text('flip', this.flip.querySelector('b')!, digits(flip.left));
      const share = (flip.left / flip.total).toFixed(3);
      if (this.changed('flip bar', share)) this.flip.querySelector('i')!.style.transform = `scaleX(${share})`;
      // The last second warns that the wheel is about to swap back.
      if (this.changed('flip end', String(flip.left < 1))) this.flip.classList.toggle('ending', flip.left < 1);
    }

    this.show(this.aim, !!aim);
    // Panels round the edge would hide the map.
    if (this.changed('open', String(!!aim))) document.body.classList.toggle('from-above', !!aim);
    if (aim) {
      this.text('aim', this.aim.querySelector('.clock b')!, String(Math.ceil(aim.left - 1e-6)));
      const gone = (ROUND * (1 - aim.left / aim.total)).toFixed(1);
      if (this.changed('aim ring', gone)) this.aim.querySelector<SVGCircleElement>('.left')!.style.strokeDashoffset = gone;
      if (this.changed('late', String(aim.left < 1.5))) this.aim.classList.toggle('late', aim.left < 1.5);
      if (this.changed('legal', String(aim.legal))) {
        this.aim.classList.toggle('bad', !aim.legal);
        this.aim.querySelector('strong')!.innerHTML = aim.legal ? 'Let go of <kbd>Space</kbd> to strike' : 'Out of bounds';
      }
    }

    this.show(this.you, !!you);
    if (you) {
      const at = `translate(${you.x.toFixed(1)}px, ${you.y.toFixed(1)}px)`;
      if (this.changed('you', at)) this.you.style.transform = at;
      if (this.changed('you hurt', String(!!threat))) this.you.classList.toggle('hurt', !!threat);
    }

    this.show(this.danger, !!threat);
    if (threat) {
      this.text('danger', this.danger.querySelector('b')!, digits(threat.left));
      this.text('far', this.danger.querySelector('.way span')!, threat.far < .5 ? 'Keep going!' : `${Math.ceil(threat.far)} m`);
      const turn = threat.turn.toFixed(2);
      if (this.changed('way', turn)) this.danger.querySelector<SVGElement>('.way svg')!.style.transform = `rotate(${turn}rad)`;
      const light = pulse(threat.left, this.calm.matches).toFixed(1);
      if (this.changed('light', light)) this.danger.style.setProperty('--light', light);
    }
    this.noteLeft -= dt;
    if (this.noteLeft <= 0) this.note.classList.remove('on');
  }

  reset() {
    this.noteLeft = 0;
    this.update({ flip: null, aim: null, you: null, threat: null }, 0);
  }
}
