import { describe, expect, it } from 'vitest';
import { Room } from '../../src/server/room';
import { createWorld } from '../../src/shared/combat/world';
import { DEPOT_07 } from '../../src/shared/map';
import { DEFAULT_LOOK, type Look } from '../../src/shared/net/looks';
import type { RoomView } from '../../src/shared/net/protocol';

const FULL: Look = { driver: 'frog', body: 'bunker', headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'galaxy', primary: 'teal', secondary: 'pink', trail: 'starfall', elimination: 'rip', victory: 'gigachad' };
const OTHER: Look = { ...FULL, driver: 'shark', body: 'phantom', elimination: 'black-hole' };

/** A browser that keeps what it was sent. */
const seat = () => {
  const got = { rooms: [] as RoomView[], snapshots: [] as unknown[][] };
  return { got, link: { emit: (event: string, ...args: unknown[]) => { if (event === 'room') got.rooms.push(args[0] as RoomView); if (event === 's') got.snapshots.push(args); } } };
};
const lookOf = (room: Room, id: number) => room.view().members.find((m) => m.id === id)!.look;

describe('looks in a room', () => {
  it('reach a late joiner, survive a knockout, a drop, a restart and the results, and never travel per frame', () => {
    const room = new Room('AAAAAA', true);
    const [a, b, c] = [seat(), seat(), seat()];
    const [ma, mb] = [room.join('Asha', FULL, a.link), room.join('Ravi', OTHER, b.link)];
    let now = 1000;
    const run = (ticks: number) => { for (let i = 0; i < ticks; i++) room.advance(now += 1000 / 60 + 0.01); };
    room.start(now);
    run(200);
    const late = room.join('Late', DEFAULT_LOOK, c.link);
    room.share();
    expect(c.got.rooms.at(-1)!.members.map((m) => m.look)).toEqual([FULL, OTHER, DEFAULT_LOOK]);

    const f = room.world!.fighters.find((o) => o.id === mb.fighter)!;
    const shared = a.got.rooms.length;
    for (let n = 0; n < 3; n++) {
      f.alive = false;
      f.respawn = 5;
      run(20);
      room.input(mb, room.match, room.world!.tick + 1, [32, 0]);
      run(3);
      expect(f.alive).toBe(true);
    }
    // Knockouts and respawns need no new look, and snapshots hold none.
    expect(a.got.rooms.length).toBe(shared);
    expect(JSON.stringify(a.got.snapshots.map((s) => s[5]))).not.toMatch(/frog|bunker|galaxy|shark/);

    room.drop(mb, now);
    run(30);
    room.resume(mb, b.link);
    expect(lookOf(room, mb.id)).toEqual(OTHER);
    // A change during play waits for the player to ask again afterwards.
    room.setLook(ma, DEFAULT_LOOK);
    expect(lookOf(room, ma.id)).toEqual(FULL);
    room.start(now);
    expect([ma, mb, late].map((m) => lookOf(room, m.id))).toEqual([FULL, OTHER, DEFAULT_LOOK]);
    room.toLobby();
    room.setLook(ma, OTHER);
    expect(lookOf(room, ma.id)).toEqual(OTHER);
  });

  it('are unknown to the simulation', () => {
    const room = new Room('AAAAAA', true);
    room.join('Asha', FULL, seat().link);
    room.join('Ravi', DEFAULT_LOOK, seat().link);
    room.start(0);
    const { arena: _, ...world } = room.world!;
    const [dressed, plain] = world.fighters.map(({ id: _id, name: _name, kart: { x: _x, z: _z, yaw: _yaw, ...kart }, ...f }) => ({ ...f, kart }));
    expect(dressed).toEqual(plain);
    const text = JSON.stringify(world);
    for (const id of Object.values(FULL)) expect(text).not.toContain(`"${id}"`);
    expect(Object.keys(world).sort()).toEqual(Object.keys(createWorld(DEPOT_07, 1)).filter((k) => k !== 'arena').sort());
  });
});
