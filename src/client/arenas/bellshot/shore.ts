import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, PlaneGeometry, type Group, type Material } from 'three';
import type { Graphics } from '../../cel';
import { BAY, COVERS } from '../../../shared/arenas/bellshot/layout';

const rgb = (hex: number) => `vec3(${new Color(hex).toArray().map((v) => v.toFixed(4)).join(',')})`;
const f = (n: number) => n.toFixed(3);

/** Height of the sea around the island. The Tide Cut itself lies at the level of the sand. */
export const SEA = -0.75;

const NOISE = /* glsl */ `
  varying vec3 wp;
  uniform float time;
  vec2 hash2(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
  float hash1(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
  float soft(vec2 p){ vec2 i=floor(p), k=fract(p); k=k*k*(3.-2.*k);
    return mix(mix(hash1(i),hash1(i+vec2(1,0)),k.x),mix(hash1(i+vec2(0,1)),hash1(i+vec2(1,1)),k.x),k.y); }
  // Distance to the nearest border between cells: the bright net that sunlight makes on a shallow floor.
  float net(vec2 p){
    vec2 i=floor(p), k=fract(p); vec2 mg, mr; float md=8.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=hash2(i+g); o=.5+.38*sin(time*.7+6.2831*o); vec2 r=g+o-k; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;} }
    md=8.;
    for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g=mg+vec2(x,y); vec2 o=hash2(i+g); o=.5+.38*sin(time*.7+6.2831*o); vec2 r=g+o-k; if(dot(mr-r,mr-r)>.00001) md=min(md,dot(.5*(mr+r),normalize(r-mr))); }
    return md;
  }
  float shore(vec2 p){ vec2 R=vec2(${f(BAY.rx)},${f(BAY.rz)}); float r=length(p/R); return (r-1.)*r/max(1e-4,length(p/(R*R))); }
  // The channel, left open to the sea at both ends.
  float tide(vec2 p){ float w=(soft(p*.22)-.5)*2.6+(soft(p*.8+9.)-.5)*.7; return abs(p.x)-${f(BAY.tide.halfX)}+w; }
  // Sunlight on the bed: curling lines that swell and break, thinned out before they can shimmer in the distance.
  float caustic(vec2 p, float size){
    vec2 q=p/size; float fade=1.-smoothstep(.12,.5,length(fwidth(q))); if(fade<=0.) return 0.;
    q+=(vec2(soft(q*1.3+time*.22),soft(q*1.3+7.-time*.19))-.5)*1.1+(vec2(soft(q*3.1-time*.3),soft(q*3.1+3.+time*.26))-.5)*.34;
    float n=net(q), wide=.015+.11*pow(soft(q*.8+time*.13),2.), aa=fwidth(n);
    return ((1.-smoothstep(wide-aa,wide+aa,n))*.75+(1.-smoothstep(0.,wide*3.,n))*.25)*fade; }
  // Height of the moving surface: a long swell with chop running across it.
  float surface(vec2 p){ return soft(p*vec2(.16,.3)+vec2(time*.2,time*.34))*1.5+soft(p*vec2(.62,.95)+vec2(-time*.45,time*.6))*.55+soft(p*2.1+vec2(time*.7,-time*.5))*.16; }
  /** Lights a bed colour as water: swell faces, light on the bed, sky at a low angle, and sun sparkle. */
  vec3 sea(vec3 bed, vec2 p, float deep, float size){
    vec3 eye=cameraPosition-wp; float away=length(eye); eye/=away;
    float far=smoothstep(30.,210.,away);
    float h=surface(p); vec2 g=vec2(surface(p+vec2(.35,0.))-h,surface(p+vec2(0.,.35))-h)/.35*(1.-far*.75);
    vec3 n=normalize(vec3(-g.x*.42,1.,-g.y*.42));
    // Faces turned to the sun, and the hollows behind them, in two clean bands.
    float lit=dot(n.xz,vec2(-.77,.64));
    vec3 c=bed*mix(1.,.8,smoothstep(-.03,-.1,lit)*(.35+.65*deep));
    c=mix(c,c*1.12+vec3(.0,.06,.055),smoothstep(.04,.1,lit));
    c+=vec3(.42,.5,.38)*caustic(p+n.xz*1.6,size)*mix(.85,.22,deep);
    // The sky takes over towards the horizon, broken up by the waves.
    float rim=pow(1.-clamp(dot(n,eye),0.,1.),3.2);
    c=mix(c,${rgb(0x8fdcff)},smoothstep(.2,.55,rim)*.55*(1.-.55*far));
    vec3 toSun=normalize(vec3(-48.,72.,40.)); vec2 tilt=(vec2(soft(p*4.4+time*.9),soft(p*4.4+11.-time*.8))-.5)*.95;
    float spark=dot(normalize(vec3(n.x+tilt.x,1.,n.z+tilt.y)),normalize(toSun+eye));
    c=mix(c,vec3(1.),smoothstep(.9935,.997,spark)*step(.58,soft(p*8.+time*1.3))*(1.-smoothstep(50.,130.,away))*.9);
    return c; }
`;

