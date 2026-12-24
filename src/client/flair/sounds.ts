import { isTrail, SHOW, type EliminationId, type TrailId } from './catalog';

/**
 * Original sounds for the animated cosmetics, worked out in code. There are no recordings or files.
 * `render` is plain arithmetic, so it also runs in tests.
 */
export const RATE = 44100;
/** Seconds a trail's loop lasts. */
export const LOOP = 1.2;
const PEAK = .85;

type Curve = number | ((u: number) => number);
const at = (c: Curve, u: number) => (typeof c === 'number' ? c : c(u));
const slide = (a: number, b: number) => (u: number) => a * (b / a) ** u;
/** Quick attack, then a fade that is quicker for a larger `k`. */
const hit = (k = 5, attack = .02) => (u: number) => Math.min(1, u / attack) * Math.exp(-k * u) * Math.min(1, (1 - u) * 12);
const swell = (u: number) => Math.sin(Math.PI * u) ** 2;
const wave = {
  sine: (p: number) => Math.sin(p * Math.PI * 2),
  square: (p: number) => (p % 1 < .5 ? 1 : -1) * .6,
  saw: (p: number) => (p % 1) * 2 - 1,
};
type Voice = { from: number; for: number; gain: number; env?: (u: number) => number };

class Tape {
  readonly data: Float32Array<ArrayBuffer>;
  private seed = 7;

  /** A looping tape wraps, so tails that run past the end carry on at the start. */
  constructor(readonly seconds: number, private loops: boolean) {
    this.data = new Float32Array(Math.round(seconds * RATE));
  }

  random = () => {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  };

  private write({ from, for: length, gain, env = hit() }: Voice, sample: (u: number) => number) {
    const start = Math.round(from * RATE), n = Math.round(length * RATE);
    for (let i = 0; i < n; i++) {
      let j = start + i;
      if (this.loops) j %= this.data.length;
      else if (j >= this.data.length) return;
      this.data[j] += sample(i / n) * env(i / n) * gain;
    }
  }

  tone(v: Voice & { hz: Curve; shape?: keyof typeof wave; vibrato?: number; rate?: number }) {
    let phase = 0, i = 0;
    const f = wave[v.shape ?? 'sine'];
    this.write(v, (u) => {
      const wobble = v.vibrato ? 1 + v.vibrato * Math.sin(i / RATE * Math.PI * 2 * (v.rate ?? 6)) : 1;
      i++;
      phase += at(v.hz, u) * wobble / RATE;
      return f(phase);
    });
  }

  /** Band of noise round `hz`, or of `source` when given. A higher `q` is narrower. */
  band(v: Voice & { hz: Curve; q?: number; low?: boolean; source?: (u: number) => number }) {
    let low = 0, band = 0;
    const damping = 1 / (v.q ?? 1);
    this.write(v, (u) => {
      const f = 2 * Math.sin(Math.PI * Math.min(.16, at(v.hz, u) / RATE));
      const input = v.source ? v.source(u) : this.random() * 2 - 1;
      low += f * band;
      band += f * (input - low - damping * band);
      return v.low ? low : band;
    });
  }

  /** Steady noise or tone that joins up with itself at the seam of a loop. */
  bed(gain: number): Voice {
    const lap = .15, length = this.seconds + lap, edge = lap / length;
    return { from: 0, for: length, gain, env: (u) => Math.sqrt(Math.min(1, u / edge, (1 - u) / edge)) };
  }

  finish() {
    // Rounds off pile-ups, then sets every sound to the same peak.
    let peak = 1e-6;
    for (let i = 0; i < this.data.length; i++) peak = Math.max(peak, Math.abs(this.data[i] = Math.tanh(this.data[i])));
    const fade = this.loops ? 0 : Math.round(.012 * RATE);
    for (let i = 0; i < this.data.length; i++) this.data[i] *= PEAK / peak * Math.min(1, fade ? (this.data.length - 1 - i) / fade : 1);
    return this.data;
  }
}

