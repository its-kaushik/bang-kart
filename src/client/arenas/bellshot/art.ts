import { CanvasTexture, SRGBColorSpace } from 'three';

const board = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const blob = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, 2 * Math.PI);
  g.fill();
};

/** The bay's own mark: a grinning skull in a bell-shaped hat over two crossed oars. */
export const emblem = (ink = '#fff3dc', ground = 'rgba(0,0,0,0)', hole = '#5e1c24') => board(512, 512, (g) => {
  g.fillStyle = ground;
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = g.strokeStyle = ink;
  g.lineCap = 'round';
  for (const s of [1, -1]) {
    g.save();
    g.translate(256, 402);
    g.rotate(s * 1.12);
    g.fillRect(-13, -200, 26, 390);
    blob(g, 0, -205, 34, 58);
    blob(g, 0, 190, 20, 20);
    g.restore();
  }
  g.lineWidth = 16;
  // A dark gap keeps the skull readable over the oars.
  g.fillStyle = hole;
  blob(g, 256, 262, 128, 116);
  g.fillRect(180, 300, 152, 104);
  g.fillStyle = ink;
  blob(g, 256, 258, 112, 100);
  g.beginPath();
  g.roundRect(196, 300, 120, 86, 22);
  g.fill();
  // Bell hat.
  g.beginPath();
  g.moveTo(140, 196);
  g.quadraticCurveTo(190, 176, 200, 104);
  g.quadraticCurveTo(210, 58, 256, 58);
  g.quadraticCurveTo(302, 58, 312, 104);
  g.quadraticCurveTo(322, 176, 372, 196);
  g.closePath();
  g.fill();
  blob(g, 256, 50, 20, 20);
  g.fillStyle = hole;
  g.fillRect(150, 196, 212, 13);
  blob(g, 210, 270, 33, 36, 0.15);
  blob(g, 302, 270, 33, 36, -0.15);
  g.beginPath();
  g.moveTo(256, 296);
  g.lineTo(240, 326);
  g.lineTo(272, 326);
  g.fill();
  for (const x of [226, 256, 286]) g.fillRect(x - 4, 346, 8, 40);
});

/** Market sign: one fat painted fish. */
export const fishSign = () => board(1024, 512, (g) => {
  g.fillStyle = '#fff0cf';
  g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = '#b5452f';
  g.lineWidth = 26;
  g.strokeRect(24, 24, 976, 464);
  g.lineWidth = 14;
  g.strokeStyle = '#18324f';
  const body = () => {
    g.beginPath();
    g.moveTo(180, 262);
    g.quadraticCurveTo(320, 70, 610, 150);
    g.quadraticCurveTo(700, 178, 752, 236);
    g.lineTo(876, 132);
    g.quadraticCurveTo(840, 262, 882, 392);
    g.lineTo(752, 292);
    g.quadraticCurveTo(560, 460, 330, 400);
    g.quadraticCurveTo(230, 366, 180, 262);
    g.closePath();
  };
  g.fillStyle = '#24b3bf';
  body();
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = '#8fe7d8';
  blob(g, 430, 420, 330, 120);
  g.fillStyle = '#ef6a52';
  for (const x of [430, 520, 610, 700]) g.fillRect(x, 100, 34, 360);
  g.restore();
  body();
  g.stroke();
  g.fillStyle = '#ffffff';
  blob(g, 290, 226, 44, 44);
  g.fillStyle = '#18324f';
  blob(g, 300, 230, 22, 22);
  g.beginPath();
  g.arc(240, 270, 60, 0.2, 1.2);
  g.stroke();
});

/** Kerb arrows for the outside of the island's end turns. */
export const chevrons = () => board(512, 128, (g) => {
  g.fillStyle = '#fff3dc';
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#dd3a2c';
  for (let x = -40; x < 520; x += 128) {
    g.beginPath();
    for (const [dx, y] of [[0, 0], [56, 0], [104, 64], [56, 128], [0, 128], [48, 64]]) g.lineTo(x + dx, y);
    g.fill();
  }
});
