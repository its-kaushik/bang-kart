import './garage.css';
import { MathUtils } from 'three';
import { findBody } from '../bodies';
import { DEFAULTS, FACTORY, nameOf as styleName, ownColours, STYLE_SLOTS } from '../cosmetics';
import { DRIVERS, type DriverId } from '../drivers';
import { DEFAULT_LOOK, sameLook, type FlairSlot } from '../../shared/net/looks';
import { FLAIR_TABS, MARKUP, STOCK, SUBS, TABS, type Sub, type Tab } from './markup';
import type { Look, Portrait, Stage } from './stage';

const STEP = MathUtils.degToRad(15);
const SPEED = MathUtils.degToRad(90);
/** Dragging this many pixels turns the kart once around. */
const DRAG_TURN = 760;
const TURN_KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

const SLOTS = ['driver', 'body', ...STYLE_SLOTS, 'trail', 'elimination', 'victory'] as const;
const isFlair = (slot: keyof Look): slot is FlairSlot => slot in STOCK;
/** Where the garage was opened from decides what its button does. */
export interface Visit { action: string }
const PRACTICE: Visit = { action: 'Try in practice' };
/** How long "Look saved" stays up, in ms. */
const SAID = 2200;

const nameOf = (id: DriverId) => DRIVERS.find((d) => d.id === id)!.name;

/** The garage screen. While open it owns the keyboard, and the paused menu waits underneath. */
export class Garage {
  open = false;
  private root = document.createElement('div');
  private view: HTMLElement;
  private frameBox: HTMLElement;
  private tabs: HTMLButtonElement[];
  private tab: Tab = 'kart';
  private sub: Sub = 'headgear';
  private subs: HTMLButtonElement[];
  /** Every choice: tiles, resets and colour swatches. */
  private tiles: { button: HTMLButtonElement; slot: keyof Look; id: string }[];
  /** Tiles whose picture is missing or shows another driver or kart. One is drawn per frame, so nothing stalls. */
  private unpainted: { art: HTMLElement; subject: Portrait; key: string }[] = [];
  /** Finished pictures, one per tile and host. */
  private pictures = new Map<string, HTMLImageElement>();
  /** The look in use. Preview changes replace only picked. */
  equipped: Look = { ...DEFAULT_LOOK };
  private picked = this.equipped;
  private scrolled: Partial<Record<Tab, number>> = {};
  private drag: { id: number; x: number } | null = null;
  /** What is holding the kart in a turn: a key code or a pointer. */
  private holds = new Map<string, number>();
  /** Turn still owed after a tap, in radians. */
  private owed = 0;
  private said = NaN;
  /** The browser agreed to keep the last look that was equipped. */
  private saved = true;
  private savedTimer = 0;
  private replay: HTMLButtonElement;
  private speaker: HTMLButtonElement;

