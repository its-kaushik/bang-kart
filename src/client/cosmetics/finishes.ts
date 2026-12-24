import { CanvasTexture, SRGBColorSpace } from 'three';
import { plates, random, type Point } from './cells';

export const PAINTS = [
  { id: 'carbon-phantom', name: 'Carbon Phantom' },
  { id: 'liquid-chrome', name: 'Liquid Chrome' },
  { id: 'neon-tokyo', name: 'Neon Tokyo' },
  { id: 'molten-core', name: 'Molten Core' },
  { id: 'galaxy', name: 'Galaxy' },
  { id: 'comic-chaos', name: 'Comic Chaos' },
] as const;
export type PaintId = typeof PAINTS[number]['id'];

/**
 * One sheet per finish, laid out like a livery template. Each panel is drawn in centimetres on the
 * kart, so every body shows the artwork at the same scale. `hood` is the exception: it is 100 by 100
 * and stretched to the host's own bonnet.
 *
 *   top   x across, z down, seen from above with the nose at the bottom
 *   side  z across with the nose on the right, y up
 *   end   x across, y up, for both front and rear
 */
export const SHEET = 1024;
export interface Panel { x: number; y: number; w: number; h: number; /** Units covered, and the unit at the top left. */ cw: number; ch: number; left: number; top: number }
export const PANELS = {
  top: { x: 0, y: 0, w: 456, h: 570, cw: 200, ch: 250, left: -100, top: -125 },
  hood: { x: 472, y: 0, w: 552, h: 552, cw: 100, ch: 100, left: -50, top: 0 },
  side: { x: 0, y: 586, w: 570, h: 319, cw: 250, ch: 140, left: -125, top: -140 },
  end: { x: 586, y: 586, w: 438, h: 307, cw: 200, ch: 140, left: -100, top: -140 },
} satisfies Record<string, Panel>;
export type PanelName = keyof typeof PANELS;

type Ink = CanvasRenderingContext2D;
type Artist = (g: Ink, panel: PanelName, box: [number, number, number, number]) => void;

const shape = (g: Ink, colour: string, points: readonly Point[]) => {
  g.fillStyle = colour;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
  g.fill();
};
const stroke = (g: Ink, colour: string, width: number, ...points: Point[]) => {
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.stroke();
};
const fill = (g: Ink, colour: string | CanvasGradient, [x0, y0, x1, y1]: readonly number[]) => {
  g.fillStyle = colour;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
};
const circle = (g: Ink, colour: string, x: number, y: number, r: number) => {
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
  g.fill();
};
const burst = (x: number, y: number, r: number, spikes: number, turn = 0, squash = 1): Point[] =>
  Array.from({ length: spikes * 2 }, (_, i) => {
    const a = turn + i * Math.PI / spikes, d = i % 2 ? r * .56 : r * (.84 + .16 * Math.cos(i * 2.4));
    return [x + Math.cos(a) * d, y + Math.sin(a) * d * squash];
  });

const carbon: Artist = (g, panel, box) => {
  const [x0, y0, x1, y1] = box;
  const hood = panel === 'hood', cell = hood ? 7 : 5;
  fill(g, '#3a3c48', box);
  // A coarse twill. Finer weave would shimmer at driving distance.
  for (let j = 0, y = y0; y < y1; j++, y += cell) for (let i = 0, x = x0 - cell * 4; x < x1; i++, x += cell) {
    const step = ((i + j) % 4 + 4) % 4;
    if (step > 1) continue;
    shape(g, step ? '#2b2c37' : '#4b4e5d', [[x, y], [x + cell, y], [x + cell, y + cell], [x, y + cell]]);
  }
  const silver = '#dfe4ee', edge = '#8b91a4';
  if (hood) for (const s of [-1, 1]) {
    stroke(g, edge, 11, [s * 13, -2], [s * 13, 102]);
    stroke(g, silver, 8, [s * 13, -2], [s * 13, 102]);
  } else if (panel === 'top') for (const s of [-1, 1]) {
    stroke(g, edge, 11, [s * 62, -125], [s * 50, 125]);
    stroke(g, silver, 8, [s * 62, -125], [s * 50, 125]);
  } else if (panel === 'side') {
    stroke(g, edge, 7, [-125, -72], [-20, -58], [125, -34]);
    stroke(g, silver, 4.6, [-125, -72], [-20, -58], [125, -34]);
  } else for (const s of [-1, 1]) stroke(g, silver, 7, [s * 62, -140], [s * 62, 0]);
};

