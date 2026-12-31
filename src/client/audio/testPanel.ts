import { BAT, MACHINE_GUN, ROCKET } from '../../shared/combat/config';
import './audio.css';
import { voiceByKey, VOICES, type VoiceCue } from './catalog';
import { AIR_CUES, FLIGHT_CUES } from './airSounds';
import { button, slider } from './controls';
import { DRIFT_CUES } from './driftSounds';
import { GAME_SOUNDS, MAP_SOUNDS } from './gameSounds';
import type { AudioManager, At } from './manager';
import { MEME_CUES, MEME_SOUNDS, type MemeCueId } from './memeSounds';
import { BRAWL_CUES, BRAWL_SOUNDS, type BrawlCueId } from './brawlSounds';
import { HUSTLE_CUES, HUSTLE_SOUNDS, type HustleCueId } from './hustleSounds';
import { UTHA_CUES, UTHA_SOUNDS, type UthaCueId } from './uthaSounds';
import { STEALTH_CUES, STEALTH_SOUNDS, type StealthCueId } from './stealthSounds';
import { DECOY_CUES, DECOY_SOUNDS, type DecoyCueId } from './decoySounds';
import { TRICK_CUES, TRICK_SOUNDS, type TrickCueId } from './trickSounds';
import type { Ears } from './mix';
import { RAM_CUES } from './ramSounds';

const CUE_NAMES: Record<keyof typeof DRIFT_CUES, string> = {
  charge1: 'Blue charge', charge2: 'Orange charge', charge3: 'Purple charge', release1: 'Blue release', release2: 'Orange release', release3: 'Purple release',
  padSmall: 'Small pad', padLarge: 'Large pad', padSmallBack: 'Small pad returns', padLargeBack: 'Large pad returns',
};
const RAM_NAMES: Record<keyof typeof RAM_CUES, string> = {
  ram: 'Ram', ramBig: 'Hard ram', ramMutual: 'Both boosting', rewardKo: 'Fuel for a KO', rewardDeflect: 'Fuel for a perfect deflect', rewardRam: 'Fuel for a ram',
  overboost: 'Overboost begins', warn1: 'Heat warning 1', warn2: 'Heat warning 2', warn3: 'Heat warning 3', overheat: 'Overheat', locked: 'Boost pressed while locked', ready: 'Boost ready',
};
const AIR_NAMES: Record<keyof typeof AIR_CUES, string> = {
  jump: 'Jump', double: 'Double jump', flipFront: 'Front flip', flipBack: 'Backflip', flipRoll: 'Barrel roll', landLight: 'Light landing', landHeavy: 'Heavy landing',
};
const FLIGHT_NAMES: Record<keyof typeof FLIGHT_CUES, string> = {
  ignite: 'Air rocket lights', dry: 'Air thrust used up', stunt: 'Stunt landed', stuntDouble: 'Double rotation landed', perfect: 'Perfect landing', dodge: 'Perfect dodge', airKo: 'Airborne KO',
};
const TRICK_NAMES: Record<TrickCueId, string> = {
  shoot: 'Uday: shot', daze: 'Uday: hit', squeal: 'Uday: wrong way', clear: 'Uday: over', fizzle: 'Uday: fizzles', blocked: 'Uday: blocked', pop: 'Fake crate', turn: 'Turned round',
  open: 'Aim: open', close: 'Aim: put away', hurry: 'Aim: hurry', call: 'Strike: accepted', jet: 'Strike: jet', whistle: 'Strike: falling', boom: 'Strike: blast',
};
const BRAWL_NAMES: Record<BrawlCueId, string> = {
  shoot: 'Tow: hook fired', latch: 'Tow: latched, one siren', miss: 'Tow: missed', refused: 'Tow: blocked', letgo: 'Tow: let go', snap: 'Tow: cable cut', fling: 'Tow: fling', flung: 'Tow: you are flung', crash: 'Tow: third-kart crash',
  brace: 'Bank: breath in', soak: 'Bank: hit swallowed', full: 'Bank: full', lock: 'Bank: aiming', last: 'Bank: about to burst', burst: 'Bank: shockwave', blast: 'Bank: blast', fizzle: 'Bank: nothing in it',
};
const HUSTLE_NAMES: Record<HustleCueId, string> = {
  freeze: 'Ruko: freeze', catch: 'Ruko: caught', full: 'Ruko: queue full', loose: 'Ruko: one away', volley: 'Ruko: volley', thaw: 'Ruko: over, empty', tick: 'Ruko: last second', whistle: 'Ruko: bomb falling',
  invest: 'Paisa: invested', double: 'Paisa: doubled', bank: 'Paisa: ×2 kept', beat: 'Paisa: heartbeat', jackpot: 'Paisa: jackpot', safe: 'Paisa: safe', scammed: 'Paisa: scammed', bankrupt: 'Paisa: bankrupt', next: 'Paisa: next copy',
};
const UTHA_NAMES: Record<UthaCueId, string> = {
  lift: 'Utha: lift', target: 'Utha: slam ready', refuse: 'Utha: need clearance', lock: 'Utha: locked', dive: 'Utha: dive', slam: 'Utha: slam', cancel: 'Utha: caster down', fade: 'Utha: time up', tick: 'Utha: last moments',
};
const STEALTH_NAMES: Record<StealthCueId, string> = {
  vanish: 'India: vanish', heart: 'India: heartbeat', lock: 'India: dash warning', dash: 'India: dash', strike: 'India: takedown', clang: 'India: thrown back', gulp: 'India: swallowed', whiff: 'India: missed', wall: 'India: into a wall', appear: 'India: seen again', tick: 'India: last second',
};
const DECOY_NAMES: Record<DecoyCueId, string> = {
  split: 'Lagaan: split', swap: 'Lagaan: swapped', no: 'Lagaan: cannot swap', pop: 'Lagaan: confetti', scam: 'Lagaan: scam ho gaya', vanish: 'Lagaan: time up', dud: 'Lagaan: fake shot in a Ruko',
};
const MEME_NAMES: Record<MemeCueId, string> = {
  throw: 'Chappal thrown', throwGold: 'Gold thrown', slap: 'Slap', slapBig: 'Big slap', catch: 'Caught', fumble: 'Pressed too early', miss: 'Own slipper: bonk', lost: 'Chappal lost', gold: 'Turns to gold', batted: 'Chappal batted away',
  launch: 'Parcel launched', stick: 'Parcel sticks', whiff: 'Parcel misses', tick: 'Tick', tickFast: 'Tick, last seconds', pass: 'Parcel passed', drop: 'Parcel dropped', final: 'Last second', blast: 'Parcel explodes',
};
const heading = (text: string) => Object.assign(document.createElement('h3'), { textContent: text });

