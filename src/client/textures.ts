import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

export const FONT = '"Baloo 2", "Kohinoor Devanagari", "Nirmala UI", "Noto Sans Devanagari", sans-serif';

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
};

/** Seamless asphalt: fine grain plus a few soft patches. */
export function asphalt(repeatX: number, repeatY: number) {
  const size = 512;
  const { c, g } = canvas(size, size);
  g.fillStyle = '#6d7480';
  g.fillRect(0, 0, size, size);
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 60 + rand() * 90;
    const tone = rand() < 0.5 ? '40,46,58' : '150,156,166';
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      grad.addColorStop(0, `rgba(${tone},.09)`);
      grad.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
    }
  }
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * 26;
    for (let j = 0; j < 3; j++) img.data[i + j] += n;
  }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  return t;
}

export interface SignStyle { fg: string; bg?: string; border?: string; lines: { text: string; size: number }[] }

/** Text sign. Line sizes are fractions of the sign height; text shrinks to fit the width. */
export function sign(aspect: number, style: SignStyle, height = 256) {
  const w = Math.round(height * aspect);
  const { c, g } = canvas(w, height);
  if (style.bg) {
    g.fillStyle = style.bg;
    g.fillRect(0, 0, w, height);
  }
  if (style.border) {
    g.strokeStyle = style.border;
    g.lineWidth = height * 0.05;
    g.strokeRect(height * 0.06, height * 0.06, w - height * 0.12, height * 0.88);
  }
  g.fillStyle = style.fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const total = style.lines.reduce((s, l) => s + l.size, 0);
  let y = (height * (1 - total)) / 2;
  for (const line of style.lines) {
    const px = line.size * height;
    g.font = `800 ${px * 0.86}px ${FONT}`;
    g.fillText(line.text, w / 2, y + px * 0.56, w * 0.88);
    y += px;
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function softDisc() {
  const { c, g } = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}
