import { drive, filter, hit, noise, osc, random, render, renderLoop, slide } from './synth';

/** An original sound made in code when the game loads. Nothing is downloaded or sampled. */
export interface GameSound { gain: number; loop: boolean; label: string; make(): Float32Array<ArrayBuffer> }

const once = (label: string, gain: number, seconds: number, make: () => (t: number) => number): GameSound =>
  ({ label, gain, loop: false, make: () => render(seconds, make) });
const loop = (label: string, gain: number, seconds: number, make: () => (t: number) => number): GameSound =>
  ({ label, gain, loop: true, make: () => renderLoop(seconds, make) });

/** Struck metal: a handful of unrelated tones that die away at different speeds. */
const metal = (tones: number[], fall: number) => {
  const o = tones.map(() => osc());
  return (t: number) => tones.reduce((sum, hz, i) => sum + (o[i](hz) * hit(t, fall / (1 + i * 0.45), 0.001)) / (1 + i * 0.5), 0);
};

/** Notes played one after another: [start, pitch, length]. */
const notes = (list: [number, number, number][], shape: 'square' | 'tri' | 'sine' = 'tri') => {
  const o = list.map(() => [osc(shape), osc()] as const);
  return (t: number) => list.reduce((sum, [at, hz, fall], i) =>
    (t < at ? sum : sum + (o[i][0](hz) * 0.7 + o[i][1](hz * 2) * 0.35) * hit(t - at, fall, 0.004)), 0);
};

/** A crack, a falling boom, then rumble and debris. */
const explosion = (seed: number, deep: number, fall: number, bright: number) => () => {
  const [n, r] = [noise(seed), random(seed + 1)];
  const [body, crack, boom] = [filter('low', 0.8), filter('high'), osc()];
  const bits = Array.from({ length: 9 }, () => ({ at: 0.12 + r() * fall * 1.8, hz: 900 + r() * 2600, o: osc() }));
  return (t: number) => {
    const w = n();
    const rumble = body(w, slide(bright, 110, t, fall * 2)) * hit(t, fall, 0.003) * 2.2;
    const debris = bits.reduce((s, b) => (t < b.at ? s : s + b.o(b.hz) * hit(t - b.at, 0.02, 0.001) * 0.07), 0);
    return drive(rumble + boom(slide(deep, deep * 0.3, t, 0.35)) * hit(t, fall * 0.7) * 1.3 + crack(w, 2200) * hit(t, 0.03, 0.001) * 0.8, 1.7) + debris;
  };
};

