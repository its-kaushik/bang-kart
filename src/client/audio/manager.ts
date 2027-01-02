import { VOICE_GAIN, type VoiceCue } from './catalog';
import { assetOf, GAME_SOUNDS, MAP_SOUNDS, introOf, loopOf, RECORDINGS, type BuiltSound, type GameSound } from './gameSounds';
import { FLAIR_SOUNDS, trackOf } from './flairSounds';
import { MEME_SOUNDS } from './memeSounds';
import { TRICK_SOUNDS } from './trickSounds';
import { BRAWL_SOUNDS } from './brawlSounds';
import { HUSTLE_SOUNDS } from './hustleSounds';
import { UTHA_SOUNDS } from './uthaSounds';
import { STEALTH_SOUNDS } from './stealthSounds';
import { DECOY_SOUNDS } from './decoySounds';
import { RATE } from './synth';
import { place, RANGE, VoiceGate, type Ears } from './mix';
import { BUSES, type Bus, type SettingsStore } from './settings';

/** A place in the arena, or null for the local player: centred and close. */
export type At = { x: number; z: number } | null;

interface Sound { source: AudioBufferSourceNode; envelope: GainNode; level: GainNode; pan: StereoPannerNode | null }
/** A continuous sound that the game reshapes every frame, such as an engine. */
interface Stream { key: string; source: AudioBufferSourceNode; level: GainNode; pan: StereoPannerNode }
export interface StreamShape { gain: number; rate?: number; localPan?: number; at?: At; bus?: 'engine' | 'effects' }
export interface EffectShape {
  gain?: number; rate?: number; range?: number;
  /** Names a sound that may have to end early. A new one with the same tag replaces it. */
  tag?: string;
  /** Seconds to skip, for joining a picture that has already started. */
  from?: number;
}

const gameSounds: Record<string, GameSound> = GAME_SOUNDS;
const builtSounds: Record<string, BuiltSound> = { ...MAP_SOUNDS, ...FLAIR_SOUNDS, ...MEME_SOUNDS, ...TRICK_SOUNDS, ...BRAWL_SOUNDS, ...HUSTLE_SOUNDS, ...UTHA_SOUNDS, ...STEALTH_SOUNDS, ...DECOY_SOUNDS };
interface Loop { key: string; at: At; sound: Sound | null }

const DUCK = 10 ** (-4 / 20);
const DUCK_IN = 0.04;
const DUCK_OUT = 0.12;
const LOOP_IN = 0.02;
const LOOP_OUT = 0.025;
const CUT = 0.04;
const MAX_SOUNDS = 28;
/** Streams quieter than this are switched off. */
const SILENT = 0.002;
const STREAM_OUT = 0.06;
/** A sound asked for this soon after the first key press still plays, while the browser opens the speakers. */
const OPENING = 0.3;

/**
 * Plays recorded voices and effects. Knows nothing about weapons, so any item can use it.
 * If audio is blocked, missing or still loading, calls do nothing and nothing is queued for later.
 */
export class AudioManager {
  private context: AudioContext | null = null;
  private buses: Record<Bus | 'sustained' | 'humming', GainNode> | null = null;
  private meter: AnalyserNode | null = null;
  /** Decodes before the first key press, when a real context may not start yet. */
  private decoder: OfflineAudioContext | null = null;
  private files = new Map<string, Promise<AudioBuffer | null>>();
  private buffers = new Map<string, AudioBuffer | null>();
  private made = new Map<string, AudioBuffer>();
  private making = false;
  private sounds = new Set<Sound>();
  private tagged = new Map<string, Sound>();
  private loops = new Map<string, Loop>();
  private streams = new Map<string, Stream>();
  private previousTake = new Map<string, number>();
  private line: Sound | null = null;
  private gate = new VoiceGate();
  private ears: Ears = { x: 0, z: 0, yaw: 0 };
  private openedAt = -Infinity;
  private lineListeners = new Set<(v: VoiceCue) => void>();
  private stops = new AbortController();