/** Adds world-space painting to a toon material, keeping its lighting and shadows. */
function paint(mesh: Mesh, body: string, uniforms: { time: { value: number } }) {
  const m = mesh.material as Material;
  const shade = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    shade.call(m, s, r);
    s.uniforms.time = uniforms.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <map_fragment>', body);
  };
  m.customProgramCacheKey = () => body;
}

const SAND = /* glsl */ `
  vec2 p = wp.xz;
  float e = shore(p);
  float grain = soft(p*.16)*.6 + soft(p*.55)*.4;
  float r = length(p/vec2(${f(BAY.rx)},${f(BAY.rz)}));
  vec3 sand = mix(${rgb(0xe3b26c)}, ${rgb(0xefc987)}, step(.44, grain));
  sand = mix(sand, ${rgb(0xf6d99d)}, step(.62, grain));
  // The packed outer lane is paler, a hint of the way round.
  float lane = smoothstep(.022, .014, abs(r - .9 + (soft(p*.12)-.5)*.02) - .035);
  sand = mix(sand, ${rgb(0xf8e2ae)}, lane*.75);
  // Wind ripples, and a few pebbles.
  float rip = sin(p.y*2.1 + soft(p*.35)*9. + p.x*.35);
  sand *= 1. - .07*smoothstep(.78,.9,rip)*step(.5,soft(p*.09+3.));
  vec2 cell = floor(p*1.3); vec2 stone = fract(p*1.3)-.5-(hash2(cell)-.5)*.6;
  sand = mix(sand, ${rgb(0xb98a58)}, step(.965,hash1(cell+7.))*step(length(stone*vec2(1.,1.5)),.11));
  // Damp shade round the foot of each landmark.
  ${COVERS.map((c) => `{ vec2 q=(p-vec2(${f(c.x)},${f(c.z)}))/vec2(${f(c.rx + 0.9)},${f(c.rz + 0.9)}); sand *= 1.-.2*step(length(q)+(soft(p*.7)-.5)*.1,1.); }`).join('\n  ')}
  float w = tide(p);
  float swell = sin(time*.8 + p.y*.25 + soft(p*.4)*4.)*.22;
  float dip = -(w + swell);
  // Only the channel holds water on the island. Outside, the beach runs down to the sea.
  dip = min(dip, 40.);
  sand = mix(sand, ${rgb(0xcf9a5b)}, smoothstep(-1.5,-1.2,dip)*step(dip,0.)*.75);
  float deep = smoothstep(.2,8.2,dip);
  vec3 shallow = mix(${rgb(0xd9c48e)}, ${rgb(0x4fd0c4)}, smoothstep(.0,.45,deep));
  vec3 water = mix(shallow, ${rgb(0x18b2c6)}, smoothstep(.35,1.,deep));
  // A deeper run down the middle, with weed and sandbars showing through.
  float bedMix = soft(p*vec2(.2,.1)+5.)*.65 + soft(p*.45)*.35;
  water = mix(water, ${rgb(0x0b86b4)}, smoothstep(.46,.68,bedMix)*smoothstep(.45,1.,deep)*.75);
  water = mix(water, ${rgb(0x5fdcc6)}, smoothstep(.42,.28,bedMix)*smoothstep(.2,.6,deep)*.6);
  if (dip > 0.) water = sea(water, p, deep, 2.3);
  // Foam: a thick lapping edge, then two thinner lines rolling in behind it.
  float lace = soft(p*2.4+time*.25);
  float foam = step(0.,dip)*step(dip,.34+.5*lace*soft(p*.6-time*.15));
  float roll = fract(time*.11+soft(p*.12)*.6);
  float trail = smoothstep(.13,.07,abs(dip-3.2*(1.-roll)-.4-.7*soft(p*.5)))*step(.45,lace*.6+soft(p*.8+3.)*.5)*smoothstep(0.,.3,roll);
  trail = max(trail, smoothstep(.07,.04,abs(dip-1.35-.7*soft(p*.5-time*.12)))*step(.36,soft(p*.8+3.)));
  vec3 paintd = dip > 0. ? water : sand;
  paintd = mix(paintd, vec3(1.), max(foam, trail*.85));
  // Wet sand and lace at the outer waterline.
  float line = ${f(7.2)} + sin(time*.7 + atan(p.y,p.x)*9.)*.45 + (soft(p*.35)-.5)*1.6;
  if (dip <= 0. || e > 2.) {
    paintd = e > line-1.6 ? mix(paintd, ${rgb(0xcf9a5b)}, .7) : paintd;
    paintd = mix(paintd, vec3(1.), step(abs(e-line),.26));
    paintd = e > line ? mix(${rgb(0x6fdccc)}, vec3(1.), 0.) : paintd;
  }
  diffuseColor.rgb = paintd * .84;
`;

