import type { PadKind } from '../map';
import { BOOST, SIM } from '../tuning';

/**
 * Every combat balance number lives here.
 * Units are metres, seconds, radians and hit points unless a name says otherwise.
 */
export type WeaponId = 'rocket' | 'machineGun' | 'grenade' | 'landmine' | 'flamethrower' | 'shield' | 'bat' | 'horn' | 'chappal' | 'parcel' | 'controlUday' | 'airstrike' | 'tow' | 'maaro' | 'ruko' | 'paisa' | 'utha' | 'stealth' | 'decoys';

/** Full damage inside `inner`, then a straight fall to zero at `radius`. */
export interface Blast {
  damage: number;
  inner: number;
  radius: number;
  /** Speed added to a kart at the centre, in m/s. */
  knockback: number;
}

export const ticks = (seconds: number) => Math.round(seconds * SIM.tickRate);

export const COMBAT = {
  maxHp: 100,
  /** Shortest time off the track after a knockout. Players then come back when they press fire. */
  respawnDelay: 3,
  /** Spawn protection. Ends early only when the kart fires a weapon, and not for boosting, ramming or raising a shield. */
  protection: 2.5,
  /** Hit circle for shots. Slightly larger than the physical kart, so near misses feel fair. */
  hitRadius: 1.2,
  /** Karts are treated as upright cylinders this tall. */
  kartHeight: 1.7,
  /** Height on the kart that cover must hide for it to be safe from fire and blasts. */
  bodyHeight: 0.7,
  /** Shots this little below the wheels still count, so ramps do not make them miss. */
  underbody: 0.3,
  /** How fast two karts are eased apart when one comes down on the other, in m/s. */
  roofSlip: 9,
  /** Grip left right after a knock, so the shove is felt. It recovers with HANDLING.gripRecovery. */
  knockGrip: 1.5,
  /** Bounciness of kart-to-kart contact. */
  bumpBounce: 0.25,
  /** Never respawn this close to a live kart if another spot exists. */
  spawnClearance: 4,
} as const;

export const PICKUPS = {
  radius: 1.9,
  respawn: 5,
  /** Relative odds of each weapon. Zero keeps it out of crates. Mr. India comes half as often as the rest: 1 in 37 against 2 in 37. */
  odds: { rocket: 2, machineGun: 2, grenade: 2, landmine: 2, flamethrower: 2, shield: 2, bat: 2, horn: 2, chappal: 2, parcel: 2, controlUday: 2, airstrike: 2, tow: 2, maaro: 2, ruko: 2, paisa: 2, utha: 2, stealth: 1, decoys: 2 } as Record<WeaponId, number>,
} as const;

/** Boost pads. `radius` is from the middle of the pad to the middle of the kart. `cooldown` is in seconds. */
export const PADS: Record<PadKind, { radius: number; fuel: number; cooldown: number }> = {
  small: { radius: 1.8, fuel: 20, cooldown: 4 },
  large: { radius: 2.4, fuel: BOOST.tank, cooldown: 10 },
};

/** Fuel paid for aggressive driving, and help for the badly hurt. */
export const ADRENALINE = {
  /** Fuel for a weapon knockout, a perfect bat return and a boost ram. */
  reward: { ko: 30, deflect: 20, ram: 15 },
  /** For a weapon knockout scored while off the ground. Paid instead of `ko`, never on top. */
  airKo: 30,
  /** Tricks, paid on landing. `double` is for two whole turns or more, and replaces the others. `clean` comes on top of any. */
  stunt: { front: 5, back: 10, roll: 10, double: 20, clean: 5 },
  /** Jumping or flipping out of the way of a rocket. See DODGE. */
  dodge: 15,
  /** At this health or less, fuel comes back at `recover` a second instead of BOOST.recover. */
  lowHp: 25,
  recover: 7,
} as const;

/** A perfect dodge. The rocket has to have been going to hit within `BALANCE.dodge.window` seconds, and then miss the hit volume by `clearance` metres at most. */
export const DODGE = { clearance: 0.5 } as const;

export const ROCKET = {
  ammo: 1,
  speed: 42,
  radius: 0.2,
  height: 0.75,
  /** Distance ahead of the kart centre where the rocket appears. */
  muzzle: 1.3,
  life: 3,
  directDamage: 100,
  /** A rocket that explodes sooner than this cannot hurt whoever fired it. */
  safeTime: 0.06,
  blast: { damage: 60, inner: 0, radius: 4, knockback: 11 } as Blast,
} as const;

export const MACHINE_GUN = {
  ammo: 20,
  damage: 10,
  /** Seconds between rounds. */
  interval: 0.1,
  range: 48,
  height: 0.75,
} as const;

