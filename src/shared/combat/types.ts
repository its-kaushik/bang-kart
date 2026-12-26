import type { KartEvents, KartInput, KartState } from '../kart';
import type { Trick } from '../flight';
import type { FlipKind } from '../jump';
import type { Dome, PadKind, PadPoint, PickupPoint, Solid, Spawn } from '../map';
import type { Relief } from '../relief';
import type { WeaponId } from './config';

export interface CombatInput extends KartInput {
  /** True while the fire control is held. */
  fire: boolean;
  /** True while the defence control is held. Not sent online. */
  guard?: boolean;
}

/** A second slot, for defence only. Its fields mean the same as the ones on Fighter. */
export interface GuardSlot {
  weapon: WeaponId | null;
  ammo: number;
  cooldown: number;
  announced: boolean;
  /** Defence was held on the previous tick. */
  held: boolean;
}

export interface Fighter {
  id: number;
  name: string;
  kart: KartState;
  /** Wall contact this tick, for effects. */
  contact: KartEvents;
  hp: number;
  alive: boolean;
  /** Dropped out of an online match. Off the track, and never respawns until they return. */
  away: boolean;
  /** Ticks left before respawning. */
  respawn: number;
  /** Ticks of spawn protection left. */
  protection: number;
  /** The only slot, or the attack slot when there is a `guard` as well. */
  weapon: WeaponId | null;
  /** The defence slot. Null for a kart with one slot for everything, as online. */
  guard: GuardSlot | null;
  /** Rounds for counted weapons, ticks for the flamethrower and shield. */
  ammo: number;
  /** Ticks until the weapon can fire again. */
  cooldown: number;
  /** Ticks of active shield left. */
  shield: number;
  flaming: boolean;
  /** The flame sound and effect are on. Follows `flaming`, and reports each change once. */
  flameOn: boolean;
  /** Ticks of unbroken fire. Widens the flame cone. */
  heat: number;
  /** Ticks into a bat swing, or zero. */
  swing: number;
  /** What this swing has already hit. */
  struck: number[];
  /** Counts pickups, so each one can be told apart. Never goes back. */
  uses: number;
  /** This item has had its activation cue. */
  announced: boolean;
  /** Ticks of burning left, and who gets the credit. */
  burn: number;
  burnFrom: number;
  /** Ticks for which a directly lit kart keeps leaving fire. */
  trailing: number;
  /** In someone's flames this tick, so the burn waits. */
  scorched: boolean;
  /** Fire was held on the previous tick. Single shots need a fresh press. */
  fireHeld: boolean;
  /** Who last rammed this kart in this life, and on which tick. Zero for nobody. Only the server's copy counts. */
  rammedBy: number;
  rammedAt: number;
  /** Tricks landed lately, and what they paid. Only the server's copy counts, and it is never sent. */
  stunts: StuntLog;
  kos: number;
  deaths: number;
  /** False for practice dummies, which leave crates to players. */
  collects: boolean;
  /** Fixed respawn point, or null to pick a clear one. */
  home: Spawn | null;
}

export interface StuntLog {
  /** The last kind of trick landed, and how many times in a row. */
  kind: string;
  run: number;
  /** Ticks driven since without leaving the ground. */
  calm: number;
  /** Stunt fuel added, and the world tick it was added on. Only what still counts towards the limit. */
  paid: { tick: number; fuel: number }[];
}

export interface Projectile {
  id: number;
  kind: 'rocket' | 'grenade';
  owner: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  /** Speed it was first launched at. Caps how far bats can speed it up. */
  launch: number;
}

export interface Mine {
  id: number;
  owner: number;
  x: number;
  y: number;
  z: number;
  /** Only while sliding from a horn blast. */
  vx: number;
  vz: number;
  age: number;
  /** Its owner has driven clear, so it can now catch them too. */
  ownerLeft: boolean;
}

/** A patch of burning floor. Lights karts, but never deals damage itself. */
export interface Fire {
  id: number;
  /** Whoever lit the kart that left it. They are safe from it, and get the credit. */
  owner: number;
  /** The kart that left it, which cannot relight itself. */
  victim: number;
  x: number;
  y: number;
  z: number;
  age: number;
}

