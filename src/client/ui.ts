const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const HINT_KEY = 'kart-arena.hint-dismissed';
const recall = () => { try { return localStorage.getItem(HINT_KEY) === '1'; } catch { return false; } };
const remember = (v: boolean) => { try { localStorage.setItem(HINT_KEY, v ? '1' : '0'); } catch { /* storage blocked: hint just reappears */ } };

export class Ui {
  private menu = el('menu');
  private hint = el('hint');

  constructor(on: { menuChanged(open: boolean): void; reset(): void; garage(): void; home(): void }) {
    this.onMenu = on.menuChanged;
    this.hint.hidden = recall();
    el('hint-close').onclick = (e) => {
      this.showHint(false);
      (e.currentTarget as HTMLElement).blur();
    };
    el('menu-resume').onclick = () => this.setMenu(false);
    el('menu-reset').onclick = () => { on.reset(); this.setMenu(false); };
    el('menu-garage').onclick = on.garage;
    el('menu-home').onclick = on.home;
    // Enter held down on the garage's Back button must not open it again.
    el('menu-garage').onkeydown = (e) => { if (e.repeat) e.preventDefault(); };
    el('menu-hint').onclick = () => { this.showHint(true); this.setMenu(false); };
    // Keep Tab inside the open menu.
    this.menu.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const buttons = [...this.menu.querySelectorAll<HTMLElement>('button, input')];
      const i = buttons.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
    });
  }
  private onMenu: (open: boolean) => void;

  get menuOpen() {
    return !this.menu.hidden;
  }

  setMenu(open: boolean) {
    this.menu.hidden = !open;
    if (open) el('menu-resume').focus();
    else (document.activeElement as HTMLElement | null)?.blur();
    this.onMenu(open);
  }

  /** Back from the garage, which opened over this menu. */
  focusGarage() {
    el('menu-garage').focus();
  }

  private showHint(show: boolean) {
    this.hint.hidden = !show;
    remember(!show);
  }
}

export function fail(message: string) {
  const e = el('error');
  e.textContent = message;
  e.hidden = false;
}

/** Development readout: speed plus frame-time statistics over the last half second. */
export class DebugReadout {
  private box = el('debug');
  private stats = document.createTextNode('');
  private frames: number[] = [];
  private since = 0;

  constructor() {
    this.box.replaceChildren(this.stats);
    this.box.hidden = false;
  }

  frame(ms: number, cpuMs: number, info: () => string) {
    this.frames.push(ms);
    this.since += ms;
    if (this.since < 500) return;
    const sorted = [...this.frames].sort((a, b) => a - b);
    const avg = this.since / this.frames.length;
    this.stats.data = `${info()}\nframe  ${avg.toFixed(1)} ms  (${(1000 / avg).toFixed(0)} fps)\nworst  ${sorted[sorted.length - 1].toFixed(1)} ms\ncpu    ${cpuMs.toFixed(2)} ms`;
    this.frames = [];
    this.since = 0;
  }
}
