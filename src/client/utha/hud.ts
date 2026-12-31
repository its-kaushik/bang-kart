import './hud.css';
import { digits } from '../meme/panic';
import { ringOf, roleOf, stageOf, type LiftView, type Spot, type UthaNews, type UthaScene, type UthaView } from './view';

const el = (className: string, html = '') => Object.assign(document.createElement('div'), { className, innerHTML: html });
/** Length of the ring round the clock, for a radius of 21. */
const ROUND = 2 * Math.PI * 21;
const CLOCK = `<div class="clock"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="left" cx="24" cy="24" r="21" stroke-dasharray="${ROUND.toFixed(2)}"/></svg><b></b></div>`;
const WAY = '<svg class="way" viewBox="-24 -24 48 48" aria-hidden="true"><path d="M0-19 16 4H7v14H-7V4h-9Z"/></svg>';

/** What the caster is told: press now, get higher, or hold on. */
export type Ask = 'slam' | 'low' | 'locked' | 'diving';
export const askOf = (v: Pick<LiftView, 'slam' | 'mark'>): Ask => {
  const stage = stageOf(v);
  return stage === 'warn' ? 'locked' : stage === 'dive' ? 'diving' : v.mark?.aim === 'ready' ? 'slam' : 'low';
};
const ASKS: Record<Ask, readonly [string, string]> = {
  slam: ['<kbd>Space</kbd> · Slam', 'Steer the mark onto a rival'], low: ['Need clearance', 'Get higher to slam'],
  locked: ['Locked on', 'Survive until you land'], diving: ['Going down!', 'Hold on'],
};

/** The caster's prompt, what everybody they lifted has to do, and the way out of a slam. Touches the page only when something has changed. */
export class UthaHud {
  readonly root = el('utha');
  private cast = el('cast card', `${CLOCK}<div class="main"><strong></strong><small></small></div>`);
  private ride = el('ride card', `${CLOCK}<div class="main"><strong>KO the caster to drop</strong><small></small></div>${WAY}`);
  private flee = el('flee card', `${WAY}<div class="main"><strong></strong><small></small></div>`);
  private end = el('end card', '<b></b><small></small>');
  private endLeft = 0;
  private seen = new Map<string, string>();

  constructor() {
    for (const box of [this.cast, this.ride, this.flee, this.end]) box.hidden = true;
    this.flee.setAttribute('role', 'alert');
    this.end.setAttribute('role', 'status');
    this.root.append(this.end, this.flee, this.cast, this.ride);
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }
  private show(box: HTMLElement, on: boolean) { if (box.hidden === on) box.hidden = !on; }
  private text(key: string, box: HTMLElement, part: string, html: string) { if (this.changed(key, html)) box.querySelector(part)!.innerHTML = html; }
  private name(key: string, box: HTMLElement, text: string) { if (this.changed(key, text)) box.querySelector('small')!.textContent = text; }
  private replay(box: HTMLElement, name: string) { box.classList.remove(name); void box.offsetWidth; box.classList.add(name); }
  private clock(key: string, box: HTMLElement, left: number, total: number) {
    const gone = (ROUND * (1 - Math.min(1, left / total))).toFixed(1);
    // A slam can outlive the lift. There is nothing left to count then.
    this.text(key, box, '.clock b', left > 0 ? digits(left) : '!');
    if (this.changed(`${key} ring`, gone)) box.querySelector<SVGCircleElement>('.left')!.style.strokeDashoffset = gone;
    const late = String(left < 1);
    if (this.changed(`${key} late`, late)) box.classList.toggle('late', left < 1);
  }
  /** Turns the arrow from (x, z) of the player towards a place, or away from it. World yaw grows to the left, screen rotation to the right. */
  private way(key: string, box: HTMLElement, me: Spot, to: Spot, cameraYaw: number, away = false) {
    const [dx, dz] = away ? [me.x - to.x, me.z - to.z] : [to.x - me.x, to.z - me.z];
    const turn = (Math.hypot(dx, dz) < .3 ? 0 : cameraYaw - Math.atan2(dx, dz)).toFixed(2);
    if (this.changed(key, turn)) box.querySelector<SVGElement>('.way')!.style.transform = `rotate(${turn}rad)`;
  }

  play(e: UthaNews, me: number) {
    if (e.kind === 'cancel') {
      // Whoever was knocked out has a card of their own for that.
      if (e.riders.includes(me)) this.finish('good', e.why === 'ko' ? 'Caster down!' : 'Caster gone!', 'Gravity is back');
    } else if (e.fighter !== me) return;
    else if (e.kind === 'abort') this.finish('bad', 'Slam lost', 'You came down too soon');
    else if (e.kind === 'refuse') this.replay(this.cast, 'no');
    else if (e.kind === 'lock') this.replay(this.cast, 'pop');
  }
  private finish(look: 'good' | 'bad', title: string, small: string) {
    this.end.className = `end card ${look}`;
    this.end.querySelector('b')!.textContent = title;
    this.end.querySelector('small')!.textContent = small;
    this.end.hidden = false;
    this.replay(this.end, 'pop');
    this.endLeft = 1.3;
  }

  update(now: UthaView, scene: UthaScene, cameraYaw: number, dt: number, name: (id: number) => string) {
    const me = scene.kart(scene.me);
    let own: LiftView | null = null, ride: LiftView | null = null, flee: LiftView | null = null;
    if (me) for (const v of now.lifts) {
      const role = roleOf(v, scene.me);
      if (role === 'caster') own = v;
      else {
        if (role === 'rider' && v.left > 0) ride = v;
        // Anybody in the way has to know, lifted or not.
        if (v.slam && ringOf(v.slam, me)) flee = v;
      }
    }
    this.show(this.cast, !!own);
    if (own) {
      const ask = askOf(own), [big, small] = ASKS[ask];
      this.clock('cast', this.cast, Math.max(0, own.left), own.total);
      this.text('ask', this.cast, 'strong', big);
      this.text('ask small', this.cast, 'small', small);
      if (this.cast.dataset.ask !== ask) this.cast.dataset.ask = ask;
    }
    // One thing at a time: with a slam on its way, getting clear comes first.
    this.show(this.ride, !!ride && !flee);
    if (ride && !flee && me) {
      this.clock('ride', this.ride, ride.left, ride.total);
      this.name('who', this.ride, `${name(ride.fighter)} has the crown`);
      const k = scene.kart(ride.fighter);
      if (k) this.way('to', this.ride, me, k, cameraYaw);
    }
    this.show(this.flee, !!flee);
    if (flee?.slam && me) {
      const near = ringOf(flee.slam, me) === 'near';
      this.text('flee', this.flee, 'strong', near ? 'Slam! Get out' : 'Slam! Keep clear');
      this.name('flee who', this.flee, `Or KO ${name(flee.fighter)} first`);
      if (this.changed('near', String(near))) this.flee.classList.toggle('near', near);
      this.way('from', this.flee, me, flee.slam, cameraYaw, true);
    }
    this.endLeft -= dt;
    if (this.endLeft <= 0) this.show(this.end, false);
  }

  reset() {
    this.endLeft = 0;
    for (const box of [this.cast, this.ride, this.flee, this.end]) this.show(box, false);
  }
}
