import { describe, expect, it } from 'vitest';
import { landingSpot } from '../src/client/air/landingSpot';
import { voiceForPower } from '../src/client/audio/catalog';
import { readUtha, readUthaNews, RULES } from '../src/client/utha/link';
import { DiveWatch, REACH, SLAM_FALL, type UthaNews } from '../src/client/utha/view';
import { push } from '../src/shared/combat/damage';
import { UTHA } from '../src/shared/combat/config';
import { gravityAt } from '../src/shared/combat/lift';
import { slamLanding, slamSpot } from '../src/shared/combat/slam';
import type { CombatInput } from '../src/shared/combat/types';
import { WEAPONS } from '../src/shared/combat/weapons';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../src/shared/combat/world';
import { field, join } from './combat/helpers';

/** The pictures, HUD and sounds on the real rules: nothing here is made up. */
function play() {
  const world = field([], []), me = join(world, 0, 0), foe = join(world, 6, 0), far = join(world, 0, 40), news: UthaNews[] = [], voices: string[] = [], dives = new DiveWatch();
  let dived = 0;
  const view = (id = me.id) => readUtha(world, id, () => slamSpot(world.arena, me.kart));
  const step = (n: number, input: Partial<CombatInput> = {}) => { for (let i = 0; i < n; i++) { stepWorld(world, new Map([[me.id, { ...NO_COMBAT_INPUT, ...input }]])); for (const e of world.events) { const u = readUthaNews(e); if (u) news.push(u); if (e.type === 'activate') voices.push(voiceForPower(WEAPONS[e.weapon].power)?.key ?? e.weapon); } dived += dives.step(view().lifts).length; } };
  const tap = () => { step(1, { fire: true }); step(1); };
  equip(me, 'utha'); step(1); tap();
  return { world, me, foe, far, news, voices, step, tap, view, dived: () => dived, kinds: () => news.map((e) => e.kind) };
}

describe('Utha Le Re Baba', () => {
  it('uses the numbers of the rules', () => {
    expect(RULES).toEqual({ duration: UTHA.duration, warning: UTHA.slam.warning, radius: UTHA.radius, near: UTHA.slam.near, far: UTHA.slam.far, fall: UTHA.slam.speed });
    expect(REACH).toEqual({ cast: UTHA.radius, near: UTHA.slam.near, far: UTHA.slam.far });
    expect(SLAM_FALL).toBeLessThan(UTHA.slam.speed);
  });
  it('lifts who the rules lift, and shows the mark to the caster alone', () => {
    const p = play();
    expect(p.view().lifts).toMatchObject([{ fighter: p.me.id, riders: [p.foe.id], slam: null }]);
    expect(p.view(p.foe.id).lifts[0].mark).toBeNull();
    expect(p.view().lifts[0].mark?.aim).toBe('low');
    p.step(20);
    expect(p.view().lifts[0].mark?.aim).toBe('ready');
    expect(p.voices).toEqual(['lift']);
  });
  it('locks the very place that was marked, dives once, and lands once', () => {
    const p = play(); p.step(30);
    const { x, z } = p.view().lifts[0].mark!;
    p.tap();
    const { slam } = p.view().lifts[0];
    // The mark was drawn a tick before the press.
    expect(Math.hypot(slam!.x - x, slam!.z - z)).toBeLessThan(.3);
    expect(slam!.left).toBeGreaterThan(.25);
    p.step(60);
    expect(p.kinds()).toEqual(['lift', 'lock', 'slam']);
    expect([p.dived(), p.view().lifts, p.voices]).toEqual([1, [], ['lift']]);
  });
  it('says before each tick where it will land, whenever it is pushed, and changes nothing by asking', () => {
    for (const at of [0, 1, 5, 11, 16, 20, 21, 22, 23]) for (const v of [15, 8]) {
      const p = play(); p.step(30); p.tap();
      const lift = p.world.lifts[0], mark = { ...lift.slam! }, told: { x: number; y: number; z: number }[] = [];
      for (let t = 1; p.world.lifts.length && t < 60; t++) {
        // Away from the rival. Running into one would be a second push.
        if (at === t) push(p.me, -1, 0, v);
        const before = JSON.stringify([p.me.kart, lift]);
        told.push(slamLanding(p.world, lift)!);
        expect(JSON.stringify([p.me.kart, lift])).toBe(before);
        p.step(1);
      }
      const hit = p.news.at(-1)!;
      expect(hit.kind).toBe('slam');
      if (hit.kind !== 'slam') return;
      const off = (s: { x: number; y: number; z: number }) => Math.hypot(s.x - hit.x, s.y - hit.y, s.z - hit.z);
      // From the push on it is exact. Before that, and without one, it is the mark.
      for (const s of told.slice(at ? at - 1 : 0)) expect(off(s), `pushed ${at}`).toBeLessThan(1e-6);
      for (const s of told.slice(0, at ? at - 1 : undefined)) expect(Math.hypot(s.x - mark.x, s.z - mark.z)).toBeLessThan(.001);
      if (at === 1 && v === 15) expect(off(mark)).toBeGreaterThan(2);
    }
  });
  it('says so when there is no room, and when time runs out', () => {
    const p = play(); p.tap();
    expect(p.kinds()).toEqual(['lift', 'refuse']);
    p.step(260);
    expect(p.kinds()).toEqual(['lift', 'refuse', 'fade']);
  });
  it('stays on through an ordinary landing', () => { const p = play(); p.step(130); expect(p.me.kart.air).toBe(0); expect(p.view().lifts[0]).toMatchObject({ riders: [p.foe.id], mark: null }); });
  it('drops everyone when the caster is knocked out in the warning', () => {
    const p = play(); p.step(30); p.tap();
    p.world.pending.push({ target: p.me.id, attacker: p.foe.id, weapon: 'rocket', amount: 500, x: 0, z: 0 } as never);
    p.step(2);
    expect(p.kinds()).toEqual(['lift', 'lock', 'cancel']);
    expect(p.news.at(-1)).toMatchObject({ why: 'ko', riders: [p.foe.id] });
    p.step(60);
    expect([p.kinds().length, p.dived()]).toEqual([3, 0]);
  });
  it('expects a lifted kart further on', () => {
    const p = play(), k = { x: 0, y: 3, z: 0, vx: 0, vy: 0, vz: 12 }, z = (f: typeof p.foe) => landingSpot(k, 3, () => 0, gravityAt(p.world, f, p.world.tick + 1))!.z;
    expect(z(p.foe)).toBeGreaterThan(z(p.far) * 1.4);
  });
});
