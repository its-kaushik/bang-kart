import type { Fighter } from '../../shared/combat/types';
import type { FighterView, Mask } from '../combat/fighterView';
import { isDouble, type DecoyView, type TroupeView } from './view';

/** How hard a kart has to be stopped in one tick, in m/s, to have run into something. */
const KNOCK = 3;
/** Seconds after a swap before a fake weapon may appear on the body that got its new driver. */
const PAUSE = .6;

/** One double, dressed up as a fighter, so that everything that draws and hears a kart takes it as one. */
interface Actor { fighter: Fighter; troupe: number; owner: number; slot: number; vx: number; vz: number }
/** What a body showed when its driver changed, for as long as that has to be kept up. */
interface Face extends Mask { /** What its driver really had when last looked at. */ real: number; held: Fighter['weapon']; since: number; troupe: number }

export interface Changes {
  /** New doubles, by key. */
  came: readonly Fighter[];
  gone: readonly number[];
  /** A real kart and one of its doubles have changed places. Everything kept for one has to go to the other. */
  traded: readonly (readonly [number, number])[];
}
const NOTHING: Changes = { came: [], gone: [], traded: [] };

/**
 * Stand-ins for the doubles, and the secret of a swap. A swap moves the driver and nothing else that can be seen: the
 * four bodies drive on, with the trails, marks, sounds, health bars and weapons that they had. So on a swap the two
 * bodies trade owners here, and nothing jumps.
 */
export class Company {
  private actors = new Map<number, Actor>();
  private slots = new Map<number, number>();
  private faces = new Map<number, Face>();
  /** Every double there is, as a fighter with the key as its number. The same objects from tick to tick. */
  readonly doubles: Fighter[] = [];

  /** Call right after each tick, and whenever the world has been replaced, before anything is drawn from it. */
  step(view: DecoyView, fighter: (id: number) => Fighter | undefined): Changes {
    if (!view.troupes.length && !this.actors.size && !this.slots.size) return NOTHING;
    const came: Fighter[] = [], gone: number[] = [], traded: [number, number][] = [];
    for (const t of view.troupes) {
      const owner = fighter(t.fighter), was = this.slots.get(t.id);
      this.slots.set(t.id, t.slot);
      if (!owner) continue;
      if (was !== undefined && was !== t.slot) {
        // Whoever is in the body that the driver was in is the one they changed places with.
        const other = t.doubles.find((d) => d.slot === was);
        if (other && this.actors.has(other.key)) { traded.push([owner.id, other.key]); this.swapFaces(t, owner, other.key); }
      }
      for (const d of t.doubles) {
        let a = this.actors.get(d.key);
        if (!a) {
          a = { fighter: { ...owner, id: d.key, contact: { ...owner.contact, impact: 0, scrape: 0 } }, troupe: t.id, owner: owner.id, slot: d.slot, vx: d.kart.vx, vz: d.kart.vz };
          this.actors.set(d.key, a);
          this.doubles.push(a.fighter);
          came.push(a.fighter);
        }
        const f = a.fighter, knock = a.slot === d.slot ? Math.hypot(d.kart.vx - a.vx, d.kart.vz - a.vz) : 0;
        Object.assign(f, { kart: d.kart, hp: d.hp, weapon: d.weapon, ammo: d.weapon ? 1 : 0, alive: true, burn: owner.burn, flaming: false, shield: 0, protection: owner.protection });
        // The rules keep no contacts for doubles. A kart that stops dead has hit something, and has to be seen and heard to.
        Object.assign(f.contact, { impact: knock > KNOCK ? knock : 0, scrape: 0, px: d.kart.x + Math.sign(a.vx) * .9, pz: d.kart.z + Math.sign(a.vz) * .9 });
        a.slot = d.slot;
        [a.vx, a.vz] = [d.kart.vx, d.kart.vz];
      }
    }
    for (const [key, a] of this.actors) {
      if (view.troupes.some((t) => t.id === a.troupe && t.doubles.some((d) => d.key === key))) continue;
      this.actors.delete(key);
      this.faces.delete(key);
      this.doubles.splice(this.doubles.indexOf(a.fighter), 1);
      gone.push(key);
    }
    for (const id of this.slots.keys()) if (!view.troupes.some((t) => t.id === id)) {
      this.slots.delete(id);
      for (const [key, face] of this.faces) if (face.troupe === id) this.faces.delete(key);
    }
    for (const [key, face] of this.faces) this.keepUp(face, isDouble(key) ? this.actors.get(key)?.fighter : fighter(key), key);
    return came.length || gone.length || traded.length ? { came, gone, traded } : NOTHING;
  }

  private swapFaces(t: TroupeView, owner: Fighter, key: number) {
    const double = this.actors.get(key)!.fighter, d = t.doubles.find((o) => o.key === key)!;
    // A hit can come in the same step as the swap. It belongs to the body that took it.
    double.hp = d.hp;
    const worn = (f: Fighter) => this.faces.get(f.id) ?? { hp: f.hp, weapon: isDouble(f.id) ? f.weapon : null };
    const [mine, theirs] = [worn(owner), worn(double)];
    this.faces.set(owner.id, { hp: theirs.hp, weapon: theirs.weapon, real: owner.hp, held: null, since: 0, troupe: t.id });
    this.faces.set(key, { hp: mine.hp, weapon: mine.weapon, real: d.hp, held: d.weapon, since: 0, troupe: t.id });
  }

  /** A body loses what its driver really loses, from where its bar stood. */
  private keepUp(face: Face, f: Fighter | undefined, key: number) {
    if (!f) return;
    face.since += 1 / 60;
    // Down to a sliver. An empty bar on a kart that drives on would be a tell.
    face.hp = Math.min(100, Math.max(f.hp > 0 ? 4 : 0, face.hp + f.hp - face.real));
    face.real = f.hp;
    if (!isDouble(key)) return;
    if (f.weapon !== face.held) { face.held = face.weapon = f.weapon as Mask['weapon']; }
    // It carried one before the swap. On this body it has to be picked up again, as far as anyone can see.
    else if (face.since > PAUSE) face.weapon = f.weapon as Mask['weapon'];
  }

  /** What this body shows in place of the truth, or null. */
  mask(key: number): Mask | null { return this.faces.get(key) ?? null; }
  /** Whose double this is. */
  ownerOf(key: number) { return this.actors.get(key)?.owner ?? null; }
  of(fighter: number): Fighter[] { return this.doubles.filter((f) => this.actors.get(f.id)!.owner === fighter); }
  find(key: number) { return this.actors.get(key)?.fighter ?? null; }
  clear() {
    const keys = [...this.actors.keys()];
    this.actors.clear(); this.slots.clear(); this.faces.clear();
    this.doubles.length = 0;
    return keys;
  }
}

/** Karts for the doubles, kept by colour, because a kart is slow to build and quick to repaint. */
export class Wardrobe {
  private free = new Map<number, FighterView[]>();
  made = 0;
  constructor(private make: (paint: number, accent: number) => FighterView) {}
  take(paint: number, accent: number) {
    const had = this.free.get(paint)?.pop();
    if (!had) this.made++;
    return had ?? this.make(paint, accent);
  }
  give(view: FighterView) {
    view.hide();
    const all = this.free.get(view.paint);
    if (all) all.push(view); else this.free.set(view.paint, [view]);
  }
}
