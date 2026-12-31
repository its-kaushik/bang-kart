import { segmentHitsBox } from '../../shared/collision';
import type { WeaponId } from '../../shared/combat/config';
import type { Fighter, World } from '../../shared/combat/types';
import type { KartState } from '../../shared/kart';
import { MATCH } from '../../shared/net/config';
import type { MemberView } from '../../shared/net/protocol';
import { endTick, GO_TICK, rank } from '../../shared/net/rules';
import { SIM } from '../../shared/tuning';
import { Vector3, type PerspectiveCamera } from 'three';
import { ICONS } from '../combat/icons';
import { seatColour } from '../screens/colours';
import { matchHelp } from '../screens/controls';
import { h } from '../screens/dom';
import { ordinal, scoreTable } from '../screens/screens';

const FEED = 5000;
const NAME_RANGE = 70;

/** What this display needs to know about a player. */
export type Racer = Pick<MemberView, 'id' | 'slot' | 'name' | 'connected' | 'fighter'> & Partial<Pick<MemberView, 'bot'>>;
/** One more name to show, over something that passes for a member's kart. See decoys/. */
export interface Double { key: number; fighter: number; kart: { x: number; y: number; z: number } }
interface Match { seconds: number; members: readonly Racer[] }

/** What a match adds to the combat HUD: clock, score, knockout feed, names over karts and the scoreboard. */
export class MatchHud {
  private clock = h('div', { class: 'm-clock card', role: 'timer' });
  private score = h('div', { class: 'm-score card' });
  private standings = h('ol', { class: 'm-standings card', 'aria-label': 'Standings, by KOs' });
  private net = h('div', { class: 'm-net card' });
  private feed = h('ul', { class: 'm-feed' });
  private count = h('div', { class: 'm-count', role: 'status' });
  private board = h('div', { class: 'm-board card', hidden: true });
  /** In a layer of its own under the combat HUD, so that no name ever covers a card. */
  private names = h('div', { class: 'm-names', 'aria-hidden': 'true', hidden: true });
  private root = h('div', { hidden: true }, this.clock, this.score, this.standings, this.net, this.feed, this.count, this.board);
  private tags = new Map<number, HTMLElement>();
  private seen = new Map<string, string>();
  private boardAt = 0;
  private point = new Vector3();

  /** Practice has its own display, without the help card that belongs to online play. */
  constructor(private practice = false) {
    this.root.id = practice ? 'practice-match' : 'match';
    this.names.id = practice ? 'practice-names' : 'match-names';
    if (!practice) this.board.before(matchHelp.root);
    document.body.append(this.root);
    document.getElementById('hud')!.before(this.names);
  }

  set visible(on: boolean) {
    this.root.hidden = this.names.hidden = !on;
    if (!on) this.scoreboard(false);
  }

