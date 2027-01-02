import { describe, expect, it } from 'vitest';
import { Bot } from '../src/shared/bots/bot';
import { navOf } from '../src/shared/bots/nav';
import { botLook, botName } from '../src/shared/bots/people';
import { BOT_LEVELS, SKILLS, type BotLevel } from '../src/shared/bots/skills';
import { Squad } from '../src/shared/bots/squad';
import { AIRSTRIKE, PARCEL, ROCKET, ticks, type WeaponId } from '../src/shared/combat/config';
import { clearLine } from '../src/shared/combat/sweep';
import type { CombatInput, World } from '../src/shared/combat/types';
import { addFighter, createWorld, equip, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { DEPOT_07 } from '../src/shared/map';
import { MAPS } from '../src/shared/maps';
import { cleanLook } from '../src/shared/net/looks';
import { cleanName } from '../src/shared/net/names';
import { unpackInput } from '../src/shared/net/rules';
import { random } from './random';

const drive = (w: World, squad: Squad, others: Map<number, CombatInput> = new Map()) => {
  const inputs = new Map(others);
  for (const f of w.fighters) if (!others.has(f.id)) inputs.set(f.id, { ...unpackInput(squad.bits(f.id, w)), strike: squad.strike(f.id) });
  stepWorld(w, inputs);
};

describe.each(MAPS.map((m) => [m.name, m] as const))('bots on %s', (_, map) => {
  it('know a way from every start to every crate and pad', () => {
    const nav = navOf(map);
    for (const p of [...map.pickups, ...map.pads]) {
      const route = nav.route(p.x, p.y ?? 0, p.z);
      for (const s of map.spawns) expect(route[nav.near(s.x, s.y ?? 0, s.z)], `${p.x},${p.z} from ${s.x},${s.z}`).toBeLessThan(400);
    }
  });

  it('fight lively matches: all collect, most score, nobody gets stuck', { timeout: 120_000 }, () => {
    const sum = { kos: 0, own: 0, scorers: 0 }, matches = 12;
    // One match alone says little. The same seed also plays out another way on another machine, and a match in twenty is a quiet one.
    for (let seed = 5; seed < 5 + matches; seed++) {
      const w = createWorld(map, seed);
      const squad = new Squad(map, random(seed));
      const levels: BotLevel[] = ['easy', 'medium', 'hard', 'easy', 'medium', 'hard', 'medium', 'hard'];
      levels.forEach((l, i) => squad.add(addFighter(w, { name: `${l} ${i}`, at: map.spawns[i] }).id, l));
      const still = new Map<number, number>();
      let longest = 0;
      let own = 0;
      const armed = new Set<number>();
      for (let t = 0; t < 120 * 60; t++) {
        drive(w, squad);
        for (const f of w.fighters) {
          const n = f.alive && Math.hypot(f.kart.vx, f.kart.vz) < 1.5 ? (still.get(f.id) ?? 0) + 1 : 0;
          still.set(f.id, n);
          longest = Math.max(longest, n);
        }
        for (const e of w.events) {
          if (e.type === 'pickup') armed.add(e.fighter);
          if (e.type === 'ko' && e.attacker === e.target) own++;
        }
      }
      const kos = w.fighters.map((f) => f.kos);
      const total = kos.reduce((a, b) => a + b, 0);
      expect(armed.size).toBe(8);
      sum.kos += total;
      sum.own += own;
      sum.scorers += kos.filter((k) => k > 0).length;
      expect(longest / 60).toBeLessThan(3);
    }
    // Over 40 matches it is 18.5 on Depot 07 and 16.8 on Bellshot Bay, with 7% and 4% against oneself.
    expect(sum.kos / matches).toBeGreaterThan(13.5);
    expect(sum.own / (sum.kos + sum.own)).toBeLessThan(0.12);
    expect(sum.scorers / matches).toBeGreaterThanOrEqual(6);
  });
});

it.each(MAPS.map((m) => [m.name, m] as const))('two bots on %s never circle a crate without reaching it', (_, map) => {
  let longest = 0;
  for (let seed = 0; seed < 3; seed++) {
    const w = createWorld(map, seed);
    const squad = new Squad(map, random(seed));
    for (let i = 0; i < 2; i++) squad.add(addFighter(w, { name: `${i}`, at: map.spawns[i] }).id, 'medium');
    let empty = 0;
    for (let t = 0; t < 180 * 60; t++) {
      drive(w, squad);
      empty = w.fighters.some((f) => f.weapon) ? 0 : empty + 1;
      longest = Math.max(longest, empty);
    }
  }
  expect(longest / 60).toBeLessThan(15);
});

describe('difficulty', () => {
  /** Rockets fired straight at a bot from 40 m, and how many it survived. */
  const survived = (level: BotLevel, weapon: WeaponId | null, tries = 24) => {
    let alive = 0;
    let returned = 0;
    for (let n = 0; n < tries; n++) {
      const w = createWorld(DEPOT_07, n);
      const squad = new Squad(DEPOT_07, random(n));
      const foe = addFighter(w, { name: 'Shooter', at: { x: 20 - (n % 10), z: 33, yaw: -Math.PI / 2 } });
      const bot = addFighter(w, { name: 'Bot', at: { x: -20, z: 33, yaw: Math.PI / 2 }, collects: false });
      squad.add(bot.id, level);
      if (weapon) equip(bot, weapon);
      for (let t = 0; t < 120; t++) {
        if (t === 25) {
          equip(foe, 'rocket');
          foe.kart.yaw = Math.atan2(bot.kart.x - foe.kart.x, bot.kart.z - foe.kart.z);
        }
        drive(w, squad, new Map([[foe.id, { ...NO_COMBAT_INPUT, fire: t === 26 }]]));
        if (w.events.some((e) => e.type === 'batHit' && e.target === 'rocket')) returned++;
      }
      if (!bot.deaths) alive++;
    }
    return { alive: alive / tries, returned: returned / tries };
  };
  it('better bots dodge more rockets', () => {
    const [easy, medium, hard] = (['easy', 'medium', 'hard'] as const).map((l) => survived(l, null).alive);
    expect(easy).toBeLessThan(0.4);
    expect(medium).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(0.7);
  });
  it('better bots bat more of them back', () => {
    const [easy, hard] = (['easy', 'hard'] as const).map((l) => survived(l, 'bat').returned);
    expect(easy).toBeLessThan(0.25);
    expect(hard).toBeGreaterThan(0.6);
  });
});

it('a shield goes up for the nearest rocket, whichever was fired first', () => {
  const shields = (seconds: number[]) => {
    const w = createWorld(DEPOT_07, 1);
    const foe = addFighter(w, { name: 'Shooter', at: { x: 40, z: 33, yaw: 0 }, collects: false });
    const me = addFighter(w, { name: 'Bot', at: { x: -20, z: 33, yaw: Math.PI / 2 }, collects: false });
    equip(me, 'shield');
    seconds.forEach((s, i) => w.projectiles.push({
      id: i + 1, kind: 'rocket', owner: foe.id, x: -20 + s * ROCKET.speed, y: 1, z: 33, vx: -ROCKET.speed, vy: 0, vz: 0, age: 60, launch: ROCKET.speed,
    }));
    return new Bot(me.id, navOf(DEPOT_07), SKILLS.hard, { hunting: new Map(), searchedAt: -1 }, () => 0.5).step(w).fire;
  };
  expect(shields([0.8])).toBe(false);
  expect(shields([0.3, 0.8])).toBe(true);
  expect(shields([0.8, 0.3])).toBe(true);
});

describe('fairness', () => {
  it('a rival behind a container is not shot at or followed', () => {
    const w = createWorld(DEPOT_07, 1);
    const squad = new Squad(DEPOT_07, random(1));
    // Either side of the container stacks.
    const hidden = addFighter(w, { name: 'Hidden', at: { x: -22, z: 0, yaw: 0 } });
    const bot = addFighter(w, { name: 'Bot', at: { x: -22, z: -14, yaw: 0 }, collects: false });
    hidden.collects = false;
    squad.add(bot.id, 'hard');
    equip(bot, 'rocket');
    let shots = 0;
    for (let t = 0; t < 40; t++) {
      drive(w, squad, new Map([[hidden.id, NO_COMBAT_INPUT]]));
      shots += w.events.filter((e) => e.type === 'fire').length;
    }
    expect(shots).toBe(0);
  });
  it.each(['machineGun', 'flamethrower', 'horn', 'bat', 'grenade', 'rocket', 'chappal', 'parcel', 'controlUday'] as const)('hears a rival behind a container, but does not use a %s on it', (weapon) => {
    let wasted = 0;
    for (let seed = 0; seed < 5; seed++) {
      const w = createWorld(DEPOT_07, seed);
      const squad = new Squad(DEPOT_07, random(seed));
      const hidden = addFighter(w, { name: 'Hidden', at: { x: -22, z: 0, yaw: 0 }, collects: false });
      const bot = addFighter(w, { name: 'Bot', at: { x: -22, z: -11, yaw: 0 }, collects: false });
      squad.add(bot.id, 'medium');
      equip(bot, weapon);
      let blocked = 0;
      for (let t = 0; t < 120; t++) {
        const open = clearLine(w.arena, bot.kart.x, bot.kart.y + 1, bot.kart.z, hidden.kart.x, hidden.kart.y + 1, hidden.kart.z);
        blocked = open ? 0 : blocked + 1;
        const input = unpackInput(squad.bits(bot.id, w));
        // It looks a few times a second, so a shot just after losing sight is fair.
        if (input.fire && bot.weapon && blocked > ticks(SKILLS.medium.think)) wasted++;
        stepWorld(w, new Map([[bot.id, input], [hidden.id, NO_COMBAT_INPUT]]));
      }
    }
    expect(wasted).toBe(0);
  });

  /** A bot with a machine gun pointed at a rival that is moved out of sight and back. */
  const peekaboo = (level: BotLevel) => {
    const w = createWorld(DEPOT_07, 1);
    const rival = addFighter(w, { name: 'Rival', at: { x: 0, z: 33, yaw: 0 }, collects: false });
    const me = addFighter(w, { name: 'Bot', at: { x: -20, z: 33, yaw: Math.PI / 2 }, collects: false });
    equip(me, 'machineGun');
    // Always the middle of the range, so it aims without error.
    const bot = new Bot(me.id, navOf(DEPOT_07), SKILLS[level], { hunting: new Map(), searchedAt: -1 }, () => 0.5);
    const tick = (seconds: number, each: (fire: boolean, t: number) => void = () => undefined) => {
      for (let t = 0; t < ticks(seconds); t++) {
        each(bot.step(w).fire, t);
        w.tick++;
      }
    };
    const show = (on: boolean) => { [rival.kart.x, rival.kart.z] = on ? [0, 33] : [22, -33]; };
    return { bot, rival, tick, show };
  };
  it.each(BOT_LEVELS)('%s takes its full reaction time to shoot at a rival that comes back into view', (level) => {
    const { tick, show } = peekaboo(level);
    tick(2);
    show(false);
    tick(1);
    show(true);
    let first = -1;
    tick(2, (fire, t) => { if (fire && first < 0) first = t; });
    const { react, think } = SKILLS[level];
    expect(first).toBeGreaterThanOrEqual(ticks(react));
    expect(first).toBeLessThanOrEqual(ticks(react) + ticks(think) + 3);
  });
  it.each(BOT_LEVELS)('%s keeps its target when it comes back into view', (level) => {
    const { bot, rival, tick, show } = peekaboo(level);
    tick(2);
    expect(bot['target']).toBe(rival.id);
    show(false);
    tick(0.5);
    show(true);
    tick(1, () => expect(bot['target']).toBe(rival.id));
  });

  it('the same match plays out the same way twice', () => {
    const play = () => {
      const w = createWorld(DEPOT_07, 9);
      const squad = new Squad(DEPOT_07, random(9));
      for (let i = 0; i < 4; i++) squad.add(addFighter(w, { name: `${i}`, at: DEPOT_07.spawns[i] }).id, 'medium');
      for (let t = 0; t < 1200; t++) drive(w, squad);
      return w.fighters.map((f) => [f.kart.x, f.kart.z, f.kos, f.hp]);
    };
    expect(play()).toEqual(play());
  });
});

it('bots have names and looks a player could have, and no two share a name', () => {
  const names: string[] = [];
  for (let i = 0; i < 7; i++) names.push(botName(names));
  expect(new Set(names).size).toBe(7);
  for (const n of names) expect(cleanName(n)).toBe(n);
  const look = botLook();
  expect(cleanLook(look)).toEqual(look);
});

describe('the chappal and the parcel', () => {
  it('better bots catch more of their own throws, and none hold on to one for ever', () => {
    const caught = (level: BotLevel) => {
      let [throws, catches] = [0, 0];
      for (let n = 0; n < 24; n++) {
        const w = createWorld(DEPOT_07, n);
        const squad = new Squad(DEPOT_07, random(n));
        const bot = addFighter(w, { name: 'Bot', at: { x: -20, z: 33, yaw: Math.PI / 2 }, collects: false });
        const foe = addFighter(w, { name: 'Foe', at: { x: -9, z: 33, yaw: 0 }, collects: false });
        squad.add(bot.id, level);
        equip(bot, 'chappal');
        for (let t = 0; t < 240; t++) {
          foe.hp = bot.hp = 100;
          drive(w, squad, new Map([[foe.id, NO_COMBAT_INPUT]]));
          for (const e of w.events) {
            if (e.type === 'fire') throws++;
            if (e.type === 'chappalCatch') catches++;
          }
        }
      }
      expect(throws).toBeGreaterThan(15);
      return catches / throws;
    };
    const [easy, medium, hard] = BOT_LEVELS.map(caught);
    expect(medium).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(medium);
    expect(hard).toBeGreaterThan(0.6);
  });

  it('fires a parcel at a rival, and one that carries it goes and rams somebody, empty-handed too', () => {
    let [stuck, passed] = [0, 0];
    for (let n = 0; n < 12; n++) {
      const w = createWorld(DEPOT_07, n);
      const squad = new Squad(DEPOT_07, random(n));
      const foe = addFighter(w, { name: 'Foe', at: { x: 0, z: 33, yaw: 0 }, collects: false });
      const bot = addFighter(w, { name: 'Bot', at: { x: -20, z: 33, yaw: Math.PI / 2 }, collects: false });
      squad.add(bot.id, 'hard');
      equip(bot, 'parcel');
      for (let t = 0; t < 120; t++) {
        drive(w, squad, new Map([[foe.id, NO_COMBAT_INPUT]]));
        if (w.events.some((e) => e.type === 'parcelStick')) stuck++;
      }
      equip(bot, null);
      Object.assign(bot.kart, { x: -20, z: 33, vx: 0, vz: 0, yaw: Math.PI / 2 });
      w.parcels = [{ id: 999, attacker: foe.id, passer: foe.id, carrier: bot.id, x: 0, y: 0, z: 0, due: w.tick + ticks(PARCEL.fuse), lock: 0, barred: 0, passes: 0 }];
      for (let t = 0; t < ticks(PARCEL.fuse) - 1; t++) {
        drive(w, squad, new Map([[foe.id, NO_COMBAT_INPUT]]));
        if (w.events.some((e) => e.type === 'parcelPass' && e.to === foe.id)) { passed++; break; }
      }
    }
    expect(stuck).toBeGreaterThan(8);
    expect(passed).toBeGreaterThan(9);
  });
});

describe('swapped steering and the airstrike', () => {
  it('fires at a rival in the open, and hits less while its own steering is swapped', () => {
    const hits = (confused: boolean) => {
      let n = 0;
      for (let seed = 0; seed < 40; seed++) {
        const w = createWorld(DEPOT_07, seed);
        const squad = new Squad(DEPOT_07, random(seed));
        const foe = addFighter(w, { name: 'Foe', at: { x: 0, z: 33, yaw: 0 }, collects: false });
        const bot = addFighter(w, { name: 'Bot', at: { x: -25, z: 33, yaw: Math.PI / 2 + 0.6 }, collects: false });
        squad.add(bot.id, 'hard');
        equip(bot, 'controlUday');
        if (confused) bot.control = { id: 1, attacker: foe.id, until: 240, x: -25, y: 0, z: 33, yaw: 0, popped: 0 };
        for (let t = 0; t < 150; t++) {
          drive(w, squad, new Map([[foe.id, NO_COMBAT_INPUT]]));
          n += w.events.filter((e) => e.type === 'controlHit').length;
        }
      }
      return n;
    };
    const [plain, confused] = [hits(false), hits(true)];
    console.log(`Control Uday from a bot: ${plain} of 40 hit, ${confused} with its own steering swapped`);
    expect(plain).toBeGreaterThan(25);
    expect(confused).toBeLessThan(plain);
  });

  it.each(MAPS.map((m) => [m.name, m] as const))('calls strikes on %s near a rival, held as long as anyone has to, with the same warning', (_, map) => {
    let [calls, gap] = [0, 0];
    for (let n = 0; n < 8; n++) {
      const w = createWorld(map, n);
      const squad = new Squad(map, random(n));
      const at = map.spawns[n];
      const bot = addFighter(w, { name: 'Bot', at, collects: false });
      const foe = addFighter(w, { name: 'Foe', at: { x: at.x + Math.sin(at.yaw) * 20, z: at.z + Math.cos(at.yaw) * 20, yaw: 0 }, collects: false });
      squad.add(bot.id, 'hard');
      equip(bot, 'airstrike');
      let held = 0;
      for (let t = 0; t < 600 && !w.strikes.length; t++) {
        const { aim } = bot;
        drive(w, squad, new Map([[foe.id, NO_COMBAT_INPUT]]));
        if (aim) held = aim.held;
      }
      if (!w.strikes.length) continue;
      calls++;
      const [s] = w.strikes;
      gap += Math.hypot(s.x - foe.kart.x, s.z - foe.kart.z);
      expect(held).toBeGreaterThanOrEqual(ticks(AIRSTRIKE.hold));
      expect(bot.weapon).toBeNull();
    }
    expect(calls).toBeGreaterThan(4);
    expect(gap / calls).toBeLessThan(6);
  });

  it('gets out of a lane more often than one that never looks', () => {
    const lost = (level: BotLevel) => {
      let hurt = 0;
      for (let n = 0; n < 16; n++) {
        const w = createWorld(DEPOT_07, n);
        const squad = new Squad(DEPOT_07, random(n));
        const foe = addFighter(w, { name: 'Foe', at: { x: 44, z: 4, yaw: 0 }, collects: false });
        const bot = addFighter(w, { name: 'Bot', at: { x: (n % 4) * 5 - 7.5, z: 33, yaw: Math.PI / 2 }, collects: false });
        squad.add(bot.id, level);
        bot.hp = 1000;
        w.strikes.push({ id: 500, owner: foe.id, at: 0, x: 0, z: 33, yaw: Math.PI / 2 });
        for (let t = 0; t < 260; t++) drive(w, squad, new Map([[foe.id, NO_COMBAT_INPUT]]));
        hurt += 1000 - bot.hp;
      }
      return hurt / 16;
    };
    const [easy, hard] = [lost('easy'), lost('hard')];
    expect(hard).toBeLessThan(easy);
    expect(hard).toBeLessThan(60);
  });
});

describe('the tow and Maaro', () => {
  it('hook a rival, throw them before time is up, and let out what they took in', () => {
    let [latched, thrown, late, filled, out, hit] = [0, 0, 0, 0, 0, 0];
    for (let n = 0; n < 16; n++) {
      const w = createWorld(DEPOT_07, n);
      const squad = new Squad(DEPOT_07, random(n));
      const foe = addFighter(w, { name: 'Foe', at: { x: -8 + (n % 4), z: 33, yaw: 0 }, collects: false });
      const bot = addFighter(w, { name: 'Bot', at: { x: -22, z: 33, yaw: Math.PI / 2 }, collects: false });
      squad.add(bot.id, 'hard');
      equip(bot, 'tow');
      for (let t = 0; t < 420; t++) {
        drive(w, squad, new Map([[foe.id, NO_COMBAT_INPUT]]));
        for (const e of w.events) {
          if (e.type === 'towLatch') latched++;
          if (e.type === 'towFling') thrown++;
          if (e.type === 'towEnd' && e.reason === 'timeout') late++;
        }
      }
      const v = createWorld(DEPOT_07, n);
      const crew = new Squad(DEPOT_07, random(n));
      const enemy = addFighter(v, { name: 'Foe', at: { x: -12 + (n % 4) * 2, z: 33, yaw: -Math.PI / 2 }, collects: false });
      // It never fires, but the bot cannot know that.
      equip(enemy, 'machineGun');
      const me = addFighter(v, { name: 'Bot', at: { x: -22, z: 33, yaw: Math.PI / 2 }, collects: false });
      crew.add(me.id, 'hard');
      equip(me, 'maaro');
      me.hp = 60;
      for (let t = 0; t < 420; t++) {
        drive(v, crew, new Map([[enemy.id, NO_COMBAT_INPUT]]));
        if (me.absorb && !me.absorb.charge) { me.absorb.charge = 60; filled++; }
        for (const e of v.events) {
          if (e.type === 'maaroRelease') out += Number(!e.auto);
          if (e.type === 'damage' && e.weapon === 'maaro') hit++;
        }
      }
    }
    console.log(`Tow from a bot: ${latched} of 16 hooked, ${thrown} thrown. Maaro: ${filled} filled, ${out} let out by hand, ${hit} hits`);
    expect(latched).toBeGreaterThan(8);
    // Round here a wall cuts some of them.
    expect(thrown).toBeGreaterThan(5);
    expect(late).toBe(0);
    expect(out).toBeGreaterThan(filled / 2);
    expect(hit).toBeGreaterThan(filled / 2);
  });
});

describe('Ruko and Paisa Double', () => {
  it('bots catch what is fired at them and send it back', () => {
    let [caught, sent, hit, returned] = [0, 0, 0, 0];
    for (let n = 0; n < 16; n++) {
      const w = createWorld(DEPOT_07, n);
      const squad = new Squad(DEPOT_07, random(n));
      const foe = addFighter(w, { name: 'Foe', at: { x: 6 - (n % 4) * 2, z: 33, yaw: -Math.PI / 2 }, collects: false });
      const bot = addFighter(w, { name: 'Bot', at: { x: -22, z: 33, yaw: Math.PI / 2 }, collects: false });
      squad.add(bot.id, 'hard');
      equip(bot, 'ruko');
      for (let t = 0; t < 420; t++) {
        if (t % 60 === 0 && foe.alive && t < 240) equip(foe, 'rocket');
        if (foe.alive) foe.kart.yaw = Math.atan2(bot.kart.x - foe.kart.x, bot.kart.z - foe.kart.z);
        drive(w, squad, new Map([[foe.id, { ...NO_COMBAT_INPUT, fire: t % 60 === 30 }]]));
        for (const e of w.events) {
          if (e.type === 'rukoCatch') caught++;
          if (e.type === 'rukoRelease') { sent += e.shots.length; returned += Number(e.mode !== 'auto'); }
          if (e.type === 'ko' && e.attacker === bot.id) hit++;
        }
      }
    }
    console.log(`Ruko from a bot: ${caught} caught, ${sent} sent back, ${returned} times by hand, ${hit} knockouts`);
    expect(caught).toBeGreaterThan(12);
    expect(returned).toBeGreaterThan(8);
    expect(hit).toBeGreaterThan(5);
  });

  it('they invest, collect, sometimes risk it, and use every copy', () => {
    const seen = { armed: 0, prizes: 0, banked: 0, drawn: 0, next: 0, stuck: 0 };
    for (const map of MAPS) for (let n = 0; n < 6; n++) {
      const w = createWorld(map, n);
      const squad = new Squad(map, random(n));
      for (let i = 0; i < 4; i++) {
        const f = addFighter(w, { name: `${i}`, at: map.spawns[i] });
        squad.add(f.id, i % 2 ? 'hard' : 'medium');
        equip(f, 'paisa');
      }
      const offered = new Map<number, number>();
      for (let t = 0; t < 60 * 60; t++) {
        drive(w, squad);
        for (const f of w.fighters) {
          offered.set(f.id, f.stack?.stage === 'offer' ? (offered.get(f.id) ?? 0) + 1 : 0);
          if (offered.get(f.id)! > 330) seen.stuck++;
        }
        for (const e of w.events) {
          if (e.type === 'fire' && e.weapon === 'paisa') seen.armed++;
          if (e.type === 'paisaPrize') seen.prizes++;
          if (e.type === 'paisaBank') seen.banked++;
          if (e.type === 'paisaResult') seen.drawn++;
          if (e.type === 'copyNext') seen.next++;
        }
      }
    }
    console.log('Paisa Double among bots:', seen);
    expect(seen.armed).toBeGreaterThanOrEqual(48);
    expect(seen.prizes).toBeGreaterThan(seen.armed / 2);
    expect(seen.banked).toBeGreaterThan(seen.drawn);
    // Rivals call most of them off here, so this only shows that it happens in real play. How often and when is settled below.
    expect(seen.drawn).toBeGreaterThan(0);
    expect(seen.next).toBeGreaterThan(seen.prizes / 3);
    expect(seen.stuck).toBe(0);
  });

  /** One bot that has just been offered two rockets, on the north straight. `dice` is what it draws for its own decisions. */
  const offered = (dice: () => number, foeAt: number | null = null) => {
    const w = createWorld(DEPOT_07, 1);
    const me = addFighter(w, { name: 'Bot', at: { x: -20, z: 33, yaw: Math.PI / 2 }, collects: false });
    const foe = foeAt === null ? null : addFighter(w, { name: 'Foe', at: { x: -20 + foeAt, z: 33, yaw: 0 }, collects: false });
    equip(me, 'rocket');
    me.stack = { id: 900, stage: 'offer', copies: 2, full: me.ammo, held: 0, lock: false };
    const bot = new Bot(me.id, navOf(DEPOT_07), SKILLS.hard, { hunting: new Map(), searchedAt: -1 }, dice);
    const seen: string[] = [];
    const step = (n: number, each: () => void = () => undefined) => {
      for (let t = 0; t < n; t++) {
        each();
        stepWorld(w, new Map([[me.id, bot.step(w)]]));
        for (const e of w.events) if (e.type === 'paisaResult' || e.type === 'paisaBank') seen.push(e.type);
      }
    };
    return { w, me, foe, bot, seen, step };
  };

  it('a willing bot with nobody near holds on to the draw, and an unwilling one keeps two at once', () => {
    const bold = offered(() => 0.2);
    bold.step(320);
    expect(bold.seen).toEqual(['paisaResult']);
    const careful = offered(() => 0.6);
    careful.step(30);
    expect(careful.seen).toEqual(['paisaBank']);
    expect(careful.me).toMatchObject({ weapon: 'rocket', stack: { stage: 'kept', copies: 2 } });
  });

  it('it does not start with a rival near, and settles for two when one comes right up to it', () => {
    const watched = offered(() => 0.2, 10);
    // Long enough to have seen them, and short of the draw.
    watched.step(60);
    expect(watched.seen).toEqual(['paisaBank']);
    const rushed = offered(() => 0.2, 45);
    rushed.step(120);
    expect([rushed.seen, rushed.me.stack!.held > 60]).toEqual([[], true]);
    rushed.step(60, () => { Object.assign(rushed.foe!.kart, { x: rushed.me.kart.x + 4, z: rushed.me.kart.z }); });
    expect(rushed.seen).toEqual(['paisaBank']);
  });

  it('left alone it risks about a third of its offers', () => {
    const dice = random(4), { w, me, bot } = offered(dice);
    let risked = 0;
    const N = 1000;
    for (let i = 0; i < N; i++) {
      Object.assign(me.stack!, { id: 1000 + i, held: 0 });
      me.fireHeld = false;
      w.tick++;
      // Unwilling, it taps too, and lets go again. Only a willing one still has the key down with the hold begun.
      bot.step(w);
      me.stack!.held = 10;
      me.fireHeld = true;
      if (bot.step(w).fire) risked++;
    }
    // Four standard deviations either side of 0.35.
    expect(Math.abs(risked / N - 0.35)).toBeLessThan(0.061);
  });
});