/** F8 test bench for every recording and mix rule. It uses the same calls as the game. */
export class AudioTestPanel {
  private root = document.createElement('section');
  private status = document.createElement('p');
  private meter = document.createElement('i');
  private from = document.createElement('select');
  private timers = new Set<number>();
  private since = 1;

  constructor(private audio: AudioManager, private ears: () => Ears, engines: { label: string; rev(): void }[]) {
    this.root.id = 'audio-test';
    this.root.hidden = true;
    const top = document.createElement('header');
    top.append(Object.assign(document.createElement('h2'), { textContent: 'Audio test' }), button('Stop all sounds', () => this.stop()), button('Close (F8)', () => this.toggle()));
    const bar = document.createElement('div');
    bar.className = 'meter';
    bar.append(this.meter);

    this.from.append(...['You', 'Other kart, 8 m left', 'Other kart, 8 m right', 'Other kart, 20 m ahead', 'Other kart, 30 m ahead'].map((t, i) => new Option(t, String(i))));
    const where = document.createElement('label');
    where.className = 'from';
    where.append('Heard from', this.from);

    const mixes = document.createElement('div');
    mixes.className = 'mixes';
    mixes.append(
      button('Bat: line, swing, hit', () => { this.say('gully_cricket'); this.effect('swing'); this.after(BAT.active * 500, () => this.effect('hit')); }),
      button('Horn: line and blast', () => { this.say('jaldi_hato'); this.effect('horn'); }),
      button('Flame: line, 3 s fire, ignition', () => { this.say('mkb_aag'); this.playLoop(3000); this.after(500, () => this.effect('ignite')); }),
      button(`Machine gun · ${MACHINE_GUN.ammo} rounds`, () => {
        const at = this.at;
        for (let i = 0; i < MACHINE_GUN.ammo; i++) {
          this.after(i * MACHINE_GUN.interval * 1000, () => this.effect('gun_shot', at));
        }
      }),
      button('Rocket · launch to impact', () => {
        const travel = 18 / ROCKET.speed * 1000;
        this.effect('rocket_launch');
        this.playLoop(travel, 'rocket_fly', 'testRocket', this.spot(0, 9));
        this.after(travel, () => this.audio.effect('explosion_rocket', this.spot(0, 18), { range: 75 }));
      }),
      button('Pile-up: 4 karts at once', () => this.pileUp()),
      button('Yours cuts off theirs', () => { this.say('freeze', this.spot(-1, 8)); this.after(600, () => this.say('gully_cricket', null)); }),
      button('Theirs waits for yours', () => { this.say('jaldi_hato', null); this.after(300, () => this.say('decoy', this.spot(1, 8))); }),
    );

    const motors = document.createElement('div');
    motors.className = 'mixes';
    motors.append(...engines.map((e) => button(e.label, e.rev)));
    const drift = document.createElement('div');
    drift.className = 'mixes';
    const cue = (label: string, cues: readonly { key: string; gain: number; rate: number; range?: number }[]) => button(label, () => {
      const at = this.at;
      for (const { key, ...shape } of cues) this.audio.effect(key, at, shape);
    });
    drift.append(...Object.entries(DRIFT_CUES).map(([id, cues]) => cue(CUE_NAMES[id as keyof typeof DRIFT_CUES], cues)));
    const ram = document.createElement('div');
    ram.className = 'mixes';
    ram.append(...Object.entries(RAM_CUES).map(([id, cues]) => cue(RAM_NAMES[id as keyof typeof RAM_CUES], cues)));
    const air = document.createElement('div');
    air.className = 'mixes';
    air.append(...Object.entries(AIR_CUES).map(([id, cues]) => cue(AIR_NAMES[id as keyof typeof AIR_CUES], cues)),
      ...Object.entries(FLIGHT_CUES).map(([id, cues]) => cue(FLIGHT_NAMES[id as keyof typeof FLIGHT_CUES], cues)));
    const meme = document.createElement('div');
    meme.className = 'mixes';
    meme.append(...Object.entries(MEME_CUES).map(([id, cues]) => cue(MEME_NAMES[id as MemeCueId], cues)));
    const tricks = document.createElement('div');
    tricks.className = 'mixes';
    tricks.append(...Object.entries(TRICK_CUES).map(([id, cues]) => cue(TRICK_NAMES[id as TrickCueId], cues)));
    const brawl = document.createElement('div');
    brawl.className = 'mixes';
    brawl.append(...Object.entries(BRAWL_CUES).map(([id, cues]) => cue(BRAWL_NAMES[id as BrawlCueId], cues)));
    const hustle = document.createElement('div');
    hustle.className = 'mixes';
    hustle.append(...Object.entries(HUSTLE_CUES).map(([id, cues]) => cue(HUSTLE_NAMES[id as HustleCueId], cues)));
    const utha = document.createElement('div');
    utha.className = 'mixes';
    utha.append(...Object.entries(UTHA_CUES).map(([id, cues]) => cue(UTHA_NAMES[id as UthaCueId], cues)));
    const stealth = document.createElement('div');
    stealth.className = 'mixes';
    stealth.append(...Object.entries(STEALTH_CUES).map(([id, cues]) => cue(STEALTH_NAMES[id as StealthCueId], cues)));
    const decoys = document.createElement('div');
    decoys.className = 'mixes';
    decoys.append(...Object.entries(DECOY_CUES).map(([id, cues]) => cue(DECOY_NAMES[id as DecoyCueId], cues)));
    const game = document.createElement('div');
    game.className = 'rows';
    for (const [key, s] of Object.entries({ ...GAME_SOUNDS, ...MAP_SOUNDS, ...MEME_SOUNDS, ...TRICK_SOUNDS, ...BRAWL_SOUNDS, ...HUSTLE_SOUNDS, ...UTHA_SOUNDS, ...STEALTH_SOUNDS, ...DECOY_SOUNDS })) {
      game.append(this.row(key, s.loop ? `${s.label} (2 s)` : s.label, true, () => (s.loop ? this.hum(key) : this.effect(key))));
    }
    const voices = document.createElement('div');
    voices.className = 'rows';
    for (const v of VOICES) voices.append(this.row(v.key, `#${v.id} ${v.name}: ${v.line}`, v.voice !== null, () => this.say(v.key)));

    const reset = button('Reset levels', () => {
      audio.settings.change((s) => { s.trim = {}; });
      for (const show of this.shows) show(1);
    });
    this.root.append(top, this.status, bar, where, heading('Together'), mixes, heading('Engines'), motors, heading('Drift and boost pads'), drift, heading('Ramming and heat'), ram, heading('Jumping and flying'), air, heading('Chappal and parcel'), meme, heading('Control Uday and airstrike'), tricks, heading('Traffic police and Maaro'), brawl, heading('Ruko and Paisa'), hustle, heading('Utha Le Re Baba'), utha, heading('Mr. India'), stealth, heading('Teen Guna Lagaan'), decoys, heading('Game sounds'), game, heading('Meme recordings'), voices, reset);
    document.body.append(this.root);
    // Buttons and sliders give focus back, so Space and arrows keep driving the kart.
    this.root.addEventListener('click', (e) => { if (!(e.target instanceof HTMLSelectElement)) (document.activeElement as HTMLElement | null)?.blur(); });
    this.from.onchange = () => this.from.blur();
    addEventListener('keydown', (e) => {
      if (e.code !== 'F8') return;
      e.preventDefault();
      if (!e.repeat) this.toggle();
    });
  }
  private shows: ((v: number) => void)[] = [];