  reset() {
    this.feed.replaceChildren();
    this.names.replaceChildren();
    this.tags.clear();
    this.seen.clear();
    this.count.textContent = '';
    if (!this.practice) matchHelp.begin();
  }

  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }

  scoreboard(open: boolean) {
    this.board.hidden = !open;
    this.boardAt = 0;
  }

  knockout(room: Pick<Match, 'members'>, attacker: number, target: number, weapon: WeaponId, you: number) {
    const who = (fighter: number) => {
      const m = room.members.find((o) => o.fighter === fighter);
      return h('b', { class: m?.id === you ? 'you' : '', style: m ? `--seat:${seatColour(m.slot)}` : undefined }, m?.name ?? 'Someone');
    };
    const icon = h('span', { class: 'm-icon' });
    icon.innerHTML = ICONS[weapon];
    const row = h('li', { class: 'card' }, ...(attacker === target ? [] : [who(attacker)]), icon, who(target));
    this.feed.prepend(row);
    while (this.feed.children.length > 5) this.feed.lastElementChild!.remove();
    setTimeout(() => row.remove(), FEED);
  }

  update(room: Match, world: Pick<World, 'tick' | 'fighters'>, you: number, pings: ReadonlyMap<number, number>, now: number) {
    const { tick } = world;
    const left = Math.max(0, Math.ceil((endTick(room.seconds) - Math.max(tick, GO_TICK)) / SIM.tickRate));
    const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (this.changed('clock', time)) {
      this.clock.textContent = time;
      this.clock.classList.toggle('late', left <= 10 && tick > GO_TICK);
    }
    const wait = Math.ceil((GO_TICK - tick) / SIM.tickRate);
    const count = wait > 0 ? String(Math.min(wait, MATCH.countdown)) : tick < GO_TICK + 45 ? 'GO!' : '';
    if (this.changed('count', count)) {
      this.count.textContent = count;
      this.count.classList.remove('on');
      void this.count.offsetWidth;
      this.count.classList.toggle('on', count !== '');
    }
    if (!this.practice) matchHelp.update(tick, count !== '');

    const rows = this.rows(room, world, pings);
    const mine = rows.find((r) => r.id === you);
    const line = mine ? `${mine.kos}/${mine.deaths}/${mine.rank}/${rows.length}` : '';
    if (this.changed('score', line) && mine) {
      this.score.replaceChildren(...[['KOs', mine.kos], ['Deaths', mine.deaths], ['Place', ordinal(mine.rank)]].map(([label, v]) => h('div', {}, h('b', {}, String(v)), h('span', {}, String(label)))));
    }
    // Everyone's knockouts at a glance. Hold Tab for deaths and ping.
    if (this.changed('standings', rows.map((r) => [r.id, r.name, r.rank, r.kos, r.away].join()).join(';'))) {
      this.standings.replaceChildren(...rows.map((r) => h('li', { class: `${r.id === you ? 'you' : ''} ${r.away ? 'away' : ''}` },
        h('span', {}, String(r.rank)), h('i', { style: `background:${seatColour(r.slot)}` }), h('b', {}, r.name), h('em', {}, String(r.kos)))));
    }
    const here = room.members.filter((m) => m.connected).length;
    const ping = Math.max(0, pings.get(you) ?? 0);
    if (this.changed('net', `${here}/${ping}`)) {
      this.net.replaceChildren(h('i', { class: ping > 180 ? 'bad' : ping > 100 ? 'fair' : 'good' }), h('span', {}, `${ping} ms`), h('span', {}, `${here} playing`));
    }
    if (!this.board.hidden && now - this.boardAt > 250) {
      this.boardAt = now;
      this.board.replaceChildren(h('h2', {}, 'Scoreboard'), scoreTable(rows, you));
    }
  }

  private rows(room: Match, world: Pick<World, 'fighters'>, pings: ReadonlyMap<number, number>) {
    return rank(room.members.flatMap((m) => {
      const f = world.fighters.find((o) => o.id === m.fighter);
      return f ? [{ id: m.id, slot: m.slot, name: m.name, kos: f.kos, deaths: f.deaths, bot: m.bot, ping: pings.get(m.id) ?? 0, away: !m.connected }] : [];
    }));
  }

  /** Turns the names of whoever has you in their sights red. */
  threaten(aims: (fighter: number) => boolean) {
    for (const [id, el] of this.tags) el.classList.toggle('aims', aims(id));
  }

  /**
   * Names over the other karts, hidden behind containers so they never give away an ambush. `unseen` leaves out whoever
   * is hidden. `doubles` get the very name of their driver. The player's own doubles get none, like the player.
   */
  tag(members: readonly Racer[], world: World, me: Fighter, shown: (f: Fighter) => KartState, camera: PerspectiveCamera, unseen: (id: number) => boolean = () => false, doubles: readonly Double[] = []) {
    const eye = camera.position;
    for (const [id, el] of this.tags) if (!members.some((m) => m.fighter === id) && !doubles.some((d) => d.key === id)) {
      el.remove();
      this.tags.delete(id);
    }
    for (const m of members) {
      if (!m.fighter || m.fighter === me.id) continue;
      const f = world.fighters.find((o) => o.id === m.fighter);
      this.place(m, m.fighter, f?.alive && !unseen(f.id) ? shown(f) : null, world, eye, camera);
      for (const d of doubles) if (d.fighter === m.fighter) this.place(m, d.key, d.kart, world, eye, camera);
    }
  }

  private place(m: Racer, id: number, at: { x: number; y: number; z: number } | null, world: World, eye: Vector3, camera: PerspectiveCamera) {
    let el = this.tags.get(id);
    if (!el) {
      el = h('span', { style: `--seat:${seatColour(m.slot)}` }, h('b', {}, m.name));
      this.tags.set(id, el);
      this.names.append(el);
    }
    let on = !!at;
    if (at) {
      const { x, y, z } = at;
      const d = Math.hypot(x - eye.x, z - eye.z);
      this.point.set(x, y + 2.75, z).project(camera);
      on = this.point.z < 1 && Math.abs(this.point.x) < 1.1 && d < NAME_RANGE
        && !world.arena.solids.some((s) => s.height > 2 && segmentHitsBox(eye.x, eye.y, eye.z, x, y + 1.2, z, s, 0));
      const scale = Math.min(1, Math.max(0.68, 16 / d));
      el.style.transform = `translate(${(((this.point.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - this.point.y) / 2) * innerHeight).toFixed(1)}px) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
    }
    el.style.visibility = on ? 'visible' : 'hidden';
  }
}
