import './hud.css';
import { Vector3, type PerspectiveCamera } from 'three';
import { digits } from '../meme/panic';
import { CLOCK } from '../stealth/hud';
import type { DecoyNews, DecoyView, Hoaxes, Refusal } from './view';

const el = (className: string, html = '') => Object.assign(document.createElement('div'), { className, innerHTML: html });
const ROUND = 2 * Math.PI * 21;
const WHY: Record<Refusal, string> = {
  gone: 'That double is gone', tethered: 'Not while you are on a cable', diving: 'Not in a dive', sealed: 'Something solid is in between', occupied: 'Someone is in the way', blocked: 'No room there',
};
/** Pixels kept free at the edges of the screen for an arrow, clear of the cards above and the controls below. */
const EDGE = { side: 58, top: 128, bottom: 150 } as const;

interface Marker { root: HTMLElement; arrow: HTMLElement; key: number }
const p = new Vector3();

/** Where on screen something is, or where on its edge an arrow has to stand and which way it points. */
export function pinned(x: number, y: number, z: number, camera: PerspectiveCamera, width: number, height: number) {
  p.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const behind = p.z > -.2, { x: vx, y: vy } = p;
  p.applyMatrix4(camera.projectionMatrix);
  let sx = (p.x + 1) / 2 * width, sy = (1 - p.y) / 2 * height;
  const lo = { x: EDGE.side, y: Math.min(EDGE.top, height * .25) }, hi = { x: width - EDGE.side, y: height - Math.min(EDGE.bottom, height * .25) };
  if (!behind && sx >= lo.x && sx <= hi.x && sy >= lo.y * .4 && sy <= hi.y) return { x: sx, y: sy, off: false, turn: 0 };
  // Behind the camera what is projected is mirrored, so it goes by direction. Straight behind points down.
  const cx = width / 2, cy = height / 2;
  let dx = behind ? vx : sx - cx, dy = behind ? Math.abs(vy) + Math.abs(p.z) * .02 + .001 : sy - cy;
  if (Math.abs(dx) + Math.abs(dy) < 1e-4) dy = 1;
  const k = Math.min(dx > 0 ? (hi.x - cx) / dx : dx < 0 ? (lo.x - cx) / dx : Infinity, dy > 0 ? (hi.y - cy) / dy : dy < 0 ? (lo.y - cy) / dy : Infinity);
  sx = cx + dx * k; sy = cy + dy * k;
  return { x: sx, y: sy, off: true, turn: Math.atan2(dy, dx) };
}

/**
 * For the driver: a clock, which double a press would take, and marks on all of theirs. For whoever knocks out a
 * double: the badge of a knockout, and half a second later what it was worth. Nobody else gets a word of either.
 */
export class DecoyHud {
  readonly root = el('decoys');
  /** Marks over the doubles, and the mock badge. Not in the stack of cards. */
  readonly over = el('decoys-over');
  private own = el('own card', `${CLOCK}<div class="main"><strong></strong><small></small></div>`);
  private end = el('end card', '<b></b><small></small>');
  /** Looks exactly like the card of a real knockout, and stands just below where that would be. */
  private mock = el('mock card');
  private scam = el('scam', '<b>SCAM HO GAYA <i>🤡</i></b><small></small>');
  private marks: Marker[];
  private endLeft = 0;
  private scamLeft = 0;
  private refusedLeft = 0;
  private refusal: Refusal = 'blocked';
  private seen = new Map<string, string>();

  constructor() {
    this.own.hidden = this.end.hidden = this.mock.hidden = this.scam.hidden = true;
    this.end.setAttribute('role', 'status');
    this.scam.setAttribute('role', 'status');
    this.root.append(this.end, this.own);
    this.marks = [1, 2, 3].map((n) => {
      const root = el('mark', `<i></i><i></i><i></i><i></i><b>${n}</b><span class="arrow"><svg viewBox="0 0 24 24"><path d="M3 4 21 12 3 20l4-8Z"/></svg></span>`);
      root.hidden = true;
      return { root, arrow: root.querySelector<HTMLElement>('.arrow')!, key: 0 };
    });
    this.over.append(...this.marks.map((m) => m.root), this.mock, this.scam);
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }
  private show(box: HTMLElement, on: boolean) { if (box.hidden === on) box.hidden = !on; }
  private text(key: string, box: HTMLElement, part: string, html: string) { if (this.changed(key, html)) box.querySelector(part)!.innerHTML = html; }
  private replay(box: HTMLElement, name: string) { box.classList.remove(name); void box.offsetWidth; box.classList.add(name); }

