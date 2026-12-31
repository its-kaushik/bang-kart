import { CanvasTexture, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Object3D, type Texture } from 'three';
import { FONT } from '../textures';

/** What a card over somebody's kart can say, and its colours. */
const CARDS = {
  next: ['NEXT ×2', '#ffc21c', '#14172e'], safe: ['×2', '#35c46a', '#ffffff'], risk: ['×4?!', '#f03a28', '#ffe14a'],
  n2: ['×2', '#6a37d8', '#ffffff'], n3: ['×3', '#6a37d8', '#ffffff'], n4: ['×4', '#6a37d8', '#ffe14a'],
} as const;
export type Card = keyof typeof CARDS;
const W = 256, H = 112;

function draw([text, paper, ink]: (typeof CARDS)[Card]): Texture {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.font = `800 ${text.length > 4 ? 56 : 82}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = Math.min(W - 16, g.measureText(text).width + 44), x = (W - w) / 2;
  g.beginPath();
  g.roundRect(x, 8, w, H - 16, 22);
  g.fillStyle = paper;
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = '#14172e';
  g.stroke();
  g.fillStyle = ink;
  g.fillText(text, W / 2, H / 2 + 7);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let art: Record<Card, Texture> | null = null;
const SHAPE = new PlaneGeometry(1, H / W);
/** A card over a rival's kart. It keeps a readable size far away, and walls hide it, so it gives no one away. */
export class Sign {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  constructor(parent: Object3D) {
    art ??= Object.fromEntries((Object.keys(CARDS) as Card[]).map((k) => [k, draw(CARDS[k])])) as Record<Card, Texture>;
    this.mesh = new Mesh(SHAPE, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: art.safe }, turn: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 p; uniform float turn;
        void main() {
          p = uv;
          vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
          float size = length(modelMatrix[0].xyz) * clamp(-c.z / 12., .8, 3.2), s = sin(turn), k = cos(turn);
          gl_Position = projectionMatrix * (c + vec4(mat2(k, s, -s, k) * position.xy * size, 0., 0.));
        }`,
      fragmentShader: 'varying vec2 p; uniform sampler2D map; void main(){ gl_FragColor = texture2D(map, p); if (gl_FragColor.a < .03) discard; \n#include <colorspace_fragment>\n }',
    }));
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    parent.add(this.mesh);
  }
  show(card: Card, x: number, y: number, z: number, size: number, turn: number) {
    this.mesh.material.uniforms.map.value = art![card];
    this.mesh.material.uniforms.turn.value = turn;
    this.mesh.position.set(x, y, z);
    this.mesh.scale.setScalar(Math.max(.01, size));
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
}
