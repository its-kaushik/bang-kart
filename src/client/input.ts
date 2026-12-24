import type { KartInput } from '../shared/kart';

const BINDINGS: Record<string, 'up' | 'down' | 'left' | 'right' | 'slide'> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'slide', ShiftRight: 'slide',
};

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Tracks held driving keys. Never holds a key it can no longer see being released. */
export class Keyboard {
  /** While false, driving keys are left to the page (menus). */
  enabled = true;
  private held = new Set<string>();

  constructor(private actions: { reset(): void; menu(): void }) {
    addEventListener('keydown', this.down);
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => this.clear());
  }

  clear() {
    this.held.clear();
  }

  read(): KartInput {
    const on = { up: false, down: false, left: false, right: false, slide: false };
    for (const code of this.held) on[BINDINGS[code]] = true;
    return { throttle: on.up, brake: on.down, steer: Number(on.right) - Number(on.left), handbrake: on.slide };
  }

  private down = (e: KeyboardEvent) => {
    if (isTyping(e.target)) return;
    // macOS swallows keyup while Cmd is held, so let go of everything.
    if (e.metaKey || e.ctrlKey || e.altKey) return this.clear();
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) this.actions.menu();
      return;
    }
    if (!this.enabled) return;
    if (e.code === 'KeyR' && !e.repeat) this.actions.reset();
    if (e.code === 'Space') e.preventDefault();
    if (e.code in BINDINGS) {
      e.preventDefault();
      // A repeat without a fresh press means the key was cleared on blur or menu entry.
      if (!e.repeat) this.held.add(e.code);
    }
  };
}