  play(e: DecoyNews, me: number, name: (id: number) => string) {
    if (e.kind === 'mock' && e.by === me) {
      this.mock.textContent = `You knocked out ${name(e.fighter)}`;
      this.show(this.mock, true);
      this.replay(this.mock, 'on');
      return;
    }
    if (e.fighter !== me) return;
    if (e.kind === 'swap') { this.refusedLeft = 0; this.finish('Swapped!', 'Only you know'); }
    else if (e.kind === 'refused') { this.refusal = e.why; this.refusedLeft = 1.1; this.replay(this.own, 'no'); }
    else if (e.kind === 'pop') this.finish('One down', 'They fell for it');
    else if (e.kind === 'end') this.finish('Show’s over', 'Your doubles are gone');
  }
  private finish(title: string, small: string) {
    this.end.querySelector('b')!.textContent = title;
    this.end.querySelector('small')!.textContent = small;
    this.show(this.end, true);
    this.replay(this.end, 'pop');
    this.endLeft = 1.1;
  }

  /** The badge comes off, and what is under it is worth nothing. */
  scammed(name: string) {
    this.show(this.mock, false);
    this.scam.querySelector('small')!.textContent = `That was a double of ${name}`;
    this.show(this.scam, true);
    this.replay(this.scam, 'on');
    this.scamLeft = 1.5;
  }

  update(now: DecoyView, me: number, dt: number, hoaxes: Hoaxes, camera: PerspectiveCamera, place: (key: number) => { x: number; y: number; z: number } | null, width: number, height: number) {
    const own = now.troupes.find((t) => t.fighter === me), pick = now.pick;
    this.refusedLeft -= dt;
    this.show(this.own, !!own);
    if (own) {
      this.text('clock', this.own, '.clock b', digits(own.left));
      const gone = (ROUND * (1 - Math.min(1, own.left / own.total))).toFixed(1);
      if (this.changed('ring', gone)) this.own.querySelector<SVGCircleElement>('.left')!.style.strokeDashoffset = gone;
      if (this.changed('late', String(own.left < 1.5))) this.own.classList.toggle('late', own.left < 1.5);
      const n = pick ? own.doubles.findIndex((d) => d.key === pick.key) + 1 : 0, no = this.refusedLeft > 0 ? this.refusal : pick?.why ?? null;
      const ask = own.swapped ? 'spent' : no ? 'no' : n ? 'yes' : 'none';
      this.text('ask', this.own, 'strong', ask === 'spent' ? 'Blend in' : n ? (no ? `No. ${this.number(own.doubles, pick!.key)} blocked` : `<kbd>Space</kbd> · Be no. ${this.number(own.doubles, pick!.key)}`) : 'Doubles out');
      this.text('small', this.own, 'small', ask === 'spent' ? 'The swap is used' : no ? WHY[no] : n ? 'One swap. Turn to choose another' : 'Turn towards one to swap');
      if (this.own.dataset.ask !== ask) this.own.dataset.ask = ask;
    }
    this.marks.forEach((m, i) => {
      // By body, so that a double keeps its number for as long as it lives.
      const d = own?.doubles.find((o) => this.number(own.doubles, o.key) === i + 1), k = d && place(d.key);
      this.show(m.root, !!k);
      if (!d || !k) return;
      const at = pinned(k.x, k.y + 1, k.z, camera, width, height), picked = !own!.swapped && pick?.key === d.key, look = `mark${picked ? pick!.why ? ' picked no' : ' picked' : ''}${at.off ? ' off' : ''}`;
      if (this.changed(`mark${i}`, look)) m.root.className = look;
      m.root.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
      if (at.off) m.arrow.style.transform = `rotate(${at.turn.toFixed(3)}rad)`;
      else m.root.style.setProperty('--wide', `${Math.min(150, Math.max(34, 1900 * (height / 720) / Math.max(8, camera.position.distanceTo(p.set(k.x, k.y, k.z))) / 2)).toFixed(0)}px`);
    });
    this.endLeft -= dt;
    if (this.endLeft <= 0) this.show(this.end, false);
    if (!hoaxes.now.length) this.show(this.mock, false);
    this.scamLeft -= dt;
    if (this.scamLeft <= 0) this.show(this.scam, false);
  }
  private numbers = new Map<number, number>();
  /** 1 to 3, given out as they come and kept. */
  private number(doubles: readonly { key: number }[], key: number) {
    for (const k of this.numbers.keys()) if (!doubles.some((d) => d.key === k)) this.numbers.delete(k);
    let n = this.numbers.get(key);
    if (n === undefined) { n = [1, 2, 3].find((i) => ![...this.numbers.values()].includes(i)) ?? 3; this.numbers.set(key, n); }
    return n;
  }

  reset() {
    this.endLeft = this.scamLeft = this.refusedLeft = 0;
    this.numbers.clear();
    for (const box of [this.own, this.end, this.mock, this.scam, ...this.marks.map((m) => m.root)]) this.show(box, false);
  }
}
