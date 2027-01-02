import type { KartEvents, KartInput, KartState } from '../kart';
import type { Trick } from '../flight';
import type { FlipKind } from '../jump';
import type { ArenaMap, Dome, PadKind, PadPoint, PickupPoint, Solid, Spawn } from '../map';
import type { Relief } from '../relief';
import type { WeaponId } from './config';

export interface CombatInput extends KartInput {
  /** True while the fire control is held. */
  fire: boolean;
  /** Calls the airstrike being aimed. Only on the tick it is confirmed. Letting go of fire never does that by itself. */
  strike?: StrikeOrder;
  /** Changes places with one of this driver's doubles. Only on the tick it is confirmed, and never just because fire is down. */
  swap?: SwapOrder;
  /** Only from the server: fire really went down or up this many ticks ago, and the news of it came late. */
  late?: number;
  /** Only from the server: nothing has arrived for this tick, or something that contradicts it has, so fire is only thought to be down. */
  unsure?: boolean;
}

export type HeldKind = 'rocket' | 'grenade' | 'controlUday' | 'bomb';
/** A shot held by Ruko. It is out of the world, and none of its time runs. */
export interface HeldShot {
  /** The same as in flight. */
  id: number;
  kind: HeldKind;
  /** Who first fired it. */
  from: number;
  age: number;
  /** How fast it goes on. */
  speed: number;
  launch: number;
  bomb?: { strike: number; index: number };
}

/** Ruko Zara, Sabar Karo, switched on. */
export interface Ruko {
  id: number;
  /** The world tick on which it lets everything go by itself. */
  until: number;
  /** Ticks of the press so far, or 0. SPENT for a long one that found nothing. */
  held: number;
  /** Oldest first. */
  shots: HeldShot[];
}

/** The next crate doubled, or what came of it. The kart keeps its one slot, with one copy in it at a time. */
export interface Stack {
  /** The investment. The same from arming to the last copy. */
  id: number;
  /** Waiting for a crate, prize in hand but not decided, or decided. */
  stage: 'armed' | 'offer' | 'kept';
  /** Complete uses left, with the one in the slot. */
  copies: number;
  /** Starting `Fighter.ammo` of one copy. */
  full: number;
  /** Ticks of the gamble so far, or 0. */
  held: number;
  /** Fire has to come up before it counts for the weapon. */
  lock: boolean;
}
export type Outcome = 'jackpot' | 'safe' | 'scammed' | 'bankrupt';

/** A cable from one kart to another. It has the id of the hook that latched. One per kart, at either end. */
export interface Tow {
  id: number;
  owner: number;
  target: number;
  /** The world ticks on which it latched, and on which it lets go by itself. */
  at: number;
  until: number;
  /** Length of the cable as it latched. It is reeled in from there. See `cableLength`. */
  from: number;
}

/** Utha Le Re Baba: everyone it has lifted, for as long as gravity is reduced. After that, only for as long as its dive goes on. */
export interface Lift {
  id: number;
  owner: number;
  /** The world ticks on which it was called, and on which ordinary gravity is back. */
  at: number;
  until: number;
  /** Who is in it, with the owner. Nobody joins later. */
  members: number[];
  slam: Slam | null;
}

/** A slam that can no longer be called off. */
export interface Slam {
  /** The world ticks on which it was locked, and on which hanging in the air ends. */
  at: number;
  go: number;
  /** Where it should land. `y` is the surface. */
  x: number;
  y: number;
  z: number;
  /** The kart it has come down on, which is settled at the landing. 0 for nobody. */
  struck: number;
}

/** Anything an attack can meet: a fighter, or a double of one. See bodies.ts. */
export interface Body {
  id: number;
  kart: KartState;
  alive: boolean;
  /** Karts on one side do not hurt each other. */
  team?: number;
}

/** Mr. India: this kart is hidden. Ask `isHidden`, which also knows when something shows it. */
export interface Cloak {
  id: number;
  /** The world tick on which it wears off. A dash that has begun is still finished. */
  until: number;
  dash: Dash | null;
}