export const GRENADE = {
  ammo: 2,
  cooldown: 0.4,
  fuse: 1.6,
  radius: 0.2,
  /** Release height, forward speed on top of the kart's own, and upward speed. */
  height: 1.25,
  throwSpeed: 13,
  throwUp: 6.5,
  gravity: 18,
  /** Speed kept across and along a surface after each bounce. */
  bounce: 0.48,
  slide: 0.74,
  /** Bounciness off karts. None, so a well-aimed grenade drops beside its target. */
  kartBounce: 0,
  blast: { damage: 100, inner: 2, radius: 6, knockback: 15 } as Blast,
} as const;

export const LANDMINE = {
  ammo: 3,
  cooldown: 0.4,
  /** Distance behind the kart centre. */
  drop: 1.9,
  armTime: 0.8,
  life: 15,
  triggerRadius: 2,
  /** A kart with its wheels this far above a mine does not set it off. Half a jump. */
  triggerHeight: 0.75,
  /** The oldest mine is retired beyond this many per kart. */
  maxPerKart: 6,
  blast: { damage: 100, inner: 2.4, radius: 4.5, knockback: 13 } as Blast,
} as const;

export const FLAMETHROWER = {
  /** Seconds of fuel, used only while firing. */
  fuel: 5,
  damagePerSecond: 40,
  range: 8,
  /** Half the height of the flames: at the nozzle, and how much is added per metre. */
  thickness: 0.5,
  rise: 0.05,
  /** Half of the cone's opening angle: at first, and after `widenTime` seconds of unbroken fire. */
  halfAngle: 0.3,
  wideHalfAngle: 0.52,
  widenTime: 1.5,
  /** Backward push in m/s², growing with the cone. Always weaker than the engine. */
  recoil: 3,
  /** Lingering burn, once the flames themselves have moved off. */
  burnTime: 2,
  burnPerSecond: 5,
  /** Fire left behind by a kart that was lit directly. */
  trail: { life: 1.5, spacing: 1.2, radius: 1.5, /** How far above it wheels still catch fire. */ height: 0.75, max: 24 },
} as const;

export const SHIELD = {
  duration: 5,
  /** The barrier cracks and flickers for this long before it goes. */
  warning: 1.5,
} as const;

/** #16 Gully Cricket. */
export const BAT = {
  swings: 3,
  /** The bat can connect for this long after a press, and perfectly in the middle of it. */
  active: 0.25,
  perfect: 0.1,
  /** Shortest time between swings. */
  interval: 0.45,
  /** Reach from the kart centre, half of the arc, and the highest a ball can be. */
  reach: 3,
  halfArc: 1.2,
  height: 2.8,
  /** Speed gained on perfect contact, and its limit as a multiple of the original launch speed. */
  perfectBoost: 1.5,
  maxBoost: 2,
  /** A grenade lying still has no speed to return, so it leaves at least this fast. */
  minGrenadeSpeed: 12,
  /** Upward angle of a returned grenade. */
  grenadeLoft: 0.3,
  /** Speed given to a kart that is hit. No damage. */
  knockback: 12,
  /** An attack this close when the swing ends means it was swung too early. */
  earlyRange: 14,
} as const;

/** #13 Jaldi Wahan Se Hato. */
export const HORN = {
  ammo: 1,
  range: 12,
  /** Half of the 90 degree cone. */
  halfAngle: Math.PI / 4,
  height: 0.9,
  recoil: 3.5,
  /** Kart shove up close, fading to `farShare` of it at full range. No damage. */
  knockback: 15,
  farShare: 0.5,
  /** Slowest a grenade leaves, and its upward speed. */
  grenadeSpeed: 15,
  grenadeUp: 4,
  mineSpeed: 13,
} as const;

/** #2 Legendary Chappal. */
export const CHAPPAL = {
  /** Speed ahead of its thrower, so that it takes as long to come back however fast they drive. */
  speed: 28,
  /** How far it gets from its thrower's pace before it turns back. */
  range: 14,
  /** Its own size, for walls and karts. Grows with each catch, like its speed, up to `maxGrow` times. */
  radius: 0.35,
  grow: 0.08,
  maxGrow: 1.4,
  height: 0.75,
  muzzle: 1.3,
  damage: 30,
  perCatch: 10,
  maxDamage: 70,
  /** Catches that turn it to gold, for one last throw through everybody. */
  gold: 5,
  goldDamage: 100,
  /** A press this long before it arrives catches it. An earlier one on its way back is a miss. */
  window: 0.25,
  /** It never arrives sooner than this after turning, so one thrown at a near wall can still be caught. */
  minReturn: 0.35,
  /** From throw to fizzle, whatever is in its way. A batted one starts again. */
  life: 2.5,
  selfDamage: 20,
  /** Pause between a catch and the next throw. */
  rest: 0.2,
} as const;

