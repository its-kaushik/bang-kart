import { describe, expect, it } from 'vitest';
import { voiceForPower } from '../src/client/audio/catalog';
import { readHustle, readHustleNews, RULES } from '../src/client/hustle/link';
import { CHANCES, type HustleNews, type Outcome } from '../src/client/hustle/view';
import { looseMarks } from '../src/shared/combat/airstrike';
import { AIRSTRIKE, PAISA, ROCKET, RUKO } from '../src/shared/combat/config';
import { roll } from '../src/shared/combat/dice';
import { outcomeOf } from '../src/shared/combat/paisa';
import type { CombatInput, Projectile, World } from '../src/shared/combat/types';
import { WEAPONS } from '../src/shared/combat/weapons';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { field, join } from './combat/helpers';

/** The pictures, HUD and sounds on the real rules: nothing here is made up. */
function play(crates: { x: number; z: number }[] = []) {
  const world = field([], crates), me = join(world, 0, 0), foe = join(world, 40, 40), news: HustleNews[] = [], voices: string[] = [];
  const step = (n: number, input: Partial<CombatInput> = {}) => { for (let i = 0; i < n; i++) { stepWorld(world, new Map([[me.id, { ...NO_COMBAT_INPUT, ...input }]])); for (const e of world.events) { const h = readHustleNews(e); if (h) news.push(h); if (e.type === 'activate') voices.push(voiceForPower(WEAPONS[e.weapon].power)?.key ?? e.weapon); } } };
  const tap = (n = 2) => { step(n, { fire: true }); step(1); };
  const shoot = (kind: 'rocket' | 'grenade' = 'rocket') => { const p: Projectile = { id: world.nextId++, kind, owner: foe.id, x: 0, y: .9, z: 7, vx: 0, vy: 0, vz: -ROCKET.speed, age: 5, launch: ROCKET.speed }; world.projectiles.push(p); step(6); };
  return { world, me, news, voices, step, tap, shoot, view: () => readHustle(world, looseMarks(world)), kinds: () => news.map((e) => e.kind) };
}

describe('Ruko Zara', () => {
  it('uses the numbers of the rules', () => {
    expect(RULES).toEqual({ duration: RUKO.duration, capacity: RUKO.capacity, radius: RUKO.radius, volley: RUKO.hold, gamble: PAISA.hold, blast: AIRSTRIKE.blast.radius });
    expect(CHANCES.map((c) => [c.outcome, c.percent / 100])).toEqual(PAISA.odds.map((o) => [...o]));
  });
  it('shows the queue, one shot, the volley, and speaks once', () => {
    const { me, news, voices, step, tap, shoot, view, kinds } = play();
    equip(me, 'ruko'); step(1); tap();
    expect(view().queues).toMatchObject([{ fighter: me.id, total: 5, shots: [], held: null }]);
    for (let i = 0; i < 3; i++) shoot();
    expect(view().queues[0].shots).toHaveLength(3);
    tap();
    step(5, { fire: true });
    expect(view().queues[0].held).toBeGreaterThan(0);
    step(20, { fire: true });
    expect(kinds()).toEqual(['freeze', 'catch', 'catch', 'catch', 'loose', 'volley']);
    expect(news.at(-1)).toMatchObject({ auto: false, shots: { length: 2 } });
    expect(view().queues).toEqual([]);
    expect(voices).toEqual(['freeze']);
  });
  it('ends without a shot, and marks where a bomb it let go will land', () => {
    const a = play(); equip(a.me, 'ruko'); a.step(1); a.tap(); a.step(310);
    expect(a.kinds()).toEqual(['freeze', 'thaw']);
    const b = play(); equip(b.me, 'ruko'); b.step(1); b.tap();
    b.me.ruko!.shots.push({ id: b.world.nextId++, kind: 'bomb', from: 9, age: 3, speed: 40, launch: 40, bomb: { strike: 77, index: 0 } });
    expect(b.view().landings).toEqual([]);
    b.tap();
    expect(b.view()).toMatchObject({ queues: [{ shots: [] }], landings: [{ radius: 4 }] });
    expect(b.view().landings[0].left).toBeGreaterThan(0);
  });
});

describe('Paisa Double', () => {
  const dice = (outcome: Outcome) => { for (let rng = 0; ; rng++) if (outcomeOf(roll({ rng } as World)) === outcome) return rng; };
  const invest = () => { const p = play([{ x: 0, z: 20 }]); equip(p.me, 'paisa'); p.step(1); p.tap(); expect(p.view().stakes).toMatchObject([{ stage: 'armed', weapon: null }]); p.world.pickups[0].holds = 'rocket'; p.me.kart.z = 20; p.step(1); p.world.pickups[0].wait = 1e6; expect(p.view().stakes).toMatchObject([{ stage: 'offer', weapon: 'rocket' }]); return p; };
  it('keeps ×2 on a tap, counts the copies down, and speaks once', () => {
    const p = invest();
    p.tap();
    expect(p.view()).toMatchObject({ stakes: [], copies: [{ left: 2, weapon: 'rocket' }] });
    p.step(2); p.tap(); p.step(90);
    expect(p.view().copies).toMatchObject([{ left: 1 }]);
    p.tap(); p.step(5);
    expect(p.view().copies).toEqual([]);
    expect(p.kinds()).toEqual(['invest', 'double', 'bank', 'next']);
    expect(p.voices.filter((v) => v === 'double')).toHaveLength(1);
  });
  it.each([['jackpot', 4], ['safe', 2], ['scammed', 0], ['bankrupt', 0]] as const)('shows %s once, with the copies it leaves', (outcome, left) => {
    const p = invest(); p.world.rng = dice(outcome);
    p.step(60, { fire: true });
    expect(p.view().stakes[0]).toMatchObject({ stage: 'risk' });
    p.step(250, { fire: true });
    expect(p.news.filter((e) => e.kind === 'result')).toMatchObject([{ outcome }]);
    expect(p.view().copies.map((c) => c.left)).toEqual(left ? [left] : []);
    expect(p.kinds().filter((k) => k === 'bank')).toEqual([]);
    expect(p.voices).toEqual(['double']);
  });
});
