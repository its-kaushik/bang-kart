import { IcosahedronGeometry, Mesh, PlaneGeometry, Object3D, ShaderMaterial } from 'three';
import { BAT, COMBAT, SHIELD, ticks, type WeaponId } from '../../shared/combat/config';
import type { CombatInput, Fighter } from '../../shared/combat/types';
import { ITEM_IDS } from '../../shared/combat/weapons';
import type { KartState } from '../../shared/kart';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Graphics } from '../cel';
import { KartView } from '../kartView';
import { GOLD, readHeld } from '../meme/view';
import type { Veil } from '../stealth/veils';
import type { WeaponModels } from './models';
import { SwingArc } from './sector';
import { Wreck } from './wreck';

// Checkout's rear rail is at z = -0.855. Leave room for its thickness and ink.
const STOCK_LIMIT = -0.80 - KartView.MOUNT.z;

const bubbleShape = new IcosahedronGeometry(1.75, 4);
const bubbleShader = {
  vertexShader: /* glsl */ `
    varying vec3 p; varying float facing;
    void main() {
      p = normalize(position);
      vec4 mv = modelViewMatrix * vec4(position, 1.);
      facing = dot(normalize(normalMatrix * normal), normalize(-mv.xyz));
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 p; varying float facing;
    uniform float time; uniform float left; uniform float hit;
    vec3 cell(vec3 q) { return fract(sin(vec3(dot(q, vec3(127.1,311.7,74.7)), dot(q, vec3(269.5,183.3,246.1)), dot(q, vec3(113.5,271.9,124.6)))) * 43758.5453); }
    // Distance to the nearest edge between random cells: reads as cracks in glass.
    float crack(vec3 q) {
      vec3 b = floor(q), f = fract(q);
      float near = 9., second = 9.;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 o = vec3(float(x), float(y), float(z));
        float d = length(o + cell(b + o) - f);
        if (d < near) { second = near; near = d; } else if (d < second) second = d;
      }
      return second - near;
    }
    void main() {
      float rim = 1. - abs(facing);
      float band = step(.55, rim) * .22 + step(.78, rim) * .5;
      float sweep = step(.965, sin(p.y * 5. - time * 3.2)) * .3;
      float a = .13 + band + sweep + hit * .4;
      vec3 c = mix(vec3(.12, .62, 1.), vec3(.72, .97, 1.), step(.78, rim) + sweep);
      float broken = 1. - left;
      if (broken > 0.) {
        float line = step(crack(p * 2.3), .02 + .075 * broken);
        c = mix(c, vec3(1.), line);
        a = max(a, line * .95);
        // Flickers faster as it runs out.
        a *= .55 + .45 * step(0., sin(time * (16. + 26. * broken)));
      }
      gl_FragColor = vec4(c, a);
      #include <colorspace_fragment>
    }`,
};