/** #3 Pass the Parcel. */
export const PARCEL = {
  ammo: 1,
  speed: ROCKET.speed,
  life: ROCKET.life,
  muzzle: ROCKET.muzzle,
  /** From sticking to someone until it goes off. Passing it on changes nothing. */
  fuse: 8,
  /** It cannot be passed for this long after it has moved. */
  lock: 0.35,
  /** Slowest two karts must meet for it to be passed. */
  closing: 2,
  /** How far apart two karts must have been before it can go back the way it came, centre to centre. */
  clear: 3,
  /** To its carrier. Everyone else gets the blast. */
  damage: 100,
  blast: GRENADE.blast,
} as const;

/** #12 Control Uday, Control. */
export const CONTROL = {
  ammo: 1,
  speed: 35,
  life: 1.5,
  /** From a rocket's height and muzzle. No damage, and no shove. */
  muzzle: ROCKET.muzzle,
  radius: ROCKET.radius,
  /** Left and right are swapped for this long. After that, nobody can do it to the same kart again for `immunity`. */
  duration: 4,
  immunity: 2,
  /** Fake crates, only for the victim's eyes. `near` and `far` are from where they were hit. The rest are gaps to other things, centre to centre. */
  decoys: { count: 2, near: 8, far: 20, apart: 6, crate: 5, pad: 4.5, spawn: 4, wall: 2.2 },
} as const;

/** #7 Airstrike. */
export const AIRSTRIKE = {
  ammo: 1,
  /** Fire has to be held this long to open the view from above, which closes by itself after `aimTime`. */
  hold: 0.2,
  aimTime: 5,
  /** Where the target starts, ahead of the caller. */
  ahead: 12,
  length: 35,
  width: 8,
  bombs: 8,
  /** From the call until the first bomb comes within reach of anyone, however high they fly. */
  warning: 2,
  /** From the first bomb to the last. */
  run: 1.5,
  /** How fast bombs come down, in m/s, and their size. */
  fall: 40,
  radius: 0.3,
  directDamage: 100,
  blast: { damage: 70, inner: 0, radius: 4, knockback: 11 } as Blast,
  /** Once a bat or a horn has turned one: how it drops, and the longest it can last. */
  gravity: GRENADE.gravity,
  /** Upward angle of a batted one. A little down, so that it meets karts instead of passing over them. */
  batLoft: -0.1,
  turnedLife: 2,
  /** Most the heading in a confirmation may differ from the server's, in radians. */
  headingSlack: 0.25,
} as const;

/** #5 Delhi Traffic Police. */
export const TOW = {
  ammo: 1,
  /** The hook, from a rocket's height and muzzle, and how far it flies. */
  speed: 42,
  range: 20,
  muzzle: ROCKET.muzzle,
  radius: ROCKET.radius,
  /** From latching until it lets go. */
  duration: 4,
  /** The cable is reeled in to `length` over `reel` seconds, and breaks when the karts are `snap` apart. */
  length: 7,
  reel: 0.5,
  snap: 22,
  /** Speed the kart is drawn in at, per metre of stretch, and the most of it. */
  draw: 4,
  drawSpeed: 20,
  /** How hard it is brought to that speed, per second, and the strongest pull in m/s². */
  stiffness: 12,
  pull: 140,
  /** Fastest a kart moves on a tight cable, so a long hard turn holds it in a wide circle and does not snap the cable. */
  topSpeed: 28,
  /** Slows a kart that is being reeled in fast, so it does not end up in the back of the other. Only until `settle` seconds after latching. */
  brake: 60,
  settle: 0.9,
  /** Grip left to a kart on a tight cable, so it keeps its sideways speed and swings wide. */
  grip: 1.2,
  /** Nobody can be hooked again for this long after getting off a cable. */
  immunity: 1,
  fling: {
    /** Speed across for no swing and for a full one, and the swing in m/s around the towing kart that counts as full. */
    slow: 16,
    fast: 30,
    fullSwing: 18,
    /** Speed upwards, on top of a slope it is thrown up. 6 is about half a second in the air on level ground, 3 was half that. */
    up: 6,
    /** Share of the towing kart's own velocity that goes into the throw. */
    momentum: 0.4,
    /** Below `weak` the throw goes where the towing kart points, and from `strong` on where the swing goes. In m/s. */
    weak: 3,
    strong: 9,
    /** Pull of the nose while the swing is weak, in m/s. */
    nose: 10,
    /** Longest it can still hurt somebody. Landing or hitting something solid ends that sooner. */
    window: 0.7,
    damage: 40,
    selfDamage: 15,
  },
} as const;

/** #9 Maaro Mujhe Maaro. C is the damage taken in. */
export const MAARO = {
  ammo: 1,
  duration: 4,
  most: 100,
  /** A second press this long or longer aims the blast. A shorter one is a burst. */
  hold: 0.25,
  /** Damage of `share` x C at the centre and none at `radius`. Pushes everyone away, at up to `shove` m/s for a full charge. */
  burst: { radius: 8, share: 0.75, shove: 10 },
  /** To the first kart in the way, up to `most`. */
  blast: { length: 22, width: 3, share: 1.1, most: 100, shove: 14 },
  /** A last warning before it goes off by itself. */
  warning: 0.5,
} as const;