/** An attack out of hiding that can no longer be called off. */
export interface Dash {
  /** The world tick it was committed on. */
  at: number;
  /** The way it goes, whatever the kart does until then. */
  nx: number;
  ny: number;
  nz: number;
  /** The kart or double it has just met, until the end of that tick. A browser keeps it until the server has answered. 0 for nobody. */
  struck: number;
}

/** Teen Guna Lagaan. The doubles are not fighters: they score nothing, own nothing and hurt nobody. */
export interface Split {
  /** The three ids after it are those of its doubles. */
  id: number;
  owner: number;
  /** The world tick on which it is over. */
  until: number;
  /** Which of the four visible bodies, 0 to 3, the real kart is. Changes places with that of a double in a swap. */
  slot: number;
  /** The one swap has been used. */
  swapped: boolean;
  doubles: Double[];
  /** Those that have found no room yet. Only where that is decided, and never sent. */
  waiting: { id: number; slot: number; role: number }[];
}

/** A copy of a kart, for show. */
export interface Double extends Body {
  owner: number;
  slot: number;
  /** What it likes to do: 0 chases, 1 goes for crates and pads, 2 gets away. */
  role: number;
  /** What its health bar shows. Real hits take from it. */
  hp: number;
  /** A fake pickup it is showing. */
  weapon: FakeKind | null;
  /** The keys it is pressing. */
  input: KartInput;
  /** The lift it was caught in, or 0. */
  lifted: number;
  /** A hook has it, until that tick. */
  tow: { by: number; until: number } | null;
  /** What it is up to. Only where it is decided, and never sent. */
  mind?: Mind;
}

/** The plans of one double. Plain data, like everything else in a world. */
export interface Mind {
  thinkAt: number;
  /** The crate or pad it is going to, and the point on the way. */
  place: number;
  to: [number, number] | null;
  /** When it last chose where to go. */
  chosenAt: number;
  still: number;
  backing: number;
  jumpAt: number;
  jumps: number;
  slideAt: number;
  armAt: number;
  fireAt: number;
  shots: number;
}

export type FakeKind = 'rocket' | 'grenade';
/** A shot of a double. It looks and flies like a real one, and is never in `World.projectiles`. */
export interface Fake { id: number; owner: number; kind: FakeKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number }

/** Which double to change places with, and the split it belongs to. See `swapOrder`. */
export interface SwapOrder { token: number; target: number }

/** A real hit on a double, until the end of the tick. */
export interface Wasted { double: number; attacker: number; weapon: WeaponId; amount: number; x: number; z: number; dash?: true }

/** A kart that was thrown off a cable, for as long as it can still hurt somebody. */
export interface Fling { /** The cable it was thrown off. */ tow: number; by: number; /** The world tick on which that is over at the latest. */ until: number }

/** Maaro Mujhe Maaro, switched on. */
export interface Absorb {
  id: number;
  /** The world tick on which it goes off by itself. */
  until: number;
  /** Damage taken in, from 0 to MAARO.most. Only the server adds to it. */
  charge: number;
  /** Ticks of the second press so far, or 0. From MAARO.hold on, letting go fires the blast instead of the burst. */
  held: number;
}

/** Where an airstrike should go, and which aim it belongs to. See `strikeOrder`. */
export interface StrikeOrder { /** `Fighter.aims` at the time. */ token: number; x: number; z: number; yaw: number }

/** Swapped steering. Kept through the immunity that follows. Only the server hands it out. */
export interface ControlEffect {
  /** The same as the shot that hit. */
  id: number;
  attacker: number;
  /** The last world tick with steering reversed. */
  until: number;
  /** Where the victim was. The fake crates follow from this. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** One bit for each fake crate already driven through. */
  popped: number;
}