  toggle() {
    this.root.hidden = !this.root.hidden;
    if (this.root.hidden) return this.stop();
    // Only opening this panel downloads recordings for items that are not in the game yet.
    for (const v of VOICES) if (v.voice) void this.audio.load(v.voice);
  }

  private row(key: string, label: string, available: boolean, play: () => void) {
    const row = document.createElement('div');
    const b = button('Play', play);
    b.setAttribute('aria-label', `Play ${label}`);
    b.disabled = !available;
    const level = slider(label, 2, this.audio.settings.now.trim[key] ?? 1, (v) => this.audio.settings.change((s) => { s.trim[key] = v; }));
    this.shows.push(level.show);
    row.append(b, level.row);
    return row;
  }

  /** A point beside the listener. `side` is -1 for left, 1 for right and 0 for ahead. */
  private spot(side: number, metres: number): At {
    const { x, z, yaw } = this.ears();
    const a = yaw - (side * Math.PI) / 2;
    return { x: x + Math.sin(a) * metres, z: z + Math.cos(a) * metres };
  }

  private get at(): At {
    return [null, this.spot(-1, 8), this.spot(1, 8), this.spot(0, 20), this.spot(0, 30)][Number(this.from.value)];
  }

  private say(key: string, at: At = this.at) {
    this.audio.voice(voiceByKey(key) as VoiceCue, at);
  }