/** #1 Ruko Zara, Sabar Karo. */
export const RUKO = {
  ammo: 1,
  duration: 5,
  /** Shots are caught this near to the middle of the kart, in every direction. */
  radius: 6,
  capacity: 8,
  /** A second press this long lets everything go at once. A shorter one lets go of the oldest. */
  hold: 0.25,
  /** Furthest to either side that shots of one volley leave, and the widest gap between two, in radians. */
  fan: (12 * Math.PI) / 180,
  gap: (5 * Math.PI) / 180,
  /** How a bomb is let go: from the height of a grenade, and a little upwards, or it would go off at the feet of whoever threw it. */
  bombHeight: GRENADE.height,
  bombLoft: 0.1,
  /** The last seconds, for a warning. */
  warning: 1,
} as const;

/** #4 25 Din Mein Paisa Double. */
export const PAISA = {
  ammo: 1,
  /** Complete uses of the next weapon, for certain and after winning. */
  copies: 2,
  jackpot: 4,
  /** How long fire is held to risk them. */
  hold: 5,
  /** Shares of one draw, in this order. */
  odds: [['jackpot', 0.4], ['safe', 0.3], ['scammed', 0.2], ['bankrupt', 0.1]],
} as const;

/** #10 Utha Le Re Baba. */
export const UTHA = {
  ammo: 1,
  /** Rivals this near are lifted too, from wheels to wheels in every direction, if nothing solid is in between. */
  radius: 12,
  duration: 4,
  /** Share of ordinary gravity that is left, and how high that takes a kart from rest. */
  gravity: 0.4,
  rise: 3,
  /** Pause before the next copy can be used, so that a press meant for the slam does not start another lift. */
  rest: 0.5,
  slam: {
    /** Least clear height above the landing point. */
    clearance: 0.6,
    /** Hanging in the air with the marker locked, before the dive. */
    warning: 0.35,
    /** Speed downwards, and the most across, while hanging and diving. */
    speed: 30,
    across: 14,
    /** A dive that has met nothing for this long is given up. The highest takes a third of a second. */
    longest: 1,
    direct: 100,
    /** Out to `near` it costs `inner`, and from there out to `far` it costs `outer`. */
    near: 4,
    far: 8,
    inner: 60,
    outer: 30,
    /** Speed outwards, at the middle and at `far`. */
    shove: [13, 4],
  },
} as const;

/** #8 Mr. India. */
export const STEALTH = {
  ammo: 1,
  duration: 8,
  /** Pause before the next copy can be used, so that a late press for the dash does not hide the kart again. */
  rest: 0.5,
  /** The last seconds, in which others see it flicker. */
  flicker: 1,
  /** A hidden rival this near is heard as a heartbeat, unless something solid is in between. */
  hear: 10,
  dash: {
    /** From the press until it sets off, with the heading locked. */
    tell: 0.18,
    length: 12,
    speed: 40,
    damage: 100,
    /** Brushing along something at less than this share of head-on does not stop it. */
    graze: 0.1,
    /** Speed left ahead after a miss and after a hit, and backwards off a shield. */
    miss: 16,
    hit: 8,
    bounce: 14,
    /** No engine and no rocket for this long after a miss. */
    stall: 0.45,
  },
} as const;

/** #14 Teen Guna Lagaan. */
export const DECOYS = {
  ammo: 1,
  /** At most 3, because a cast sets aside four ids and four slots. */
  count: 3,
  duration: 8,
  rest: 0.5,
  /** How far from the real kart they come out, and the least room between them. */
  reach: [2.6, 3.4, 4.4],
  apart: 2.2,
  /** Seconds between tries for one that found no room. */
  retry: 0.1,
  /** Seconds a mock knockout is believed. */
  mock: 0.5,
  /** Seconds a hook reels in a fake before it bursts. */
  tow: 1.5,
  /** Room a swap needs around the place it goes to, between the middles of two karts. */
  clear: 2.4,
  /** Solid things taller than this, in metres, let no swap through. More than any crate or barrier, and less than a container. */
  over: 2,
  /** Fake shots of one double, and the seconds between them. */
  shots: 2,
  gap: 1.6,
  /** How fast one is eased out of the way of a kart it overlaps, in m/s. */
  yield: 6,
} as const;

/** Friction on a mine that has been pushed, in m/s². */
export const MINE_DRAG = 18;
/** No bat or horn shove can leave a kart sliding faster than this, so none can tunnel through a wall. */
export const MAX_KNOCK_SPEED = 30;