const chrome: Artist = (g, panel, box) => {
  const [x0, y0, x1, y1] = box;
  /** Reflected sky, horizon and warm ground as hard-edged ribbons across the panel. */
  const ribbons: [number, string][] = [[0, '#356fc6'], [.15, '#6fa0e2'], [.29, '#b4d3f7'], [.4, '#ffffff'], [.49, '#8ba3c4'], [.55, '#2b3c60'],
    [.67, '#566c91'], [.74, '#a5b4c9'], [.83, '#f1f5fa'], [.9, '#d99a62'], [.95, '#8fa3bf']];
  const paint = (repeats: number, wave: (t: number) => number) => {
    const h = y1 - y0;
    for (let k = -1; k <= repeats; k++) for (const [at, colour] of ribbons) {
      g.fillStyle = colour;
      g.beginPath();
      for (let i = 0; i <= 40; i++) g.lineTo(x0 + (x1 - x0) * i / 40, y0 + h * ((k + at) / repeats + wave(i / 40)));
      g.lineTo(x1, y1);
      g.lineTo(x0, y1);
      g.fill();
    }
  };
  if (panel === 'side') paint(2.15, t => .035 * Math.sin(t * 9));
  else if (panel === 'end') paint(2.6, t => .05 * Math.cos((t - .5) * 7));
  else if (panel === 'top') paint(2.1, t => .2 * (t * 2 - 1) ** 2 + .05 * Math.sin(t * 9));
  else {
    paint(1.1, t => .2 * (t * 2 - 1) ** 2 - .06 + .05 * Math.sin(t * 5));
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(-20, 30, 5, 17, .35, 0, 2 * Math.PI);
    g.fill();
  }
};

const sunset = (g: Ink, x: number, y: number, r: number, gaps: number) => {
  const pink = g.createLinearGradient(0, y - r, 0, y + r);
  pink.addColorStop(0, '#ff5bc8');
  pink.addColorStop(1, '#ff1496');
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
  g.clip();
  fill(g, pink, [x - r, y - r, x + r, y + r]);
  for (let i = 0; i < gaps; i++) {
    const at = y - r * .02 + i * r * .96 / gaps;
    fill(g, '#2a1166', [x - r, at, x + r, at + r * (.07 + .035 * i)]);
  }
  g.restore();
};
const tokyoLines = (g: Ink, panel: PanelName, glow: boolean) => {
  const cyan = '#1cecff', magenta = '#ff2bb0';
  if (!glow && panel === 'top') for (const s of [-1, 1]) shape(g, '#4a1a9a', [[s * 100, -125], [s * 74, -125], [s * 88, 125], [s * 100, 125]]);
  for (const s of [-1, 1]) {
    if (panel === 'hood') {
      stroke(g, cyan, 5, [s * 50, 8], [s * 40, 34], [s * 44, 56], [s * 30, 102]);
      stroke(g, magenta, 3, [s * 52, 46], [s * 38, 104]);
    } else if (panel === 'top') {
      stroke(g, cyan, 6, [s * 54, -125], [s * 54, -84], [s * 68, -62], [s * 68, -24], [s * 52, 4], [s * 52, 52], [s * 70, 76], [s * 62, 125]);
      stroke(g, magenta, 5, [s * 82, -125], [s * 82, -46], [s * 70, -10], [s * 78, 60]);
      stroke(g, magenta, 5, [s * 18, -125], [s * 30, -92], [s * 30, -60]);
    } else if (panel === 'end') {
      stroke(g, magenta, 7, [s * 100, -44], [s * 68, -30], [s * 44, -30]);
      stroke(g, cyan, 5, [s * 88, -100], [s * 62, -66], [s * 42, -62]);
    }
  }
  if (panel === 'side') {
    stroke(g, cyan, 6, [-125, -80], [-70, -80], [-44, -58], [18, -58], [44, -38], [125, -38]);
    stroke(g, magenta, 8, [-125, -30], [-20, -30], [10, -12], [125, -12]);
    stroke(g, magenta, 4, [-60, -96], [-30, -72], [40, -72], [60, -56], [125, -56]);
  }
};
const tokyo: Artist = (g, panel, box) => {
  const base = g.createLinearGradient(0, box[1], 0, box[3]);
  base.addColorStop(0, panel === 'hood' ? '#2a1166' : '#3a1488');
  base.addColorStop(1, panel === 'hood' ? '#5a1ca0' : '#2a1166');
  fill(g, base, box);
  tokyoLines(g, panel, false);
  if (panel === 'hood') sunset(g, 0, 44, 25, 4);
  if (panel === 'end') sunset(g, 0, -47, 17, 4);
};
const tokyoGlow: Artist = (g, panel, box) => {
  fill(g, '#000', box);
  tokyoLines(g, panel, true);
};

