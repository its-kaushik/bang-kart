import { strikeOrder } from '../shared/combat/airstrike';
import { swapOrder } from '../shared/combat/doubles';
import { splitOf } from '../shared/combat/split';
import type { CombatInput, Fighter, World } from '../shared/combat/types';

const BINDINGS: Record<string, 'up' | 'down' | 'left' | 'right' | 'slide' | 'fire' | 'boost' | 'jump'> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'slide', ShiftRight: 'slide', Space: 'fire', KeyE: 'boost', KeyQ: 'jump',
};

/** Sliders and tick boxes take no text, so Escape and driving still work with one focused. */
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && !(t instanceof HTMLInputElement && /^(range|checkbox)$/.test(t.type)) && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Tracks held driving keys. Never holds a key it can no longer see being released. */
export class Keyboard {
  /** While false, driving keys are left to the page (menus). */
  enabled = true;
  private held = new Set<string>();
  /** Fire or jump was pressed since the last tick, even if it has already been let go. */
  private tapped = { fire: false, jump: false };
  /** Space went down afresh since the last tick, and was not taken away again. */
  private pressed = false;
  /** Keys were let go for the player since the last tick. */
  private dropped = false;
  private steersWithArrows = true;
  /** Where Space was let go to call an airstrike since the last tick. */
  private target: { x: number; z: number } | null = null;

  constructor(private actions: { reset(): void; menu(): void }) {
    addEventListener('keydown', this.down);
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => this.clear());
  }

  /** While false, the arrow keys aim instead of driving. One held through either change has to be pressed again. */
  get arrows() { return this.steersWithArrows; }
  set arrows(on: boolean) {
    this.steersWithArrows = on;
    for (const code of this.held) if (code.startsWith('Arrow')) this.held.delete(code);
  }

  /** Lets go of fire until it is pressed again. This puts an airstrike being aimed away. */
  dropFire() {
    this.held.delete('Space');
    this.tapped.fire = this.pressed = false;
    this.target = null;
  }

  /** Calls the airstrike being aimed, with the next tick. */
  order(x: number, z: number) {
    this.dropFire();
    this.target = { x, z };
  }

  clear() {
    this.target = null;
    this.pressed = false;
    // With nothing held there is nothing to take away.
    this.dropped ||= this.held.size > 0;
    this.held.clear();
    this.tapped = { fire: false, jump: false };
  }

  /** Call after each simulation tick has used the input. */
  ticked() {
    this.pressed = false;
    this.tapped = { fire: false, jump: false };
    this.dropped = false;
    this.target = null;
  }

  /** `world` and `me` are needed to call an airstrike, and to change places with a double. */
  read(world?: World, me?: Fighter): CombatInput {
    const on = { up: false, down: false, left: false, right: false, slide: false, boost: false, ...this.tapped };
    for (const code of this.held) on[BINDINGS[code]] = true;
    const strike = this.target && world && me && strikeOrder(world, me, this.target.x, this.target.z);
    // The one that is marked at this moment. The press that sent them out was over before there was any.
    const swap = this.pressed && world && me && splitOf(world, me) && swapOrder(world, me);
    return { throttle: on.up, brake: on.down, steer: Number(on.right) - Number(on.left), handbrake: on.slide, fire: on.fire, boost: on.boost, jump: on.jump, ...(this.dropped && { dropped: true }), ...(strike && { strike }), ...(swap && { swap }) };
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
      if (e.repeat || (!this.steersWithArrows && e.code.startsWith('Arrow'))) return;
      this.held.add(e.code);
      const action = BINDINGS[e.code];
      if (action === 'fire' || action === 'jump') this.tapped[action] = true;
      if (action === 'fire') this.pressed = true;
    }
  };
}