const barShape = new PlaneGeometry(1, 1);
const barShader = {
  vertexShader: /* glsl */ `
    varying vec2 p;
    void main() {
      p = uv;
      vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
      float k = clamp(-c.z / 16., .8, 2.4);
      gl_Position = projectionMatrix * (c + vec4(position.x * 2.1 * k, position.y * .34 * k, 0., 0.));
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 p; uniform float hp; uniform float ghost;
    void main() {
      vec2 e = min(p, 1. - p) * vec2(2.1, .34);
      vec3 c = vec3(.012, .014, .04);
      if (min(e.x, e.y) > .05) {
        float x = (p.x - .026) / .948;
        vec3 fill = hp > .5 ? vec3(.10, .72, .20) : hp > .25 ? vec3(1., .55, .02) : vec3(.95, .06, .03);
        c = x < hp ? fill * (p.y > .5 ? 1.25 : .85) : x < ghost ? vec3(1.) : vec3(.06, .07, .13);
      }
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
};

/** These are out in the world once they have been called, and no longer on the kart. */
const CALLED = new Set<string>(['utha', 'stealth', 'decoys']);
/** What is shown in place of the truth, on a kart that has traded places with a double. See decoys/masks.ts. */
export interface Mask { hp: number; weapon: WeaponId | null }

/** What a kart stands on: the height of the floor anywhere, and the slope under its wheels. */
export interface Ground { floor(x: number, y: number, z: number): number; slope: number }
const LEVEL: Ground = { floor: () => 0, slope: 0 };

/** One fighter on screen: its kart, equipped weapon, shield, health bar and wreckage. */
export class FighterView {
  readonly kart: KartView;
  readonly wreck: Wreck;
  private weapons: Partial<Record<WeaponId, Mesh>> = {};
  /** Stands in for the ordinary chappal once it is gold. */
  private golden: Mesh;
  /** The change to gold is being shown, so the rack waits for it. */
  gilding = false;
  /** Mr. India's cloth over this kart, or null. Set it before `update`. */
  veil: Veil | null = null;
  /** Set it before `update`. */
  mask: Mask | null = null;
  private shown: WeaponId | null = null;
  private pop = 1;
  private bubble: Mesh<IcosahedronGeometry, ShaderMaterial>;
  /** Everyone else gets a health bar over their kart. */
  showBar = true;
  private bar: Mesh<PlaneGeometry, ShaderMaterial>;
  private barTime = 0;
  private ghost = 1;
  private hit = 0;
  private barrel = 0;
  /** Seconds since the bat was last swung. */
  private swung = 9;
  private arc = new SwingArc();

  /** `spare` for a double, whose weapons are only made as it needs them. */
  constructor(scene: Object3D, graphics: Graphics, private models: WeaponModels, readonly paint: number, readonly accent: number, spare = false) {
    this.kart = new KartView(paint, graphics, accent);
    scene.add(this.kart.root);
    this.wreck = new Wreck(scene, accent, graphics);
    if (!spare) for (const id of ITEM_IDS) this.carry(id);
    this.golden = models.goldenMount();
    this.golden.visible = false;
    this.kart.mount.add(this.golden);
    this.kart.root.add(this.arc.mesh);
    this.bubble = new Mesh(bubbleShape, new ShaderMaterial({
      ...bubbleShader, transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, left: { value: 1 }, hit: { value: 0 } },
    }));
    this.bubble.position.y = 0.75;
    this.bubble.visible = false;
    this.bubble.renderOrder = 3;
    this.kart.root.add(this.bubble);
    this.bar = new Mesh(barShape, new ShaderMaterial({ ...barShader, uniforms: { hp: { value: 1 }, ghost: { value: 1 } } }));
    this.bar.position.y = 2.25;
    this.bar.visible = false;
    this.kart.root.add(this.bar);
  }

  private carry(id: WeaponId) {
    const had = this.weapons[id];
    if (had) return had;
    const mesh = this.models.mounted(id);
    mesh.visible = false;
    this.kart.mount.add(mesh);
    return this.weapons[id] = mesh;
  }

  /** Shows the health bar without the white hit flash. */
  smoulder() {
    this.barTime = 3;
  }

  damaged(amount: number) {
    this.kart.flash();
    if (amount >= 5) this.kart.hit(Math.min(9, amount * 0.35));
    this.barTime = 3;
  }

  /** Starts out just as another one is now: a double that steps out of a kart has its bar up if that has. */
  like(other: FighterView) {
    this.barTime = other.barTime;
    this.ghost = other.ghost;
  }

  blocked() {
    this.hit = 1;
  }

  fired() {
    this.barrel = 1;
  }

  swing() {
    this.swung = 0;
    this.arc.begin();
  }

  struck(perfect: boolean) {
    this.arc.struck(perfect);
  }

  /** Off the track, with nothing left behind. The view can be used again. */
  hide() {
    this.wreck.clear();
    this.veil = this.mask = null;
    this.kart.cover(null, 0);
    this.kart.root.visible = false;
  }

  /** `debris` is off for knockout effects that take the whole kart away. */
  destroy(k: KartState, vx: number, vz: number, debris = true) {
    if (debris) this.wreck.burst(k, vx, vz, this.kart.bodyId, this.kart.debris());
    this.kart.root.visible = false;
  }

  respawn(k: KartState) {
    this.veil = this.mask = null;
    this.kart.settle(k);
    this.kart.root.visible = true;
    this.barTime = 0;
    this.ghost = 1;
    this.hit = 0;
    this.swung = 9;
    this.arc.mesh.visible = false;
  }

  /** Resting over the shoulder, then right to left with the blade dead ahead halfway through the active window. */
  private poseBat(mesh: Mesh) {
    const t = this.swung / BAT.active;
    const back = clamp((t - 1) / 0.75, 0, 1);
    const out = clamp(t * 12, 0, 1) * (1 - smoothstep(0, 1, back));
    const sweep = lerp(-1.9, 1.9, clamp(t, 0, 1));
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(lerp(-0.85, 0.04, out), lerp(-1.75, sweep, out), 0, 'YXZ');
  }

  update(f: Fighter, shown: KartState, input: CombatInput, dt: number, time: number, ground: Ground = LEVEL) {
    this.wreck.update(dt, ground.floor);
    if (!f.alive) {
      this.kart.root.visible = false;
      return;
    }
    this.kart.update(shown, input, dt, time, ground.slope);
    const { veil } = this, away = veil?.look === 'gone' || veil?.look === 'shade';
    this.kart.cover(veil, time);
    // Classic blink while spawn protection holds. Out of sight takes everything that hangs on the kart with it, both shadows too.
    this.kart.root.visible = (f.protection === 0 || Math.floor(f.protection / 5) % 2 === 0) && !(veil?.look === 'gone' && veil.on >= 1);

    this.swung += dt;
    this.arc.update(this.swung / BAT.active);
    const held = this.mask ? this.mask.weapon : f.weapon && CALLED.has(f.weapon) && !f.ammo ? null : f.weapon;
    if (held !== this.shown) {
      if (this.shown) this.carry(this.shown).visible = false;
      this.shown = held;
      this.pop = 0;
      this.barrel = 0;
      this.swung = 9;
      if (held) this.carry(held).visible = true;
    }
    this.golden.visible = false;
    if (this.shown) {
      const mesh = this.carry(this.shown);
      const chappal = readHeld(f);
      if (chappal) {
        // The rack is empty while it flies.
        const here = !chappal.away && !this.gilding;
        mesh.visible = here && chappal.level < GOLD;
        this.golden.visible = here && chappal.level >= GOLD;
      }
      this.pop = Math.min(1, this.pop + dt / 0.35);
      const t = this.pop - 1;
      mesh.scale.setScalar(Math.max(0.01, 1 + 3.4 * t ** 3 + 2.4 * t ** 2));
      this.barrel = Math.max(0, this.barrel - dt * 9);
      if (this.shown === 'bat') this.poseBat(mesh);
      else {
        mesh.position.z = -0.16 * this.barrel;
        if (this.kart.bodyId === 'checkout' && this.shown !== 'shield') {
          // Fit the stock between the rail and the original muzzle, even during recoil.
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          const { min, max } = mesh.geometry.boundingBox!;
          const overlap = STOCK_LIMIT - (mesh.position.z + min.z * mesh.scale.z);
          if (overlap > 0) {
            const trim = overlap / (max.z - min.z);
            mesh.scale.z -= trim;
            mesh.position.z += max.z * trim;
          }
        }
        mesh.rotation.y = this.shown === 'shield' ? time * 2.5 : 0;
      }
    }

    this.hit = Math.max(0, this.hit - dt * 5);
    this.bubble.visible = f.shield > 0 && !away;
    if (f.shield > 0) {
      const u = this.bubble.material.uniforms;
      u.time.value = time;
      u.left.value = Math.min(1, f.shield / ticks(SHIELD.warning));
      u.hit.value = this.hit;
      const age = (ticks(SHIELD.duration) - f.shield) / 14;
      this.bubble.scale.setScalar(age < 1 ? 0.3 + 0.7 * age * (2.3 - 1.3 * age) : 1 + 0.04 * this.hit);
    }

    this.barTime -= dt;
    const hp = (this.mask?.hp ?? f.hp) / COMBAT.maxHp;
    this.ghost = Math.max(hp, this.ghost - dt * 0.7);
    this.bar.visible = this.showBar && hp < 1 && this.barTime > 0 && !away;
    this.bar.material.uniforms.hp.value = hp;
    this.bar.material.uniforms.ghost.value = this.ghost;
  }
}