const rocks = (panel: PanelName, [x0, y0, x1, y1]: readonly number[], gap: number) => {
  const rand = random(panel === 'hood' ? 991 : panel === 'top' ? 4242 : panel === 'side' ? 733 : 207);
  const size = panel === 'hood' ? 30 : 34;
  const seeds: Point[] = [];
  for (let j = -1, y = y0 - size; y < y1 + size; j++, y += size) for (let x = x0 - size; x < x1 + size; x += size * 1.15)
    seeds.push([x + (j % 2) * size * .55 + rand() * size * .62, y + rand() * size * .62]);
  return plates(seeds, [x0, y0, x1, y1], gap).filter(p => p.length > 2);
};
const molten: Artist = (g, panel, box) => {
  fill(g, '#ff6a0c', box);
  for (const p of rocks(panel, box, 1.6)) stroke(g, '#ffd23a', 1.8, ...p, p[0]);
  const tones = ['#3b3542', '#322d3a', '#474050'];
  for (const [i, p] of rocks(panel, box, 5).entries()) {
    shape(g, '#1d1822', p);
    const cx = p.reduce((n, q) => n + q[0], 0) / p.length, cy = p.reduce((n, q) => n + q[1], 0) / p.length;
    shape(g, tones[i % 3], p.map(([x, y]) => [cx + (x - cx) * .9, cy + (y - cy) * .9]));
    // One chipped facet per plate.
    if (p.length > 3) shape(g, '#5b5363', [p[0], p[1], [cx, cy]].map(([x, y]): Point => [cx + (x - cx) * .84, cy + (y - cy) * .84]));
  }
};
const moltenGlow: Artist = (g, panel, box) => {
  fill(g, '#ff7a10', box);
  for (const p of rocks(panel, box, 4.6)) shape(g, '#000', p);
};

