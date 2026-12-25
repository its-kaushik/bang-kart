import './screens.css';
import type { Failure } from '../net/connection';
import type { ResultRow, RoomView } from '../../shared/net/protocol';
import { BOT_LEVELS, isBotLevel, type BotLevel } from '../../shared/bots/skills';
import { DEFAULT_MAP, findMap, MAPS } from '../../shared/maps';
import { NAME, ROOM } from '../../shared/net/config';
import { cleanCode, cleanName } from '../../shared/net/names';
import { findBody } from '../bodies';
import { DRIVERS } from '../drivers';
import { seatColour } from './colours';
import { howToPlay, matchHelp } from './controls';
import { back, copy, crown, h, tick } from './dom';

export type Screen = 'home' | 'create' | 'join' | 'versus' | 'settings' | 'lobby' | 'results' | 'pause' | 'none';

const BOTS_KEY = 'kart-arena.bots';
const LEVELS: Record<BotLevel, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
/** The last choice of bots, for the next room or solo match. */
const recallBots = (): { count: number; level: BotLevel } => {
  try {
    const { count, level } = JSON.parse(localStorage.getItem(BOTS_KEY) ?? '{}') as { count?: unknown; level?: unknown };
    return { count: Number.isInteger(count) ? Math.min(ROOM.maxPlayers - 1, Math.max(1, count as number)) : 5, level: isBotLevel(level) ? level : 'medium' };
  } catch { return { count: 5, level: 'medium' }; }
};
const rememberBots = (v: { count: number; level: BotLevel }) => { try { localStorage.setItem(BOTS_KEY, JSON.stringify(v)); } catch { /* storage blocked: lasts until the page closes */ } };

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
  outdated: 'The game has been updated. Refresh the page to get the new version.',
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
  /** Opens a room with bots in it and starts at once. */
  versus(name: string, count: number, level: BotLevel): Promise<Failure | null>;
  addBots(count: number, level: BotLevel): void;
  /** Member 0 means every bot. */
  botLevel(member: number, level: BotLevel): void;
  garage(): void;
  leave(): void;
  /** A map was picked, for practice or for the next room this player hosts. */
  map(id: string): void;
  /** The title screen should move to the chosen map, now that nobody can see. */
  stage(): void;
  start(): void;
  lobby(): void;
  kick(member: number): void;
  resume(): void;
}