export const GAME_SOUNDS = {
  // Driving
  reverse: loop('Reverse whine', 0.1, 1, () => {
    const [a, b, c] = [osc('tri'), osc(), osc('square')];
    return (t) => a(520) * 0.6 + b(1040) * 0.35 + c(260) * 0.12 * (1 + Math.sin(t * Math.PI * 2 * 26));
  }),
  skid: loop('Tyre screech', 0.3, 1.6, () => {
    const [n, w] = [noise(11), noise(12)];
    const [a, b, c, wander] = [filter('band', 14), filter('band', 11), filter('band', 1.2), filter('low')];
    return (t) => {
      const shake = wander(w(), 9) * 900 + Math.sin(t * 41) * 14;
      const x = n();
      return drive(a(x, 1120 + shake) * 2.4 + b(x, 1710 + shake * 1.4) * 1.5 + c(x, 700) * 0.35, 1.4);
    };
  }),
  brake: loop('Brake squeal', 0.13, 1.2, () => {
    const [n, a, b, c] = [noise(21), filter('band', 24), filter('band', 18), filter('band', 1)];
    return (t) => { const x = n(); return a(x, 2350 + Math.sin(t * 60) * 25) * 2 + b(x, 3150) + c(x, 1300) * 0.6; };
  }),
  wind: loop('Speed: wind and tyres', 0.2, 2, () => {
    const [n, a, b] = [noise(31), filter('band', 0.8), filter('low')];
    return () => { const x = n(); return a(x, 850) * 0.7 + b(x, 190) * 1.6; };
  }),
  scrape: loop('Wall scrape', 0.34, 1.1, () => {
    const [n, r, a, b, c] = [noise(41), random(42), filter('band', 5), filter('band', 7), filter('low')];
    let grit = 0;
    return () => {
      if (r() < 0.004) grit = 1;
      grit *= 0.995;
      const x = n() * (0.45 + grit);
      return drive(a(x, 950) + b(x, 2300) * 0.8 + c(x, 300) * 0.8, 2);
    };
  }),
  // Collisions
  wall_light: once('Wall tap', 0.36, 0.3, () => {
    const [n, lp, o, ring] = [noise(51), filter('low'), osc(), metal([410, 1130], 0.05)];
    return (t) => lp(n(), 1400) * hit(t, 0.035) * 1.3 + o(slide(170, 85, t, 0.1)) * hit(t, 0.07) + ring(t) * 0.2;
  }),
  wall_heavy: once('Wall crash', 0.42, 0.8, () => {
    const [n, lp, o, ring] = [noise(61), filter('low', 1), osc(), metal([233, 587, 941, 1523, 2210], 0.2)];
    return (t) => drive(lp(n(), slide(5200, 380, t, 0.25)) * hit(t, 0.11) * 1.8 + o(slide(130, 42, t, 0.22)) * hit(t, 0.17) * 1.5 + ring(t) * 0.35, 1.5);
  }),
  bump: once('Kart to kart bump', 0.33, 0.4, () => {
    const [n, lp, o, ring] = [noise(71), filter('low'), osc(), metal([330, 760, 1290], 0.07)];
    return (t) => drive(lp(n(), 2300) * hit(t, 0.03) * 1.2 + o(slide(210, 70, t, 0.12)) * hit(t, 0.1) * 1.4 + ring(t) * 0.35, 1.4);
  }),
  // Weapons
  rocket_launch: once('Rocket launch', 0.36, 0.75, () => {
    const [n, bp, lp, o] = [noise(81), filter('band', 1.3), filter('low'), osc()];
    return (t) => { const x = n(); return drive(bp(x, slide(500, 2600, t, 0.3)) * hit(t, 0.2, 0.012) * 1.8 + lp(x, 500) * hit(t, 0.12) * 1.3 + o(slide(240, 55, t, 0.16)) * hit(t, 0.1), 1.6); };
  }),
  rocket_fly: loop('Rocket in flight', 0.4, 1.2, () => {
    const [n, a, b, o] = [noise(91), filter('band', 1.5), filter('low'), osc('saw')];
    return (t) => { const x = n(); return a(x, 1250) + b(x, 420) * 1.3 + o(92) * 0.12 * (1 + Math.sin(t * 190)); };
  }),
  explosion_rocket: once('Rocket explosion', 0.46, 1.4, explosion(101, 125, 0.28, 5200)),
  explosion_grenade: once('Grenade explosion', 0.48, 1.8, explosion(111, 95, 0.38, 3900)),
  explosion_mine: once('Landmine explosion', 0.46, 1.5, explosion(121, 150, 0.3, 6800)),
  gun_shot: once('Machine gun shot', 0.26, 0.17, () => {
    const [n, bp, o, hp] = [noise(131), filter('low', 1.2), osc('square'), filter('high')];
    return (t) => { const x = n(); return drive(bp(x, slide(6200, 700, t, 0.08)) * hit(t, 0.03, 0.0008) * 1.8 + o(slide(310, 85, t, 0.06)) * hit(t, 0.028) * 0.7 + hp(x, 4000) * hit(t, 0.006, 0.0005), 1.9); };
  }),
  gun_hit_kart: once('Bullet hits kart', 0.3, 0.2, () => {
    const [n, bp, ring] = [noise(141), filter('band', 1), metal([870, 1490, 2630], 0.045)];
    return (t) => ring(t) * 0.8 + bp(n(), 1600) * hit(t, 0.018, 0.001);
  }),
  gun_hit_wall: once('Bullet hits wall', 0.22, 0.28, () => {
    const [n, hp, o] = [noise(151), filter('band', 1.2), osc()];
    return (t) => hp(n(), 2800) * hit(t, 0.02, 0.001) + o(slide(3100, 1500, t, 0.2)) * hit(t, 0.06) * 0.3;
  }),
  grenade_throw: once('Grenade throw', 0.4, 0.35, () => {
    const [n, bp, ring] = [noise(161), filter('band', 2), metal([1900, 2870], 0.03)];
    return (t) => bp(n(), slide(500, 1700, t, 0.18)) * Math.sin(Math.PI * Math.min(1, t / 0.26)) * 1.4 + ring(t) * 0.35;
  }),
  grenade_bounce: once('Grenade bounce', 0.4, 0.22, () => {
    const [ring, o] = [metal([690, 1370, 2240], 0.05), osc()];
    return (t) => ring(t) + o(slide(230, 120, t, 0.05)) * hit(t, 0.03);
  }),
  mine_drop: once('Landmine drop', 0.34, 0.5, () => {
    const [o, ring, arm] = [osc(), metal([380, 910], 0.05), notes([[0.18, 1250, 0.04], [0.29, 1670, 0.06]], 'square')];
    return (t) => o(slide(190, 70, t, 0.08)) * hit(t, 0.06) + ring(t) * 0.5 + arm(t) * 0.28;
  }),
  mine_fizzle: once('Landmine expires', 0.32, 0.5, () => {
    const [n, bp, o] = [noise(171), filter('band', 1.5), osc('tri')];
    return (t) => bp(n(), slide(3200, 600, t, 0.4)) * hit(t, 0.12) + o(slide(620, 130, t, 0.35)) * hit(t, 0.14) * 0.5;
  }),
  shield_on: once('Shield on', 0.3, 0.7, () => {
    const [a, b, n, bp] = [osc(), osc('tri'), noise(181), filter('band', 3)];
    return (t) => a(slide(230, 920, t, 0.3)) * hit(t, 0.25, 0.03) + b(slide(345, 1380, t, 0.3)) * hit(t, 0.2, 0.05) * 0.5 + bp(n(), slide(700, 4200, t, 0.35)) * hit(t, 0.16, 0.04) * 0.8;
  }),
  shield_hum: loop('Shield hum', 0.1, 2, () => {
    const [a, b, c] = [osc(), osc(), osc('tri')];
    return (t) => a(220) + b(332) * 0.6 + c(441) * 0.3 * (1 + Math.sin(t * Math.PI * 10));
  }),
  shield_block: once('Shield blocks a hit', 0.4, 0.45, () => {
    const [ring, o] = [metal([640, 961, 1610, 2570], 0.14), osc()];
    return (t) => ring(t) + o(slide(1300, 420, t, 0.12)) * hit(t, 0.07) * 0.8;
  }),
  shield_off: once('Shield off', 0.26, 0.5, () => {
    const [a, b] = [osc(), osc('tri')];
    return (t) => a(slide(880, 170, t, 0.35)) * hit(t, 0.18, 0.01) + b(slide(1320, 255, t, 0.35)) * hit(t, 0.12, 0.01) * 0.4;
  }),
  // Feedback
  crate_pickup: once('Crate pickup', 0.36, 0.6, () => {
    const [n, bp, tune] = [noise(191), filter('band', 1.2), notes([[0.03, 659, 0.07], [0.1, 880, 0.07], [0.17, 1319, 0.16]])];
    return (t) => bp(n(), 1900) * hit(t, 0.03) * 0.8 + tune(t);
  }),
  crate_back: once('Crate returns', 0.22, 0.4, () => {
    const o = osc();
    const tune = notes([[0.06, 1047, 0.09]]);
    return (t) => o(slide(320, 780, t, 0.09)) * hit(t, 0.06, 0.01) + tune(t) * 0.5;
  }),
  hit_confirm: once('You hit someone', 0.26, 0.12, () => {
    const [a, b] = [osc('square'), osc()];
    return (t) => a(1480) * hit(t, 0.014, 0.001) * 0.4 + b(2220) * hit(t, 0.026, 0.001);
  }),
  hurt: once('You take damage', 0.34, 0.35, () => {
    const [n, lp, o] = [noise(201), filter('low'), osc('saw')];
    return (t) => drive(lp(n(), 1700) * hit(t, 0.05) * 1.3 + o(slide(260, 85, t, 0.16)) * hit(t, 0.09) * 0.8, 1.6);
  }),
  low_health: once('Low health', 0.24, 0.4, () => notes([[0, 740, 0.05], [0.14, 587, 0.08]], 'square')),
  empty: once('Weapon empty', 0.34, 0.2, () => {
    const [a, b] = [metal([1250, 2100], 0.016), metal([830, 1560], 0.02)];
    return (t) => a(t) + (t > 0.07 ? b(t - 0.07) * 0.8 : 0);
  }),
  ko: once('Kart knocked out', 0.4, 1.1, () => {
    const [n, lp, o, ring] = [noise(211), filter('low', 1), osc('saw'), metal([290, 523, 1180, 1910], 0.3)];
    return (t) => drive(lp(n(), slide(4200, 200, t, 0.5)) * hit(t, 0.2) * 1.5 + o(slide(420, 48, t, 0.6)) * hit(t, 0.26) * 0.6 + ring(t) * 0.4, 1.5);
  }),
  ko_yours: once('Your knockout', 0.32, 0.9, () => notes([[0, 523, 0.08], [0.09, 659, 0.08], [0.18, 784, 0.08], [0.27, 1047, 0.25]], 'square')),
  respawn: once('Respawn', 0.28, 0.8, () => {
    const [a, tune] = [osc(), notes([[0.22, 784, 0.1], [0.32, 1175, 0.18]])];
    return (t) => a(slide(180, 900, t, 0.3)) * hit(t, 0.14, 0.05) + tune(t) * 0.8;
  }),
  // Bellshot Bay: hum, prime, tierce, quint and nominal of a small ship's bell.
  ship_bell: once('Ship\'s bell', 0.3, 1.6, () => {
    const parts = [[0.5, 0.35, 0.5], [1, 1, 0.42], [1.19, 0.55, 0.3], [1.5, 0.4, 0.24], [2, 0.6, 0.2], [2.74, 0.25, 0.1], [4.1, 0.14, 0.05]]
      .map(([ratio, level, fall]) => ({ o: osc(), ratio, level, fall }));
    return (t) => parts.reduce((sum, p) => sum + p.o(588 * p.ratio) * p.level * hit(t, p.fall, 0.004), 0);
  }),
  // Menus
  ui_hover: once('Menu hover', 0.09, 0.06, () => { const o = osc(); return (t) => o(1150) * hit(t, 0.012); }),
  ui_click: once('Menu click', 0.24, 0.12, () => { const o = osc('tri'); return (t) => o(slide(900, 620, t, 0.04)) * hit(t, 0.025); }),
  ui_open: once('Pause', 0.26, 0.3, () => notes([[0, 660, 0.05], [0.07, 440, 0.09]])),
  ui_back: once('Back and resume', 0.26, 0.3, () => notes([[0, 440, 0.05], [0.07, 660, 0.09]])),
  ui_select: once('Garage: driver or style chosen', 0.28, 0.3, () => notes([[0, 784, 0.05], [0.06, 1175, 0.09]])),
  ui_confirm: once('Garage: try in practice', 0.32, 0.6, () => notes([[0, 523, 0.06], [0.07, 784, 0.06], [0.14, 1047, 0.17]])),
} satisfies Record<string, GameSound>;

export type GameSoundKey = keyof typeof GAME_SOUNDS;
