// Writes one original soundtrack per victory animation to public/audio/victory/. Run: node phase-2c5/victory/sounds.mjs
// Everything is synthesised here from oscillators and noise. No recordings, samples or borrowed tunes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { BEATS, TEMPO } from '../../src/client/victory/beats.ts';

const RATE = 32000, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hz = n => 440 * 2 ** ((n - 69) / 12);
const SHAPES = {
  sine: p => Math.sin(p * TAU),
  tri: p => 1 - 4 * Math.abs((p % 1) - .5),
  // A few harmonics only, so nothing folds back above the top frequency.
  saw: (p, f) => { let v = 0; for (let k = 1; k <= 9 && k * f < RATE * .45; k++) v += Math.sin(p * TAU * k) / k; return v * .6; },
  square: (p, f) => { let v = 0; for (let k = 1; k <= 11 && k * f < RATE * .45; k += 2) v += Math.sin(p * TAU * k) / k; return v * .8; },
};

function track(seconds, seed) {
  const out = new Float64Array(Math.round(seconds * RATE));
  let s = seed;
  const random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 31 - 1; };
  /** `f` may be a number or a function of progress from 0 to 1. */
  const each = (at, length, fn) => {
    const from = Math.round(at * RATE), n = Math.round(length * RATE);
    for (let i = Math.max(0, -from); i < n && from + i < out.length; i++) out[from + i] += fn(i / RATE, i / n);
  };
  const tone = (at, length, f, gain, { shape = 'sine', attack = .005, curve = 2, vibrato = 0, rate = 6 } = {}) => {
    let phase = 0;
    each(at, length, (t, w) => {
      const pitch = (typeof f === 'function' ? f(w) : f) * (1 + vibrato * Math.sin(t * TAU * rate) * Math.min(1, t * 6));
      phase += pitch / RATE;
      return SHAPES[shape](phase, pitch) * gain * Math.min(1, t / attack) * (1 - w) ** curve;
    });
  };
  /** Filtered noise. `low` and `high` are the band edges in hertz. */
  const noise = (at, length, low, high, gain, { attack = .003, curve = 2, shape } = {}) => {
    let a = 0, b = 0;
    each(at, length, (t, w) => {
      const top = 1 - Math.exp(-TAU * (typeof high === 'function' ? high(w) : high) / RATE), bottom = 1 - Math.exp(-TAU * low / RATE);
      a += (random() - a) * top;
      b += (a - b) * bottom;
      return (a - b) * gain * (shape ? shape(w) : Math.min(1, t / attack) * (1 - w) ** curve);
    });
  };
  const bell = (at, note, gain, length = .7) => { for (const [k, g] of [[1, 1], [2.76, .45], [5.4, .22]]) tone(at, length / Math.sqrt(k), hz(note) * k, gain * g, { attack: .002, curve: 3 }); };
  const kick = (at, gain = .8) => { tone(at, .24, w => 46 + 120 * (1 - w) ** 9, gain, { attack: .001 }); };
  const snare = (at, gain = .35) => { noise(at, .16, 900, 7000, gain, { curve: 3 }); tone(at, .09, 190, gain * .6); };
  const hat = (at, gain = .12) => noise(at, .05, 6000, 14000, gain, { curve: 3 });
  const boom = (at, gain = 1) => { tone(at, .7, w => 34 + 95 * (1 - w) ** 6, gain, { attack: .001 }); noise(at, .35, 60, 1400, gain * .9, { curve: 4 }); };
  const brass = (at, length, notes, gain) => { for (const n of notes) { tone(at, length, w => hz(n) * (1 - .03 * (1 - w) ** 40), gain, { shape: 'saw', attack: .02, curve: .7, vibrato: .006 }); tone(at, length, hz(n) * 1.004, gain * .6, { shape: 'square', attack: .03, curve: .9 }); } };
  const whoosh = (at, length, gain) => noise(at, length, 250, w => 500 + 3800 * Math.sin(w * Math.PI), gain, { shape: w => Math.sin(w * Math.PI) ** 2 });
  const hop = at => { tone(at, .2, w => 260 + 420 * w, .16, { shape: 'tri', curve: 1.2 }); whoosh(at, .32, .35); };
  const land = at => { tone(at, .13, w => 130 - 60 * w, .4, { attack: .001 }); noise(at, .07, 200, 2200, .22); };
  return { out, tone, noise, bell, kick, snare, hat, boom, brass, whoosh, hop, land };
}