const star = (g: Ink, x: number, y: number, r: number) => {
  shape(g, '#ffffff', Array.from({ length: 8 }, (_, i): Point => {
    const a = i * Math.PI / 4, d = i % 2 ? r * .2 : r;
    return [x + Math.sin(a) * d, y - Math.cos(a) * d];
  }));
};
const galaxy: Artist = (g, panel, box) => {
  const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0;
  fill(g, '#1b1a6b', box);
  const nebula = (points: Point[], size: number) => {
    // Flat steps from violet to near white, in keeping with the cel shading. Puffs break up the edges.
    for (const [k, colour] of [[1, '#33229a'], [.66, '#6a2fd0'], [.36, '#b04df0'], [.13, '#ffb0f6']] as const) {
      const rand = random(Math.round(97 + k * 1000));
      for (const [i, [x, y]] of points.entries()) {
        // Ragged outside, smooth and unbroken towards the bright core.
        const fat = .35 + .65 * Math.sin(i / 24 * Math.PI), loose = size * .5 * k * k;
        circle(g, colour, x + (rand() - .5) * loose, y + (rand() - .5) * loose, size * .6 * fat * k * (1 + (rand() - .5) * k));
      }
      g.lineCap = 'round';
      g.lineJoin = 'round';
      stroke(g, colour, size * .5 * k, ...points.slice(4, 21));
    }
  };
  const curve = (from: Point, bend: Point, to: Point) => Array.from({ length: 25 }, (_, i): Point => {
    const t = i / 24, u = 1 - t;
    return [u * u * from[0] + 2 * u * t * bend[0] + t * t * to[0], u * u * from[1] + 2 * u * t * bend[1] + t * t * to[1]];
  });
  if (panel === 'hood') {
    // A two-armed spiral.
    for (const [k, colour] of [[1, '#3a22a0'], [.66, '#6a2fd0'], [.36, '#b04df0'], [.14, '#ffc0f8']] as const) for (const s of [0, Math.PI]) {
      for (let i = 0; i < 34; i++) {
        const t = i / 33, a = s + t * 4.1, d = 5 + t * 50;
        circle(g, colour, Math.cos(a) * d, 48 + Math.sin(a) * d * .74, (13 - t * 6) * k + 1);
      }
    }
    circle(g, '#ff9df4', 0, 48, 9);
    circle(g, '#fff4ff', 0, 48, 5);
  } else if (panel === 'top') {
    // Crosses the tail behind the driver, then runs up one flank. A smaller cloud balances the other.
    nebula(curve([-112, -52], [-10, -110], [96, -78]), 34);
    nebula(curve([98, -40], [44, 20], [104, 112]), 30);
    nebula(curve([-104, 20], [-50, 60], [-78, 125]), 26);
  } else if (panel === 'side') nebula(curve([x0, -88], [-10, -24], [x1, -58]), 32);
  else nebula(curve([x0, -90], [0, -30], [x1, -62]), 28);
  const rand = random(panel === 'top' ? 31 : panel === 'side' ? 72 : panel === 'end' ? 15 : 58);
  const place = (n: number, m: number, i: number): Point => [x0 + w * ((i % n) + .15 + rand() * .7) / n, y0 + h * (Math.floor(i / n) + .15 + rand() * .7) / m];
  for (let i = 0; i < 40; i++) circle(g, i % 3 ? '#ffffff' : '#8fd4ff', ...place(8, 5, i), .8 + rand() * .9);
  const big = panel === 'hood' ? 3 : panel === 'top' ? 15 : 8;
  for (let i = 0; i < big; i++) star(g, ...place(panel === 'side' ? 4 : 3, Math.ceil(big / (panel === 'side' ? 4 : 3)), i), panel === 'hood' ? 6 : 7.5 + rand() * 2.5);
};