const OCEAN = /* glsl */ `
  vec2 p = wp.xz;
  float e = shore(p);
  float bank = soft(p*.03)*14. + soft(p*.11)*5.;
  float deep = smoothstep(6., 62., e + bank - 10.);
  vec3 water = mix(${rgb(0x62dccb)}, ${rgb(0x1fb9cf)}, smoothstep(0.,.3,deep));
  water = mix(water, ${rgb(0x1492d6)}, smoothstep(.25,.62,deep));
  water = mix(water, ${rgb(0x1a78cf)}, smoothstep(.62,1.,deep));
  // Reefs and sandbars under the shallows.
  float reef = soft(p*.06+9.)*.6 + soft(p*.17)*.4;
  water = mix(water, ${rgb(0x128bb8)}, smoothstep(.54,.68,reef)*(1.-smoothstep(.4,.9,deep))*smoothstep(.02,.14,deep)*.7);
  water = sea(water, p, deep, 3.9);
  float line = 9.5 + sin(time*.6 + soft(p*.1)*8.)*1.1 + (soft(p*.3)-.5)*2.;
  water = mix(water, vec3(1.), smoothstep(.34,.2,abs(e-line))*step(.32,soft(p*.45+time*.1)));
  float line2 = line + 4.5 + soft(p*.2)*2.;
  water = mix(water, vec3(1.), smoothstep(.22,.12,abs(e-line2))*step(.55,soft(p*.4-time*.08))*.8);
  // White horses on the open sea.
  float crest = surface(p*.55+20.);
  water = mix(water, vec3(1.), smoothstep(1.66,1.72,crest)*step(.55,soft(p*vec2(.5,1.6)+time*.2))*smoothstep(.3,.6,deep)*.75);
  diffuseColor.rgb = water * .84;
`;

/** The island floor in rings, flat out to the shore and then sloping under the sea. */
function islandGeometry() {
  const n = 128;
  const rings: [number, number][] = [[-1, 0], [0, 0], [2.4, -0.04], [5, -0.4], [8.5, -0.95], [15, -2.4]];
  const pos: number[] = [0, 0, 0];
  const index: number[] = [];
  rings.forEach(([out, y], k) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      pos.push(Math.cos(a) * (BAY.rx + out), y, Math.sin(a) * (BAY.rz + out));
      const [p, q] = [1 + k * n + i, 1 + k * n + ((i + 1) % n)];
      if (!k) index.push(0, q, p);
      else index.push(p - n, q - n, p, q - n, q, p);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

export function buildShore(root: Group, graphics: Graphics) {
  const uniforms = { time: { value: 0 } };
  const add = (g: BufferGeometry, body: string) => {
    const mesh = new Mesh(g, new MeshStandardMaterial());
    mesh.receiveShadow = true;
    graphics.shade(mesh);
    paint(mesh, body, uniforms);
    root.add(mesh);
  };
  add(islandGeometry(), SAND);
  add(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2).translate(0, SEA, 0), OCEAN);
  return (time: number) => { uniforms.time.value = time; };
}