export interface Pickup {
  id: number;
  x: number;
  y: number;
  z: number;
  /** Ticks until it returns. Zero means ready. */
  wait: number;
  /** What is inside, once drawn. Usually that happens on collection. See revealCrates. */
  holds: WeaponId | null;
}

/** A boost pad. Shared by everyone, and nothing to do with crates. */
export interface Pad {
  id: number;
  kind: PadKind;
  x: number;
  y: number;
  z: number;
  /** Ticks until it works again. Zero means ready. */
  wait: number;
}

export interface PendingDamage {
  target: number;
  attacker: number;
  weapon: WeaponId;
  amount: number;
  /** Where the damage came from. */
  x: number;
  z: number;
  /** Lingering burn rather than a hit. */
  burn: boolean;
}

/** Why fuel was paid out. */
export type RewardReason = 'ko' | 'deflect' | 'ram';
export type PendingReward =
  | { fighter: number; reason: RewardReason; /** A knockout scored while off the ground. */ air?: true }
  | { fighter: number; reason: 'stunt'; trick: Trick; clean: boolean; x: number; y: number; z: number }
  | { fighter: number; reason: 'dodge'; rocket: number; x: number; y: number; z: number };

/** A rocket that would have hit a kart if it had not jumped or flipped. Kept only where damage is settled, and never sent. */
export interface Dodge {
  rocket: number;
  fighter: number;
  /** Whose it was and which way it flew, to tell a rocket that was turned round. */
  owner: number;
  vx: number;
  vz: number;
  /** Closest it has come to the hit volume, in metres. */
  near: number;
  passed: boolean;
  /** Paid, or no longer worth anything. */
  over: boolean;
}

/** Two karts that have rammed and not yet kept apart for long enough to do it again. `a` is the lower id. */
export interface RamPair {
  a: number;
  b: number;
  /** Ticks apart still to go. */
  wait: number;
}

