import {
  BackSide, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute, Fog, FrontSide, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry,
} from 'three';
import { CONTAINER, PAINT, type ArenaMap, type Solid } from '../shared/map';
import { Batch, FloorPaint } from './geometry';
import type { Graphics } from './cel';
import { asphalt, depotPaving, summerSky, sign, type SignStyle } from './textures';

const HAZE = 0xcfe3e6;
const INK = 0x2a323d;
const CONCRETE = 0xc9c5ba;
const WHITE = 0xf4efe2;
const YELLOW = 0xf6b820;
const QUARTER = Math.PI / 2;

/** Corrugated container centred on x/z with its base at y 0 and length along X. */
function containerGeometry(length: number): BufferGeometry {
  const { width, height } = CONTAINER;
  const hx = length / 2;
  const hz = width / 2;
  const pos: number[] = [];
  const tri = (...p: number[][]) => p.forEach((v) => pos.push(...v));
  const ribs = Math.round(length / 0.62);
  const pitch = (length - 0.3) / ribs;
  const y0 = 0.16;
  const y1 = height - 0.12;
  const inset = 0.07;
  for (const side of [1, -1]) {
    for (let i = 0; i < ribs; i++) {
      const x = -hx + 0.15 + i * pitch;
      const outline = [[0, 0], [0.32, 0], [0.5, inset], [0.82, inset], [1, 0]];
      for (let j = 0; j < 4; j++) {
        const a = [x + outline[j][0] * pitch, side * (hz - 0.02 - outline[j][1])];
        const b = [x + outline[j + 1][0] * pitch, side * (hz - 0.02 - outline[j + 1][1])];
        const q = [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]];
        if (side > 0) tri(q[0], q[1], q[2], q[0], q[2], q[3]);
        else tri(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
    }
  }
  const panels = new BufferGeometry();
  panels.setAttribute('position', new Float32BufferAttribute(pos, 3));
  panels.computeVertexNormals();

  const frame = new Batch().add(panels, 0xffffff);
  frame.box(0xffffff, length - 0.1, 0.06, width - 0.1, 0, height - 0.09, 0);
  for (const s of [1, -1]) {
    frame.box(0xffffff, length, 0.16, 0.1, 0, 0.08, s * (hz - 0.05));
    frame.box(0xffffff, length, 0.12, 0.1, 0, height - 0.06, s * (hz - 0.05));
    frame.box(0xffffff, 0.06, height - 0.1, width - 0.1, s * (hx - 0.1), height / 2, 0);
    for (const t of [1, -1]) {
      frame.box(0xffffff, 0.16, height, 0.16, s * (hx - 0.08), height / 2, t * (hz - 0.08));
      frame.box(0xe2e2e2, 0.06, height - 0.4, 0.06, s * (hx - 0.04), height / 2, t * 0.3);
      frame.box(0xe2e2e2, 0.06, height - 0.4, 0.06, s * (hx - 0.04), height / 2, t * 0.8);
    }
  }
  return frame.build();
}

export function buildArena(scene: Scene, map: ArenaMap, graphics: Graphics) {
  const root = new Group();
  scene.add(root);
  scene.fog = new Fog(HAZE, 90, 330);

  // Sky and light: a clear, warm late afternoon.
  const sky = new Mesh(new SphereGeometry(400, 24, 12), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new Color(0x4fa3d9) }, low: { value: new Color(HAZE) } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(.02, .55, h)), 1.);\n#include <colorspace_fragment>\n}',
  }));
  root.add(sky);
  root.add(new HemisphereLight(0xd9efff, 0x9a8f80, 1.55));
  const sun = new DirectionalLight(0xffe6bd, 2.6);
  sun.position.set(-48, 72, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -66, right: 66, top: 56, bottom: -56, near: 10, far: 180 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  root.add(sun);

  const painted = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 });
  const flat = new MeshStandardMaterial({
    vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  const floor = new Mesh(new PlaneGeometry(420, 420), new MeshStandardMaterial({ map: asphalt(60, 60), roughness: 0.95 }));
  floor.rotation.x = -QUARTER;
  floor.receiveShadow = true;
  root.add(floor);

  const paintMesh = new Mesh(paintFloor(map).build(), flat);
  paintMesh.position.y = 0.012;
  paintMesh.receiveShadow = true;
  root.add(paintMesh);

  const solids = new Batch();
  const long = containerGeometry(CONTAINER.length);
  const short = containerGeometry(CONTAINER.short);
  for (const s of map.solids) addSolid(solids, s, long, short);
  addLandmarks(solids);
  const solidMesh = new Mesh(solids.build(), painted);
  solidMesh.castShadow = solidMesh.receiveShadow = true;
  root.add(solidMesh);

  root.add(new Mesh(buildSurroundings(long).build(), painted));
  addSigns(root, map);

  addSummerDetails(root, map, graphics, painted);
  graphics.shade(root, floor, depotPaving());
  const summer = new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { panorama: { value: summerSky() } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D panorama;
      void main(){
        vec3 d = normalize(ray);
        float u = atan(d.z,d.x) * .47746483;
        // Keep mip selection continuous across the atan seam.
        vec2 uv = vec2(u, d.y * 2.25);
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= round(dx.x);
        dy.x -= round(dy.x);
        gl_FragColor = textureGrad(panorama, uv, dx, dy);
        #include <colorspace_fragment>
      }`,
  });
  const haze = new Fog(0x99ddff, 32, 190);
  const originalFog = scene.fog;
  const originalSky = sky.material;
  graphics.bind(on => {
    scene.fog = on ? haze : originalFog;
    sky.material = on ? summer : originalSky;
    sun.shadow.radius = on ? .7 : 1;
  });

  // Closed proxy boxes omit ribs and paint seams from the ink.
  const silhouettes = new Batch();
  for (const s of map.solids) {
    if (s.kind === 'barrier' || s.kind === 'gantryLeg' || s.kind === 'shedPillar') {
      addSolid(silhouettes, s, long, short);
    } else {
      silhouettes.box(WHITE, s.hx * 2, s.height, s.hz * 2, s.x, s.height / 2, s.z, s.yaw);
    }
  }
  addLandmarks(silhouettes);
  graphics.outline(root, silhouettes.build(), false);
}

function addSummerDetails(root: Group, map: ArenaMap, graphics: Graphics, painted: MeshStandardMaterial) {
  const details = new Batch();
  for (const s of map.solids) {
    if (s.kind !== 'container') continue;
    // Light concrete pads inside the painted cargo bays.
    details.box(0x939cb6, 2*s.hx + .92, .008, 2*s.hz + .92, s.x, 0, s.z, s.yaw);
    // Painted base rails and corner locks give even the shaded faces some definition.
    const cs = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    for (let y = 0; y < s.height; y += CONTAINER.height) {
      for (const side of [-1, 1]) {
        const z = side * s.hz;
        details.box(0x283553, 2*s.hx, .056, .026, s.x + z*sn, y+.08, s.z + z*cs, s.yaw);
        for (const end of [-1, 1]) {
          const x = end * (s.hx - .17);
          const wx = s.x + x*cs + z*sn, wz = s.z - x*sn + z*cs;
          details.box(0x26334f, .35, .24, .04, wx, y+2.43, wz, s.yaw);
          details.box(WHITE, .19, .082, .05, wx, y+2.43, wz, s.yaw);
        }
      }
      for (const side of [-1, 1]) for (const offset of [-.76, .76]) {
        const x = side * s.hx;
        details.box(0x394364, .05, 2.24, .082, s.x + x*cs + offset*sn, y+1.3, s.z - x*sn + offset*cs, s.yaw);
      }
    }
  }
  // Grass verges outside the driving surface.
  for (const side of [-1,1]) {
    details.box(0x83cf47, 126, .08, 13, 0, 0, side*47);
    details.box(0x83cf47, 12, .08, 81, side*56.5, 0, 0);
  }
  const trim = new Mesh(details.build(), painted);
  trim.receiveShadow = true;
  root.add(trim);
  graphics.only(trim);

  const grove = new Batch();
  const leaf = new SphereGeometry(1, 8, 6);
  const shrub = new SphereGeometry(1, 7, 4);
  for (let i = 0; i < 44; i++) {
    const a = i * Math.PI / 22;
    const edge = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const x = (56 + Math.cos(i*14)*2) * Math.cos(a) / edge;
    const z = (47 + Math.sin(i*31)*2) * Math.sin(a) / edge;
    if ((x > 49 && z > -15 && z < 27) || (x < -49 && z > -21 && z < -4)) continue;
    const h = 4.2 + 1.2 * Math.sin(i * 9);
    for (let j = -2; j <= 2; j++) {
      const r = 1.27 + .31 * Math.sin(7*i + j);
      grove.add(shrub.clone().scale(r, r*.91, r), j%2 ? 0x5db525 : 0x338637,
        x+j*1.52*Math.sin(a), .54, z-j*1.52*Math.cos(a));
    }
    grove.box(0x80402e,.65,h,.65,x,h/2,z);
    for (const side of [-1, 1, 0]) {
      const r = side ? 1.84 : 2.42;
      grove.add(leaf.clone().scale(r, r*.91, r), side ? 0x238e5c : i%2 ? 0x8acb34 : 0x56b737,
        x+side*2*Math.sin(a), h+(side ? 0 : 2), z-side*2*Math.cos(a));
    }
  }
  const trees = new Mesh(grove.build(), painted);
  trees.castShadow = true;
  root.add(trees);
  graphics.only(trees);
}

function addSolid(b: Batch, s: Solid, long: BufferGeometry, short: BufferGeometry) {
  const place = (dx: number, dz: number): [number, number] => [
    s.x + dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw), s.z - dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw),
  ];
  switch (s.kind) {
    case 'container': {
      const shape = s.hx > 4 ? long : short;
      s.colors!.forEach((c, level) => b.add(shape, c, s.x, level * CONTAINER.height, s.z, s.yaw));
      break;
    }
    case 'wall': {
      // Alternating kerb blocks make the boundary and your speed easy to read.
      const alongX = s.hx > s.hz;
      const length = 2 * Math.max(s.hx, s.hz);
      const n = Math.max(1, Math.round(length / 2.5));
      for (let i = 0; i < n; i++) {
        const o = -length / 2 + ((i + 0.5) * length) / n;
        const [x, z] = alongX ? place(o, 0) : place(0, o);
        const w = length / n;
        b.box(i % 2 ? WHITE : 0xd9402b, alongX ? w : 1, s.height, alongX ? 1 : w, x, s.height / 2, z, s.yaw);
      }
      break;
    }
    case 'barrier': {
      const n = 4;
      for (let i = 0; i < n; i++) {
        const w = (2 * s.hx) / n;
        const [x, z] = place(-s.hx + (i + 0.5) * w, 0);
        b.box(i % 2 ? INK : YELLOW, w, 0.34, 2 * s.hz, x, 0.17, z, s.yaw);
        b.box(i % 2 ? INK : YELLOW, w, s.height - 0.34, 1.25 * s.hz, x, (s.height + 0.34) / 2, z, s.yaw);
      }
      break;
    }
    case 'crate': {
      const w = 2 * s.hx;
      b.box(0xb9854c, w - 0.1, s.height - 0.05, w - 0.1, s.x, s.height / 2, s.z, s.yaw);
      for (const e of [0.09, s.height - 0.09]) b.box(0xd8a866, w, 0.18, w, s.x, e, s.z, s.yaw);
      for (const a of [-1, 1]) for (const c of [-1, 1]) {
        const [x, z] = place(a * (s.hx - 0.09), c * (s.hz - 0.09));
        b.box(0xd8a866, 0.18, s.height, 0.18, x, s.height / 2, z, s.yaw);
      }
      break;
    }
    case 'gantryLeg':
    case 'shedPillar': {
      b.box(INK, 1, 0.9, 1, s.x, 0.45, s.z);
      b.box(s.kind === 'gantryLeg' ? YELLOW : 0x2b62c9, 0.7, s.height - 0.9, 0.7, s.x, (s.height + 0.9) / 2, s.z);
      break;
    }
  }
}

/** Landmarks at opposite ends. Everything over the road clears 6 m; everything else is outside the walls. */
function addLandmarks(b: Batch) {
  // West: yellow gantry crane carrying a red container.
  for (const z of [-15, -9]) {
    b.box(INK, 1, 0.9, 1, -54, 0.45, z);
    b.box(YELLOW, 0.7, 10.1, 0.7, -54, 5.95, z);
    b.box(YELLOW, 23, 1, 0.8, -46.5, 11.4, z);
  }
  for (const x of [-54, -38.2]) {
    b.box(YELLOW, 0.5, 0.6, 6, x, 10.6, -12);
    b.box(YELLOW, 0.3, 0.3, 8.2, x, 7.4, -12, 0, 0.78);
  }
  b.box(INK, 2.6, 0.9, 6.6, -47, 12.3, -12);
  b.box(WHITE, 1.8, 1.9, 1.8, -41, 10, -9, 0);
  b.box(0x7fc4dd, 1.84, 0.8, 1.4, -41, 10.2, -9);
  for (const dx of [-1.8, 1.8]) for (const dz of [-0.8, 0.8]) b.box(INK, 0.07, 3, 0.07, -47 + dx, 10.4, -12 + dz);
  b.add(containerGeometry(CONTAINER.short), PAINT.red, -47, 6.3, -12, 0);

  // East: blue dispatch shed with a canopy over the road.
  b.box(0x2b62c9, 18, 9, 34, 63, 4.5, 6);
  b.box(0x1c458f, 19, 0.6, 35, 63, 9.2, 6);
  b.box(0x3f7be0, 18, 0.35, 9, 46, 7.2, 12);
  b.box(WHITE, 18, 0.5, 0.25, 46, 7.15, 7.4);
  b.box(WHITE, 18, 0.5, 0.25, 46, 7.15, 16.6);
  for (const z of [-6, 0, 18]) {
    b.box(WHITE, 0.3, 4.6, 4.8, 53.9, 2.3, z);
    for (let i = 0; i < 6; i++) b.box(0x9fb0bd, 0.36, 0.58, 4.2, 53.85, 0.4 + i * 0.7, z);
  }
}

function paintFloor(map: ArenaMap) {
  const p = new FloorPaint();
  const { halfX: X, halfZ: Z } = map;
  const ring = (x: number, z: number, cut: number): [number, number][] => [
    [x - cut, z], [-x + cut, z], [-x, z - cut], [-x, -z + cut], [-x + cut, -z], [x - cut, -z], [x, -z + cut], [x, z - cut],
  ];
  const loop = (pts: [number, number][], hex: number, w: number, dash = 0) => {
    pts.forEach(([x1, z1], i) => {
      const [x2, z2] = pts[(i + 1) % pts.length];
      if (!dash) return p.line(hex, x1, z1, x2, z2, w);
      const n = Math.max(1, Math.round(Math.hypot(x2 - x1, z2 - z1) / dash));
      for (let k = 0; k < n; k++) {
        const a = (k + 0.25) / n;
        const c = (k + 0.75) / n;
        p.line(hex, x1 + (x2 - x1) * a, z1 + (z2 - z1) * a, x1 + (x2 - x1) * c, z1 + (z2 - z1) * c, w);
      }
    });
  };
  loop(ring(X - 0.9, Z - 0.9, 7), WHITE, 0.18);
  loop(ring(X - 5.6, Z - 5.6, 5), YELLOW, 0.22, 5);

  // Hatched keep-clear apron around each container block.
  for (const s of map.solids) {
    if (s.kind !== 'container') continue;
    const cs = Math.cos(s.yaw);
    const sn = Math.sin(s.yaw);
    const at = (a: number, c: number): [number, number] => [s.x + a * cs + c * sn, s.z - a * sn + c * cs];
    const m = 0.55;
    const [hx, hz] = [s.hx + m, s.hz + m];
    const corners = [at(-hx, -hz), at(hx, -hz), at(hx, hz), at(-hx, hz)];
    corners.forEach((c, i) => {
      const d = corners[(i + 1) % 4];
      // Skip the edge shared with the neighbouring row.
      const mid = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2];
      const hidden = map.solids.some((o) => o !== s && o.kind === 'container' && Math.hypot(o.x - mid[0], o.z - mid[1]) < 1.3);
      if (!hidden) p.line(YELLOW, c[0], c[1], d[0], d[1], 0.16);
    });
  }

  // Central crossing.
  const N = 48;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const b = ((i + 1) / N) * Math.PI * 2;
    const o = (r: number, t: number): [number, number] => [Math.cos(t) * r, Math.sin(t) * r];
    p.quad(i % 4 < 2 ? YELLOW : WHITE, [o(6, a), o(6.45, a), o(6.45, b), o(6, b)]);
  }
  // Direction chevrons leading into the crossing from all sides.
  const chevron = (x: number, z: number, yaw: number) => {
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const at = (a: number, f: number): [number, number] => [x + a * c + f * s, z - a * s + f * c];
    for (const side of [1, -1]) p.quad(WHITE, [at(0, 0.9), at(side * 1.1, -0.2), at(side * 1.1, -0.8), at(0, 0.3)]);
  };
  for (const d of [0, 1.8]) {
    chevron(0, -13 + d, 0);
    chevron(0, 13 - d, Math.PI);
    chevron(-12 + d, 0, QUARTER);
    chevron(12 - d, 0, -QUARTER);
  }
  // Loading bays in the two open yards.
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) p.rect(WHITE, s * (-36 + i * 3.4), s * 25.6, 0.14, 4.4);
  // Start line by the practice spawn.
  const spawn = map.spawns[0];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) {
    p.rect((r + i) % 2 ? WHITE : INK, spawn.x + 3 + r * 0.7, spawn.z - 4.5 + i, 0.7, 1);
  }
  return p;
}

/** Distant scenery: never solid, never in a driving lane. */
function buildSurroundings(long: BufferGeometry) {
  const b = new Batch();
  let seed = 23;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const paints = Object.values(PAINT);
  const paint = () => paints[Math.floor(rand() * paints.length)];
  for (let x = -56; x <= 56; x += 13.4) for (const z of [-56, 57]) {
    const levels = 1 + Math.floor(rand() * 3);
    for (let l = 0; l < levels; l++) b.add(long, paint(), x + rand() * 0.3, l * CONTAINER.height, z);
  }
  for (let z = -42; z <= 44; z += 13.4) {
    if (Math.abs(z + 12) < 9) continue;
    const levels = 1 + Math.floor(rand() * 3);
    for (let l = 0; l < levels; l++) b.add(long, paint(), -66, l * CONTAINER.height, z, QUARTER);
  }
  // Floodlight masts.
  for (const x of [-57, 57]) for (const z of [-47, 47]) {
    b.box(0x8a96a3, 0.4, 15, 0.4, x, 7.5, z);
    b.box(INK, 3.4, 1.1, 0.5, x, 15.2, z, Math.atan2(-x, -z));
  }
  // Low city skyline, softened by haze.
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + rand() * 0.06;
    const r = 150 + rand() * 90;
    const h = 8 + rand() * rand() * 44;
    const w = 12 + rand() * 14;
    b.box([0xd9b79a, 0xc8a58d, 0xb7c0c4, 0xe3cfae, 0xa9b8c0][Math.floor(rand() * 5)], w, h, w, Math.cos(a) * r, h / 2, Math.sin(a) * r, rand() * 3);
  }
  // Neem trees just past the yard.
  const crown = new SphereGeometry(1, 7, 5);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + rand() * 0.1;
    const x = Math.cos(a) * (96 + rand() * 18);
    const z = Math.sin(a) * (84 + rand() * 18);
    b.box(0x7a5a40, 0.6, 4, 0.6, x, 2, z);
    const s = 2.6 + rand() * 1.4;
    b.add(crown.clone().scale(s, s * 0.8, s), rand() < 0.5 ? 0x4f9a55 : 0x6aa84f, x, 5 + s * 0.4, z);
  }
  // Water tank landmark to the north.
  b.add(new CylinderGeometry(5, 4.4, 5, 16), 0xe9e2d0, 28, 19, -88);
  b.add(new CylinderGeometry(0.4, 5.3, 1.6, 16), 0xd9402b, 28, 22.2, -88);
  for (const x of [-3, 3]) for (const z of [-3, 3]) b.box(CONCRETE, 0.8, 17, 0.8, 28 + x, 8.5, -88 + z);
  return b;
}

function addSigns(root: Group, map: ArenaMap) {
  const board = (style: SignStyle, w: number, h: number, x: number, y: number, z: number, yaw: number) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: sign(w / h, style), roughness: 0.7, side: style.bg ? DoubleSide : FrontSide, transparent: !style.bg }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  const ground = (style: SignStyle, w: number, h: number, x: number, z: number, yaw: number) => {
    const mesh = new Mesh(new PlaneGeometry(w, h).rotateX(-QUARTER), new MeshStandardMaterial({
      map: sign(w / h, style, 384), transparent: true, opacity: 0.92, roughness: 0.9,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false,
    }));
    mesh.position.set(x, 0.016, z);
    mesh.rotation.y = yaw;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  const one = (text: string, fg: string, bg?: string, border?: string): SignStyle => ({ fg, bg, border, lines: [{ text, size: 0.8 }] });
  const two = (hi: string, en: string, fg: string, bg?: string, border?: string): SignStyle =>
    ({ fg, bg, border, lines: [{ text: hi, size: 0.46 }, { text: en, size: 0.4 }] });

  ground(one('07', '#f6b820'), 9, 7, 0, 0, 0);
  ground(two('धीरे चलें', 'GO SLOW', '#f4efe2'), 7, 4, 20, 34.3, -QUARTER);
  ground(two('धीरे चलें', 'GO SLOW', '#f4efe2'), 7, 4, -20, -34.3, QUARTER);
  ground(two('लोडिंग', 'LOADING', '#f4efe2'), 9, 4, -29, 30.2, 0);
  ground(two('लोडिंग', 'LOADING', '#f4efe2'), 9, 4, 29, -30.2, Math.PI);

  // Gantry end, facing along the road and into the arena.
  board(two('डिपो ०७', 'DEPOT 07', '#1d2733', '#f6b820', '#1d2733'), 7.5, 2.8, -46.5, 12.2, -8.5, 0);
  board(two('डिपो ०७', 'DEPOT 07', '#1d2733', '#f6b820', '#1d2733'), 7.5, 2.8, -46.5, 12.2, -15.5, Math.PI);
  board(two('डिपो ०७', 'DEPOT 07', '#1d2733', '#f6b820', '#1d2733'), 5.4, 2.2, -34.95, 12.2, -12, QUARTER);
  // Dispatch end.
  board(two('प्रेषण', 'DISPATCH', '#ffffff', '#1c458f', '#ffffff'), 13, 3.6, 53.85, 7, -2, -QUARTER);
  board(one('DISPATCH', '#ffffff', '#1c458f'), 8, 1.2, 46, 8.1, 7.3, Math.PI);
  board(one('प्रेषण', '#ffffff', '#1c458f'), 8, 1.2, 46, 8.1, 16.7, 0);

  // Invented freight lines, painted on the outward faces of a few containers.
  const brands = ['MONSOON LINES', 'चाय एक्सप्रेस', 'PATANG CARGO', 'लाल हाथी'];
  let n = 0;
  for (const s of map.solids) {
    if (s.kind !== 'container' || s.hx < 4) continue;
    const covered = (side: number) => map.solids.some((o) => o !== s && o.kind === 'container' &&
      Math.hypot(o.x - (s.x + Math.sin(s.yaw) * side * 2.5), o.z - (s.z + Math.cos(s.yaw) * side * 2.5)) < 1);
    const side = covered(1) ? -1 : 1;
    const off = side * (s.hz + 0.012);
    const light = [PAINT.cream, PAINT.yellow].includes(s.colors![0] as never);
    board(one(brands[n++ % brands.length], light ? '#1d2733' : '#fff6e3'), 6.4, 1.3,
      s.x + Math.sin(s.yaw) * off, 1.35, s.z + Math.cos(s.yaw) * off, s.yaw + (side > 0 ? 0 : Math.PI));
  }
}

export const contactShadowMaterial = (map: MeshBasicMaterial['map']) =>
  new MeshBasicMaterial({ color: 0x10151c, alphaMap: map, map, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