  private effect(key: string, at: At = this.at) {
    this.audio.effect(key, at);
  }

  private playLoop(ms: number, key = 'flame', id = 'test', at: At = this.at) {
    this.audio.stopLoop(id);
    this.audio.loop(id, key, at);
    this.after(ms, () => this.audio.stopLoop(id));
  }

  /** Two seconds of a sound that the game normally shapes itself. */
  private hum(key: string) {
    if (key === 'flame') return this.playLoop(2000);
    const at = this.at;
    for (let ms = 0; ms < 2000; ms += 50) this.after(ms, () => this.audio.stream('test', key, { gain: 1, at }));
    this.after(2000, () => this.audio.stopStream('test'));
  }

  private pileUp() {
    ['mkb_aag', 'absorb', 'lift', 'tow'].forEach((key, i) => this.say(key, i === 3 ? null : this.spot(i - 1, 8)));
    for (let i = 0; i < 3; i++) {
      this.playLoop(2500, 'flame', `test${i}`, this.spot(i - 1, 8 + i * 4));
      this.after(i * 120, () => { this.effect('hit', this.spot(i - 1, 6)); this.effect('swing', null); });
    }
    this.effect('horn', null);
    this.effect('ignite', this.spot(1, 5));
  }

  private after(ms: number, act: () => void) {
    const t = window.setTimeout(() => { this.timers.delete(t); act(); }, ms);
    this.timers.add(t);
  }

  /** Silences the bench, including sounds it has queued. */
  stop() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.audio.stopAll();
  }

  /** Call once per drawn frame. */
  frame(dt: number) {
    if (this.root.hidden) return;
    this.meter.style.transform = `scaleX(${Math.min(1, this.audio.level()).toFixed(3)})`;
    if ((this.since += dt) < 0.15) return;
    this.since = 0;
    const s = this.audio.stats();
    const missing = Object.keys(s.files).filter((f) => s.files[f] === 'missing');
    this.status.textContent = `Audio: ${s.context}. Playing ${s.sounds}${s.speaking ? ', speaking' : ''}${s.ducking ? ', effects lowered' : ''}.${missing.length ? ` Missing: ${missing.join(', ')}` : ''}`;
  }
}
