import type { CombatInput } from '../shared/combat/types';

const BINDINGS: Record<string, 'up' | 'down' | 'left' | 'right' | 'slide' | 'fire' | 'guard' | 'boost' | 'jump'> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'slide', ShiftRight: 'slide', Space: 'fire', KeyE: 'boost', KeyQ: 'jump', KeyF: 'guard',
};

/** Sliders and tick boxes take no text, so Escape and driving still work with one focused. */
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && !(t instanceof HTMLInputElement && /^(range|checkbox)$/.test(t.type)) && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Tracks held driving keys. Never holds a key it can no longer see being released. */
export class Keyboard {
  /** While false, driving keys are left to the page (menus). */
  enabled = true;
  private held = new Set<string>();
  /** Fire, defence or jump was pressed since the last tick, even if it has already been let go. */
  private tapped = { fire: false, guard: false, jump: false };
  /** Keys were let go for the player since the last tick. */
  private dropped = false;

  constructor(private actions: { reset(): void; menu(): void }) {
    addEventListener('keydown', this.down);
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => this.clear());
  }

  clear() {
    // With nothing held there is nothing to take away.
    this.dropped ||= this.held.size > 0;
    this.held.clear();
    this.tapped = { fire: false, guard: false, jump: false };
  }

  /** Call after each simulation tick has used the input. */
  ticked() {
    this.tapped = { fire: false, guard: false, jump: false };
    this.dropped = false;
  }

  read(): CombatInput {
    const on = { up: false, down: false, left: false, right: false, slide: false, boost: false, ...this.tapped };
    for (const code of this.held) on[BINDINGS[code]] = true;
    return { throttle: on.up, brake: on.down, steer: Number(on.right) - Number(on.left), handbrake: on.slide, fire: on.fire, boost: on.boost, jump: on.jump, ...(on.guard && { guard: true }), ...(this.dropped && { dropped: true }) };
  }

  private down = (e: KeyboardEvent) => {
    // Escape leaves a form even while a name is being typed. A list or an input method closes itself with it first.
    if (isTyping(e.target) && (e.code !== 'Escape' || e.isComposing || e.target instanceof HTMLSelectElement)) return;
    // macOS swallows keyup while Cmd is held, so let go of everything.
    if (e.metaKey || e.ctrlKey || e.altKey) return this.clear();
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) this.actions.menu();
      return;
    }
    if (!this.enabled) return;
    if (e.code === 'KeyR' && !e.repeat) this.actions.reset();
    if (e.code in BINDINGS) {
      e.preventDefault();
      // A repeat without a fresh press means the key was cleared on blur or menu entry.
      if (e.repeat) return;
      this.held.add(e.code);
      const action = BINDINGS[e.code];
      if (action === 'fire' || action === 'guard' || action === 'jump') this.tapped[action] = true;
    }
  };
}
