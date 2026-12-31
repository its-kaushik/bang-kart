import { describe, expect, it } from 'vitest';
import { readHeld, readMeme, readMemeNews, type MemeNews } from '../src/client/meme/view';
import type { CombatInput, Fighter, World } from '../src/shared/combat/types';
import { equip, stepWorld } from '../src/shared/combat/world';
import { field, FIRE, join } from './combat/helpers';

/** What the pictures and sounds are told by the real rules. */
const play = (w: World, ticks: number, input: (i: number) => [Fighter, CombatInput][] = () => []) => {
  const news: MemeNews[] = [];
  for (let i = 0; i < ticks; i++) {
    stepWorld(w, new Map(input(i).map(([f, c]) => [f.id, c])));
    for (const e of w.events) { const n = readMemeNews(e, w); if (n) news.push(n); }
  }
  return news;
};
const kinds = (news: MemeNews[]) => news.map((n) => n.kind);
const armed = (w: World, weapon: 'chappal' | 'parcel' | 'bat', x: number, z: number, yaw = 0) => { const f = join(w, x, z, yaw); equip(f, weapon); return f; };

describe('the chappal', () => {
  it('goes out, turns for home and says when it can be caught', () => {
    const w = field(), f = armed(w, 'chappal', 0, 0);
    expect(readHeld(f)).toEqual({ level: 0, away: false });
    const first = play(w, 1, () => [[f, FIRE]]);
    expect(first).toMatchObject([{ kind: 'throw', fighter: f.id, level: 0 }]);
    expect(readHeld(f)).toEqual({ level: 0, away: true });
    expect(readMeme(w).chappals).toMatchObject([{ id: first[0].id, thrower: f.id, leg: 'out', arrives: null, open: false, size: 1 }]);
    let opened = false;
    for (let i = 0; i < 90 && !opened; i++) {
      play(w, 1);
      const [c] = readMeme(w).chappals;
      if (c.leg === 'back') expect(c.arrives).toBeGreaterThan(0);
      opened = c.open;
    }
    expect(readMeme(w).chappals[0].arrives).toBeCloseTo(.25, 1);
    expect(play(w, 1, () => [[f, FIRE]])).toMatchObject([{ kind: 'catch', level: 1 }]);
    expect(readHeld(f)).toEqual({ level: 1, away: false });
  });
  it('missed, and lost, are told apart', () => {
    const w = field(), f = armed(w, 'chappal', 0, 0);
    expect(kinds(play(w, 100, (i) => (i ? [] : [[f, FIRE]])))).toEqual(['throw', 'miss']);
  });
  it('sent off by a bat, it says which way', () => {
    const w = field(), f = armed(w, 'chappal', 0, 0), b = armed(w, 'bat', 0, 11, Math.PI);
    f.protection = b.protection = 0;
    const news = play(w, 40, (i) => (i === 0 ? [[f, FIRE]] : i === 14 ? [[b, FIRE]] : []));
    const hit = news.find((n) => n.kind === 'batted');
    expect(hit).toMatchObject({ by: b.id, level: 0 });
    expect((hit as { dz: number }).dz).toBeLessThan(0);
    expect(readHeld(f)).toBeNull();
  });
});

describe('the parcel', () => {
  const stuck = () => {
    const w = field(), a = armed(w, 'parcel', 0, 0), b = join(w, 0, 10);
    a.protection = b.protection = 0;
    return { w, a, b, news: play(w, 30, (i) => (i ? [] : [[a, FIRE]])) };
  };
  it('has a carrier, a deadline and one bang', () => {
    const { w, a, b, news } = stuck();
    expect(news).toMatchObject([{ kind: 'launch', fighter: a.id }, { kind: 'stick', by: a.id, target: b.id }]);
    const [p] = readMeme(w).parcels;
    expect(p).toMatchObject({ id: news[0].id, carrier: b.id, radius: 6 });
    expect(p.left).toBeGreaterThan(7);
    expect(play(w, 480)).toMatchObject([{ kind: 'blast', id: p.id, carrier: b.id }]);
    expect(readMeme(w).parcels).toEqual([]);
  });
  it('dropped, it lies where it fell with the same time left', () => {
    const { w, b } = stuck(), before = readMeme(w).parcels[0].left;
    b.alive = false; b.respawn = 600;
    expect(kinds(play(w, 1))).toEqual(['drop']);
    const [p] = readMeme(w).parcels;
    expect(p.carrier).toBeNull();
    expect(p.left).toBeCloseTo(before - 1 / 60, 5);
  });
});
