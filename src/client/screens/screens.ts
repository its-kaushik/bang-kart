import './screens.css';
import type { Failure } from '../net/connection';
import type { ResultRow, RoomView } from '../../shared/net/protocol';
import { NAME, ROOM } from '../../shared/net/config';
import { cleanCode, cleanName } from '../../shared/net/names';
import { findBody } from '../bodies';
import { DRIVERS } from '../drivers';
import { seatColour } from './colours';
import { back, copy, crown, h } from './dom';

export type Screen = 'home' | 'friends' | 'create' | 'join' | 'settings' | 'lobby' | 'results' | 'pause' | 'none';

const NAME_KEY = 'kart-arena.name';
const recall = () => { try { return cleanName(localStorage.getItem(NAME_KEY)) ?? ''; } catch { return ''; } };
const remember = (name: string) => { try { localStorage.setItem(NAME_KEY, name); } catch { /* storage blocked: ask again next time */ } };

const WHY: Record<Failure, string> = {
  'bad-name': `Pick a name with ${NAME.min} to ${NAME.max} characters.`,
  'bad-code': `A room code has ${ROOM.codeLength} letters and numbers. Check it and try again.`,
  'not-found': 'No room has that code. Check it with your friend.',
  full: 'That room is full. It holds 8 players.',
  closed: 'That room has closed. Create a new one or ask for a new link.',
  expired: 'Your place in that room has expired. Join again with the code.',
  busy: 'The server has no free rooms right now. Try again in a few minutes.',
  'slow-down': 'Too many tries. Wait a few seconds, then try again.',
  unreachable: 'The game server is not answering. Check your connection and try again.',
  lost: 'The connection was lost for too long, so your place was given up.',
  kicked: 'The host removed you from the room.',
  replaced: 'You opened this game in another tab, so it continued there.',
};
export const explain = (f: Failure) => WHY[f];

export interface ScreenActions {
  create(name: string): Promise<Failure | null>;
  join(code: string, name: string): Promise<Failure | null>;
  practice(): void;
  garage(): void;
  leave(): void;
  start(): void;
  lobby(): void;
  kick(member: number): void;
  resume(): void;
}

const driverName = (id: string) => DRIVERS.find((d) => d.id === id)!.name;
const button = (label: string, onclick: () => void, look = '') => h('button', { type: 'button', class: look, onclick }, label);

/** Every menu outside practice. One panel is up at a time, over the live depot. */
export class Screens {
  current: Screen = 'none';
  /** Where the karts may be drawn: the page minus the open panel. */
  readonly labels = h('div', { class: 's-labels', 'aria-hidden': 'true' });
  private root = h('div', { id: 'screens' });
  private panel = h('section', { class: 's-panel' });
  private banner = h('p', { class: 's-banner', role: 'status', hidden: true });
  private toast = h('p', { class: 's-toast', role: 'status', hidden: true });
  private toastTimer = 0;
  private under: Screen = 'home';
  private invite = '';
  /** The code from an invite link, until it is used or dismissed. */
  code = '';

