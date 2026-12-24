import { BackSide, CylinderGeometry, Group, Mesh, MeshStandardMaterial, ShaderMaterial, SphereGeometry } from 'three';
import { summerSky } from '../../textures';
import { boulder, bush, C, dice, Kit, palm, PI, type V3 } from './kit';

/** Far islands, two old volcanoes and the sky. Nothing here can be reached or hit. */
export function buildHorizon(root: Group, painted: MeshStandardMaterial) {
  const r = dice(131);
  const k = new Kit();
  // A weathered cone: steep at the top, spreading to the water, with facets that catch the sun.
  const peak = (x: number, z: number, w: number, h: number, hex: number) => {
    const g = new CylinderGeometry(0.12, 1, 1, 13, 5).toNonIndexed();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [px, py, pz] = [p.getX(i), p.getY(i) + 0.5, p.getZ(i)];
      const n = Math.sin(px * 31.7 + py * 17.3 + pz * 47.1 + x) * 0.5 + 0.5;
      const pinch = (1 - 0.34 * Math.sin(PI * Math.min(1, py)) ** 1.1) * (0.84 + 0.3 * n);
      p.setXYZ(i, px * pinch * w, py * h * (0.8 + 0.3 * n) - 3, pz * pinch * w * 0.8);
    }
    g.computeVertexNormals();
    k.add(g, hex, [x, 0, z]);
  };
  const hill = (x: number, z: number, w: number, h: number, hex: number, low: number) => {
    peak(x, z, w, h, hex);
    for (let i = 0; i < 5; i++) k.add(boulder(i * 7 + 2, 1), low, [x + r.in(-0.8, 0.8) * w, -3, z + r.in(-0.5, 0.5) * w], [0, r.in(0, 6), 0], [w * r.in(0.3, 0.5), h * r.in(0.14, 0.26), w * r.in(0.3, 0.45)]);
  };
  for (const [a, d, w, h] of [[0.12, 290, 70, 60], [-1.72, 300, 78, 68], [2.6, 310, 62, 47], [1.35, 305, 68, 51], [-0.75, 318, 74, 45], [-2.6, 298, 66, 54]]) {
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    hill(x, z, w, h, 0x3f78b8, 0x3f9f92);
    hill(x + w * 0.9, z + 14, w * 0.6, h * 0.5, 0x4b8cc4, 0x53ad98);
  }
  for (const [a, d] of [[-0.35, 164], [-1.3, 150], [-2.05, 168], [0.55, 168], [1.95, 154], [2.85, 166], [1.1, 158]]) {
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    k.add(boulder(3), 0xf0d298, [x, -1.6, z], [0, 0, 0], [20, 2, 14]);
    for (let i = 0; i < 5; i++) k.add(boulder(i * 3 + 1), i % 2 ? C.rock : C.rockDark, [x + r.in(-9, 9), -1, z + r.in(-6, 6)], [0, r.in(0, 6), 0], [r.in(4, 7), r.in(5, 11), r.in(4, 7)]);
    for (let i = 0; i < 4; i++) k.add(boulder(i + 20), i % 2 ? 0x5fb538 : 0x3f9a45, [x + r.in(-7, 7), r.in(3, 6), z + r.in(-5, 5)], [0, 0, 0], [r.in(3, 5), r.in(1.6, 2.6), r.in(3, 5)]);
    for (let i = 0; i < 4; i++) {
      const at: V3 = [x + r.in(-10, 10), r.in(1, 5), z + r.in(-7, 7)];
      palm(k, at, r.in(8, 12), r.in(0, 6), r.in(1, 3), r);
    }
    bush(k, x, 0, z + 9, 3, r);
  }
  root.add(new Mesh(k.build(), painted));

  // The same painted summer sky as Depot 07.
  const sky = new Mesh(new SphereGeometry(400, 24, 12), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { panorama: { value: summerSky() } },
    vertexShader: 'varying vec3 ray; void main(){ ray = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w; }',
    fragmentShader: /* glsl */ `
      varying vec3 ray; uniform sampler2D panorama;
      void main(){
        vec3 d = normalize(ray);
        vec2 uv = vec2(atan(d.z,d.x) * .47746483, d.y * 2.25);
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= round(dx.x); dy.x -= round(dy.x);
        gl_FragColor = textureGrad(panorama, uv, dx, dy);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  root.add(sky);

  // Gulls, far out and in no hurry.
  const gull = new Kit();
  for (const s of [1, -1]) {
    const w: V3[] = [[0, 0, 0.35], [s * 1.1, 0.42, 0.1], [s * 2.2, 0.12, -0.35], [0, 0, -0.35]];
    gull.quad(0xffffff, w[0], w[1], w[2], w[3]).quad(0xe3ecf7, w[3], w[2], w[1], w[0]);
  }
  gull.add(new SphereGeometry(0.3, 7, 5), 0xffffff, [0, 0, 0.1], [0, 0, 0], [0.7, 0.7, 2.1]).add(new SphereGeometry(0.13, 6, 4), C.ochre, [0, 0, 0.8], [0, 0, 0], [0.6, 0.6, 1.8]);
  const shape = gull.build();
  const birds = Array.from({ length: 5 }, (_, i) => {
    const mesh = new Mesh(shape, painted);
    root.add(mesh);
    return { mesh, r: 80 + i * 11, y: 27 + (i * 5) % 13, speed: 0.045 + 0.012 * (i % 3), phase: (i * 2 * PI) / 5 + i };
  });
  return (time: number) => {
    for (const b of birds) {
      const a = b.phase + time * b.speed;
      b.mesh.position.set(Math.cos(a) * b.r * 1.25, b.y + Math.sin(time * 0.6 + b.phase) * 1.4, Math.sin(a) * b.r);
      b.mesh.rotation.set(0, -a, 0.22 + Math.sin(time * 0.5 + b.phase) * 0.12);
      b.mesh.scale.y = 1 + 1.4 * Math.max(0, Math.sin(time * 0.7 + b.phase * 3)) * Math.sin(time * 9 + b.phase);
    }
  };
}
