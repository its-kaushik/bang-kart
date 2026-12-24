import './garage.css';
import { MathUtils } from 'three';
import { MARKUP, TABS, type Tab } from './markup';
import type { Stage } from './stage';

const STEP = MathUtils.degToRad(15);
const SPEED = MathUtils.degToRad(90);
/** Dragging this many pixels turns the kart once around. */
const DRAG_TURN = 760;
const TURN_KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

/** The garage screen. While open it owns the keyboard, and the paused menu waits underneath. */
export class Garage {
  open = false;
  private root = document.createElement('div');
  private view: HTMLElement;
  private frameBox: HTMLElement;
  private tabs: HTMLButtonElement[];
  private tab: Tab = 'kart';
  private painted = false;
  private drag: { id: number; x: number } | null = null;
  /** What is holding the kart in a turn: a key code or a pointer. */
  private holds = new Map<string, number>();
  /** Turn still owed after a tap, in radians. */
  private owed = 0;
  private said = NaN;

  constructor(private stage: Stage, private on: { enter(): void; exit(): void }) {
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
    this.tabs = [...root.querySelectorAll<HTMLButtonElement>('[role=tab]')];

    this.find('.g-back').onclick = () => this.exit();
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

  enter() {
    if (this.open) return;
    this.open = true;
    this.on.enter();
    // The game's own panels keep their state and are only covered. See garage.css.
    document.body.classList.add('in-garage');
    this.root.hidden = false;
    this.show('kart');
    this.find('.g-scroll').scrollTop = 0;
    this.stage.show();
    if (!this.painted) {
      this.painted = true;
      const { kart, driver } = this.stage.portraits();
      this.find('[data-art=kart]').append(kart);
      this.find('[data-art=driver]').append(driver);
    }
    this.resize();
    this.announce();
    this.view.focus({ preventScroll: true });
  }

  exit() {
    if (!this.open) return;
    this.open = false;
    this.letGo();
    this.stage.hide();
    this.root.hidden = true;
    document.body.classList.remove('in-garage');
    this.on.exit();
  }

  resize() {
    if (!this.open) return;
    const { left, top, width, height } = this.frameBox.getBoundingClientRect();
    this.stage.fit(innerWidth, innerHeight, { left, top, width, height });
  }

  /** Call once per drawn frame while open. */
  frame(dt: number) {
    let way = 0;
    for (const w of this.holds.values()) way += w;
    way = Math.sign(way);
    const step = SPEED * dt;
    if (way) {
      this.stage.yaw += way * step;
      this.owed = Math.sign(this.owed) === way ? way * Math.max(0, Math.abs(this.owed) - step) : 0;
    } else if (this.owed) {
      const move = Math.sign(this.owed) * Math.min(step, Math.abs(this.owed));
      this.stage.yaw += move;
      this.owed -= move;
    } else if (!this.drag) this.announce();
    this.stage.frame(dt);
  }

  state() {
    return { open: this.open, tab: this.tab, yaw: this.stage.yaw, dragging: !!this.drag, holds: this.holds.size, kart: this.stage.outline(innerWidth, innerHeight) };
  }

  private show(tab: Tab, focus = false) {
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
      this.stage.yaw += ((e.clientX - this.drag.x) / DRAG_TURN) * Math.PI * 2;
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
      if (!e.repeat) this.exit();
    } else if (e.code === 'Tab') this.cycle(e);
    else if (this.tabs.includes(at as HTMLButtonElement)) this.tabKey(e);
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

  /** Keeps Tab inside the garage. */
  private cycle(e: KeyboardEvent) {
    const stops = [...this.root.querySelectorAll<HTMLElement>('button, [tabindex="0"]')]
      .filter((o) => o.tabIndex >= 0 && !(o as HTMLButtonElement).disabled && o.offsetParent !== null);
    const i = stops.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    stops[(i + (e.shiftKey ? (i < 0 ? 0 : -1) : 1) + stops.length) % stops.length].focus();
  }
}