  constructor(readonly settings: SettingsStore) {
    try { this.decoder = new OfflineAudioContext(1, 1, 48000); } catch { /* no Web Audio: the game stays silent */ }
    settings.listen(() => this.applySettings());
    const { signal } = this.stops;
    // Browsers only allow sound after a key or click, and may take it away again later.
    for (const type of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(type, () => this.unlock(), { capture: true, signal });
    addEventListener('blur', () => this.stopLoops(), { signal });
    addEventListener('pagehide', () => this.stopAll(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopAll();
        void this.context?.suspend().catch(() => undefined);
      } else if (this.context) this.resume();
    }, { signal });
  }

  /** Called with each line that is spoken, or would be if voices were not muted. For captions. */
  onLine(fn: (v: VoiceCue) => void) {
    this.lineListeners.add(fn);
  }

  // Loading

  /** Fetches and decodes a file once. Later calls, and failures, reuse the first answer. */
  load(asset: string): Promise<AudioBuffer | null> {
    let file = this.files.get(asset);
    if (!file) {
      file = this.fetch(asset).catch(() => null).then((buffer) => {
        this.buffers.set(asset, buffer);
        return buffer;
      });
      this.files.set(asset, file);
    }
    return file;
  }

  private async fetch(asset: string) {
    if (!this.decoder) return null;
    const response = await fetch(import.meta.env.BASE_URL + asset);
    // A host may answer a missing file with a web page, which then fails to decode.
    return response.ok ? this.decoder.decodeAudioData(await response.arrayBuffer()) : null;
  }

  /** Fetches every recording the game uses. Engines come first: they are the first thing anyone hears. */
  loadGame() {
    void this.prepareEffects();
    return Promise.all(RECORDINGS.map((file) => this.load(assetOf(file))));
  }

  /** Keep the map and cosmetic effects from blocking the first frame. */
  private async prepareEffects() {
    if (!this.decoder || this.making || this.made.size) return;
    this.making = true;
    try {
      for (const [key, sound] of Object.entries(builtSounds)) {
        await new Promise((resolve) => setTimeout(resolve));
        if (this.stops.signal.aborted) return;
        const samples = sound.make();
        const buffer = new AudioBuffer({ length: samples.length, sampleRate: RATE, numberOfChannels: 1 });
        buffer.copyToChannel(samples, 0);
        this.made.set(key, buffer);
      }
    } finally {
      this.making = false;
    }
  }

  /** The decoded file and level for a sound or engine recording, if it has arrived. */
  private find(key: string) {
    const track = trackOf(key);
    if (track || builtSounds[key]) {
      const buffer = track ? this.buffers.get(track.asset) : this.made.get(key);
      return buffer ? { buffer, file: key, gain: track?.gain ?? builtSounds[key].gain } : null;
    }
    const sound = gameSounds[key];
    const files = sound?.files ?? [key];
    let take = 0;
    if (files.length > 1) {
      const previous = this.previousTake.get(key);
      take = Math.floor(Math.random() * (files.length - Number(previous !== undefined)));
      if (previous !== undefined && take >= previous) take++;
      this.previousTake.set(key, take);
    }
    const file = files[take];
    const buffer = this.buffers.get(assetOf(file));
    return buffer ? { buffer, file, gain: sound?.gain ?? 1 } : null;
  }

  /** A looping source. The files carry spare audio at both ends, so the loop is taken from inside. */
  private looping(c: AudioContext, buffer: AudioBuffer, file: string) {
    const length = loopOf(file) ?? buffer.duration;
    const intro = introOf(file);
    const start = Math.max(0, (buffer.duration - length - intro) / 2);
    const loopStart = start + intro;
    return { source: new AudioBufferSourceNode(c, { buffer, loop: true, loopStart, loopEnd: loopStart + length }), start, loopStart, length };
  }

  status(asset: string): 'none' | 'loading' | 'ready' | 'missing' {
    if (!this.files.has(asset)) return 'none';
    const buffer = this.buffers.get(asset);
    return buffer === undefined ? 'loading' : buffer ? 'ready' : 'missing';
  }

  // Context

