import type { PerspectiveCamera } from 'three';
import type { Fighter, World } from '../../shared/combat/types';
import type { KartState } from '../../shared/kart';
import { MATCH } from '../../shared/net/config';
import { endTick, GO_TICK, held } from '../../shared/net/rules';
import { SIM } from '../../shared/tuning';
import { dangerTo } from './danger';
import { MatchHud, type Double, type Racer } from '../net/matchHud';
import { h } from '../screens/dom';

export const PRACTICE_MATCH = {
  /** Seconds, without the countdown. */
  seconds: 180,
  /** Knockouts that win at once, for either side. */
  target: 10,
  /** Seconds between your knockouts for them to count as a streak. */
  streak: 5,
  /** Warn of a rocket this many seconds before it arrives, and of a grenade this near. */
  rocket: 1,
  grenade: 7,
} as const;

const STREAK = ['', '', 'Double KO!', 'Triple KO!'];

interface Setup {
  world: World;
  player: Fighter;
  rivals: readonly Fighter[];
  shown(f: Fighter): KartState;
  camera: PerspectiveCamera;
  /** Hidden from the player: no name over it. */
  unseen(id: number): boolean;
  /** Everything else that has to carry a rival's name. */
  doubles(): readonly Double[];
  shout(text: string): void;
  sound(id: string): void;
  rematch(): void;
  harder(): void;
  leave(): void;
}

/** You against the squad, with the clock, countdown, feed and names of an online match. */
export class PracticeMatch {
  private hud = new MatchHud(true);
  private mine = h('b', {}, '0');
  private theirs = h('b', {}, '0');
  private versus = h('div', { class: 'p-versus' }, h('div', { class: 'card you' }, h('span', {}, 'You'), this.mine), h('div', { class: 'card' }, this.theirs, h('span', {}, 'Rivals')));
  private result = h('div', { id: 'practice-result', role: 'dialog', 'aria-label': 'Result', hidden: true });
  private racers: Racer[] = [];
  private begun = 0;
  private counted = 0;
  private chain = 0;
  private last = -Infinity;
  private running = false;
  private over = false;

  constructor(private s: Setup) {
    document.getElementById('practice-match')!.append(this.versus);
    document.body.append(this.result);
  }

  private get tick() {
    return this.s.world.tick - this.begun;
  }

  /** Nobody drives or fires during the countdown, or once it is decided. */
  get held(): boolean {
    return this.running && (this.over || held(this.tick + 1));
  }

  get finished() {
    return this.running && this.over;
  }

  start() {
    const { world, player, rivals } = this.s;
    this.begun = world.tick;
    this.running = true;
    this.over = false;
    this.counted = this.chain = 0;
    this.last = -Infinity;
    player.kos = player.deaths = 0;
    // In the order of the seat colours that match each dummy's paint.
    const slots = [5, 3, 6, 2, 7];
    this.racers = [player, ...rivals].map((f, i) => ({ id: f.id, fighter: f.id, name: f.name, slot: i ? slots[(i - 1) % slots.length] : 0, connected: true }));
    this.hud.reset();
    this.hud.visible = true;
    this.result.hidden = true;
    document.body.classList.add('sparring');
  }

  stop() {
    this.running = false;
    this.hud.visible = false;
    this.result.hidden = true;
    document.body.classList.remove('sparring');
  }

  /** Call after each tick, while its events are still there. */
  ticked() {
    if (!this.running || this.over) return;
    const { world, player, shout, sound } = this.s;
    const { tick } = this;
    const count = Math.ceil((GO_TICK - tick) / SIM.tickRate);
    if (count !== this.counted && count >= 0 && count <= MATCH.countdown) {
      this.counted = count;
      sound(count ? 'ui_select' : 'ui_confirm');
    }
    for (const e of world.events) {
      if (e.type !== 'ko') continue;
      this.hud.knockout({ members: this.racers }, e.attacker, e.target, e.weapon, player.id);
      if (e.target === player.id) this.chain = 0;
      else if (e.attacker === player.id) {
        this.chain = tick - this.last <= PRACTICE_MATCH.streak * SIM.tickRate ? this.chain + 1 : 1;
        this.last = tick;
        if (this.chain > 1) shout(STREAK[this.chain] ?? 'Rampage!');
      }
    }
    if (tick >= endTick(PRACTICE_MATCH.seconds) || Math.max(player.kos, player.deaths) >= PRACTICE_MATCH.target) this.finish();
  }

  private finish() {
    const { player, rivals, rematch, harder, leave, sound } = this.s;
    this.over = true;
    this.score();
    const [won, drawn] = [player.kos > player.deaths, player.kos === player.deaths];
    const best = [...rivals].sort((a, b) => b.kos - a.kos)[0];
    const button = (key: string, text: string, act: () => void, main = false) =>
      h('button', { type: 'button', class: main ? 'main' : '', onclick: act }, h('kbd', {}, key), text);
    this.result.replaceChildren(h('div', { class: 'card' },
      h('h2', {}, won ? 'You win!' : drawn ? 'Draw' : 'Rivals win'),
      h('p', { class: 'p-final' }, `${player.kos} – ${player.deaths}`),
      h('p', {}, best?.kos ? `${best.name} got you most, ${best.kos} ${best.kos === 1 ? 'time' : 'times'}` : 'Nobody knocked you out'),
      button('Enter', 'Rematch', rematch, true), button('B', 'Change difficulty', harder), button('O', 'Free practice', leave)));
    this.result.hidden = false;
    sound('ui_confirm');
  }

  danger(): string {
    const { world, player } = this.s;
    return !this.running || this.over || !player.alive ? '' : dangerTo(world, player, PRACTICE_MATCH);
  }

  frame(aims: (fighter: number) => boolean) {
    if (!this.running) return;
    const { world, player, shown, camera } = this.s;
    const { tick } = this;
    if (!this.over) {
      this.score();
      this.hud.update({ seconds: PRACTICE_MATCH.seconds, members: this.racers }, { tick, fighters: world.fighters }, player.id, NO_PINGS, performance.now());
    }
    this.hud.tag(this.racers, world, player, shown, camera, this.s.unseen, this.s.doubles());
    this.hud.threaten(this.over ? () => false : aims);
  }

  /** Stops with the match, so a late blast cannot change the result on screen. */
  private score() {
    const { player } = this.s;
    for (const [el, n] of [[this.mine, player.kos], [this.theirs, player.deaths]] as const) if (el.textContent !== String(n)) el.textContent = String(n);
  }
}
const NO_PINGS: ReadonlyMap<number, number> = new Map();
