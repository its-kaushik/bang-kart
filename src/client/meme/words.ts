import { CanvasTexture, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Object3D, type Texture } from 'three';
import { FONT } from '../textures';

/** Sound effects as comics print them. Original lettering, drawn once at the start. */
const PRINT = { 'THAPP!': [0xffe14a, 0xff5a1f], 'CHAPAAK!': [0xffd21c, 0xff2f5a], 'BONK!': [0x8ff0ff, 0x2f7dff], 'DHADAAM!': [0xffe14a, 0xff3a1c], 'SATAAK!': [0xfff3a0, 0xff8a14], 'BHADAAK!': [0xffd9f2, 0xff2f7a], 'PHUSSS…': [0xe8f6ff, 0x8fb4d8],
  'RUKO!': [0xe6fbff, 0x2fa8ff], 'DHADADAM!': [0xfff3a0, 0xff7a14], 'JACKPOT!': [0xfff3a0, 0xffb40a], 'SAFE!': [0xd6ffd9, 0x2fbf5f], 'SCAMMED!': [0xe9dcff, 0x9a5cff], 'BANKRUPT!': [0xffb08a, 0xf0201c],
  'UTHA LE!': [0xfffbe0, 0xffb40a], 'DHAPAAK!': [0xfff3a0, 0xff4a14], 'GIRA!': [0xe9dcff, 0x9a5cff],
  'KHALLAS!': [0xfff3a0, 0xff2436], 'TANNN!': [0xeafaff, 0x2f9dff], 'HAWA!': [0xe8f6ff, 0x8fb4d8] } as const;
export type Word = keyof typeof PRINT;
const W = 512, H = 224;
const css = (hex: number) => '#' + hex.toString(16).padStart(6, '0');

function draw(word: Word): Texture {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!, [top, low] = PRINT[word];
  g.lineJoin = 'round';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  let size = 170;
  do g.font = `800 ${size -= 6}px ${FONT}`; while (g.measureText(word).width > W - 90 && size > 60);
  // Every letter leans its own way and the word climbs, so it looks slapped on.
  const letters = [...word], wide = letters.map((l) => g.measureText(l).width), all = wide.reduce((a, b) => a + b, 0);
  const each = (paint: (l: string) => void) => {
    let x = (W - all) / 2;
    letters.forEach((l, i) => {
      g.save();
      g.translate(x + wide[i] / 2, H * .68 + (i - letters.length / 2) * -7);
      g.rotate((i % 2 ? .09 : -.08) - .06);
      paint(l);
      g.restore();
      x += wide[i];
    });
  };
  each((l) => { g.lineWidth = 44; g.strokeStyle = '#14172e'; g.strokeText(l, 0, 6); });
  each((l) => { g.lineWidth = 20; g.strokeStyle = '#ffffff'; g.strokeText(l, 0, 0); });
  const fill = g.createLinearGradient(0, -size * .7, 0, size * .1);
  for (const [at, hex] of [[0, top], [.52, top], [.53, low], [1, low]]) fill.addColorStop(at, css(hex));
  each((l) => { g.fillStyle = fill; g.fillText(l, 0, 0); });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const LIFE = .62, MOST = 3;
/** Quick to arrive, slow to leave. */
const pop = (t: number) => (t < .12 ? .3 + 1.05 * (t / .12) : t < .22 ? 1.35 - .35 * ((t - .12) / .1) : t > .8 ? 1 - (t - .8) * 2.2 : 1);

/** A few words that can be in the air at once. They face the camera and are drawn over whatever was hit. */
export class Words {
  private cards: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; age: number; size: number; vx: number; vz: number }[] = [];
  private next = 0;
  private art = new Map<Word, Texture>();

  constructor(parent: Object3D, words: readonly Word[] = ['THAPP!', 'CHAPAAK!', 'BONK!']) {
    for (const word of words) this.art.set(word, draw(word));
    const shape = new PlaneGeometry(1, H / W);
    for (let i = 0; i < MOST; i++) {
      const mesh = new Mesh(shape, new ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, uniforms: { map: { value: this.art.get(words[0]) }, turn: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 p; uniform float turn;
          void main() {
            p = uv;
            float size = length(modelMatrix[0].xyz);
            vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
            // Never smaller than can be read, and never filling the view.
            size *= clamp(-c.z / 9., .3, 3.);
            float s = sin(turn), k = cos(turn);
            gl_Position = projectionMatrix * (c + vec4(mat2(k, s, -s, k) * position.xy * size, 0., 0.));
          }`,
        fragmentShader: 'varying vec2 p; uniform sampler2D map; void main(){ gl_FragColor = texture2D(map, p); if (gl_FragColor.a < .03) discard; \n#include <colorspace_fragment>\n }',
      }));
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      parent.add(mesh);
      this.cards.push({ mesh, age: LIFE, size: 1, vx: 0, vz: 0 });
    }
  }

  show(word: Word, x: number, y: number, z: number, size = 1, vx = 0, vz = 0) {
    const card = this.cards[this.next];
    this.next = (this.next + 1) % MOST;
    card.age = 0;
    Object.assign(card, { size, vx, vz });
    card.mesh.position.set(x, y, z);
    card.mesh.scale.setScalar(.01);
    card.mesh.material.uniforms.map.value = this.art.get(word)!;
    card.mesh.material.uniforms.turn.value = this.next % 2 ? .1 : -.08;
    card.mesh.visible = true;
  }

  update(dt: number, calm: boolean) {
    for (const c of this.cards) {
      if (!c.mesh.visible) continue;
      c.age += dt;
      c.mesh.visible = c.age < LIFE;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += dt * .9;
      c.mesh.position.z += c.vz * dt;
      c.mesh.scale.setScalar(Math.max(.01, 2.5 * c.size * (calm ? Math.min(1, pop(c.age / LIFE)) : pop(c.age / LIFE))));
    }
  }

  get showing() { return this.cards.filter((c) => c.mesh.visible).length; }
  clear() { for (const c of this.cards) c.mesh.visible = false; }
}