  constructor(private stage: Stage, private on: { /** The game's own effects can be heard at all. */ audible(): boolean; enter(): void; exit(): void;
    /** Puts the look into use and saves it. False when it could not be saved. */ equip(look: Look): boolean;
    /** Left through the main button, after equipping. `changed` when that was a new look. */ go(changed: boolean, saved: boolean): void; picked?(slot: keyof Look, id: string): void }) {
    const { root } = this;
    root.id = 'garage';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'g-title');
    root.innerHTML = MARKUP;
    document.body.append(root);
    this.view = this.find('.g-stage');
    this.frameBox = this.find('.g-frame');
    this.tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-tab]')];

    this.subs = [...root.querySelectorAll<HTMLButtonElement>('[data-sub]')];
    for (const b of this.subs) b.onclick = () => this.showSub(b.dataset.sub as Sub);
    this.tiles = SLOTS.flatMap((slot) => [...root.querySelectorAll<HTMLButtonElement>(`button[data-${slot}]`)].map((button) => {
      const id = button.dataset[slot]!;
      // A finish always starts in its own colours, so it matches its picture, and Original is the exact factory paint.
      const fresh = slot === 'paint' ? { primary: FACTORY, secondary: FACTORY } as const : {};
      button.onclick = () => {
        this.pick({ ...this.picked, [slot]: id, ...fresh });
        this.on.picked?.(slot, id);
        // The stock knockout is worth seeing too. The other stock choices are the absence of anything.
        if (isFlair(slot)) this.preview(slot === 'elimination');
      };
      return { button, slot, id };
    }));

    this.replay = this.find('.g-replay');
    this.replay.onclick = () => this.preview(true);
    this.speaker = this.find('.g-sound');
    this.speaker.onclick = () => {
      this.stage.showcase.mute(this.stage.showcase.sound);
      this.showSound();
    };
    this.find('.g-back').onclick = () => this.exit();
    this.find('.g-try').onclick = () => this.tryOut();
    this.find('.g-equip').onclick = () => { if (!sameLook(this.picked, this.equipped)) this.equip(this.picked); };
    this.find('.g-default').onclick = () => this.ask(true);
    this.find('.g-no').onclick = () => this.ask(false);
    this.find('.g-yes').onclick = () => {
      this.equip({ ...DEFAULT_LOOK });
      this.stage.setLook(this.picked);
      this.find('.g-equip').focus();
    };
    for (const t of this.tabs) t.onclick = () => this.show(t.dataset.tab as Tab);
    this.bindDrag();
    this.bindTurnButtons();
    addEventListener('blur', () => this.letGo());
    document.addEventListener('visibilitychange', () => this.letGo());
    // On the way down, before any game shortcut hears the key.
    addEventListener('keydown', (e) => { if (this.open) this.key(e); }, true);
    addEventListener('keyup', (e) => this.release(e.code), true);
  }

  get camera() {
    return this.stage.camera;
  }

  private find<T extends HTMLElement = HTMLElement>(selector: string) {
    return this.root.querySelector<T>(selector)!;
  }

  enter(visit = PRACTICE) {
    if (this.open) return;
    this.open = true;
    this.find('.g-try').textContent = visit.action;
    this.on.enter();
    // The game's own panels keep their state and are only covered. See garage.css.
    document.body.classList.add('in-garage');
    this.root.hidden = false;
    this.showSound();
    this.pick(this.equipped);
    this.showSub('headgear');
    this.show('kart');
    this.scrolled = {};
    this.find('.g-scroll').scrollTop = 0;
    this.stage.show();
    this.resize();
    this.announce();
    this.view.focus({ preventScroll: true });
  }

  /** Shows a look without equipping it. Leaving now discards it. */
  private pick(look: Look) {
    this.stage.setLook(look);
    this.mark(look);
  }

  /** Brings every tile and label in line with what is on show and what is equipped. */
  private mark(look: Look) {
    this.picked = look;
    this.ask(false);
    this.showStatus();
    for (const { button, slot, id } of this.tiles) {
      const on = look[slot] === id;
      button.setAttribute('aria-pressed', String(on));
      button.tabIndex = on ? 0 : -1;
      const worn = this.equipped[slot] === id;
      button.toggleAttribute('data-worn', worn);
      if (worn || on) button.setAttribute('aria-description', worn ? 'Equipped' : 'Preview, not equipped');
      else button.removeAttribute('aria-description');
    }
    this.find('.g-name b').textContent = findBody(look.body).name;
    this.find('.g-name span').textContent = nameOf(look.driver);
    for (const b of this.subs) {
      const slot = b.dataset.sub as Sub;
      const custom = slot === 'paint' && (look.primary !== FACTORY || look.secondary !== FACTORY);
      b.querySelector('span')!.textContent = styleName(slot, look[slot]) + (custom ? ' +' : '');
      if (slot === 'paint') b.setAttribute('aria-label', `Paint ${styleName(slot, look[slot])}${custom ? ', own colours changed' : ''}`);
    }
    const own = ownColours(look.paint, look.body);
    for (const slot of ['primary', 'secondary'] as const) {
      this.find(`[data-${slot}="${FACTORY}"]`).style.setProperty('--c', `#${own[slot].toString(16).padStart(6, '0')}`);
    }
    this.queue();
  }

  /** Plays the choice on the open tab from the start. A stock choice has nothing to show, unless `stock` asks for it. */
  private preview(stock = false) {
    const slot = FLAIR_TABS[this.tab];
    if (!slot) return;
    const id = this.picked[slot];
    const off = id === STOCK[slot].id;
    this.replay.disabled = off && slot !== 'elimination';
    if (off && !(stock && slot === 'elimination')) this.stage.endPreview();
    else this.stage.preview(slot, id);
  }

  private showSound() {
    const audible = this.on.audible();
    this.speaker.disabled = !audible;
    this.speaker.title = audible ? 'Preview sound' : 'Effects are muted in the sound settings';
    this.speaker.setAttribute('aria-pressed', String(audible && this.stage.showcase.sound));
  }

  /** What a tile should picture now, or null for a tile without a picture. */
  private subject(slot: keyof Look, id: string): { subject: Portrait; key: string } | null {
    const { driver, body } = this.picked;
    if (slot === 'driver') return { subject: { driver: id as DriverId }, key: id };
    if (slot === 'body') return { subject: { body: id as Look['body'] }, key: id };
    // The rest waits until it can be seen.
    if (isFlair(slot)) {
      if (slot !== FLAIR_TABS[this.tab] || id === STOCK[slot].id) return null;
      return { subject: { flair: slot, id, driver, body }, key: `${id} ${driver} ${body}` };
    }
    if (this.tab !== 'style' || slot !== this.sub || id === DEFAULTS[this.sub].id) return null;
    if (slot === 'headgear') return { subject: { driver, headgear: id }, key: `${id} ${driver}` };
    return slot === 'wheels' ? { subject: { wheels: id }, key: id } : { subject: { body, paint: id }, key: `${id} ${body}` };
  }

  private queue() {
    this.unpainted = [];
    for (const { button, slot, id } of this.tiles) {
      const want = this.subject(slot, id);
      if (!want) continue;
      const art = button.querySelector<HTMLElement>('.g-art')!;
      want.key = `${slot} ${want.key}`;
      const ready = this.pictures.get(want.key);
      if (!ready) this.unpainted.push({ art, ...want });
      else if (art.firstChild !== ready) art.replaceChildren(ready);
    }
  }

  /** A preview that is running carries on. */
  private equip(look: Look) {
    this.equipped = look;
    this.saved = this.on.equip(look);
    this.mark(look);
    this.showStatus(true);
  }

  private tryOut() {
    const changed = !sameLook(this.picked, this.equipped);
    if (changed) this.equip(this.picked);
    this.exit();
    this.on.go(changed, this.saved);
  }

  /** Says whether the kart on show is the equipped one. `fresh` confirms that it has just been saved. */
  private showStatus(fresh = false) {
    const on = sameLook(this.picked, this.equipped);
    const button = this.find('.g-equip');
    button.textContent = on ? 'Equipped' : 'Equip';
    // Not `disabled`, which would drop the focus of whoever just pressed it.
    button.setAttribute('aria-disabled', String(on));
    const note = this.find('#g-save-note');
    fresh &&= this.saved;
    note.classList.toggle('g-saved', fresh);
    note.textContent = !on ? 'Preview. Both buttons equip it.' : !this.saved ? 'Equipped, but this browser cannot save it' : fresh ? 'Look saved' : 'This is your equipped look';
    this.find<HTMLButtonElement>('.g-default').disabled = on && sameLook(this.equipped, DEFAULT_LOOK);
    clearTimeout(this.savedTimer);
    if (fresh) this.savedTimer = window.setTimeout(() => this.showStatus(), SAID);
  }

  /** Opens or closes the question about resetting, in place of the buttons. */
  private ask(open: boolean) {
    const box = this.find('.g-confirm');
    if (box.hidden === !open) return;
    const held = box.contains(document.activeElement);
    box.hidden = !open;
    this.find('.g-acts').hidden = open;
    if (open) this.find('.g-no').focus();
    else if (held) this.find('.g-default').focus();
  }

  private paint() {
    const next = this.unpainted.shift();
    if (!next) return;
    const img = new Image();
    img.alt = '';
    img.draggable = false;
    img.src = this.stage.portrait(next.subject);
    this.pictures.set(next.key, img);
    next.art.replaceChildren(img);
  }

  exit() {
    if (!this.open) return;
    this.open = false;
    this.ask(false);
    this.letGo();
    this.stage.hide();
    this.root.hidden = true;
    document.body.classList.remove('in-garage');
    this.on.exit();
  }

  resize() {
    if (!this.open) return;
    const { left, top, width, height } = this.frameBox.getBoundingClientRect();
    const bars = ['.g-top', '.g-tabs'].map((s) => this.find(s).getBoundingClientRect().bottom);
    this.stage.fit(innerWidth, innerHeight, { left, top, width, height, above: Math.max(0, top - Math.max(...bars) - 6) });
  }

  /** Call once per drawn frame while open. */
  frame(dt: number) {
    this.paint();
    let way = 0;
    for (const w of this.holds.values()) way += w;
    way = Math.sign(way);
    const step = SPEED * dt;
    if (way) {
      this.stage.turn(way * step);
      this.owed = Math.sign(this.owed) === way ? way * Math.max(0, Math.abs(this.owed) - step) : 0;
    } else if (this.owed) {
      const move = Math.sign(this.owed) * Math.min(step, Math.abs(this.owed));
      this.stage.turn(move);
      this.owed -= move;
    } else if (!this.drag && !this.stage.turning) this.announce();
    this.stage.frame(dt);
  }

  state() {
    return {
      open: this.open, tab: this.tab, ...this.stage.look,
      equipped: this.equipped.driver, loadout: { ...this.equipped }, picked: { ...this.picked }, equippedBody: this.equipped.body, sub: this.sub,
      painting: this.unpainted.length, yaw: this.stage.yaw, dragging: !!this.drag, holds: this.holds.size,
      kart: this.stage.outline(innerWidth, innerHeight), show: this.stage.showcase.state(), camera: this.stage.camera.position.toArray(),
    };
  }

  private show(tab: Tab, focus = false) {
    const scroll = this.find('.g-scroll');
    this.scrolled[this.tab] = scroll.scrollTop;
    this.tab = tab;
    for (const t of this.tabs) {
      const on = t.dataset.tab === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      this.find(`#g-panel-${t.dataset.tab}`).hidden = !on;
      if (!on) continue;
      if (focus) t.focus();
      t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    scroll.scrollTop = this.scrolled[tab] ?? 0;
    this.queue();
    this.find('.g-show').hidden = !FLAIR_TABS[tab];
    this.stage.endPreview();
    this.preview();
  }

  private showSub(sub: Sub, focus = false) {
    this.sub = sub;
    for (const b of this.subs) {
      const on = b.dataset.sub === sub;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      this.find(`#g-style-${b.dataset.sub}`).hidden = !on;
      if (on && focus) b.focus();
    }
    this.queue();
  }

  /** Tells screen readers the angle, once the kart has come to rest. 0 faces the camera. */
  private announce() {
    const degrees = MathUtils.euclideanModulo(Math.round(MathUtils.radToDeg(this.stage.yaw)), 360);
    if (degrees === this.said) return;
    this.said = degrees;
    const side = ['front', 'left side', 'rear', 'right side'][Math.round(degrees / 90) % 4];
    this.view.setAttribute('aria-valuenow', String(degrees));
    this.view.setAttribute('aria-valuetext', `${degrees} degrees, ${side}`);
  }

  // Turning

  private hold(id: string, way: number) {
    if (this.holds.has(id)) return;
    this.holds.set(id, way);
    this.owed = way * STEP;
  }

  private release(id: string) {
    this.holds.delete(id);
  }

  private letGo() {
    this.holds.clear();
    this.owed = 0;
    const { drag } = this;
    this.drag = null;
    this.view.classList.remove('dragging');
    if (drag && this.view.hasPointerCapture(drag.id)) this.view.releasePointerCapture(drag.id);
  }

  private bindDrag() {
    const { view } = this;
    view.addEventListener('pointerdown', (e) => {
      if (this.drag || e.button !== 0) return;
      this.owed = 0;
      this.drag = { id: e.pointerId, x: e.clientX };
      view.setPointerCapture(e.pointerId);
      view.classList.add('dragging');
    });
    view.addEventListener('pointermove', (e) => {
      if (this.drag?.id !== e.pointerId) return;
      this.stage.turn(((e.clientX - this.drag.x) / DRAG_TURN) * Math.PI * 2);
      this.drag.x = e.clientX;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      view.addEventListener(type, (e) => {
        if (this.drag?.id !== e.pointerId) return;
        this.drag = null;
        view.classList.remove('dragging');
      });
    }
  }

  private bindTurnButtons() {
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-turn]')) {
      const way = Number(b.dataset.turn);
      let pressed = false;
      b.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        pressed = true;
        b.setPointerCapture(e.pointerId);
        this.hold(`pointer${e.pointerId}`, way);
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
        b.addEventListener(type, (e) => this.release(`pointer${e.pointerId}`));
      }
      // Assistive tools click without a pointer.
      b.addEventListener('click', () => {
        if (!pressed) this.owed = way * STEP;
        pressed = false;
      });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  // Keyboard

  private key(e: KeyboardEvent) {
    // Nothing underneath may react: not driving, the menu, practice keys or the sound panel.
    e.stopImmediatePropagation();
    if (e.metaKey || e.ctrlKey || e.altKey) return this.letGo();
    const at = document.activeElement as HTMLElement | null;
    const press = e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space';
    if (e.code === 'Escape') {
      e.preventDefault();
      if (e.repeat) return;
      if (this.find('.g-confirm').hidden) this.exit();
      else this.ask(false);
    } else if (e.code === 'Tab') this.cycle(e);
    else if (this.tabs.includes(at as HTMLButtonElement)) this.tabKey(e);
    else if (this.subs.includes(at as HTMLButtonElement)) this.subKey(e);
    else if (at?.closest('.g-keys') && /^(Arrow|Home$|End$)/.test(e.code)) this.tileKey(e);
    else if (e.code in TURN_KEYS && (at === this.view || at?.closest('.g-turn'))) {
      e.preventDefault();
      if (!e.repeat) this.hold(e.code, TURN_KEYS[e.code]);
    } else if (press && at?.dataset.turn) {
      e.preventDefault();
      if (!e.repeat) this.hold(e.code, Number(at.dataset.turn));
    } else if (e.code === 'F8') e.preventDefault();
    // The key that opened the garage may still be down.
    else if (press && e.repeat) e.preventDefault();
  }

  private tabKey(e: KeyboardEvent) {
    const i = TABS.indexOf(this.tab);
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: TABS.length - 1 }[e.code];
    if (to === undefined) return;
    e.preventDefault();
    this.show(TABS[(to + TABS.length) % TABS.length], true);
  }

  private subKey(e: KeyboardEvent) {
    const i = SUBS.indexOf(this.sub);
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: SUBS.length - 1 }[e.code];
    if (to === undefined) return;
    e.preventDefault();
    this.showSub(SUBS[(to + SUBS.length) % SUBS.length], true);
  }

  /** Moves focus around one group of choices. Enter or Space picks, as on any button. */
  private tileKey(e: KeyboardEvent) {
    e.preventDefault();
    const at = document.activeElement as HTMLButtonElement;
    const tiles = [...at.closest('.g-keys')!.querySelectorAll('button')];
    const i = tiles.indexOf(at);
    // Rows differ in length, so up and down go to whatever sits closest in the next row.
    const spots = tiles.map((t) => t.getBoundingClientRect());
    const row = (way: number) => {
      const beyond = spots.filter((s) => (s.top - spots[i].top) * way > 1);
      const top = way * Math.min(...beyond.map((s) => s.top * way));
      const inRow = beyond.filter((s) => Math.abs(s.top - top) <= 1).sort((a, b) => Math.abs(a.left - spots[i].left) - Math.abs(b.left - spots[i].left));
      return inRow.length ? spots.indexOf(inRow[0]) : -1;
    };
    const moves: Record<string, () => number> = { ArrowLeft: () => i - 1, ArrowRight: () => i + 1, ArrowUp: () => row(-1), ArrowDown: () => row(1), Home: () => 0, End: () => tiles.length - 1 };
    const to = moves[e.code]?.();
    if (to === undefined || !tiles[to]) return;
    for (const t of tiles) t.tabIndex = t === tiles[to] ? 0 : -1;
    tiles[to].focus();
  }

  /** Keeps Tab inside the garage. */
  private cycle(e: KeyboardEvent) {
    const box = this.find('.g-confirm');
    const stops = [...(box.hidden ? this.root : box).querySelectorAll<HTMLElement>('button, [tabindex="0"]')]
      .filter((o) => o.tabIndex >= 0 && !(o as HTMLButtonElement).disabled && o.offsetParent !== null);
    const i = stops.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    stops[(i + (e.shiftKey ? (i < 0 ? 0 : -1) : 1) + stops.length) % stops.length].focus();
  }
}
