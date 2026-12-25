import { GO_TICK } from '../../shared/net/rules';
import { h } from './dom';

const HIDDEN_KEY = 'kart-arena.match-help-dismissed';
const dismissed = () => { try { return localStorage.getItem(HIDDEN_KEY) === '1'; } catch { return false; } };
const remember = (v: boolean) => { try { localStorage.setItem(HIDDEN_KEY, v ? '1' : '0'); } catch { /* storage blocked: it just comes back next match */ } };

/** The bindings in input.ts, in the words a new player needs. */
const KEYS: [string[], string][] = [
  [['WASD', 'Arrows'], 'Drive'],
  [['Shift'], 'Drift (hold in a turn)'],
  [['E'], 'Boost (hold), also in the air'],
  [['Q'], 'Jump, again to double jump'],
  [['WASD', 'Q'], 'Air flip (tap W, don\'t hold)'],
  [['WASD'], 'In the air: pitch and turn'],
  [['Shift', 'A', 'D'], 'In the air: roll'],
  [['Space'], 'Use weapon'],
];

/** How to play online, for the lobby and for the match. */
export const howToPlay = () => [
  h('dl', { class: 's-keys' }, ...KEYS.map(([keys, what]) => h('div', {}, h('dt', {}, ...keys.map((k) => h('kbd', {}, k))), h('dd', {}, what)))),
  h('p', { class: 'charges' }, 'Let go of Shift for a free boost: ', h('i', {}, 'Blue'), h('i', {}, 'Orange'), h('i', {}, 'Purple')),
  h('p', {}, 'Longer drifts boost longer. Energy pads refill E.'),
  h('p', {}, 'Hold E past empty to overboost. Overheat, and you lose all boost for 5 seconds.'),
  h('p', {}, 'Earn fuel: ram rivals while boosting, land flips and rolls upright, or jump clear of a rocket.'),
  h('p', {}, 'Find a crate. Most KOs wins. Fewer deaths breaks a tie.'),
];

/**
 * The same help in a corner of a running match. It shows during the countdown and goes when that ends. Whoever
 * missed the countdown keeps it until they close it. Closing it is remembered, and the match menu brings it back.
 */
class MatchHelp {
  private close = h('button', { type: 'button', 'aria-label': 'Dismiss controls', onclick: () => this.show(false) }, '×');
  readonly root = h('aside', { class: 'm-help card', 'aria-label': 'Controls', hidden: true }, this.close, ...howToPlay());
  /** For the match menu. Its words follow the card, which can close by itself while the menu is open. */
  readonly toggle = h('button', { type: 'button' }, 'Show controls');
  private stage: 'new' | 'countdown' | 'settled' = 'settled';

  constructor() {
    // A clicked button would take the keyboard, and Space would press it instead of firing.
    this.close.addEventListener('mousedown', (e) => e.preventDefault());
  }

  get open() {
    return !this.root.hidden;
  }
  private set open(on: boolean) {
    this.root.hidden = !on;
    this.toggle.textContent = on ? 'Hide controls' : 'Show controls';
  }

  /** Asked for, or closed, by the player. */
  show(on: boolean) {
    this.stage = 'settled';
    this.open = on;
    remember(!on);
  }

  /** A match begins, or this player enters one. */
  begin() {
    this.stage = 'new';
    this.open = false;
  }

  update(tick: number, counting: boolean) {
    if (this.stage === 'new') {
      this.open = !dismissed();
      // With under half the countdown left there is no time to read it.
      this.stage = tick < GO_TICK / 2 ? 'countdown' : 'settled';
    } else if (this.stage === 'countdown' && !counting) {
      this.stage = 'settled';
      this.open = false;
    }
  }
}

/** One card, shared by the match display that holds it and the menu that opens it. */
export const matchHelp = new MatchHelp();