  private unlock() {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (!this.context) {
      try { this.context = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
      this.wire(this.context);
      this.openedAt = performance.now() / 1000;
    }
    if (this.context.state !== 'running') this.resume();
  }

  private resume() {
    if (document.hidden || !this.context) return;
    this.openedAt = performance.now() / 1000;
    void this.context.resume().catch(() => undefined);
  }

  private wire(c: AudioContext) {
    const node = () => c.createGain();
    this.buses = { master: node(), voice: node(), effects: node(), sustained: node(), engine: node(), humming: node() };
    const { master, voice, effects, sustained, engine, humming } = this.buses;
    sustained.connect(effects).connect(master);
    humming.connect(engine).connect(master);
    voice.connect(master);
    // Only catches pile-ups. Normal play stays below it, so recordings are not coloured.
    const limiter = new DynamicsCompressorNode(c, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
    this.meter = new AnalyserNode(c, { fftSize: 1024 });
    master.connect(limiter).connect(this.meter).connect(c.destination);
    for (const bus of BUSES) this.buses[bus].gain.value = this.settings.gain(bus);
  }

  private applySettings() {
    if (!this.context || !this.buses) return;
    for (const bus of BUSES) this.buses[bus].gain.setTargetAtTime(this.settings.gain(bus), this.context.currentTime, 0.012);
    if (this.settings.now.muted.voice || this.settings.gain('voice') === 0) this.duck(false);
    this.refreshLoops();
  }

  private ready(): AudioContext | null {
    const c = this.context;
    if (!c || document.hidden) return null;
    return c.state === 'running' || performance.now() / 1000 - this.openedAt < OPENING ? c : null;
  }

  // Playing

  private trim(key: string) {
    return this.settings.now.trim[key] ?? 1;
  }

  private start(c: AudioContext, buffer: AudioBuffer, bus: GainNode, gain: number, at: At, range: number, loop?: string, motion?: GameSound['motion'], from = 0): Sound {
    const round = loop ? this.looping(c, buffer, loop) : null;
    const source = round?.source ?? new AudioBufferSourceNode(c, { buffer });
    const envelope = c.createGain();
    const level = c.createGain();
    const pan = at || motion?.sweep ? c.createStereoPanner() : null;
    const spot = at && place(this.ears, at.x, at.z, range);
    level.gain.value = gain * (spot?.gain ?? 1);
    if (pan && spot) pan.pan.value = spot.pan;
    else if (pan && motion?.sweep) {
      // Only the local player's bat crosses the listener. Distant swings stay at their source.
      pan.pan.setValueAtTime(motion.sweep, c.currentTime);
      pan.pan.linearRampToValueAtTime(-motion.sweep, c.currentTime + motion.seconds);
    }
    if (motion?.fade) {
      envelope.gain.setValueAtTime(1, c.currentTime);
      envelope.gain.linearRampToValueAtTime(0.48, c.currentTime + motion.seconds);
      envelope.gain.linearRampToValueAtTime(0, c.currentTime + buffer.duration);
    }
    source.connect(envelope).connect(level);
    if (pan) level.connect(pan).connect(bus);
    else level.connect(bus);
    const sound: Sound = { source, envelope, level, pan };
    source.onended = () => {
      for (const n of [source, envelope, level, pan]) n?.disconnect();
      this.sounds.delete(sound);
      for (const [tag, s] of this.tagged) if (s === sound) this.tagged.delete(tag);
      if (this.line === sound) this.line = null;
    };
    this.sounds.add(sound);
    if (loop) {
      envelope.gain.setValueAtTime(0, c.currentTime);
      envelope.gain.linearRampToValueAtTime(1, c.currentTime + LOOP_IN);
    }
    source.start(0, round?.start ?? from);
    return sound;
  }

  private fadeOut(s: Sound, seconds: number) {
    const now = this.context!.currentTime;
    const g = s.envelope.gain;
    const from = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(from, now);
    g.linearRampToValueAtTime(0, now + seconds);
    s.source.stop(now + seconds + 0.005);
  }

  /** Plays a one-shot effect. Unknown, unrecorded or out-of-range effects are silent. */
  effect(key: string, at: At = null, { gain = 1, rate = 1, range = RANGE.effect, tag, from = 0 }: EffectShape = {}) {
    if (tag) this.stopEffect(tag);
    const c = this.ready();
    const found = this.find(key);
    if (!c || !found || from >= found.buffer.duration) return;
    if (at && place(this.ears, at.x, at.z, range).gain === 0) return;
    // Your own sounds always get through a pile-up.
    if (at && this.sounds.size >= MAX_SOUNDS) return;
    const motion = gameSounds[key]?.motion;
    const sound = this.start(c, found.buffer, this.buses!.effects, found.gain * gain * this.trim(key), at, range, undefined, motion, from);
    sound.source.playbackRate.setValueAtTime(rate, c.currentTime);
    if (motion?.endRate) sound.source.playbackRate.linearRampToValueAtTime(rate * motion.endRate, c.currentTime + motion.seconds);
    if (tag) this.tagged.set(tag, sound);
  }

  /** Moves a tagged effect from left to right as whatever makes it goes by. Its loudness stays as it was. */
  panEffect(tag: string, { x, z }: { x: number; z: number }) {
    const pan = this.tagged.get(tag)?.pan;
    if (pan) pan.pan.setTargetAtTime(place(this.ears, x, z, RANGE.effect).pan, this.context!.currentTime, 0.05);
  }

  /** Fades out a tagged effect. Does nothing once it has ended. */
  stopEffect(tag: string) {
    const sound = this.tagged.get(tag);
    this.tagged.delete(tag);
    if (sound && this.sounds.has(sound)) this.fadeOut(sound, CUT);
  }

  /** Starts or moves a loop. `id` names who is making it. Safe to call every frame. */
  loop(id: string, key: string, at: At = null) {
    const l = this.loops.get(id);
    if (l && l.key === key) l.at = at;
    else {
      this.stopLoop(id);
      this.loops.set(id, { key, at, sound: null });
    }
    this.refreshLoops();
  }

  stopLoop(id: string) {
    const l = this.loops.get(id);
    this.loops.delete(id);
    if (l?.sound) this.fadeOut(l.sound, LOOP_OUT);
  }

  stopLoops() {
    for (const id of [...this.loops.keys()]) this.stopLoop(id);
  }

  /**
   * Keeps a continuous sound going with this loudness, pitch and place. Call every frame; zero gain ends it.
   * It starts by itself once its sound is ready and the browser allows audio.
   */
  stream(id: string, key: string, { gain, rate = 1, localPan = 0, at = null, bus = 'effects' }: StreamShape) {
    const spot = at && place(this.ears, at.x, at.z, RANGE.effect);
    const loudness = gain * (gameSounds[key]?.gain ?? builtSounds[key]?.gain ?? 1) * this.trim(key) * (spot?.gain ?? 1);
    let s = this.streams.get(id);
    if (s && (s.key !== key || loudness < SILENT)) {
      this.stopStream(id);
      s = undefined;
    }
    if (loudness < SILENT) return;
    const c = this.ready();
    if (!c) return;
    if (!s) {
      const found = this.find(key);
      if (!found) return;
      const { source, loopStart, length } = this.looping(c, found.buffer, found.file);
      source.playbackRate.value = rate;
      const level = new GainNode(c, { gain: 0 });
      const pan = new StereoPannerNode(c, { pan: spot?.pan ?? localPan });
      source.connect(level).connect(pan).connect(bus === 'engine' ? this.buses!.humming : this.buses!.sustained);
      source.onended = () => { for (const n of [source, level, pan]) n.disconnect(); };
      // Karts with the same engine must not run in step, or they sound like one loud kart.
      source.start(0, loopStart + Math.random() * length);
      s = { key, source, level, pan };
      this.streams.set(id, s);
    }
    const now = c.currentTime;
    s.source.playbackRate.setTargetAtTime(rate, now, 0.03);
    s.level.gain.setTargetAtTime(loudness, now, 0.035);
    s.pan.pan.setTargetAtTime(spot?.pan ?? localPan, now, 0.03);
  }

  stopStream(id: string) {
    const s = this.streams.get(id);
    if (!s || !this.context) return;
    this.streams.delete(id);
    const now = this.context.currentTime;
    const from = s.level.gain.value;
    s.level.gain.cancelScheduledValues(now);
    s.level.gain.setValueAtTime(from, now);
    s.level.gain.linearRampToValueAtTime(0, now + STREAM_OUT);
    s.source.stop(now + STREAM_OUT + 0.005);
  }

  private stopStreams() {
    for (const id of [...this.streams.keys()]) this.stopStream(id);
  }

  /** Starts loops whose file has arrived, and keeps volume and direction up to date. */
  private refreshLoops() {
    const c = this.ready();
    if (!c) return;
    for (const l of this.loops.values()) {
      const found = this.find(l.key);
      if (!found) continue;
      const gain = found.gain * this.trim(l.key);
      if (!l.sound) {
        l.sound = this.start(c, found.buffer, this.buses!.sustained, gain, l.at, RANGE.effect, found.file);
        continue;
      }
      const spot = l.at && place(this.ears, l.at.x, l.at.z, RANGE.effect);
      l.sound.level.gain.setTargetAtTime(gain * (spot?.gain ?? 1), c.currentTime, 0.02);
      if (spot) l.sound.pan?.pan.setTargetAtTime(spot.pan, c.currentTime, 0.02);
    }
  }

  /**
   * Speaks an item's activation line. `use` identifies the pickup, so repeats of the same one are ignored.
   * Leave it out to test a line on demand.
   */
  voice(v: VoiceCue, at: At = null, use?: { owner: number; id: number }): boolean {
    if (use && !this.gate.firstUse(use.owner, use.id)) return false;
    if (v.explicit && this.settings.now.skipExplicit) return false;
    if (at && (v.scope === 'owner' || place(this.ears, at.x, at.z, RANGE.voice).gain === 0)) return false;
    // Decided by the clock rather than by playback, so captions behave the same when muted.
    if (!this.gate.request(performance.now() / 1000, v.durationMs / 1000, at === null)) return false;
    for (const fn of this.lineListeners) fn(v);

    const c = this.ready();
    if (this.line && c) this.fadeOut(this.line, CUT);
    this.line = null;
    const buffer = v.voice && this.buffers.get(v.voice);
    if (!c || !buffer) return true;
    if (this.settings.gain('voice') === 0) return true;
    this.line = this.start(c, buffer, this.buses!.voice, VOICE_GAIN * this.trim(v.key), at, RANGE.voice);
    this.duck(true, buffer.duration);
    return true;
  }

  /** Lowers sustained noise for the length of a line. One-shot effects keep their punch. */
  private duck(on: boolean, seconds = 0) {
    const now = this.context!.currentTime;
    for (const { gain: g } of [this.buses!.sustained, this.buses!.humming]) {
      const from = g.value;
      g.cancelScheduledValues(now);
      g.setValueAtTime(from, now);
      if (on) {
        g.linearRampToValueAtTime(DUCK, now + DUCK_IN);
        g.setValueAtTime(DUCK, now + Math.max(DUCK_IN, seconds));
      }
      g.linearRampToValueAtTime(1, now + (on ? Math.max(DUCK_IN, seconds) : 0) + DUCK_OUT);
    }
  }

  stopAll() {
    this.stopLoops();
    this.stopStreams();
    this.gate.clear();
    if (!this.context) return;
    for (const s of this.sounds) this.fadeOut(s, LOOP_OUT);
    this.line = null;
    this.duck(false);
  }

  /** Call once per drawn frame. */
  frame(ears: Ears) {
    this.ears = ears;
    if (this.loops.size) this.refreshLoops();
  }

  /** Peak output of the last few milliseconds, 0 to 1. */
  level() {
    if (!this.meter || this.context?.state !== 'running') return 0;
    const wave = new Float32Array(this.meter.fftSize);
    this.meter.getFloatTimeDomainData(wave);
    return wave.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0);
  }

  stats() {
    return {
      context: this.context?.state ?? 'waiting for a key or click',
      sounds: this.sounds.size,
      loops: this.loops.size,
      streams: [...this.streams.keys()],
      tagged: [...this.tagged.keys()],
      made: this.made.size,
      making: this.making,
      speaking: this.line !== null,
      ducking: (this.buses?.sustained.gain.value ?? 1) < 0.99,
      files: Object.fromEntries([...this.files.keys()].map((f) => [f, this.status(f)])),
    };
  }

  dispose() {
    this.stopAll();
    this.stops.abort();
    void this.context?.close().catch(() => undefined);
    this.context = this.buses = this.meter = null;
    this.files.clear();
    this.buffers.clear();
    this.made.clear();
  }
}
