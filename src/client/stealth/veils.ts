import { lookOf, unseen, type Look, type StealthView } from './view';

/** Seconds for the cloth to go on, and to come off. */
const ON = .32, OFF = .16;
export interface Veil { look: Look; /** How far the cloth is on, from 0 to 1. */ on: number; /** For the owner in the last second: how clearly they still see themselves. */ strength: number }

/** Who is hidden from the player, read once per drawn frame so that kart, name, bar, marks and sounds all agree. */
export class Veils {
  private now = new Map<number, Veil>();
  private hidden = new Set<number>();

  update(dt: number, view: StealthView, me: number, calm = false) {
    this.hidden.clear();
    for (const c of view.cloaks) {
      const look = lookOf(c, me);
      if (unseen(view, c.fighter, me)) this.hidden.add(c.fighter);
      let v = this.now.get(c.fighter);
      // Someone who joins, or gets the news late, never sees it happen.
      if (!v) this.now.set(c.fighter, v = { look, on: c.left < c.total - .5 ? 1 : 0, strength: 1 });
      v.look = look;
      v.on = look === 'plain' ? Math.max(0, v.on - dt / OFF) : Math.min(1, v.on + dt / ON);
      const late = c.left < 1 && look === 'ghost';
      v.strength = !late ? 1 : calm ? 1.35 : 1.15 + .75 * Math.sign(Math.sin(c.left * Math.PI * 6));
    }
    for (const [id, v] of this.now) {
      if (view.cloaks.some((c) => c.fighter === id)) continue;
      v.look = 'plain';
      v.on -= dt / OFF;
      if (v.on <= 0) this.now.delete(id);
    }
  }
  of(id: number): Veil | null { return this.now.get(id) ?? null; }
  /** Leave it out of everything that points at karts. */
  has(id: number) { return this.hidden.has(id); }
  drop(id: number) { this.now.delete(id); this.hidden.delete(id); }
  clear() { this.now.clear(); this.hidden.clear(); }
}
