import { AdditiveBlending, BackSide, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, ShaderMaterial, SphereGeometry, type BufferGeometry } from 'three';
import type { Stage } from './stage';

// The game's cel shader reads one shared sun, so changing real lights would relight the whole arena and every other kart.
// These layers sit only on and around one performer instead.

const uniforms = () => ({ amount: { value: 0 }, time: { value: 0 } });
const position = /* glsl */ `
  varying vec3 at;
  void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

/** Deep shade on one side and a hot rim on the other, in the same hard steps as the cel shading. */
const light = (base: string, shadeBy: string, rimBy: string) => new ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: uniforms(),
  vertexShader: /* glsl */ `
    varying vec3 n; varying vec3 v;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.);
      n = normalMatrix * normal; v = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform float amount; varying vec3 n; varying vec3 v;
    void main() {
      vec3 N = normalize(n), V = normalize(v);
      float key = dot(N, normalize(vec3(-.72, .52, .46)));
      float shade = 1. - smoothstep(.17, .2, key) * .55 - smoothstep(.52, .55, key) * .45;
      float edge = 1. - dot(N, V);
      float rim = smoothstep(.5, .54, edge) * smoothstep(.12, .16, dot(N, normalize(vec3(.86, .34, -.2))));
      vec3 c = mix(vec3(.012, .01, .045), vec3(1., .72, .3), rim);
      gl_FragColor = vec4(c, amount * max(${base} + shade * ${shadeBy}, rim * ${rimBy}));
      #include <colorspace_fragment>
    }`,
});

const onDriver = light('0.', '.66', '.96');
/** The kart sinks into the dark, so the driver is the brightest thing there. */
const onKart = light('.52', '.26', '0.');

/** Only the far inside of the ball is drawn, so it stands behind the performer from any side. */
const backdrop = new ShaderMaterial({
  side: BackSide, transparent: true, depthWrite: false, uniforms: uniforms(),
  vertexShader: /* glsl */ `
    varying vec2 p;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.);
      vec4 c = modelViewMatrix * vec4(0., .16, 0., 1.);
      // Screen direction from the performer, so the rays always fan out behind them.
      p = mv.xy / -mv.z - c.xy / -c.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform float amount; uniform float time; varying vec2 p;
    void main() {
      float a = atan(p.y, p.x), r = length(p);
      float ray = smoothstep(-.08, .08, sin(a * 11. + time * .35)) * smoothstep(.1, .3, r) * (1. - smoothstep(.5, 1.3, r));
      float halo = 1. - smoothstep(.27, .285, r);
      vec3 c = mix(vec3(.012, .012, .05), vec3(.075, .05, .2), ray);
      c = mix(c, vec3(.27, .14, .4), halo * .75);
      c = mix(c, vec3(.75, .4, .3), (1. - smoothstep(.19, .2, r)) * .55);
      gl_FragColor = vec4(c, amount * .97);
      #include <colorspace_fragment>
    }`,
});

const pool = new ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: uniforms(), vertexShader: position,
  fragmentShader: /* glsl */ `
    uniform float amount; varying vec3 at;
    void main() {
      float r = length(at.xz);
      float dark = smoothstep(.82, .85, r);
      vec3 c = mix(vec3(1., .5, .16), vec3(.012, .012, .05), dark);
      gl_FragColor = vec4(c, amount * mix(.42, .86, dark));
      #include <colorspace_fragment>
    }`,
});

const shaft = new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: uniforms(), vertexShader: position,
  fragmentShader: /* glsl */ `
    uniform float amount; varying vec3 at;
    void main() {
      gl_FragColor = vec4(vec3(1., .78, .45) * amount * .085 * (.4 + .6 * smoothstep(0., 4.5, at.y)), 1.);
    }`,
});

const cache = new Map<string, BufferGeometry>();
const shape = (key: string, make: () => BufferGeometry) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key)!; };

/** Dark studio, spotlight and rim light around one performer. `set` takes the strength, 0 to 1. */
export function glory(stage: Stage, at: readonly number[]) {
  let amount = 0, time = 0;
  // Materials are shared by every act on screen, so each mesh loads its own values just before it is drawn.
  const lit = (mesh: Mesh, order: number) => {
    const material = mesh.material as ShaderMaterial;
    mesh.renderOrder = order;
    mesh.onBeforeRender = () => {
      material.uniforms.amount.value = amount;
      material.uniforms.time.value = time;
      material.uniformsNeedUpdate = true;
    };
    return mesh;
  };
  const room = new Group();
  room.name = 'victory:glory';
  room.position.set(at[0], 0, at[2]);
  const dome = lit(new Mesh(shape('dome', () => new SphereGeometry(8, 40, 20)), backdrop), 1);
  dome.position.y = .85;
  const floor = lit(new Mesh(shape('pool', () => new CircleGeometry(8, 64).rotateX(-Math.PI / 2)), pool), 2);
  floor.position.y = .025;
  const beam = lit(new Mesh(shape('shaft', () => new CylinderGeometry(.22, .83, 4.6, 32, 1, true).translate(0, 2.3, 0)), shaft), 4);
  room.add(dome, floor, beam);
  stage.root.add(room);

  const coats: Mesh[] = [];
  for (const { mesh: surface, driver } of stage.surfaces()) {
    const coat = lit(new Mesh(surface.geometry, driver ? onDriver : onKart), 3);
    coat.name = 'victory:light';
    surface.add(coat);
    coats.push(coat);
  }
  stage.onRelease(() => { for (const c of coats) c.removeFromParent(); });
  return (strength: number, t: number) => {
    amount = strength;
    time = t;
    room.visible = strength > .002;
    for (const c of coats) c.visible = room.visible;
  };
}
