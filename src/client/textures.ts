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

/** Three repeats around the horizon. Paint cloud banks back to front in cool shadow,
 * pale blue and warm white, then break up their bases with wind streaks. */
export function summerSky() {
  const { c, g } = canvas(1024, 256);
  const gradient = g.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#1365ed');
  gradient.addColorStop(.56, '#20b5ff');
  gradient.addColorStop(1, '#a9efff');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 1024, 256);
  let seed = 41;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function puff(x: number, y: number, w: number, h: number, color: string) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, w, h, -.04, 0, 2 * Math.PI);
    g.fill();
  }
  for (const [x, y, size] of [[145,203,1], [480,188,1.35], [800,208,.85], [936,143,.46], [78,96,.38], [681,121,.32]]) {
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    const tops = [[-86,-9,17],[-56,-19,29],[-17,-29,42],[13,-47,43],[55,-20,26],[84,-12,15]];
    for (let i = 0; i < 26; i++) {
      const x = random() * 174 - 87;
      tops.push([x, -8 - random() * (68 - Math.abs(x) * .74), 5 + random() * 14]);
    }
    puff(0,0,119,11,'#91d5ff');
    for (const [x,y,r] of tops) puff(x,y,r,r,'#b1e2ff');
    for (const [x,y,r] of tops) puff(x-2,y-r*.45,r*.84,r*.62,'#fffef6');
    for (let i = 0; i < 12; i++) puff(random()*160-80,random()*17-14,8+random()*30,1+random()*5,'#d9f4ff');
    puff(4,-3,128,2,'#ffffff');
    puff(-64,9,69,1.5,'#eafaff');
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  return t;
}

export function depotPaving() {
  const { c, g } = canvas(512,512);
  g.fillStyle = '#586586';
  g.fillRect(0,0,512,512);
  let seed = 83;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 850; i++) {
    const size = 1 + rand() ** 6 * 9;
    const x = rand()*512, y = rand()*512;
    g.fillStyle = rand() > .5 ? '#abbad336' : '#3b4e752e';
    g.beginPath();
    g.moveTo(x,y);
    g.lineTo(x+size,y-size*.25);
    g.lineTo(x+size*.65,y+size*.38);
    g.lineTo(x-size*.3,y+size*.4);
    g.fill();
  }
  g.fillStyle = '#34446752';
  g.fillRect(0,0,512,1);
  g.fillRect(0,0,1,512);
  g.fillStyle = '#ffffff25';
  g.fillRect(1,1,511,1);
  g.fillRect(1,1,1,511);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(52,52);
  t.anisotropy = 4;
  return t;
}

export function contactPatch() {
  const { c, g } = canvas(128, 128);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(4, 5, 120, 118, 46);
  g.fill();
  return new CanvasTexture(c);
}