/** A squawk: a buzzing source through two throat resonances. */
function squawk(t: Tape, from: number, seconds: number, hz: (u: number) => number, throat: [number, number], gain: number) {
  for (const [i, f] of throat.entries()) {
    let phase = 0;
    const step = () => (u: number) => { phase += hz(u) / RATE; return (phase % 1 < .28 ? 1 : -.4); };
    t.band({ from, for: seconds, gain: gain * (i ? .5 : 1), hz: f, q: 5, env: (u) => Math.min(1, u * 14) * Math.min(1, (1 - u) * 4), source: step() });
  }
}

const SCORE: Record<TrailId | EliminationId, (t: Tape) => void> = {
  // Loops

  afterburner(t) {
    t.band({ ...t.bed(1.5), hz: 420, q: .8, low: true });
    t.band({ ...t.bed(.5), hz: 1500, q: .7 });
    t.tone({ ...t.bed(.35), hz: 55, shape: 'saw', vibrato: .02, rate: 11 });
    for (let i = 0; i < 15; i++) t.band({ from: t.random() * LOOP, for: .04 + t.random() * .05, gain: .8, hz: 700 + t.random() * 1500, q: 1.5 });
  },
  'live-wire'(t) {
    const buzz = t.bed(.3);
    t.tone({ ...buzz, hz: 100, shape: 'saw' });
    t.tone({ ...buzz, gain: .16, hz: 201, shape: 'square' });
    for (let i = 0; i < 26; i++) {
      const from = t.random() * LOOP;
      t.band({ from, for: .02 + t.random() * .05, gain: 1 + t.random(), hz: 2600 + t.random() * 3600, q: 2.2, env: hit(6, .01) });
      if (i % 3 === 0) t.tone({ from, for: .07, gain: .3, hz: slide(2400 + t.random() * 1500, 300), shape: 'saw' });
    }
  },
  starfall(t) {
    const scale = [1046.5, 1318.5, 1568, 2093, 2637, 3136];
    for (let i = 0; i < 12; i++) {
      const hz = scale[(i * 5 + (i >> 2)) % 6], from = i * .1;
      for (const [d, g] of [[0, .42], [.15, .17], [.3, .08]]) t.tone({ from: from + d, for: .5, gain: g, hz, env: hit(7, .01) });
      t.tone({ from, for: .25, gain: .1, hz: hz * 2.76, env: hit(8, .01) });
    }
    for (const hz of [261.6, 392, 523.3]) t.tone({ ...t.bed(.1), hz, vibrato: .006, rate: 4 });
    t.band({ ...t.bed(.12), hz: 6000, q: 1.2 });
  },
  'pixel-rush'(t) {
    const tune = [0, 4, 7, 12, 16, 12, 7, 4, 5, 9, 12, 17, 19, 17, 14, 11];
    const step = LOOP / tune.length;
    tune.forEach((n, i) => {
      t.tone({ from: i * step, for: step * .9, gain: .4, hz: 523.25 * 2 ** (n / 12), shape: 'square', env: (u) => Math.min(1, u * 30, (1 - u) * 8) * (1 - .5 * u) });
      if (i % 4 === 0) t.tone({ from: i * step, for: step * 3.4, gain: .4, hz: 130.8 * 2 ** ((i < 8 ? 0 : 5) / 12), shape: 'square', env: hit(3) });
      if (i % 2) t.band({ from: i * step, for: .03, gain: .5, hz: 6000, q: .8 });
    });
  },
  'ink-splash'(t) {
    [0, .28, .62, .9].forEach((from, i) => {
      t.band({ from, for: .3, gain: 1.6, hz: i % 2 ? slide(900, 4200) : slide(3800, 800), q: 1.4, env: swell });
      t.band({ from: from + .02, for: .24, gain: .5, hz: 6500, q: 1, env: swell });
      t.tone({ from: from + .24, for: .09, gain: .5, hz: slide(280, 720 + i * 90), env: hit(5, .05) });
      t.band({ from: from + .22, for: .12, gain: 1, hz: slide(700, 250), q: 1, low: true });
    });
  },
  'quack-attack'(t) {
    [[.02, 290], [.4, 340], [.58, 300], [.88, 265]].forEach(([from, hz]) => squawk(t, from, .17, (u) => hz * (1.18 - .4 * u), [1050, 2300], .75));
    for (let i = 0; i < 14; i++) {
      const hz = 380 + t.random() * 700;
      t.tone({ from: i * LOOP / 14 + t.random() * .04, for: .06 + t.random() * .05, gain: .28, hz: slide(hz, hz * 2.1), env: swell });
    }
  },

  // Eliminations. Times follow the pictures in eliminations.ts.

  'comic-boom'(t) {
    t.band({ from: 0, for: .05, gain: 2, hz: 3000, q: .6 });
    t.tone({ from: 0, for: 1, gain: 1.6, hz: slide(150, 32), env: hit(4, .004) });
    t.band({ from: 0, for: 1.4, gain: 1.9, hz: slide(1600, 120), q: .7, low: true, env: hit(4.5, .004) });
    // A brass stab for the lettering.
    for (const n of [0, 4, 7, 10]) t.tone({ from: .1, for: .5, gain: .2, hz: slide(196 * 2 ** (n / 12) * 1.04, 196 * 2 ** (n / 12)), shape: 'saw', env: hit(4, .03) });
    for (let i = 0; i < 16; i++) t.band({ from: .3 + t.random() * 1.1, for: .04, gain: .5 * t.random(), hz: 500 + t.random() * 1800, q: 1.5 });
  },
  rip(t) {
    t.band({ from: .05, for: .3, gain: 1.6, hz: slide(900, 200), q: .8, low: true });
    t.tone({ from: .3, for: .22, gain: 1.4, hz: slide(140, 60) });
    t.band({ from: .3, for: .06, gain: 1.1, hz: 1300, q: 1 });
    // One toll of a small, slightly sour bell.
    for (const [r, g, k] of [[.5, .35, 2], [1, .6, 2.6], [1.19, .3, 3.4], [1.5, .22, 4], [2.01, .3, 4.5], [2.74, .16, 6], [4.1, .08, 9]]) t.tone({ from: .42, for: 1.4, gain: g, hz: 311 * r, env: hit(k, .003) });
    for (const [i, hz] of [784, 988, 1175].entries()) t.tone({ from: .62 + i * .07, for: .3, gain: .16, hz, env: hit(6) });
    t.band({ from: 1.5, for: .3, gain: 1, hz: slide(500, 180), q: .8, low: true, env: swell });
  },
  'alien-abduction'(t) {
    t.tone({ from: 0, for: .34, gain: .5, hz: slide(1500, 420), vibrato: .12, rate: 22, env: (u) => Math.min(1, u * 8, (1 - u) * 6) });
    t.tone({ from: .26, for: 1.12, gain: .55, hz: slide(330, 940), vibrato: .05, rate: 7.5, env: (u) => Math.min(1, u * 9, (1 - u) * 9) });
    t.tone({ from: .26, for: 1.12, gain: .2, hz: slide(495, 1410), vibrato: .05, rate: 7.5, env: (u) => Math.min(1, u * 9, (1 - u) * 9) });
    for (let i = 0; i < 9; i++) t.tone({ from: .34 + i * .105, for: .07, gain: .2, hz: 1200 + 130 * i, shape: 'square' });
    t.tone({ from: 1.26, for: .1, gain: .7, hz: slide(500, 1000) });
    t.tone({ from: 1.38, for: .44, gain: .6, hz: slide(500, 4200), vibrato: .08, rate: 26, env: (u) => Math.min(1, u * 8) * (1 - u) });
    t.band({ from: 1.36, for: .46, gain: .9, hz: slide(900, 6000), q: 1.4, env: swell });
  },
  'chicken-burst'(t) {
    t.band({ from: 0, for: .3, gain: 1.7, hz: slide(2600, 300), q: .7, low: true });
    t.tone({ from: 0, for: .2, gain: 1, hz: slide(260, 70) });
    // Startled squawks, then clucking.
    for (const [from, hz, length] of [[.08, 520, .3], [.2, 640, .26], [.36, 470, .32]]) squawk(t, from, length, (u) => hz * (.8 + .7 * Math.sin(Math.PI * Math.min(1, u * 1.4))), [1350, 2900], .8);
    for (const [from, hz] of [[.74, 420], [.86, 440], [.97, 410], [1.1, 600], [1.36, 430], [1.47, 400], [1.6, 450]]) squawk(t, from, hz > 500 ? .22 : .075, (u) => hz * (1.2 - .4 * u), [1200, 2600], .6);
    for (let i = 0; i < 16; i++) t.band({ from: .12 + i * .085, for: .06, gain: .45 * (1 - i / 20), hz: 900, q: .8, env: swell });
  },
  'black-hole'(t) {
    t.tone({ from: 0, for: 1.4, gain: .9, hz: slide(170, 34), vibrato: .05, rate: 9, env: (u) => Math.min(1, u * 10, (1 - u) * 14) });
    // Everything rushes in, then stops dead.
    t.band({ from: 0, for: 1.4, gain: 1.9, hz: slide(220, 5200), q: 1.8, env: (u) => u ** 1.6 * Math.min(1, (1 - u) * 30) });
    for (let i = 0; i < 11; i++) t.tone({ from: .2 + 1.1 * (1 - .8 ** i), for: .1, gain: .22, hz: slide(500 + i * 170, 1000 + i * 260), env: swell });
    t.tone({ from: 1.42, for: .4, gain: 1.8, hz: slide(120, 36), env: hit(4, .01) });
    t.band({ from: 1.42, for: .2, gain: 1.2, hz: slide(3500, 400), q: .7 });
  },
  'soul-departure'(t) {
    t.band({ from: 0, for: 1.8, gain: .35, hz: slide(700, 2400), q: 2.4, env: swell });
    for (const [r, g] of [[1, .4], [1.006, .3], [1.25, .22], [1.5, .22], [2, .12]]) {
      t.tone({ from: .02, for: 1.8, gain: g, hz: slide(330 * r, 494 * r), vibrato: .018, rate: 5.2, env: (u) => Math.min(1, u * 5) * (1 - u) ** .8 });
    }
    [659, 784, 988, 1319, 1568].forEach((hz, i) => t.tone({ from: .3 + i * .22, for: .6, gain: .2, hz, env: hit(6, .01) }));
  },
};