const SONGS = {
  'trophy-flex'(s, b) {
    s.hop(b.out); s.land(b.out + .45);
    s.tone(b.drop - .12, b.land - b.drop + .12, w => 1500 - 1050 * w, .2, { attack: .04, curve: .2 });
    s.boom(b.land, .75); s.bell(b.land, 52, .4, 1); s.bell(b.land + .01, 59, .25, .8);
    // Trembling legs.
    for (let t = b.land + .14; t < b.hoist - .25; t += .07) s.tone(t, .06, 180 + 40 * ((t * 100) % 3), .1, { shape: 'tri' });
    s.whoosh(b.hoist - .1, .4, .7);
    const q = .155;
    for (const [i, chord] of [[0, [60, 64, 67]], [1, [60, 64, 67]], [2, [60, 64, 67]], [3, [65, 69, 72]], [5, [64, 67, 72]], [6, [67, 71, 74]]]) { s.brass(b.hoist + .2 + i * q, q * (i === 3 ? 1.9 : .95), chord, .085); s.kick(b.hoist + .2 + i * q, .4); }
    s.brass(b.hoist + .2 + 8 * q, 1.15, [60, 67, 72, 76], .085); s.brass(b.hoist + .2 + 8 * q, 1.15, [48], .13);
    s.noise(b.hoist + .2 + 8 * q, .9, 4000, 13000, .17, { curve: 3 }); s.kick(b.hoist + .2 + 8 * q, .8);
    for (let i = 0; i < 9; i++) s.bell(b.hoist + .35 + i * .27, [84, 88, 91, 96, 93][i % 5], .055, .5);
    s.whoosh(b.back - .3, .3, .35); s.hop(b.back); s.land(b.back + .5);
  },
  'deal-with-it'(s, b) {
    s.hop(b.out); s.land(b.out + .35);
    // A sly bass walk in E minor under the descent.
    const q = 1 / 3.5;
    for (let i = 0; b.fold + i * q < b.lift; i++) {
      const at = b.fold + i * q;
      s.tone(at, q * .95, hz([40, 40, 43, 45, 46, 45, 43, 38][i % 8]), .36, { shape: 'tri', curve: 1.3 });
      s.hat(at, .13); s.hat(at + q * .66, .07);
      if (i % 4 === 2) s.snare(at, .22);
      if (i % 4 === 0) s.kick(at, .55);
    }
    // One falling blip per pixel step.
    for (let i = 0; i < 18; i++) s.tone(b.drop + i * (b.land - b.drop) / 18, .05, hz(88 - i), .085, { shape: 'square', curve: 1 });
    s.noise(b.land, .05, 1200, 9000, .7, { curve: 3 }); s.tone(b.land, .12, 160, .45, { attack: .001 });
    s.brass(b.nod, .55, [52, 59, 64, 67], .1); s.snare(b.nod, .4);
    s.bell(b.nod + .12, 98, .16, .9);
    for (let i = 0; i < 10; i++) s.tone(b.text + i * .07, .06, hz(64 + [0, 3, 5, 7, 10, 12, 15, 17, 19, 24][i]), .1, { shape: 'square', curve: 1.5 });
    s.whoosh(b.lift - .1, .45, .8); s.hop(b.back); s.land(b.back + .4);
  },
  'money-rain'(s, b) {
    s.hop(b.out); s.land(b.out + .35);
    // Till drawer.
    s.noise(b.rain - .1, .05, 1000, 7000, .6); s.tone(b.rain - .1, .08, 210, .3); s.bell(b.rain, 91, .24, 1); s.bell(b.rain + .07, 96, .24, 1.1);
    const q = .26, bass = [45, 45, 57, 45, 48, 48, 50, 52];
    for (let i = 0; b.rain + i * q < b.back - .1; i++) {
      const at = b.rain + i * q;
      i % 2 ? s.snare(at, .24) : s.kick(at, .65);
      s.hat(at + q / 2, .13);
      s.tone(at, q * .8, hz(bass[i % 8] - 5), .26, { shape: 'square', curve: 1.6 });
      if (i % 4 === 3) { s.tone(at + q / 2, .12, hz(76), .07, { shape: 'square' }); s.tone(at + q / 2, .12, hz(79), .07, { shape: 'square' }); }
      if (at < b.wide) s.noise(at + .02, .1, 2500, 9000, .3, { curve: 1.5 });
    }
    for (let i = 0; i < 26; i++) s.bell(b.rain + .4 + i * .125 + .04 * Math.sin(i * 9), 93 + (i * 5) % 12, .045, .28);
    s.brass(b.wide, .3, [57, 64, 69], .07); s.brass(b.wide + .39, .8, [60, 67, 72, 76], .075);
    s.hop(b.back); s.land(b.back + .4);
  },
  gigachad(s, b) {
    s.hop(b.out); s.land(b.out + .45);
    s.tone(b.charge, b.burst - b.charge, w => 55 + 260 * w ** 2, .24, { shape: 'saw', attack: .3, curve: 0 });
    s.noise(b.charge, b.burst - b.charge, 200, w => 300 + 5000 * w ** 2, .4, { shape: w => w ** 2 });
    s.boom(b.burst, 1); s.noise(b.burst, 1.1, 3000, 12000, .2, { curve: 3 });
    // Low choir: three slow, slightly sour voices to each note.
    const choir = (at, length, notes) => { for (const n of notes) for (const d of [.996, 1, 1.005]) s.tone(at, length, hz(n) * d, .055, { shape: 'tri', attack: .14, curve: .45, vibrato: .008, rate: 5 }); };
    choir(b.burst, 1, [38, 45, 53, 57]); choir(b.second, .95, [36, 43, 51, 55]); choir(b.pose, 1.9, [38, 45, 50, 57, 62, 65]);
    for (const at of [b.second, b.pose]) s.boom(at, .75);
    // Driving cowbell and bass.
    for (let i = 0; b.burst + i * .1625 < b.relax - .2; i++) {
      const at = b.burst + i * .1625, on = [1, 0, 1, 1, 0, 1, 0, 1][i % 8];
      if (on) for (const [k, g] of [[1, .07], [1.48, .05]]) s.tone(at, .13, hz([74, 74, 77, 74, 72, 72, 69, 70][i % 8]) * k, g, { shape: 'square', curve: 3 });
      if (i % 4 === 0) s.kick(at, .6);
    }
    for (const at of [b.ting, b.ting + .02]) { s.bell(at, 103, .17, 1.3); s.bell(at, 110, .07, 1); }
    s.tone(b.relax, .3, w => 700 - 520 * w, .16, { shape: 'tri' }); s.hop(b.back); s.land(b.back + .5);
  },
  'grave-dancing'(s, b) {
    s.noise(b.rise, .45, 60, 700, 1.1, { shape: w => Math.sin(w * Math.PI) }); s.bell(b.rise + .35, 46, .3, 1.1);
    s.hop(b.out); s.land(b.out + .45);
    // Oom-pah in A minor with a cheeky reed on top.
    const q = 1 / TEMPO / 2, tune = [69, 0, 72, 71, 69, 0, 64, 0, 68, 0, 71, 69, 68, 64, 62, 64, 69, 71, 72, 74, 76, 0, 72, 0, 71, 68, 64, 68, 69, 0, 69, 0];
    for (let i = 0; b.dance + i * q < b.stomp - .42; i++) {
      const at = b.dance + i * q, second = i % 16 > 7;
      if (i % 2) { for (const n of second ? [59, 64, 68] : [57, 60, 64]) s.tone(at, .1, hz(n), .07, { shape: 'square' }); s.snare(at, .13); }
      else { s.tone(at, .2, hz(second ? (i % 4 ? 35 : 40) : (i % 4 ? 40 : 45)), .36, { shape: 'tri' }); s.kick(at, .5); }
      const n = tune[i % tune.length];
      if (n) s.tone(at, q * .85, hz(n + 12), .1, { shape: 'square', attack: .01, curve: .8, vibrato: .012, rate: 7 });
    }
    s.tone(b.ghost, .75, w => 420 + 330 * Math.sin(w * Math.PI), .17, { attack: .08, curve: .5, vibrato: .035, rate: 7 });
    s.tone(b.stomp - .4, .32, w => 300 + 700 * w, .13, { shape: 'tri', curve: .3 });
    s.boom(b.stomp, .9); s.tone(b.stomp, .3, w => 900 - 700 * w, .22, { shape: 'tri' }); s.noise(b.stomp, .14, 500, 3000, .4);
    s.brass(b.stomp + .34, .16, [64, 68, 71], .085); s.brass(b.stomp + .55, .42, [69, 73, 76], .09); s.noise(b.stomp + .55, .5, 5000, 13000, .16, { curve: 3 });
    s.noise(b.back, .45, 60, 600, .9, { shape: w => Math.sin(w * Math.PI) }); s.hop(b.back); s.land(b.back + .5);
  },
  'accidental-launch'(s, b) {
    s.hop(b.out); s.land(b.out + .35);
    // A pleased little whistle, cut off.
    for (const [i, n] of [79, 83, 86, 83, 88].entries()) s.tone(b.out + .4 + i * .13, .14, hz(n), .13, { attack: .015, curve: .6, vibrato: .01 });
    s.noise(b.fuse, b.launch - b.fuse, 3000, 11000, .24, { shape: w => (.5 + .5 * Math.sin(w * 190) ** 2) * Math.min(1, w * 9) });
    s.tone(b.look + .05, .16, 330, .15, { shape: 'square' }); s.tone(b.shock, .3, 247, .2, { shape: 'square', curve: 1 }); s.tone(b.shock, .25, w => 500 + 900 * w, .12, { shape: 'tri' });
    s.noise(b.shock + .12, b.launch - b.shock, 50, w => 300 + 900 * w, .9, { shape: w => w });
    s.boom(b.launch, 1); s.noise(b.launch, 1.05, 50, w => 5200 - 4300 * w, 1.6, { attack: .02, curve: 1.3 });
    s.tone(b.launch, .95, w => 180 + 1500 * w, .16, { shape: 'saw', attack: .03, curve: 1 });
    s.bell(b.twinkle, 100, .16, .6); s.bell(b.twinkle + .06, 107, .12, .5);
    s.tone(b.fall - .12, b.land - b.fall + .12, w => 1900 - 1450 * w, .2, { attack: .1, curve: .1 });
    s.boom(b.land, 1); s.noise(b.land, .45, 300, 5000, .75, { curve: 3 }); s.bell(b.land, 55, .2, .5); s.land(b.land + .34); s.bell(b.land + .34, 62, .1, .3);
    // Birds.
    for (let i = 0; i < 6; i++) for (const k of [0, .06]) s.tone(b.dizzy + i * .2 + k, .05, w => 2100 + 900 * Math.sin(w * Math.PI) + i % 2 * 250, .08, { curve: .8 });
    s.tone(b.dizzy, 1.1, 300, .06, { shape: 'tri', vibrato: .12, rate: 2.4, curve: .6 });
    for (const [i, n] of [79, 86].entries()) s.tone(b.back - .3 + i * .13, .14, hz(n), .13, { attack: .015, curve: .6 });
    s.hop(b.back); s.land(b.back + .4);
  },
};

mkdirSync('public/audio/victory', { recursive: true });
for (const [n, [id, beats]] of Object.entries(BEATS).entries()) {
  const s = track(beats.length, 4021 + n * 97);
  SONGS[id](s, beats);
  // Soft limit, bring every track to the same peak, and fade the last moment.
  const peak = s.out.reduce((m, v) => Math.max(m, Math.abs(Math.tanh(v))), 0);
  const wav = Buffer.alloc(44 + s.out.length * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + s.out.length * 2, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(s.out.length * 2, 40);
  let power = 0;
  s.out.forEach((v, i) => {
    const x = Math.tanh(v) / peak * .84 * clamp((s.out.length - i) / (RATE * .04), 0, 1);
    power += x * x;
    wav.writeInt16LE(Math.round(x * 32767), 44 + i * 2);
  });
  writeFileSync(`public/audio/victory/${id}.wav`, wav);
  console.log(id.padEnd(18), `${beats.length.toFixed(1)} s`, `rms ${(20 * Math.log10(Math.sqrt(power / s.out.length))).toFixed(1)} dB`, `${(wav.length / 1024).toFixed(0)} KB`);
}
