import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assetsFor, voiceForPower, VOICES } from '../../src/client/audio/catalog';
import { place, VoiceGate } from '../../src/client/audio/mix';
import { parseSettings } from '../../src/client/audio/settings';
import { Cues, type Cue } from '../../src/client/combat/cues';
import { ITEM_IDS, WEAPONS } from '../../src/shared/combat/weapons';
import { equip, NO_COMBAT_INPUT, stepWorld } from '../../src/shared/combat/world';
import { field, FIRE, join } from '../combat/helpers';

describe('cue catalogue', () => {
  it('has all 14 recordings, served exactly as supplied', () => {
    expect(VOICES).toHaveLength(14);
    for (const asset of VOICES.map((v) => v.voice!)) {
      expect(existsSync(`public/${asset}`), asset).toBe(true);
      expect(readFileSync(`public/${asset}`).equals(readFileSync(`Kart_Meme_VO/${asset}`)), asset).toBe(true);
    }
  });
  it('finds lines by power number, and loads only what the game has', () => {
    const voiced = ITEM_IDS.filter((id) => WEAPONS[id].power), lines = voiced.map((id) => voiceForPower(WEAPONS[id].power)!.key);
    expect(lines).toEqual(expect.arrayContaining(['gully_cricket', 'jaldi_hato', 'mkb_aag']));
    expect(new Set(lines).size).toBe(voiced.length);
    expect(assetsFor(ITEM_IDS.map((id) => WEAPONS[id].power))).toHaveLength(voiced.length);
    expect(voiceForPower(2)).toMatchObject({ key: 'chappal', voice: 'audio/vo_original/chappal.wav' });
    expect(voiceForPower(3)).toMatchObject({ key: 'parcel', voice: 'audio/vo_original/parcel.wav' });
  });
});

describe('mixing rules', () => {
  const ears = { x: 0, z: 0, yaw: 0 };
  it('fades with distance and pans to the correct side', () => {
    expect(place(ears, 0, 26, 25).gain).toBe(0);
    expect(place(ears, 0, 5, 25).gain).toBeGreaterThan(place(ears, 0, 15, 25).gain);
    // Facing +Z, the kart's right is -X.
    expect(place(ears, -10, 0, 25).pan).toBeGreaterThan(0.5);
    expect(place(ears, 10, 0, 25).pan).toBeLessThan(-0.5);
    expect(place({ ...ears, yaw: Math.PI }, 10, 0, 25).pan).toBeGreaterThan(0.5);
    expect(place(ears, 0, 10, 25).pan).toBeCloseTo(0);
  });
  it('lets one line speak at a time, with yours first', () => {
    const g = new VoiceGate();
    expect(g.request(0, 2, false)).toBe(true);
    expect(g.request(1, 1, false)).toBe(false);
    expect(g.request(1, 1, true)).toBe(true);
    expect(g.request(1.9, 1, false)).toBe(false);
    expect(g.request(2.6, 1, false)).toBe(true);
  });
  it('speaks once per pickup, even when reported twice or late', () => {
    const g = new VoiceGate();
    expect([g.firstUse(1, 1), g.firstUse(1, 1), g.firstUse(2, 1), g.firstUse(1, 2), g.firstUse(1, 1)]).toEqual([true, false, true, true, false]);
  });
});

describe('saved settings', () => {
  it('survive a round trip, and damage falls back to defaults', () => {
    const s = parseSettings(null);
    s.volume.voice = 0.4;
    s.muted.effects = true;
    s.trim.horn = 1.5;
    expect(parseSettings(JSON.stringify(s))).toEqual(s);
    for (const bad of ['{', '7', 'null', '{"volume":{"master":"loud"},"muted":3}']) expect(parseSettings(bad)).toEqual(parseSettings(null));
    expect(parseSettings('{"volume":{"master":9}}').volume.master).toBe(1);
  });
});

describe('combat cues', () => {
  const listen = (w: ReturnType<typeof field>, me: number) => {
    const cues = new Cues(w, me);
    const log: Cue[] = [];
    cues.listen((c) => log.push(c));
    return { cues, log, names: () => log.map((c) => (c.phase === 'play' ? c.id : `${c.id}:${c.phase}`)) };
  };
  it('three swings with two contacts: one line, three swishes, two cracks', () => {
    const w = field();
    const [me, other] = [join(w, 0, 0), join(w, 0, 2.6)];
    equip(me, 'bat');
    const { cues, names } = listen(w, me.id);
    for (let i = 0; i < 140; i++) {
      if (i === 40) Object.assign(other.kart, { x: 0, z: 2.6, vx: 0, vz: 0 });
      if (i === 80) Object.assign(other.kart, { x: 0, z: 40, vx: 0, vz: 0 });
      stepWorld(w, new Map([[me.id, i % 40 < 5 ? FIRE : NO_COMBAT_INPUT]]));
      cues.tick();
    }
    const n = names();
    expect(['gully_cricket', 'swing', 'hit'].map((k) => n.filter((o) => o === k).length)).toEqual([1, 3, 2]);
  });
  it('a horn that hits five karts gives one line and one blast', () => {
    const w = field();
    const me = join(w, 0, 0);
    for (let i = 0; i < 5; i++) join(w, i * 1.6 - 3.2, 8 + (i % 2) * 2.2);
    equip(me, 'horn');
    const { cues, names } = listen(w, me.id);
    stepWorld(w, new Map([[me.id, FIRE]]));
    expect(w.events.filter((e) => e.type === 'hornPush')).toHaveLength(5);
    cues.tick();
    expect(names()).toEqual(['jaldi_hato', 'horn']);
  });
  it('can stop a remote flame after its owner has left the world', () => {
    const w = field();
    const me = join(w, 0, 0);
    const other = join(w, 0, 10);
    const { cues, names } = listen(w, me.id);
    w.events.push({ type: 'flameStart', fighter: other.id });
    cues.tick();
    w.fighters = [me];
    w.events = [{ type: 'flameStop', fighter: other.id }];
    cues.tick();
    cues.silence();
    expect(names()).toEqual(['flame:start', 'flame:stop']);
  });
  it('gives each new tank its own use number', () => {
    const w = field();
    const me = join(w, 0, 0);
    const { cues, log } = listen(w, me.id);
    for (let n = 0; n < 2; n++) {
      equip(me, 'flamethrower');
      stepWorld(w, new Map([[me.id, FIRE]]));
      cues.tick();
      stepWorld(w, new Map());
      cues.tick();
    }
    const voices = log.filter((c) => c.kind === 'voice');
    expect(voices).toHaveLength(2);
    expect(voices[1].use).toBeGreaterThan(voices[0].use);
  });
});