/** One channel at `RATE`. Trails are loops, eliminations play once. */
export function render(id: TrailId | EliminationId): Float32Array<ArrayBuffer> {
  const loop = isTrail(id);
  const tape = new Tape(loop ? LOOP : SHOW, loop);
  SCORE[id](tape);
  return tape.finish();
}

/** Starting levels before the player's own volume, in line with the weapon effects in audio/catalog.ts. */
export const FLAIR_GAIN: Record<TrailId | EliminationId, number> = {
  afterburner: .3, 'live-wire': .2, starfall: .2, 'pixel-rush': .16, 'ink-splash': .26, 'quack-attack': .26,
  'comic-boom': .7, rip: .55, 'alien-abduction': .4, 'chicken-burst': .5, 'black-hole': .55, 'soul-departure': .4,
};

const buffers = new Map<string, AudioBuffer>();
/** Worked out once per sound, on first use. The buffer can be used in any audio context. */
export function soundBuffer(id: TrailId | EliminationId): AudioBuffer {
  let buffer = buffers.get(id);
  if (!buffer) {
    const data = render(id);
    buffer = new AudioBuffer({ length: data.length, sampleRate: RATE });
    buffer.copyToChannel(data, 0);
    buffers.set(id, buffer);
  }
  return buffer;
}
