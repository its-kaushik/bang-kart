import { effectByKey, effectGain, VOICE_GAIN, type VoiceCue } from './catalog';
import { ENGINES, renderEngine } from './engines';
import { FLAIR_SOUNDS, trackOf } from './flairSounds';
import { GAME_SOUNDS, type GameSound } from './gameSounds';
import { place, RANGE, VoiceGate, type Ears } from './mix';
import { BUSES, type Bus, type SettingsStore } from './settings';
import { RATE } from './synth';

/** A place in the arena, or null for the local player: centred and close. */
export type At = { x: number; z: number } | null;

interface Sound { source: AudioBufferSourceNode; envelope: GainNode; level: GainNode; pan: StereoPannerNode | null }
/** A continuous sound that the game reshapes every frame, such as an engine. */
interface Stream { key: string; source: AudioBufferSourceNode; filter: BiquadFilterNode; level: GainNode; pan: StereoPannerNode }
export interface StreamShape { gain: number; rate?: number; /** Hides everything above this pitch, in Hz. */ cutoff?: number; at?: At; bus?: 'engine' | 'effects' }
export interface EffectShape {
  gain?: number; rate?: number; range?: number;
  /** Names a sound that may have to end early. A new one with the same tag replaces it. */
  tag?: string;
  /** Seconds to skip, for joining a picture that has already started. */
  from?: number;
}

const gameSounds: Record<string, GameSound> = { ...GAME_SOUNDS, ...FLAIR_SOUNDS };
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
  private sounds = new Set<Sound>();
  private tagged = new Map<string, Sound>();
  private loops = new Map<string, Loop>();
  /** Sounds made in code, by key. Engines are `engine.<body>.on` and `.off`. */
  private made = new Map<string, AudioBuffer>();
  private making = false;
  private streams = new Map<string, Stream>();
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

  /** Builds every sound that is made in code, one per task, so the game keeps drawing meanwhile. */
  async makeSounds() {
    if (this.making || !this.decoder) return;
    this.making = true;
    const jobs: [string, () => Float32Array<ArrayBuffer>][] = Object.entries(gameSounds).map(([key, s]) => [key, () => s.make()]);
    // Engines first: they are the first thing anyone hears.
    jobs.unshift(...Object.entries(ENGINES).flatMap(([id, e]): typeof jobs =>
      [[`engine.${id}.on`, () => renderEngine(e, true)], [`engine.${id}.off`, () => renderEngine(e, false)]]));
    for (const [key, make] of jobs) {
      await new Promise((r) => setTimeout(r));
      if (this.stops.signal.aborted) return;
      const samples = make();
      const buffer = new AudioBuffer({ length: samples.length, sampleRate: RATE, numberOfChannels: 1 });
      buffer.copyToChannel(samples, 0);
      this.made.set(key, buffer);
    }
    this.making = false;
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

  private start(c: AudioContext, buffer: AudioBuffer, bus: GainNode, gain: number, at: At, range: number, loop: boolean, from = 0): Sound {
    const source = new AudioBufferSourceNode(c, { buffer, loop });
    const envelope = c.createGain();
    const level = c.createGain();
    const pan = at ? c.createStereoPanner() : null;
    const spot = at && place(this.ears, at.x, at.z, range);
    level.gain.value = gain * (spot?.gain ?? 1);
    if (pan && spot) pan.pan.value = spot.pan;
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
    source.start(0, from);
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
    const track = trackOf(key);
    const spec = track ?? effectByKey(key);
    const buffer = spec ? this.buffers.get(spec.asset) : this.made.get(key);
    if (!c || !buffer) return;
    if (at && place(this.ears, at.x, at.z, range).gain === 0) return;
    // Your own sounds always get through a pile-up.
    if (at && this.sounds.size >= MAX_SOUNDS) return;
    if (from >= buffer.duration) return;
    const base = track?.gain ?? (spec ? effectGain(key) : gameSounds[key].gain);
    const sound = this.start(c, buffer, this.buses!.effects, base * gain * this.trim(key), at, range, false, from);
    sound.source.playbackRate.value = rate;
    if (tag) this.tagged.set(tag, sound);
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
  stream(id: string, key: string, { gain, rate = 1, cutoff = 20000, at = null, bus = 'effects' }: StreamShape) {
    const spot = at && place(this.ears, at.x, at.z, RANGE.effect);
    const loudness = gain * (gameSounds[key]?.gain ?? 1) * this.trim(key) * (spot?.gain ?? 1);
    let s = this.streams.get(id);
    if (s && (s.key !== key || loudness < SILENT)) {
      this.stopStream(id);
      s = undefined;
    }
    const c = this.ready();
    const buffer = this.made.get(key);
    if (!c || !buffer || loudness < SILENT) return;
    // Bluetooth headsets can run at a low sample rate, which limits how high a filter may go.
    const frequency = Math.min(cutoff, c.sampleRate * 0.49);
    if (!s) {
      const source = new AudioBufferSourceNode(c, { buffer, loop: true, playbackRate: rate });
      const filter = new BiquadFilterNode(c, { type: 'lowpass', frequency, Q: 0.5 });
      const level = new GainNode(c, { gain: 0 });
      const pan = new StereoPannerNode(c, { pan: spot?.pan ?? 0 });
      source.connect(filter).connect(level).connect(pan).connect(bus === 'engine' ? this.buses!.humming : this.buses!.sustained);
      source.onended = () => { for (const n of [source, filter, level, pan]) n.disconnect(); };
      // Karts with the same engine must not run in step, or they sound like one loud kart.
      source.start(0, Math.random() * buffer.duration);
      s = { key, source, filter, level, pan };
      this.streams.set(id, s);
    }
    const now = c.currentTime;
    s.source.playbackRate.setTargetAtTime(rate, now, 0.03);
    s.filter.frequency.setTargetAtTime(frequency, now, 0.04);
    s.level.gain.setTargetAtTime(loudness, now, 0.035);
    s.pan.pan.setTargetAtTime(spot?.pan ?? 0, now, 0.03);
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
      const spec = effectByKey(l.key);
      const buffer = spec && this.buffers.get(spec.asset);
      if (!buffer) continue;
      const gain = effectGain(l.key) * this.trim(l.key);
      if (!l.sound) {
        l.sound = this.start(c, buffer, this.buses!.sustained, gain, l.at, RANGE.effect, true);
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
    this.line = this.start(c, buffer, this.buses!.voice, VOICE_GAIN * this.trim(v.key), at, RANGE.voice, false);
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