/** Pictures taken in the game. See bellshot-bay/mapCards.mjs. */
const PICTURES: Record<string, string> = {
  'depot-07': new URL('./maps/depot-07.jpg', import.meta.url).href,
  'bellshot-bay': new URL('./maps/bellshot-bay.jpg', import.meta.url).href,
};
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
  private wiper = h('div', { class: 's-wipe', 'aria-hidden': 'true', hidden: true }, h('i'), h('i'), h('i'));
  private wiping = false;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private toast = h('p', { class: 's-toast', role: 'status', hidden: true });
  private toastTimer = 0;
  private under: Screen = 'home';
  private invite = '';
  /** The newest request to create or join, and whether the player has since backed out of it. */
  private request = { dropped: false };
  /** The code from an invite link, until it is used or dismissed. */
  code = '';
  /** The map this player last chose. */
  map = DEFAULT_MAP;
  private bots = recallBots();

  constructor(private on: ScreenActions, private sound: HTMLElement) {
    this.root.append(this.labels, this.panel, this.wiper, this.banner, this.toast);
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

  /** One button per map, with the chosen one lit. */
  private maps(chosen: string, pick: (id: string) => void) {
    return h('div', { class: 's-pair s-maps', role: 'group', 'aria-label': 'Map' },
      ...MAPS.map((m) => h('button', { type: 'button', 'data-key': `map-${m.id}`, 'aria-pressed': m.id === chosen ? 'true' : 'false', onclick: () => pick(m.id) }, m.name)));
  }

  /** The same choice with a picture of each place. */
  private cards(chosen: string, pick: (id: string) => void) {
    const row = this.maps(chosen, pick);
    row.className = 's-cards';
    for (const [i, m] of MAPS.entries()) {
      const name = h('span', {}, m.name);
      row.children[i].replaceChildren(h('img', { src: PICTURES[m.id], alt: '', width: 480, height: 300, draggable: 'false' }), name, h('i', {}, tick()));
    }
    return row;
  }

  /** Free space for the karts, in page pixels. */
  area() {
    const narrow = innerWidth < 860;
    const box = (this.panel.querySelector('.s-side') ?? this.panel).getBoundingClientRect();
    if (this.current === 'home') {
      const crest = this.panel.querySelector('.s-crest')!.getBoundingClientRect();
      return narrow ? { left: 12, top: crest.bottom + 6, width: innerWidth - 24, height: Math.max(80, box.top - crest.bottom - 16) }
        : { left: innerWidth * 0.36, top: innerHeight * 0.35, width: innerWidth * 0.36, height: innerHeight * 0.57 };
    }
    if (!box.width) return { left: 0, top: 0, width: innerWidth, height: innerHeight };
    if (narrow) return { left: 12, top: 10, width: innerWidth - 24, height: Math.max(80, box.top - 20) };
    const pad = 40;
    const top = innerHeight * 0.16;
    // The lobby's controls lie along the bottom of the same space.
    const floor = Math.min(innerHeight * 0.86, (this.panel.querySelector('.s-help')?.getBoundingClientRect().top ?? innerHeight) - 8);
    return box.left > innerWidth / 2 - 60 ? { left: pad, top, width: box.left - pad * 2, height: floor - top }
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
    const list: [string, string, () => void][] = [
      ['Create room', 'Up to 8 players, one link', () => this.friends('create')],
      ['Join room', 'Bring a room code', () => this.friends('join')],
      ['Play vs bots', 'A real match, right now', () => this.versus()],
      ['Practice', 'Just you and some targets', this.on.practice],
      ['Garage', 'Kart, driver, paint, hats', this.on.garage],
      ['Settings', 'Sound', () => this.settings()],
    ];
    const words = list.map(([label, about, act]) => h('button', { type: 'button', class: 's-word', onclick: act },
      h('span', {}, label), h('em', { 'aria-hidden': 'true' }, about)));
    // One word is always lit, and it is the one Enter would press.
    const light = (el: HTMLElement) => { for (const w of words) w.classList.toggle('on', w === el); };
    words.forEach((w, i) => {
      w.onpointerenter = () => w.focus({ preventScroll: true });
      w.onfocus = () => light(w);
      w.onkeydown = (e) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        words[(i + step + words.length) % words.length].focus();
      };
    });
    this.panel.replaceChildren(
      h('h1', { id: 's-title', class: 's-crest' }, h('span', {}, 'Kart'), ' ', h('span', {}, 'Arena')),
      h('div', { class: 's-side' },
        ...(message ? [h('p', { class: 's-error', role: 'alert' }, message)] : []),
        ...words,
      ),
      this.cards(this.map, (id) => {
        if (id === this.map) return;
        this.on.map(id);
        for (const b of this.panel.querySelectorAll('[data-key^=map-]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-key') === `map-${id}`));
        void this.wipe();
      }),
    );
    words[0].focus({ preventScroll: true });
  }

  /** Sweeps colour across the page and changes the place behind it while the page is covered. */
  private async wipe() {
    if (this.wiping) return;
    if (this.calm.matches) return this.on.stage();
    this.wiping = true;
    this.wiper.hidden = false;
    const sweep = (from: string, to: string, easing: string) => Promise.all([...this.wiper.children].map((el, i) =>
      el.animate([{ transform: `translateX(${from}) skewX(-14deg)` }, { transform: `translateX(${to}) skewX(-14deg)` }],
        { duration: 300, delay: i * 55, easing, fill: 'both' }).finished));
    try {
      await sweep('-130%', '0%', 'cubic-bezier(.3,0,.2,1)');
      this.on.stage();
      // The first frame in a new place is the slow one. Let it pass unseen.
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      await sweep('0%', '130%', 'cubic-bezier(.6,0,.7,1)');
    } finally {
      this.wiper.hidden = true;
      this.wiping = false;
    }
  }

  /** Name, then create or join. */
  friends(mode: 'create' | 'join', message = '') {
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
      const request = this.request = { dropped: false };
      const failed = await act(n);
      busy = false;
      // Backed out while it was connecting: hand the seat straight back.
      if (!failed && request.dropped && request === this.request) return this.on.leave();
      pressed.textContent = text;
      if (!failed) return;
      // "Closed" and the like are about the link, so do not offer it again.
      if (failed === 'closed' || failed === 'not-found') this.code = '';
      if (this.current === mode) fail(explain(failed), failed === 'bad-name' ? name : failed === 'unreachable' ? undefined : code);
    };
    const create = h('button', { type: 'button', class: 's-main' }, 'Create room');
    create.onclick = () => void go(this.on.create, create);
    const join = h('button', { type: 'button', class: 's-main' }, 'Join room');
    join.onclick = () => {
      const c = cleanCode(code.value);
      if (!c) return cleanName(name.value) ? fail(WHY['bad-code'], code) : fail(WHY['bad-name'], name);
      void go((n) => this.on.join(c, n), join);
    };
    name.onkeydown = (e) => { if (e.key === 'Enter') (mode === 'create' ? create : join).click(); };
    code.onkeydown = (e) => { if (e.key === 'Enter') join.click(); };
    const title = { create: 'Create room', join: this.code ? 'You are invited' : 'Join room' }[mode];
    this.put(mode, 's-form', title);
    this.panel.replaceChildren(
      this.withBack(title, () => this.escape()),
      h('label', { for: 's-name' }, 'Your name'), name,
      ...(mode === 'create' ? [] : [h('label', { for: 's-code' }, 'Room code'), code, join]),
      ...(mode === 'join' ? [] : [create]),
      error,
    );
    (!name.value ? name : mode === 'create' ? create : code.value ? join : code).focus({ preventScroll: true });
  }

  /** Three buttons, one lit. */
  private levels(chosen: BotLevel | null, pick: (level: BotLevel) => void) {
    return h('div', { class: 's-pair s-maps s-levels', role: 'group', 'aria-label': 'Bot difficulty' },
      ...BOT_LEVELS.map((l) => h('button', { type: 'button', 'data-key': `level-${l}`, 'aria-pressed': l === chosen ? 'true' : 'false', onclick: () => pick(l) }, LEVELS[l])));
  }

  /** How many bots, how good, and where. */
  versus() {
    const error = h('p', { class: 's-error', role: 'alert', hidden: true });
    const name = h('input', { id: 's-name', type: 'text', maxlength: 24, autocomplete: 'off', spellcheck: 'false', placeholder: 'Your name', value: recall() || 'Player' });
    const start = h('button', { type: 'button', class: 's-main', 'data-key': 'start' }, 'Start match');
    const count = h('output', { class: 's-number', 'aria-live': 'polite' }, String(this.bots.count));
    const step = (by: number, label: string, sign: string) => h('button', { type: 'button', 'aria-label': label, onclick: () => {
      this.bots.count = Math.min(ROOM.maxPlayers - 1, Math.max(1, this.bots.count + by));
      count.textContent = String(this.bots.count);
      rememberBots(this.bots);
    } }, sign);
    const light = (row: HTMLElement, key: string) => { for (const b of row.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.key === key)); };
    const levels = this.levels(this.bots.level, (l) => {
      this.bots.level = l;
      rememberBots(this.bots);
      light(levels, `level-${l}`);
    });
    const maps = this.maps(this.map, (id) => {
      this.on.map(id);
      light(maps, `map-${id}`);
    });
    let busy = false;
    start.onclick = async () => {
      const n = cleanName(name.value);
      if (!n) {
        error.textContent = WHY['bad-name'];
        error.hidden = false;
        return name.focus();
      }
      if (busy) return;
      busy = true;
      if (n !== 'Player') remember(n);
      error.hidden = true;
      start.textContent = 'Starting…';
      const request = this.request = { dropped: false };
      const failed = await this.on.versus(n, this.bots.count, this.bots.level);
      busy = false;
      if (!failed && request.dropped && request === this.request) return this.on.leave();
      start.textContent = 'Start match';
      if (!failed || this.current !== 'versus') return;
      error.textContent = explain(failed);
      error.hidden = false;
    };
    name.onkeydown = (e) => { if (e.key === 'Enter') start.click(); };
    this.put('versus', 's-form', 'Play vs bots');
    this.panel.replaceChildren(
      this.withBack('Play vs bots', () => this.escape()),
      h('label', { for: 's-name' }, 'Your name'), name,
      h('div', { class: 's-stepper' }, h('span', {}, 'Bots'), step(-1, 'Fewer bots', '−'), count, step(1, 'More bots', '+')),
      levels, maps, start, error,
    );
    start.focus({ preventScroll: true });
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
    if (this.current === 'create' || this.current === 'join' || this.current === 'versus') {
      this.request.dropped = true;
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
    this.panel.replaceChildren(...[
      h('header', {}, h('h1', { id: 's-title' }, 'Lobby'), h('span', { class: 's-count' }, `${room.members.length} / ${room.max} players`)),
      h('div', { class: 's-codebox' }, h('span', {}, 'Room code'), h('b', { class: 's-code' }, room.code)),
      h('div', { class: 's-pair' }, copier('Copy code', 'code', room.code), copier('Copy invite link', 'link', this.invite)),
      h('p', { class: 's-link' }, this.invite),
      ...(lan ? [h('p', { class: 's-hint' }, 'That address only works on this computer. On the same Wi-Fi, share ', h('b', {}, `${lan}/?room=${room.code}`))] : []),
      h('ul', { class: 's-members' }, ...room.members.map((m) => h('li', { class: m.connected ? '' : 'away', 'data-member': m.id },
        h('i', { style: `background:${seatColour(m.slot)}` }),
        h('div', {}, h('b', {}, h('span', {}, m.name), m.id === room.host && h('em', { class: 's-crown', title: 'Host' }, crown(), h('span', { class: 's-hidden' }, 'Host')), m.id === you && h('small', {}, 'You'), m.bot && h('small', { class: 's-bot' }, 'BOT')),
          h('span', {}, m.connected ? `${m.bot && !host ? `${LEVELS[m.bot]} · ` : ''}${driverName(m.look.driver)} in ${findBody(m.look.body).name}` : 'Reconnecting…')),
        host && m.bot && h('button', { type: 'button', class: 's-kick s-level', 'data-key': `skill${m.id}`, 'aria-label': `${m.name} is ${LEVELS[m.bot]}. Change difficulty`,
          onclick: () => this.on.botLevel(m.id, BOT_LEVELS[(BOT_LEVELS.indexOf(m.bot!) + 1) % BOT_LEVELS.length]) }, LEVELS[m.bot]),
        host && m.id !== you && h('button', { type: 'button', class: 's-kick', 'data-key': `kick${m.id}`, 'aria-label': `Remove ${m.name}`, onclick: () => this.on.kick(m.id) }, 'Remove'),
      ))),
      host && h('div', { class: 's-bots' },
        h('button', { type: 'button', 'data-key': 'add-bot', disabled: room.members.length >= room.max, onclick: () => this.on.addBots(1, this.bots.level) }, 'Add bot'),
        h('button', { type: 'button', 'data-key': 'fill-bots', 'aria-label': 'Fill with bots', disabled: room.members.length >= room.max, onclick: () => this.on.addBots(room.max, this.bots.level) }, 'Fill'),
        this.levels(this.bots.level, (l) => {
          this.bots.level = l;
          rememberBots(this.bots);
          // The answer from the room redraws this. With no bots yet there is nothing to ask.
          if (room.members.some((m) => m.bot)) this.on.botLevel(0, l);
          else this.lobby(room, you, lan);
        })),
      host ? this.maps(room.map, this.on.map) : h('p', { class: 's-hint s-map' }, 'Map: ', h('b', {}, findMap(room.map).name)),
      h('aside', { class: 's-help', 'aria-label': 'Controls' }, ...howToPlay()),
      h('footer', {},
        host ? start : h('p', { class: 's-wait' }, `Waiting for ${room.members.find((m) => m.id === room.host)?.name ?? 'the host'} to start`),
        host && waiting && h('p', { class: 's-hint' }, 'You need a friend or a bot to start.'),
        h('div', { class: 's-pair' }, h('button', { type: 'button', 'data-key': 'garage', onclick: this.on.garage }, 'Change look'), h('button', { type: 'button', 'data-key': 'leave', onclick: this.on.leave }, 'Leave room'))),
    ].filter((c): c is HTMLElement => !!c));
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
    matchHelp.toggle.onclick = () => {
      matchHelp.show(!matchHelp.open);
      this.on.resume();
    };
    this.put('pause', 's-pause', 'Menu');
    this.panel.append(
      h('p', { class: 's-hint' }, 'The match is still running.'),
      button('Resume', this.on.resume, 's-main'),
      button('Settings', () => this.settings('pause')),
      matchHelp.toggle,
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

export type TableRow = Pick<ResultRow, 'id' | 'slot' | 'name' | 'kos' | 'deaths' | 'rank'> & { ping: number | null; away?: boolean; bot?: BotLevel | null };
/** Rank, player, KOs, deaths and, during a match, ping. */
export function scoreTable(rows: readonly TableRow[], you: number) {
  const ping = rows.some((r) => r.ping !== null);
  return h('table', { class: 's-table' },
    h('thead', {}, h('tr', {}, ...['Rank', 'Player', 'KOs', 'Deaths', ...(ping ? ['Ping'] : [])].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...rows.map((r) => h('tr', { class: `${r.id === you ? 'you' : ''} ${r.away ? 'away' : ''}`, 'data-member': r.id },
      h('td', {}, String(r.rank)),
      h('td', {}, h('i', { style: `background:${seatColour(r.slot)}` }), h('span', {}, r.name), r.id === you && h('small', {}, 'You'), r.bot && h('small', { class: 's-bot' }, 'BOT'), !ping && r.away && h('small', {}, 'Left')),
      h('td', {}, String(r.kos)), h('td', {}, String(r.deaths)),
      ping && h('td', {}, r.away || r.ping === null || r.ping < 0 ? '–' : `${r.ping}`)))));
}