/** What happened during one tick, for effects and the HUD. Never feeds back into the simulation. */
export type CombatEvent =
  | { type: 'pickup'; pickup: number; fighter: number; weapon: WeaponId }
  | { type: 'pickupReady'; pickup: number }
  /** `fuel` is what it added, which is less than the pad holds when the tank was nearly full. */
  | { type: 'padTaken'; pad: number; fighter: number; fuel: number }
  | { type: 'padReady'; pad: number }
  /** Shift was let go after a drift. Exactly one per drift that earned a tier, from 1 to 3. */
  | { type: 'driftBoost'; fighter: number; tier: number }
  /** Q was pressed: off the ground, or a `second` jump in the air. The place is where the wheels were. */
  | { type: 'jump'; fighter: number; second: boolean; x: number; y: number; z: number }
  /** Q was pressed in the air with a direction. The direction is relative to the nose. */
  | { type: 'flip'; fighter: number; flip: FlipKind; x: number; y: number; z: number }
  /** Wheels down on the floor, a deck or a roof, after a jump or a fall. `speed` is how fast it met the ground, in m/s. */
  | { type: 'land'; fighter: number; speed: number; x: number; y: number; z: number }
  | { type: 'fire'; fighter: number; weapon: WeaponId }
  /** One machine-gun round, from the muzzle to where it stopped. */
  | { type: 'shot'; fighter: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; hit: 'kart' | 'solid' | 'none' }
  | { type: 'bounce'; x: number; y: number; z: number; speed: number }
  | { type: 'explosion'; weapon: WeaponId; x: number; y: number; z: number; radius: number }
  | { type: 'mineExpired'; x: number; y: number; z: number }
  | { type: 'damage'; target: number; attacker: number; weapon: WeaponId; amount: number; x: number; z: number; burn: boolean }
  /** Damage stopped by a shield or spawn protection. */
  | { type: 'blocked'; target: number; attacker: number; weapon: WeaponId; x: number; z: number }
  | { type: 'ko'; target: number; attacker: number; weapon: WeaponId; vx: number; vz: number }
  | { type: 'respawn'; fighter: number }
  /** First use of an item. Exactly one per pickup. */
  | { type: 'activate'; fighter: number; weapon: WeaponId }
  /** `late` is seconds after the ideal moment, negative when early. Only a returned shot can be perfect. */
  | { type: 'batHit'; fighter: number; target: 'rocket' | 'grenade' | 'kart'; perfect: boolean; late: number; x: number; y: number; z: number }
  | { type: 'batMiss'; fighter: number; early: boolean }
  /** One thing moved by a horn. The blast itself is its `fire` event. */
  | { type: 'hornPush'; fighter: number; target: 'rocket' | 'grenade' | 'mine' | 'kart'; x: number; y: number; z: number }
  | { type: 'flameStart'; fighter: number }
  | { type: 'flameStop'; fighter: number }
  | { type: 'ignite'; target: number; attacker: number; source: 'flame' | 'trail' }
  | { type: 'weaponEmpty'; fighter: number; weapon: WeaponId }
  /**
   * A boosting kart drove into another. Comes on top of the `bump` for the same contact, once per incident.
   * `side` is the part of the target that was hit. (nx, nz) points from attacker to target. `speed` is how fast they closed,
   * and `knock` the speed added to the target beyond the bump. `mutual` means both rammed and both recoil, with the faster
   * as attacker. `over` means the attacker was in emergency thrust.
   */
  | { type: 'ram'; attacker: number; target: number; side: 'rear' | 'side' | 'front'; mutual: boolean; over: boolean; speed: number; knock: number; x: number; y: number; z: number; nx: number; nz: number }
  /** `fuel` is what it added, which is 0 on a full tank. Only the server pays. */
  | { type: 'boostReward'; fighter: number; reason: RewardReason; fuel: number; /** Only on a `ko` scored while off the ground. */ air?: true }
  /**
   * One landing's tricks, paid together. `fuel` is all of it, and 0 on a full tank. Only the server pays, so it comes once.
   * `share` is what is left of the reward for a trick done again and again, from 1 to 0. `capped` means the limit on stunt
   * fuel held some of it back. Either can make `fuel` 0 while the tank is not full. The place is where it landed.
   */
  | { type: 'stunt'; fighter: number; trick: Trick; clean: boolean; fuel: number; share: number; capped: boolean; x: number; y: number; z: number }
  /** A perfect dodge, once the rocket is gone. `fuel` as above, `rocket` is the id it had, and the place is the kart's. Only from the server. */
  | { type: 'dodge'; fighter: number; rocket: number; fuel: number; x: number; y: number; z: number }
  | { type: 'bump'; a: number; b: number; x: number; y: number; z: number; speed: number };

export interface Arena {
  /** What karts drive into. */
  solids: readonly Solid[];
  /** The same solids for shots. The perimeter has no top, so nothing leaves the arena. */
  cover: readonly Solid[];
  spawns: readonly Spawn[];
  pickups: readonly PickupPoint[];
  pads: readonly PadPoint[];
  relief?: Relief;
  /** What only karts in the air can touch. See ArenaMap. */
  overhead?: readonly Solid[];
  airspace?: readonly Solid[];
  domes?: readonly Dome[];
}

/** Whole combat state. Everything except `arena` is plain data that can be cloned or sent. */
export interface World {
  arena: Arena;
  tick: number;
  rng: number;
  /** Crate odds for this world alone. Without them it uses the ones in PICKUPS. */
  odds?: Readonly<Record<WeaponId, number>>;
  nextId: number;
  fighters: Fighter[];
  projectiles: Projectile[];
  mines: Mine[];
  fires: Fire[];
  pickups: Pickup[];
  pads: Pad[];
  /** Damage found this tick. Settled together, so order never decides who survives. */
  pending: PendingDamage[];
  /** Fuel earned this tick. Paid by the server alone, so a replay cannot pay twice. */
  rewards: PendingReward[];
  rams: RamPair[];
  dodges: Dodge[];
  events: CombatEvent[];
}
