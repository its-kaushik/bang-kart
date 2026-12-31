import { CanvasTexture, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Object3D } from 'three';

/** Laughing so hard that it cries. Original drawing, made once. */
function draw() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!, ink = '#14172e';
  const shape = (fill: string, width: number, path: () => void) => {
    g.beginPath(); path();
    g.fillStyle = fill; g.fill();
    if (width) { g.lineWidth = width; g.strokeStyle = ink; g.stroke(); }
  };
  g.lineJoin = g.lineCap = 'round';
  shape('#ffffff', 0, () => g.arc(128, 128, 120, 0, 7));
  shape('#ffd21c', 12, () => g.arc(128, 128, 104, 0, 7));
  shape('#ffe978', 0, () => g.ellipse(100, 66, 44, 20, -.5, 0, 7));
  // Eyes screwed shut.
  g.lineWidth = 15; g.strokeStyle = ink;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 70, 78); g.lineTo(128 + s * 32, 98); g.lineTo(128 + s * 68, 116); g.stroke(); }
  // A mouth open to the back teeth, with a tongue.
  shape('#7a1030', 11, () => { g.moveTo(66, 134); g.quadraticCurveTo(128, 148, 190, 134); g.quadraticCurveTo(186, 214, 128, 214); g.quadraticCurveTo(70, 214, 66, 134); });
  g.save();
  g.beginPath(); g.moveTo(70, 138); g.quadraticCurveTo(128, 150, 186, 138); g.quadraticCurveTo(182, 209, 128, 209); g.quadraticCurveTo(74, 209, 70, 138); g.clip();
  shape('#ffffff', 0, () => g.rect(60, 130, 136, 26));
  shape('#ff6f91', 0, () => g.ellipse(128, 208, 40, 26, 0, 0, 7));
  g.restore();
  for (const s of [-1, 1]) shape('#45c8ff', 8, () => { g.moveTo(128 + s * 78, 112); g.quadraticCurveTo(128 + s * 128, 150, 128 + s * 104, 164); g.quadraticCurveTo(128 + s * 76, 166, 128 + s * 78, 112); });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const LIFE = 1.05;
/** The face that jumps out of a fake crate. */
export class Laughs {
  private cards: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; age: number; y: number }[];
  private next = 0;
  constructor(parent: Object3D) {
    const map = { value: draw() }, shape = new PlaneGeometry(1, 1);
    this.cards = [0, 1].map(() => {
      const mesh = new Mesh(shape, new ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, uniforms: { map, turn: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 p; uniform float turn;
          void main() {
            p = uv;
            vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
            float size = length(modelMatrix[0].xyz) * clamp(-c.z / 9., .35, 3.), s = sin(turn), k = cos(turn);
            gl_Position = projectionMatrix * (c + vec4(mat2(k, s, -s, k) * position.xy * size, 0., 0.));
          }`,
        fragmentShader: 'varying vec2 p; uniform sampler2D map; void main(){ gl_FragColor = texture2D(map, p); if (gl_FragColor.a < .04) discard; \n#include <colorspace_fragment>\n }',
      }));
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      parent.add(mesh);
      return { mesh, age: LIFE, y: 0 };
    });
  }
  show(x: number, y: number, z: number) {
    const card = this.cards[this.next];
    this.next = (this.next + 1) % this.cards.length;
    Object.assign(card, { age: 0, y });
    card.mesh.position.set(x, y, z);
    card.mesh.visible = true;
  }
  update(dt: number, calm: boolean) {
    for (const c of this.cards) {
      if (!c.mesh.visible) continue;
      c.age += dt;
      const t = c.age / LIFE;
      c.mesh.visible = t < 1;
      // Out like a jack-in-the-box, then shaking with laughter.
      const pop = t < .12 ? 1.25 * t / .12 : t < .2 ? 1.25 - .25 * (t - .12) / .08 : t > .82 ? (1 - t) / .18 : 1;
      c.mesh.scale.setScalar(Math.max(.01, 1.8 * pop));
      c.mesh.position.y = c.y + 1.9 * (1 - (1 - Math.min(1, t * 3)) ** 3) + (calm ? 0 : Math.abs(Math.sin(c.age * 19)) * .16);
      c.mesh.material.uniforms.turn.value = calm ? 0 : Math.sin(c.age * 19) * .13;
    }
  }
  get showing() { return this.cards.filter((c) => c.mesh.visible).length; }
  clear() { for (const c of this.cards) c.mesh.visible = false; }
}