const comic: Artist = (g, panel, box) => {
  const black = '#15131f', yellow = '#ffd61a', red = '#f0202e', blue = '#1cc4f0', cream = '#fffaf0';
  const [x0, y0, x1, y1] = box;
  const outlined = (colour: string, points: Point[], width = 3.4) => {
    shape(g, colour, points);
    g.lineJoin = 'miter';
    stroke(g, black, width, ...points, points[0], points[1]);
  };
  const dots = (colour: string, clip: Point[], step: number, r: number) => {
    g.save();
    g.beginPath();
    for (const [x, y] of clip) g.lineTo(x, y);
    g.clip();
    let row = 0;
    for (let y = y0; y < y1; y += step, row++) for (let x = x0 + (row % 2) * step / 2; x < x1; x += step) circle(g, colour, x, y, r);
    g.restore();
  };
  /** Jagged edge between two points. */
  const bolt = (a: Point, b: Point, n: number, size: number): Point[] => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), k = i % 2 ? size : -size;
    return [a[0] + dx * t - dy / l * k, a[1] + dy * t + dx / l * k];
  });
  fill(g, red, box);
  if (panel === 'hood') {
    const corner: Point[] = [[-50, 0], [-50, 46], ...bolt([-50, 46], [4, 0], 5, 5)];
    outlined(cream, corner);
    const low: Point[] = [[50, 100], [50, 44], ...bolt([50, 44], [-8, 100], 5, 5)];
    outlined(blue, low);
    dots(cream, low, 9, 2);
    outlined(yellow, burst(0, 48, 38, 10, .2), 4);
  } else if (panel === 'top') for (const s of [-1, 1]) {
    const flip = (points: Point[]) => points.map(([x, y]): Point => [x * s, y]);
    const back = flip([[100, -125], [30, -125], ...bolt([30, -96], [100, -62], 5, 6)]);
    outlined(s > 0 ? yellow : blue, back);
    dots(s > 0 ? '#ff8a1f' : cream, back, 10, 2.3);
    outlined(cream, flip([[100, -62], ...bolt([100, -62], [30, -96], 5, 6), ...bolt([26, -66], [100, -32], 5, 6)]));
    const mid = flip([[100, 14], ...bolt([100, 14], [26, -8], 5, 6), ...bolt([26, 26], [100, 52], 5, 6)]);
    outlined(s > 0 ? blue : yellow, mid);
    outlined(cream, flip([[100, 125], [100, 78], ...bolt([100, 78], [30, 104], 5, 6), [30, 125]]));
    // Placed over the fenders and rear deck, where the chase camera looks.
    outlined(yellow, burst(s * 62, -52, 18, 9, .3), 3);
    if (s > 0) outlined(cream, burst(0, -84, 25, 11, .2, .8), 3.4);
  } else if (panel === 'side') {
    const rear: Point[] = [[-125, 0], [-125, -140], ...bolt([-62, -140], [-86, 0], 6, 7)];
    outlined(blue, rear);
    dots(cream, rear, 10, 2.3);
    outlined(cream, [...bolt([-62, -140], [-86, 0], 6, 7), ...bolt([-52, 0], [-26, -140], 6, 7)]);
    const front: Point[] = [[125, 0], [125, -140], ...bolt([64, -140], [40, 0], 6, 7)];
    outlined(yellow, front);
    dots('#ff8a1f', front, 10, 2.3);
    outlined(yellow, burst(4, -46, 24, 10, .1, .8), 3);
  } else for (const s of [-1, 1]) {
    const wing: Point[] = [[100, 0], [100, -140], ...bolt([54, -140], [38, 0], 6, 6)].map(([x, y]): Point => [x * s, y]);
    outlined(s > 0 ? yellow : blue, wing);
    dots(s > 0 ? '#ff8a1f' : cream, wing, 10, 2.3);
    outlined(cream, burst(s * 20, -44, 13, 8, .2), 2.6);
  }
};

export const FINISHES: Record<PaintId, { draw: Artist; glow?: Artist; gloss?: boolean }> = {
  'carbon-phantom': { draw: carbon },
  'liquid-chrome': { draw: chrome, gloss: true },
  'neon-tokyo': { draw: tokyo, glow: tokyoGlow },
  'molten-core': { draw: molten, glow: moltenGlow },
  galaxy: { draw: galaxy },
  'comic-chaos': { draw: comic },
};

export function sheetTexture(draw: Artist, size = SHEET) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.scale(size / SHEET, size / SHEET);
  for (const [name, p] of Object.entries(PANELS) as [PanelName, Panel][]) {
    g.save();
    // Bleed into the gutter, so smaller mipmaps do not pull in the neighbouring panel.
    g.beginPath();
    g.rect(p.x - 7, p.y - 7, p.w + 14, p.h + 14);
    g.clip();
    g.translate(p.x, p.y);
    g.scale(p.w / p.cw, p.h / p.ch);
    g.translate(-p.left, -p.top);
    g.lineCap = 'butt';
    g.lineJoin = 'miter';
    const bleed = 7 * p.cw / p.w;
    draw(g, name, [p.left - bleed, p.top - bleed, p.left + p.cw + bleed, p.top + p.ch + bleed]);
    g.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