/** An airstrike that has been called. Whoever called it can no longer stop it. */
export interface Strike {
  /** Bomb i is projectile id + 1 + i. */
  id: number;
  owner: number;
  /** The world tick it was called on. */
  at: number;
  x: number;
  z: number;
  yaw: number;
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
  /** Ticks left before respawning. With `manualRespawn` it rests at zero until fire is pressed. */
  respawn: number;
  /** Comes back on a fresh press of fire once the wait is over, and not by itself. For people, not bots or dummies. Never sent. */
  manualRespawn: boolean;
  /** Ticks of spawn protection left. */
  protection: number;
  weapon: WeaponId | null;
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
  /** Times the chappal in the slot has been caught. Its `ammo` is 1 in the hand and 0 in the air. */
  catches: number;
  /** Fire held with an airstrike in the slot, or null. `held` counts ticks since the press. `yaw` is set as aiming opens. */
  aim: { held: number; yaw: number } | null;
  /** Counts aims, so that a late confirmation cannot be taken for a new one. Never goes back. */
  aims: number;
  control: ControlEffect | null;
  absorb: Absorb | null;
  ruko: Ruko | null;
  stack: Stack | null;
  flung: Fling | null;
  cloak: Cloak | null;
  /** Ticks without engine or rocket, after a dash that met nobody. */
  stall: number;
  /** Ticks for which no hook takes hold of this kart, after it got off a cable. */
  towRest: number;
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
  /** Fire was taken away by a menu, another window or a lost line, and has not been seen up since. Until then it is no fresh press for a tow or Maaro. */
  fireLost: boolean;
  /** Who last rammed this kart in this life, and on which tick. Zero for nobody. Only the server's copy counts. */
  rammedBy: number;
  rammedAt: number;
  /** Tricks landed lately, and what they paid. Only the server's copy counts, and it is never sent. */
  stunts: StuntLog;
  kos: number;
  deaths: number;
  /** False for practice dummies, which leave crates to players. */
  collects: boolean;
  /** Karts on the same side cannot hurt, burn or trip mines for each other. Only used in practice. */
  team?: number;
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

export type ShotKind = 'rocket' | 'grenade' | 'chappal' | 'parcel' | 'controlUday' | 'bomb' | 'hook';

/** What a chappal in the air needs on top of any other shot. */
export interface ChappalFlight {
  /** Who first threw it, whoever owns it now. */
  thrower: number;
  /** Going out, coming back, or batted away for good. See LEG. */
  leg: 0 | 1 | 2;
  catches: number;
  /** Its age when it turned back. */
  turned: number;
  /** Its thrower pressed too early, and cannot catch it any more. */
  fumbled: boolean;
  /** Karts this throw has already hit. */
  struck: number[];
}

/** A bomb stuck to a kart, or lying where that kart was lost. Only the server sticks it on or passes it. */
export interface Parcel {
  /** The same as the shot that stuck. */
  id: number;
  attacker: number;
  /** Who gets the credit: the last to pass it, or the attacker. */
  passer: number;
  /** Zero once it lies on the ground. */
  carrier: number;
  x: number;
  y: number;
  z: number;
  /** The world tick at which it goes off. */
  due: number;
  /** Ticks until it can be passed. */
  lock: number;
  /** Who it came from, until the two have been apart. Zero for nobody. */
  barred: number;
  passes: number;
}

export interface Projectile {
  id: number;
  kind: ShotKind;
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
  /** Only on a chappal. */
  chappal?: ChappalFlight;
  /** Only on a bomb from an airstrike. `turned` once a bat or a horn has sent it elsewhere. */
  bomb?: { strike: number; index: number; turned: boolean };
  /** Only on a hook, on the tick a bat or a horn knocks it away. Never sent. */
  swatted?: boolean;
  /** Who first fired it, once it belongs to somebody else. */
  from?: number;
  /** The world tick on which a Ruko let it go. From then on no Ruko can hold it again. */
  freed?: number;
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
  /** Takes all health there is, through any protection. */
  fatal?: true;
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

export type TowMiss = 'solid' | 'expired' | 'blocked' | 'immune' | 'busy' | 'swatted';
/** Time was up, something solid `cut` it, it was `stretched` too far, a `shield` or a `horn` broke it, or either kart was `lost`: knocked out, reset or gone. */
export type TowEnd = 'timeout' | 'cut' | 'stretched' | 'shield' | 'horn' | 'lost';

/** The owner was knocked out (`ko`) or is gone (`lost`), it `landed` before the dive began, was `thrown` off a cable, or was `spent` without meeting anything. */
export type SlamCancel = 'ko' | 'lost' | 'landed' | 'thrown' | 'spent';
export type LiftEnd = 'timeout' | 'slam' | 'ko' | 'lost';

/** It met a rival (`hit`), one with a `shield` or spawn protection (`protected`), a double (`clone`), something `solid`, or nobody (`miss`). */
export type DashOutcome = 'hit' | 'shield' | 'protected' | 'clone' | 'solid' | 'miss';
export type StealthEnd = 'timeout' | 'dash' | 'ko' | 'lost';
/** Time was up, all of them had popped (`spent`), or their driver was knocked out or is gone. */
export type SplitEnd = 'timeout' | 'spent' | 'ko' | 'lost';
/** The double is `gone` or held by a hook, the driver is on a cable or thrown (`tethered`) or `diving`, a deck or ramp is in between (`sealed`), a kart is in the way (`occupied`), or there is no room (`blocked`). */
export type SwapRefusal = 'gone' | 'tethered' | 'diving' | 'sealed' | 'occupied' | 'blocked';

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
  /** `shot` is the id of a thrown chappal, parcel, control shot or hook, of an airstrike, or of a use of Maaro, Ruko, Paisa, Utha, Mr. India or Teen Guna. */
  | { type: 'fire'; fighter: number; weapon: WeaponId; shot?: number }
  /** One machine-gun round, from the muzzle to where it stopped. */
  | { type: 'shot'; fighter: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; hit: 'kart' | 'solid' | 'none' }
  | { type: 'bounce'; x: number; y: number; z: number; speed: number }
  /** `source` is the id of a parcel, a bomb, or anything that a Ruko let go. */
  | { type: 'explosion'; weapon: WeaponId; x: number; y: number; z: number; radius: number; source?: number }
  /** A chappal met a rival. The harm it did comes as `damage` or `blocked`. */
  | { type: 'chappalHit'; shot: number; attacker: number; target: number; catches: number; x: number; y: number; z: number }
  /** `catches` includes this one. */
  | { type: 'chappalCatch'; shot: number; fighter: number; catches: number; x: number; y: number; z: number }
  /** It `missed` the hand and struck its thrower, was `lost` on the way, or was `spent`: gold, or batted, and done. */
  | { type: 'chappalEnd'; shot: number; fighter: number; reason: 'missed' | 'lost' | 'spent'; catches: number; x: number; y: number; z: number }
  | { type: 'parcelStick'; parcel: number; attacker: number; target: number; due: number; x: number; y: number; z: number }
  /** `refused` by a shield, spawn protection or a kart that already has one. */
  | { type: 'parcelMiss'; parcel: number; fighter: number; reason: 'solid' | 'expired' | 'refused'; x: number; y: number; z: number }
  | { type: 'parcelPass'; parcel: number; from: number; to: number; passes: number; x: number; y: number; z: number }
  | { type: 'parcelDrop'; parcel: number; fighter: number; x: number; y: number; z: number }
  | { type: 'controlHit'; shot: number; attacker: number; target: number; until: number; x: number; y: number; z: number }
  /** `blocked` by a shield or spawn protection, or `immune` because it was affected already. `target` is 0 when it met nobody. */
  | { type: 'controlMiss'; shot: number; fighter: number; target: number; reason: 'solid' | 'expired' | 'blocked' | 'immune'; x: number; y: number; z: number }
  /** The victim drove through a fake crate. Nobody else is told. */
  | { type: 'decoyPop'; fighter: number; control: number; index: number; x: number; y: number; z: number }
  /** An airstrike was accepted. Exactly one per strike, only from the server. */
  | { type: 'strikeCall'; strike: number; fighter: number; at: number; x: number; z: number; yaw: number }
  /** A hook took hold. `tow` is the id it was fired with. Only from the server. */
  | { type: 'towLatch'; tow: number; fighter: number; target: number; until: number; x: number; y: number; z: number }
  /** `blocked` by a shield or spawn protection, `immune` just after another cable, `busy` when either kart is on one, `swatted` by a bat or a horn. `target` is 0 when it met nobody. */
  | { type: 'towMiss'; shot: number; fighter: number; target: number; reason: TowMiss; x: number; y: number; z: number }
  /** The owner threw the kart on the cable. Comes instead of `towEnd`. (vx, vy, vz) is its velocity as it leaves. */
  | { type: 'towFling'; tow: number; fighter: number; target: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
  /** The cable is gone and nobody was thrown. The place is the middle of it. */
  | { type: 'towEnd'; tow: number; fighter: number; target: number; reason: TowEnd; x: number; y: number; z: number }
  /** A thrown kart ran into somebody. Once per throw at most. The harm to both comes as `damage` or `blocked`. */
  | { type: 'towHit'; tow: number; fighter: number; thrown: number; target: number; speed: number; x: number; y: number; z: number }
  /** Damage taken in by Maaro. `charge` is the total afterwards. What did not fit comes as `damage`. */
  | { type: 'absorb'; target: number; attacker: number; weapon: WeaponId; amount: number; charge: number; x: number; z: number }
  /**
   * Maaro went off, once per use. `fizzle` had no charge and does nothing. `auto` when time ran out. (x, y, z) is where it starts.
   * A `blast` ends at (tx, ty, tz), at a kart (`target`), something `solid`, or neither. For the others that is where it started.
   */
  | { type: 'maaroRelease'; use: number; fighter: number; mode: 'fizzle' | 'burst' | 'blast'; auto: boolean; charge: number; target: number; solid: boolean; x: number; y: number; z: number; tx: number; ty: number; tz: number }
  /** Ruko took a shot out of the air there. `count` includes it. `owner` is whose it was until now. */
  | { type: 'rukoCatch'; use: number; fighter: number; shot: number; kind: HeldKind; owner: number; count: number; x: number; y: number; z: number }
  /** Ruko let go of these, oldest first. `all` and `auto` end it, and `auto` may have had none. */
  | { type: 'rukoRelease'; use: number; fighter: number; mode: 'one' | 'all' | 'auto'; shots: number[]; x: number; y: number; z: number }
  /** An armed kart collected its prize. Follows the `pickup`. */
  | { type: 'paisaPrize'; investment: number; fighter: number; weapon: WeaponId; copies: number }
  /** The certain copies were kept, by letting go or because the keys were taken away (`cancelled`). */
  | { type: 'paisaBank'; investment: number; fighter: number; weapon: WeaponId; copies: number; cancelled: boolean }
  /** The gamble was drawn. Once per investment at most, and only from the server. */
  | { type: 'paisaResult'; investment: number; fighter: number; weapon: WeaponId; outcome: Outcome; copies: number }
  /** One copy is used up, and the next is in the slot. `copies` includes that one. */
  | { type: 'copyNext'; investment: number; fighter: number; weapon: WeaponId; copies: number }
  /** Utha lifted these, with its owner. The place is the owner's. */
  | { type: 'lift'; use: number; fighter: number; members: number[]; until: number; x: number; y: number; z: number }
  /** A slam was asked for with no room below. Nothing is spent. */
  | { type: 'slamDenied'; use: number; fighter: number; x: number; y: number; z: number }
  /** A slam is certain now, and will land there. It hangs until the tick `go`. Followed by one `slamImpact` or `slamCancel`. */
  | { type: 'slamLock'; use: number; fighter: number; go: number; x: number; y: number; z: number }
  /** It landed. `target` is the kart it came down on, or 0. The harm comes as `damage` or `blocked`. */
  | { type: 'slamImpact'; use: number; fighter: number; target: number; x: number; y: number; z: number }
  | { type: 'slamCancel'; use: number; fighter: number; reason: SlamCancel; x: number; y: number; z: number }
  /** Ordinary gravity for everyone who was still in it. Once per use. */
  | { type: 'liftEnd'; use: number; fighter: number; reason: LiftEnd; members: number[]; x: number; y: number; z: number }
  /** A hidden kart is about to dash that way. For everyone. Followed by one `dashEnd`, unless its driver goes first. */
  | { type: 'dash'; use: number; fighter: number; x: number; y: number; z: number; nx: number; ny: number; nz: number }
  /** `target` is the real kart it met and `double` the fake one, or 0. The harm comes as `damage`, `blocked` or `absorb`. */
  | { type: 'dashEnd'; use: number; fighter: number; outcome: DashOutcome; target: number; double: number; x: number; y: number; z: number }
  /** In plain view again. Once per use. */
  | { type: 'stealthEnd'; use: number; fighter: number; reason: StealthEnd; x: number; y: number; z: number }
  | { type: 'split'; use: number; fighter: number; until: number; x: number; y: number; z: number }
  /** A double that had no room at first has come out. */
  | { type: 'doubleIn'; use: number; double: number; fighter: number; x: number; y: number; z: number }
  /** A real hit on a double. `hp` is what its bar shows now. No harm is done. */
  | { type: 'doubleHit'; use: number; double: number; fighter: number; attacker: number; weapon: WeaponId; amount: number; hp: number; x: number; z: number }
  | { type: 'doublePop'; use: number; double: number; fighter: number; attacker: number; weapon: WeaponId; reason: 'hit' | 'dash' | 'tow'; x: number; y: number; z: number }
  /** Only for the attacker: what looks like a knockout, for a moment. */
  | { type: 'mockKo'; attacker: number; fighter: number; double: number; weapon: WeaponId; x: number; y: number; z: number }
  | { type: 'splitEnd'; use: number; fighter: number; reason: SplitEnd; x: number; y: number; z: number }
  /** Only for the driver, like a refusal. */
  | { type: 'swap'; use: number; fighter: number; double: number; x: number; y: number; z: number }
  | { type: 'swapDenied'; use: number; fighter: number; double: number; reason: SwapRefusal }
  /** A hook has taken hold of a double, in place of `towLatch`. */
  | { type: 'mockTow'; tow: number; fighter: number; double: number; until: number; x: number; y: number; z: number }
  | { type: 'fakePickup'; double: number; fighter: number; weapon: FakeKind; x: number; y: number; z: number }
  | { type: 'fakeFire'; shot: number; double: number; fighter: number; weapon: FakeKind; x: number; y: number; z: number }
  /** A fake shot has `burst`, harmlessly, or a `ruko` has seen through it. */
  | { type: 'fakeEnd'; shot: number; fighter: number; weapon: FakeKind; reason: 'burst' | 'ruko'; x: number; y: number; z: number }
  | { type: 'mineExpired'; x: number; y: number; z: number }
  | { type: 'damage'; target: number; attacker: number; weapon: WeaponId; amount: number; x: number; z: number; burn: boolean }
  /** Damage stopped by a shield or spawn protection. */
  | { type: 'blocked'; target: number; attacker: number; weapon: WeaponId; x: number; z: number }
  | { type: 'ko'; target: number; attacker: number; weapon: WeaponId; vx: number; vz: number }
  | { type: 'respawn'; fighter: number }
  /** First use of an item. Exactly one per pickup. */
  | { type: 'activate'; fighter: number; weapon: WeaponId }
  /** `late` is seconds after the ideal moment, negative when early. Only a returned shot can be perfect. */
  | { type: 'batHit'; fighter: number; target: ShotKind | 'kart'; shot?: number; perfect: boolean; late: number; x: number; y: number; z: number }
  | { type: 'batMiss'; fighter: number; early: boolean }
  /** One thing moved by a horn. The blast itself is its `fire` event. */
  | { type: 'hornPush'; fighter: number; target: ShotKind | 'mine' | 'kart'; shot?: number; x: number; y: number; z: number }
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
  /** Where all of this comes from. */
  map: ArenaMap;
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
  nextId: number;
  fighters: Fighter[];
  projectiles: Projectile[];
  mines: Mine[];
  parcels: Parcel[];
  strikes: Strike[];
  tows: Tow[];
  lifts: Lift[];
  splits: Split[];
  fakes: Fake[];
  fires: Fire[];
  pickups: Pickup[];
  pads: Pad[];
  /** Damage found this tick. Settled together, so order never decides who survives. */
  pending: PendingDamage[];
  /** The same for doubles. Settled after everything real. */
  wasted: Wasted[];
  /** Fuel earned this tick. Paid by the server alone, so a replay cannot pay twice. */
  rewards: PendingReward[];
  rams: RamPair[];
  dodges: Dodge[];
  events: CombatEvent[];
}