  constructor(private on: ScreenActions, private sound: HTMLElement) {
    this.root.append(this.labels, this.panel, this.banner, this.toast);
    document.body.append(this.root);
    this.panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const stops = [...this.panel.querySelectorAll<HTMLElement>('button, input')].filter((o) => !(o as HTMLButtonElement).disabled && o.offsetParent);
      const i = stops.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
    });
  }

  get name() {
    return recall();
  }

  /** Free space for the karts, in page pixels. */
  area() {
    const narrow = innerWidth < 860;
    const box = this.panel.getBoundingClientRect();
    if (!box.width) return { left: 0, top: 0, width: innerWidth, height: innerHeight };
    if (narrow) return { left: 12, top: 10, width: innerWidth - 24, height: Math.max(80, box.top - 20) };
    const pad = 40;
    return box.left > innerWidth / 2 - 60 ? { left: pad, top: innerHeight * 0.16, width: box.left - pad * 2, height: innerHeight * 0.7 }
      : { left: box.right + pad, top: innerHeight * 0.16, width: innerWidth - box.right - pad * 2, height: innerHeight * 0.7 };
  }

  private put(screen: Screen, look: string, title: string, ...body: (Node | string | null | false)[]) {
    this.current = screen;
    const label = h('h1', { id: 's-title' }, title);
    this.panel.className = `s-panel ${look}`;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-labelledby', 's-title');
    this.panel.replaceChildren(...[label, ...body].filter((c): c is Node | string => !!c));
    this.root.dataset.screen = screen;
    document.body.classList.toggle('in-screens', screen !== 'pause' && screen !== 'none');
  }

  hide() {
    this.current = 'none';
    this.root.dataset.screen = 'none';
    this.panel.replaceChildren();
    this.panel.className = 's-panel s-closed';
    this.labels.replaceChildren();
    document.body.classList.remove('in-screens');
    (document.activeElement as HTMLElement | null)?.blur();
  }

  private withBack(title: string, to: () => void) {
    return h('header', {}, h('button', { type: 'button', class: 's-back', 'aria-label': 'Back', onclick: to }, back()), h('h1', { id: 's-title' }, title));
  }

  // Before a room

  home(message = '') {
    this.under = 'home';
    this.put('home', 's-home', 'Kart Arena');
    this.panel.replaceChildren(
      h('header', { class: 's-logo' }, h('h1', { id: 's-title' }, 'Kart Arena'), h('span', {}, 'Depot 07')),
      ...(message ? [h('p', { class: 's-error', role: 'alert' }, message)] : []),
      button('Play with friends', () => this.friends('friends'), 's-main'),
      h('div', { class: 's-pair' }, button('Create room', () => this.friends('create')), button('Join room', () => this.friends('join'))),
      button('Practice', this.on.practice),
      h('div', { class: 's-pair' }, button('Garage', this.on.garage), button('Settings', () => this.settings())),
    );
    this.panel.querySelector<HTMLElement>('.s-main')!.focus({ preventScroll: true });
  }

  /** Name, then create, join, or a choice of both. */
  friends(mode: 'friends' | 'create' | 'join', message = '') {
    const error = h('p', { class: 's-error', role: 'alert', hidden: !message }, message);
    const name = h('input', { id: 's-name', type: 'text', maxlength: 24, autocomplete: 'off', spellcheck: 'false', placeholder: 'Your name', value: recall() });
    const code = h('input', { id: 's-code', type: 'text', maxlength: 12, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters', placeholder: 'K7X4PM', value: this.code });
    const fail = (why: string, at?: HTMLElement) => {
      error.textContent = why;
      error.hidden = false;
      at?.focus();
    };
    let busy = false;
    const go = async (act: (n: string) => Promise<Failure | null>, pressed: HTMLButtonElement) => {
      const n = cleanName(name.value);
      if (!n) return fail(WHY['bad-name'], name);
      if (busy) return;
      busy = true;
      remember(n);
      error.hidden = true;
      const text = pressed.textContent;
      pressed.textContent = 'Connecting…';
      const failed = await act(n);
      busy = false;
      pressed.textContent = text;
      if (!failed) return;
      // "Closed" and the like are about the link, so do not offer it again.
      if (failed === 'closed' || failed === 'not-found') this.code = '';
      if (this.current === mode) fail(explain(failed), failed === 'bad-name' ? name : failed === 'unreachable' ? undefined : code);
    };
    const create = h('button', { type: 'button', class: mode === 'create' ? 's-main' : 's-second' }, 'Create room');
    create.onclick = () => void go(this.on.create, create);
    const join = h('button', { type: 'button', class: 's-main' }, 'Join room');
    join.onclick = () => {
      const c = cleanCode(code.value);
      if (!c) return cleanName(name.value) ? fail(WHY['bad-code'], code) : fail(WHY['bad-name'], name);
      void go((n) => this.on.join(c, n), join);
    };
    name.onkeydown = (e) => { if (e.key === 'Enter') (mode === 'create' ? create : code.value || mode === 'join' ? join : create).click(); };
    code.onkeydown = (e) => { if (e.key === 'Enter') join.click(); };
    const title = { friends: 'Play with friends', create: 'Create room', join: this.code ? 'You are invited' : 'Join room' }[mode];
    this.put(mode, 's-form', title);
    this.panel.replaceChildren(
      this.withBack(title, () => {
        this.code = '';
        this.home();
      }),
      h('label', { for: 's-name' }, 'Your name'), name,
      ...(mode === 'create' ? [] : [h('label', { for: 's-code' }, 'Room code'), code, join]),
      ...(mode === 'friends' ? [h('p', { class: 's-or' }, 'or start your own')] : []),
      ...(mode === 'join' ? [] : [create]),
      error,
    );
    (!name.value ? name : mode === 'create' ? create : code.value ? join : code).focus({ preventScroll: true });
  }

  settings(from: Screen = this.current) {
    this.under = from;
    this.put('settings', 's-form', 'Settings');
    this.panel.replaceChildren(this.withBack('Settings', () => this.escape()), this.sound);
    this.panel.querySelector<HTMLElement>('.s-back')!.focus();
  }

  /** Escape, or a Back button. Returns false when there is nothing to go back to. */
  escape(): boolean {
    if (this.current === 'settings') {
      if (this.under === 'pause') this.pause();
      else this.home();
      return true;
    }
    if (this.current === 'friends' || this.current === 'create' || this.current === 'join') {
      this.code = '';
      this.home();
      return true;
    }
    return false;
  }

  // In a room

  lobby(room: RoomView, you: number, lan: string | null) {
    const host = room.host === you;
    const here = room.members.filter((m) => m.connected).length;
    this.invite = `${location.origin}/?room=${room.code}`;
    const focus = (document.activeElement as HTMLElement | null)?.dataset.key;
    const copier = (label: string, key: string, text: string) => {
      const b = h('button', { type: 'button', class: 's-second', 'data-key': key }, label);
      b.onclick = async () => {
        const done = await copy(text);
        b.textContent = done ? 'Copied!' : 'Copy it by hand';
        setTimeout(() => { b.textContent = label; }, 1600);
      };
      return b;
    };
    const waiting = here < ROOM.minPlayers;
    const start = h('button', { type: 'button', class: 's-main', 'data-key': 'start', disabled: waiting && !room.dev, onclick: this.on.start }, waiting && room.dev ? 'Test alone' : 'Start match');
    this.put('lobby', 's-lobby', 'Lobby');
    this.panel.replaceChildren(
      h('header', {}, h('h1', { id: 's-title' }, 'Lobby'), h('span', { class: 's-count' }, `${room.members.length} / ${room.max} players`)),
      h('div', { class: 's-codebox' }, h('span', {}, 'Room code'), h('b', { class: 's-code' }, room.code)),
      h('div', { class: 's-pair' }, copier('Copy code', 'code', room.code), copier('Copy invite link', 'link', this.invite)),
      h('p', { class: 's-link' }, this.invite),
      ...(lan ? [h('p', { class: 's-hint' }, 'That address only works on this computer. On the same Wi-Fi, share ', h('b', {}, `${lan}/?room=${room.code}`))] : []),
      h('ul', { class: 's-members' }, ...room.members.map((m) => h('li', { class: m.connected ? '' : 'away', 'data-member': m.id },
        h('i', { style: `background:${seatColour(m.slot)}` }),
        h('div', {}, h('b', {}, h('span', {}, m.name), m.id === room.host && h('em', { class: 's-crown', title: 'Host' }, crown(), h('span', { class: 's-hidden' }, 'Host')), m.id === you && h('small', {}, 'You')),
          h('span', {}, m.connected ? `${driverName(m.look.driver)} in ${findBody(m.look.body).name}` : 'Reconnecting…')),
        host && m.id !== you && h('button', { type: 'button', class: 's-kick', 'data-key': `kick${m.id}`, 'aria-label': `Remove ${m.name}`, onclick: () => this.on.kick(m.id) }, 'Remove'),
      ))),
      h('footer', {},
        host ? start : h('p', { class: 's-wait' }, `Waiting for ${room.members.find((m) => m.id === room.host)?.name ?? 'the host'} to start`),
        host && waiting && h('p', { class: 's-hint' }, 'You need at least one friend to start.'),
        h('div', { class: 's-pair' }, h('button', { type: 'button', 'data-key': 'garage', onclick: this.on.garage }, 'Change look'), h('button', { type: 'button', 'data-key': 'leave', onclick: this.on.leave }, 'Leave room'))),
    );
    // Redrawn whenever someone comes or goes, so keep the player's place.
    (this.panel.querySelector<HTMLElement>(`[data-key="${focus ?? 'link'}"]`) ?? this.panel.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }

  results(room: RoomView, you: number) {
    const rows = room.results ?? [];
    const host = room.host === you;
    const mine = rows.find((r) => r.id === you);
    const winners = rows.filter((r) => r.rank === 1);
    const title = mine?.rank === 1 ? (winners.length > 1 ? 'Shared win!' : 'You win!') : winners.length > 1 ? 'Shared win' : `${winners[0]?.name ?? 'Nobody'} wins`;
    const here = room.members.filter((m) => m.connected).length;
    this.put('results', 's-results', title);
    this.panel.replaceChildren(
      h('h1', { id: 's-title' }, title),
      ...(mine ? [h('p', { class: 's-place' }, `You finished ${ordinal(mine.rank)} of ${rows.length} with ${mine.kos} ${mine.kos === 1 ? 'KO' : 'KOs'}`)] : []),
      scoreTable(rows.map((r) => ({ ...r, ping: null })), you),
      h('footer', {},
        host ? h('button', { type: 'button', class: 's-main', 'data-key': 'rematch', disabled: here < ROOM.minPlayers && !room.dev, onclick: this.on.start }, 'Rematch')
          : h('p', { class: 's-wait' }, `Waiting for ${room.members.find((m) => m.id === room.host)?.name ?? 'the host'} to start a rematch`),
        h('div', { class: host ? 's-pair' : '' }, host && button('Return to lobby', this.on.lobby), button('Leave room', this.on.leave))),
    );
    this.panel.querySelector<HTMLElement>('footer button:not(:disabled)')?.focus({ preventScroll: true });
  }

  /** The match carries on behind this. */
  pause(host = this.hosting) {
    this.hosting = host;
    this.put('pause', 's-pause', 'Menu');
    this.panel.append(
      h('p', { class: 's-hint' }, 'The match is still running.'),
      button('Resume', this.on.resume, 's-main'),
      button('Settings', () => this.settings('pause')),
      ...(host ? [h('div', { class: 's-pair' }, button('Restart match', this.on.start), button('All to lobby', this.on.lobby))] : []),
      button('Leave match', this.on.leave),
    );
    this.panel.querySelector<HTMLElement>('.s-main')!.focus();
  }
  private hosting = false;

  // Messages

  say(text: string) {
    this.toast.textContent = text;
    this.toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { this.toast.hidden = true; }, 3200);
  }

  /** Stays until cleared. */
  warn(text: string) {
    if (this.banner.textContent !== text) this.banner.textContent = text;
    this.banner.hidden = !text;
  }
}

export const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export type TableRow = Pick<ResultRow, 'id' | 'slot' | 'name' | 'kos' | 'deaths' | 'rank'> & { ping: number | null; away?: boolean };
/** Rank, player, KOs, deaths and, during a match, ping. */
export function scoreTable(rows: readonly TableRow[], you: number) {
  const ping = rows.some((r) => r.ping !== null);
  return h('table', { class: 's-table' },
    h('thead', {}, h('tr', {}, ...['Rank', 'Player', 'KOs', 'Deaths', ...(ping ? ['Ping'] : [])].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...rows.map((r) => h('tr', { class: `${r.id === you ? 'you' : ''} ${r.away ? 'away' : ''}`, 'data-member': r.id },
      h('td', {}, String(r.rank)),
      h('td', {}, h('i', { style: `background:${seatColour(r.slot)}` }), h('span', {}, r.name), r.id === you && h('small', {}, 'You')),
      h('td', {}, String(r.kos)), h('td', {}, String(r.deaths)),
      ping && h('td', {}, r.away || r.ping === null || r.ping < 0 ? '–' : `${r.ping}`)))));
}
